#!/usr/bin/env node
import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const rootDir = process.cwd()
const appJsonPath = path.join(rootDir, "apps", "mobile", "app.json")
const buildGradlePath = path.join(rootDir, "apps", "mobile", "android", "app", "build.gradle")
const downloadsDir = path.join(rootDir, "apps", "web", "public", "downloads")
const releaseJsonPath = path.join(downloadsDir, "android-release.json")
const builtApkPath = path.join(
  rootDir,
  "apps",
  "mobile",
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  "release",
  "app-release.apk",
)

const shouldBump = process.argv.includes("--bump")
const shouldNotify = !process.argv.includes("--no-notify")
const shouldPush = process.argv.includes("--push")
const skipBuild = process.argv.includes("--skip-build")
const targetArgIdx = process.argv.indexOf("--target")
const rawTarget = targetArgIdx >= 0 ? (process.argv[targetArgIdx + 1] || "").trim().toLowerCase() : "all"
const notesArgIdx = process.argv.indexOf("--notes")
const customNotes =
  notesArgIdx >= 0 && process.argv[notesArgIdx + 1]
    ? process.argv[notesArgIdx + 1]
    : "New TailorHub Android release with storefront updates, notifications & auto-update."

const APK_TARGETS = {
  forkrail: {
    name: "forkrail",
    apiUrl: "https://tailor-shop-e-commerce.forkrail.app",
    outputs: [
      path.join(rootDir, "TailorHub-release.apk"),
      path.join(rootDir, "apps", "mobile", "TailorHub-release.apk"),
      path.join(downloadsDir, "TailorHub-latest.apk"),
    ],
  },
  vercel: {
    name: "vercel",
    apiUrl: "https://tailor-shop-seven.vercel.app",
    outputs: [path.join(downloadsDir, "TailorHub-vercel-latest.apk")],
  },
}

const selectedTargetNames =
  rawTarget === "forkrail" || rawTarget === "vercel" ? [rawTarget] : ["forkrail", "vercel"]

function bumpPatch(versionStr) {
  const parts = String(versionStr || "1.0.0")
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0)
  while (parts.length < 3) parts.push(0)
  parts[2] += 1
  return `${parts[0]}.${parts[1]}.${parts[2]}`
}

function readAllDatabaseUrls() {
  const seen = new Set()
  const targets = []
  const addUrl = (label, raw) => {
    const url = raw?.trim()
    if (!url || seen.has(url)) return
    seen.add(url)
    targets.push({ label, url })
  }

  if (process.env.DATABASE_URL) {
    addUrl("env:DATABASE_URL", process.env.DATABASE_URL)
  }

  for (const envFile of [
    path.join(rootDir, "apps", "web", ".env.local"),
    path.join(rootDir, "apps", "web", ".env.production"),
    path.join(rootDir, "apps", "web", ".env"),
  ]) {
    if (!fs.existsSync(envFile)) continue
    const content = fs.readFileSync(envFile, "utf8")
    const match = content.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m)
    if (match?.[1]) {
      addUrl(path.relative(rootDir, envFile), match[1])
    }
  }
  return targets
}

async function publishReleaseToDatabase(meta) {
  const targets = readAllDatabaseUrls()
  if (targets.length === 0) {
    console.log("Skipping DB release sync (no DATABASE_URL found).")
    return
  }
  const { Client } = require("pg")
  for (const target of targets) {
    try {
      const client = new Client({ connectionString: target.url })
      await client.connect()
      const existing = await client.query(
        `SELECT "id" FROM "AppRelease" WHERE "platform" = 'android' AND "versionCode" = $1 LIMIT 1`,
        [meta.versionCode],
      )
      if (existing.rows.length > 0) {
        await client.query(
          `UPDATE "AppRelease" SET "versionName" = $1, "apkUrl" = $2, "releaseNotes" = $3, "isMandatory" = $4, "isActive" = true, "updatedAt" = NOW() WHERE "id" = $5`,
          [meta.versionName, meta.apkUrl, meta.releaseNotes, meta.isMandatory, existing.rows[0].id],
        )
      } else {
        const id = `rel_${Date.now()}_${meta.versionCode}`
        await client.query(
          `INSERT INTO "AppRelease" ("id", "platform", "versionName", "versionCode", "apkUrl", "releaseNotes", "isMandatory", "isActive", "createdAt", "updatedAt")
           VALUES ($1, 'android', $2, $3, $4, $5, $6, true, NOW(), NOW())`,
          [id, meta.versionName, meta.versionCode, meta.apkUrl, meta.releaseNotes, meta.isMandatory],
        )
      }
      if (shouldNotify) {
        const versionLink = `/api/app-release/download?v=${meta.versionCode}`
        const alreadyNotified = await client.query(
          `SELECT "id" FROM "Notification" WHERE "type" = 'APP_UPDATE' AND "link" = $1 LIMIT 1`,
          [versionLink],
        )
        if (alreadyNotified.rows.length === 0) {
          await client.query(
            `INSERT INTO "Notification" ("id", "userId", "title", "message", "type", "link", "isRead", "createdAt")
             SELECT concat('upd_', md5(random()::text || "id")), "id", $1, $2, 'APP_UPDATE', $3, false, NOW()
             FROM "User"`,
            [
              `TailorHub Android v${meta.versionName} Available`,
              meta.releaseNotes || "Open TailorHub Android to install the latest update.",
              versionLink,
            ],
          )
        }
      }
      await client.end()
      console.log(`Synced AppRelease v${meta.versionName} (code ${meta.versionCode}) -> ${target.label}`)
    } catch (err) {
      console.warn(`DB release sync skipped (${target.label}):`, err instanceof Error ? err.message : String(err))
    }
  }
}

const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"))
let versionName = appJson.expo.version || "1.1.0"
let versionCode = Number(appJson.expo.android?.versionCode || 2)

if (shouldBump) {
  versionName = bumpPatch(versionName)
  versionCode += 1
  appJson.expo.version = versionName
  appJson.expo.android = appJson.expo.android || {}
  appJson.expo.android.versionCode = versionCode
  fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + "\n", "utf8")
}

// Always keep Android build.gradle synchronized with app.json
let gradleText = fs.readFileSync(buildGradlePath, "utf8")
gradleText = gradleText.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
gradleText = gradleText.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`)
fs.writeFileSync(buildGradlePath, gradleText, "utf8")

if (!skipBuild) {
  const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew"
  const androidDir = path.join(rootDir, "apps", "mobile", "android")
  const bundleDirsToClear = [
    path.join(androidDir, "app", "build", "generated", "assets"),
    path.join(androidDir, "app", "build", "intermediates", "assets"),
    path.join(androidDir, "app", "build", "intermediates", "compressed_assets"),
    path.join(androidDir, "app", "build", "outputs", "apk", "release"),
  ]

  fs.mkdirSync(downloadsDir, { recursive: true })

  for (const targetName of selectedTargetNames) {
    const target = APK_TARGETS[targetName]
    console.log(
      `Building TailorHub Android v${versionName} (versionCode ${versionCode}) for ${target.name} (${target.apiUrl})...`,
    )

    // Ensure Gradle always re-bundles JS when switching EXPO_PUBLIC_API_URL between targets
    for (const dir of bundleDirsToClear) {
      fs.rmSync(dir, { recursive: true, force: true })
    }

    execSync(`${gradlew} assembleRelease`, {
      cwd: androidDir,
      stdio: "inherit",
      env: {
        ...process.env,
        EXPO_PUBLIC_API_URL: target.apiUrl,
      },
    })

    if (!fs.existsSync(builtApkPath)) {
      throw new Error(`Release APK not found at ${builtApkPath}`)
    }

    for (const dest of target.outputs) {
      fs.copyFileSync(builtApkPath, dest)
      console.log(`Copied ${target.name} APK -> ${path.relative(rootDir, dest)}`)
    }
  }
} else {
  console.log(`Skipping Gradle build; syncing TailorHub Android v${versionName} (versionCode ${versionCode})...`)
}

const releaseMeta = {
  platform: "android",
  versionName,
  versionCode,
  apkUrl: "/api/app-release/download",
  releaseNotes: customNotes,
  isMandatory: false,
  updatedAt: new Date().toISOString(),
}
fs.writeFileSync(releaseJsonPath, JSON.stringify(releaseMeta, null, 2) + "\n", "utf8")
console.log(`Updated release metadata -> ${path.relative(rootDir, releaseJsonPath)}`)

await publishReleaseToDatabase(releaseMeta)

if (shouldPush) {
  console.log("Publishing updated APK & release metadata to git remote...")
  execSync(
    "git add TailorHub-release.apk apps/mobile/TailorHub-release.apk apps/mobile/app.json apps/web/public/downloads/TailorHub-latest.apk apps/web/public/downloads/TailorHub-vercel-latest.apk apps/web/public/downloads/android-release.json",
    { cwd: rootDir, stdio: "inherit" },
  )
  execSync(
    `git commit -m "chore(mobile): release Android v${versionName} (code ${versionCode})"`,
    { cwd: rootDir, stdio: "inherit" },
  )
  execSync("git push origin HEAD", { cwd: rootDir, stdio: "inherit" })
  console.log("Pushed Android release to origin for live Forkrail deployment.")
}

process.exit(0)
