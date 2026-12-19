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
const shouldNotify = process.argv.includes("--notify") || shouldBump
const notesArgIdx = process.argv.indexOf("--notes")
const customNotes =
  notesArgIdx >= 0 && process.argv[notesArgIdx + 1]
    ? process.argv[notesArgIdx + 1]
    : "New TailorHub Android release with storefront updates, notifications & auto-update."

function bumpPatch(versionStr) {
  const parts = String(versionStr || "1.0.0")
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0)
  while (parts.length < 3) parts.push(0)
  parts[2] += 1
  return `${parts[0]}.${parts[1]}.${parts[2]}`
}

function readDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  for (const envFile of [
    path.join(rootDir, "apps", "web", ".env.local"),
    path.join(rootDir, "apps", "web", ".env.production"),
    path.join(rootDir, "apps", "web", ".env"),
  ]) {
    if (!fs.existsSync(envFile)) continue
    const content = fs.readFileSync(envFile, "utf8")
    const match = content.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m)
    if (match?.[1]) return match[1].trim()
  }
  return null
}

async function publishReleaseToDatabase(meta) {
  const dbUrl = readDatabaseUrl()
  if (!dbUrl) {
    console.log("Skipping DB release sync (DATABASE_URL not found).")
    return
  }
  try {
    const { Client } = require("pg")
    const client = new Client({ connectionString: dbUrl })
    await client.connect()
    const id = `rel_${Date.now()}_${meta.versionCode}`
    await client.query(
      `INSERT INTO "AppRelease" ("id", "platform", "versionName", "versionCode", "apkUrl", "releaseNotes", "isMandatory", "isActive", "createdAt", "updatedAt")
       VALUES ($1, 'android', $2, $3, $4, $5, $6, true, NOW(), NOW())`,
      [id, meta.versionName, meta.versionCode, meta.apkUrl, meta.releaseNotes, meta.isMandatory],
    )
    if (shouldNotify) {
      await client.query(
        `INSERT INTO "Notification" ("id", "userId", "title", "message", "type", "link", "isRead", "createdAt")
         SELECT concat('upd_', md5(random()::text || "id")), "id", $1, $2, 'APP_UPDATE', '/api/app-release/download', false, NOW()
         FROM "User"`,
        [
          `TailorHub Android v${meta.versionName} Available`,
          meta.releaseNotes || "Open TailorHub Android to install the latest update.",
        ],
      )
    }
    await client.end()
    console.log(`Synced AppRelease v${meta.versionName} (code ${meta.versionCode}) to PostgreSQL.`)
  } catch (err) {
    console.warn("DB release sync skipped:", err instanceof Error ? err.message : String(err))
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

console.log(`Building TailorHub Android v${versionName} (versionCode ${versionCode})...`)
const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew"
execSync(`${gradlew} assembleRelease`, {
  cwd: path.join(rootDir, "apps", "mobile", "android"),
  stdio: "inherit",
})

if (!fs.existsSync(builtApkPath)) {
  throw new Error(`Release APK not found at ${builtApkPath}`)
}

fs.mkdirSync(downloadsDir, { recursive: true })
const targets = [
  path.join(rootDir, "TailorHub-release.apk"),
  path.join(rootDir, "apps", "mobile", "TailorHub-release.apk"),
  path.join(downloadsDir, "TailorHub-latest.apk"),
]
for (const dest of targets) {
  fs.copyFileSync(builtApkPath, dest)
  console.log(`Copied APK -> ${path.relative(rootDir, dest)}`)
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
