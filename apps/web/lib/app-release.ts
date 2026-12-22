import fs from "fs"
import path from "path"
import { db } from "@/lib/db"

export type AppReleaseInfo = {
  platform: string
  versionName: string
  versionCode: number
  apkUrl: string
  releaseNotes: string
  isMandatory: boolean
  updatedAt: string
}

const DEFAULT_ANDROID_RELEASE: AppReleaseInfo = {
  platform: "android",
  versionName: "1.1.0",
  versionCode: 2,
  apkUrl: "/api/app-release/download",
  releaseNotes: "E-Commerce customer storefront, Featured Carousel, Custom Tailoring Wizard, Notifications & Auto-Update.",
  isMandatory: false,
  updatedAt: new Date().toISOString(),
}

export function readJsonReleaseFallback(): Partial<AppReleaseInfo> | null {
  try {
    const candidates = [
      path.join(process.cwd(), "public", "downloads", "android-release.json"),
      path.join(process.cwd(), "apps", "web", "public", "downloads", "android-release.json"),
    ]
    for (const file of candidates) {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as Partial<AppReleaseInfo>
      }
    }
  } catch {
    // ignore invalid release json
  }
  return null
}

export async function getLatestAppRelease(platform = "android"): Promise<AppReleaseInfo> {
  const fileFallback = readJsonReleaseFallback()
  try {
    const row = await db.appRelease.findFirst({
      where: { platform, isActive: true },
      orderBy: [{ versionCode: "desc" }, { createdAt: "desc" }],
    })
    if (row) {
      return {
        platform: row.platform,
        versionName: row.versionName,
        versionCode: row.versionCode,
        apkUrl: row.apkUrl,
        releaseNotes: row.releaseNotes,
        isMandatory: row.isMandatory,
        updatedAt: row.updatedAt.toISOString(),
      }
    }
  } catch {
    // fallback cleanly if table isn't migrated yet
  }

  return {
    ...DEFAULT_ANDROID_RELEASE,
    ...fileFallback,
    platform,
    versionCode: Number(fileFallback?.versionCode || DEFAULT_ANDROID_RELEASE.versionCode),
    versionName: String(fileFallback?.versionName || DEFAULT_ANDROID_RELEASE.versionName),
    apkUrl: String(fileFallback?.apkUrl || DEFAULT_ANDROID_RELEASE.apkUrl),
    releaseNotes: String(fileFallback?.releaseNotes || DEFAULT_ANDROID_RELEASE.releaseNotes),
    isMandatory: Boolean(fileFallback?.isMandatory ?? DEFAULT_ANDROID_RELEASE.isMandatory),
    updatedAt: String(fileFallback?.updatedAt || DEFAULT_ANDROID_RELEASE.updatedAt),
  }
}

export type DeploymentTarget = "vercel" | "forkrail"

export function detectDeploymentTarget(requestUrl?: string, hostHeader?: string | null): DeploymentTarget {
  let host = (hostHeader || "").trim().toLowerCase()
  if (!host && requestUrl) {
    try {
      host = new URL(requestUrl).host.toLowerCase()
    } catch {
      host = ""
    }
  }
  if (host.includes("vercel.app") || host.includes("tailor-shop-seven")) {
    return "vercel"
  }
  if (host.includes("forkrail.app")) {
    return "forkrail"
  }
  if (process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL)) {
    return "vercel"
  }
  return "forkrail"
}

export function getApkFilenameForTarget(target: DeploymentTarget): string {
  return target === "vercel" ? "TailorHub-vercel-latest.apk" : "TailorHub-latest.apk"
}

export function resolveLatestApkFilePath(target: DeploymentTarget = "forkrail"): string | null {
  const filename = getApkFilenameForTarget(target)
  const candidates =
    target === "vercel"
      ? [
          path.join(process.cwd(), "public", "downloads", filename),
          path.join(process.cwd(), "apps", "web", "public", "downloads", filename),
        ]
      : [
          path.join(process.cwd(), "public", "downloads", filename),
          path.join(process.cwd(), "apps", "web", "public", "downloads", filename),
          path.join(process.cwd(), "TailorHub-release.apk"),
          path.join(process.cwd(), "..", "..", "TailorHub-release.apk"),
        ]
  for (const file of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ file)) return file
  }
  return null
}
