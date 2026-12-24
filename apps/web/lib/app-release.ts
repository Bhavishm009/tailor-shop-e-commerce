import fs from "fs"
import path from "path"
import { db } from "@/lib/db"
import { broadcastSystemNotification } from "@/lib/broadcast-notification"
import androidReleaseManifest from "../public/downloads/android-release.json"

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

let bootSyncPromise: Promise<void> | null = null

function readJsonReleaseFile(): Partial<AppReleaseInfo> | null {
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

export function readJsonReleaseFallback(): Partial<AppReleaseInfo> | null {
  // The JSON file is imported statically so the release manifest is always
  // available inside serverless functions (Vercel does not bundle public/ files
  // into the function). Keep reading it from disk too for self-hosted runs
  // where the file can be replaced without rebuilding the server.
  const bundled = androidReleaseManifest as Partial<AppReleaseInfo>
  const fromDisk = readJsonReleaseFile()
  if (fromDisk && Number(fromDisk.versionCode || 0) > Number(bundled.versionCode || 0)) {
    return fromDisk
  }
  return bundled
}

export async function dispatchAppUpdateNotifications(release: {
  versionName: string
  versionCode: number
  releaseNotes?: string | null
}) {
  const versionLink = `/api/app-release/download?v=${release.versionCode}`
  try {
    const alreadyDispatched = await db.notification.findFirst({
      where: {
        type: "APP_UPDATE",
        link: versionLink,
      },
      select: { id: true },
    })
    if (alreadyDispatched) {
      return { dispatched: false, notifiedCount: 0 }
    }

    const summary = await broadcastSystemNotification({
      title: `TailorHub Android v${release.versionName} Available`,
      message:
        release.releaseNotes?.trim() ||
        "A new TailorHub Android update is deployed. Open the app to auto-update.",
      type: "APP_UPDATE",
      link: versionLink,
    })

    return { dispatched: true, notifiedCount: summary.sent, ...summary }
  } catch (err) {
    console.error("[app-release/dispatch-notify]", err)
    return { dispatched: false, notifiedCount: 0 }
  }
}

export async function syncReleaseManifestAndNotify(): Promise<void> {
  if (bootSyncPromise) return bootSyncPromise

  bootSyncPromise = (async () => {
    try {
      const fileFallback = readJsonReleaseFallback()
      const fileCode = Number(fileFallback?.versionCode || 0)
      const fileName = String(fileFallback?.versionName || "").trim()

      let activeRelease = await db.appRelease.findFirst({
        where: { platform: "android", isActive: true },
        orderBy: [{ versionCode: "desc" }, { createdAt: "desc" }],
      })

      if (fileCode > 0 && fileName && (!activeRelease || fileCode > activeRelease.versionCode)) {
        const existingCode = await db.appRelease.findFirst({
          where: { platform: "android", versionCode: fileCode },
        })
        if (existingCode) {
          activeRelease = await db.appRelease.update({
            where: { id: existingCode.id },
            data: {
              versionName: fileName,
              apkUrl: String(fileFallback?.apkUrl || "/api/app-release/download"),
              releaseNotes: String(fileFallback?.releaseNotes || ""),
              isMandatory: Boolean(fileFallback?.isMandatory),
              isActive: true,
            },
          })
        } else {
          activeRelease = await db.appRelease.create({
            data: {
              platform: "android",
              versionName: fileName,
              versionCode: fileCode,
              apkUrl: String(fileFallback?.apkUrl || "/api/app-release/download"),
              releaseNotes: String(fileFallback?.releaseNotes || ""),
              isMandatory: Boolean(fileFallback?.isMandatory),
              isActive: true,
            },
          })
        }
      }

      if (activeRelease) {
        await dispatchAppUpdateNotifications(activeRelease)
      }
    } catch (err) {
      console.error("[app-release/sync]", err)
    }
  })()

  return bootSyncPromise
}

export async function getLatestAppRelease(platform = "android"): Promise<AppReleaseInfo> {
  const fileFallback = readJsonReleaseFallback()
  const fileCode = Number(fileFallback?.versionCode || 0)

  try {
    const row = await db.appRelease.findFirst({
      where: { platform, isActive: true },
      orderBy: [{ versionCode: "desc" }, { createdAt: "desc" }],
    })
    if (platform === "android" && fileCode > 0 && (!row || row.versionCode < fileCode)) {
      await syncReleaseManifestAndNotify()
      const refreshed = await db.appRelease.findFirst({
        where: { platform, isActive: true },
        orderBy: [{ versionCode: "desc" }, { createdAt: "desc" }],
      })
      if (refreshed) {
        return {
          platform: refreshed.platform,
          versionName: refreshed.versionName,
          versionCode: refreshed.versionCode,
          apkUrl: refreshed.apkUrl,
          releaseNotes: refreshed.releaseNotes,
          isMandatory: refreshed.isMandatory,
          updatedAt: refreshed.updatedAt.toISOString(),
        }
      }
    } else if (row && (!fileFallback || platform !== "android" || row.versionCode >= fileCode)) {
      if (platform === "android") {
        void syncReleaseManifestAndNotify()
      }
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
