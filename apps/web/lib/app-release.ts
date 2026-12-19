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

export function resolveLatestApkFilePath(): string | null {
  const candidates = [
    path.join(process.cwd(), "public", "downloads", "TailorHub-latest.apk"),
    path.join(process.cwd(), "apps", "web", "public", "downloads", "TailorHub-latest.apk"),
    path.join(process.cwd(), "TailorHub-release.apk"),
    path.join(process.cwd(), "..", "..", "TailorHub-release.apk"),
  ]
  for (const file of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ file)) return file
  }
  return null
}
