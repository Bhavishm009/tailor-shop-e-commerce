import fs from "fs"
import path from "path"
import { NextResponse } from "next/server"
import {
  detectDeploymentTarget,
  getApkFilenameForTarget,
  getLatestAppRelease,
  readJsonReleaseFallback,
  type DeploymentTarget,
} from "@/lib/app-release"

function resolveLocalApkPathRuntime(target: DeploymentTarget): string | null {
  if (process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL)) {
    return null
  }
  const filename = getApkFilenameForTarget(target)
  const rootDir = process.cwd()
  const segmentsList: string[][] =
    target === "vercel"
      ? [
          ["public", "downloads", filename],
          ["apps", "web", "public", "downloads", filename],
        ]
      : [
          ["public", "downloads", filename],
          ["apps", "web", "public", "downloads", filename],
          ["TailorHub-release.apk"],
          ["..", "..", "TailorHub-release.apk"],
        ]

  for (const parts of segmentsList) {
    const candidate = path.resolve(/*turbopackIgnore: true*/ rootDir, ...parts)
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate
    }
  }
  return null
}

export async function GET(request: Request) {
  try {
    const parsedUrl = new URL(request.url)
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
    const host = forwardedHost || request.headers.get("host") || parsedUrl.host
    const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || parsedUrl.protocol.replace(":", "")
    const origin = `${proto}://${host}`

    const target = detectDeploymentTarget(request.url, host)
    const apkFilename = getApkFilenameForTarget(target)

    const release = await getLatestAppRelease("android")
    const bundledMeta = readJsonReleaseFallback()
    const bundledVersionCode = Number(bundledMeta?.versionCode || 0)
    const apkFile = resolveLocalApkPathRuntime(target)

    // Prefer an external HTTPS APK URL if no bundled APK exists OR DB points to a newer versionCode
    if (
      release.apkUrl &&
      /^https?:\/\//i.test(release.apkUrl) &&
      (!apkFile || release.versionCode > bundledVersionCode)
    ) {
      return NextResponse.redirect(release.apkUrl, 302)
    }

    if (apkFile) {
      const buffer = fs.readFileSync(/*turbopackIgnore: true*/ apkFile)
      const safeVer = release.versionName.replace(/[^a-zA-Z0-9._-]/g, "") || "latest"
      const downloadName = target === "vercel" ? `TailorHub-vercel-v${safeVer}.apk` : `TailorHub-v${safeVer}.apk`
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.android.package-archive",
          "Content-Disposition": `attachment; filename="${downloadName}"`,
          "Content-Length": String(buffer.byteLength),
          "Cache-Control": "no-store",
        },
      })
    }

    if (release.apkUrl && /^https?:\/\//i.test(release.apkUrl)) {
      return NextResponse.redirect(release.apkUrl, 302)
    }

    const targetEnvApkUrl =
      target === "vercel"
        ? process.env.APK_DOWNLOAD_URL_VERCEL?.trim()
        : process.env.APK_DOWNLOAD_URL_FORKRAIL?.trim()
    const envApkUrl = targetEnvApkUrl || process.env.APK_DOWNLOAD_URL?.trim()
    if (envApkUrl && /^https?:\/\//i.test(envApkUrl)) {
      return NextResponse.redirect(envApkUrl, 302)
    }

    // On Vercel serverless, public/ static assets are served by Edge CDN rather than bundled into the function.
    if (process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL)) {
      const cdnUrl = `${origin}/downloads/${apkFilename}?v=${release.versionCode}`
      return NextResponse.redirect(cdnUrl, {
        status: 302,
        headers: { "Cache-Control": "no-store, max-age=0" },
      })
    }

    return NextResponse.json(
      {
        error: "Android APK file not uploaded yet on this host.",
        expectedPath: `${origin}/downloads/${apkFilename}`,
      },
      { status: 404 },
    )
  } catch (error) {
    console.error("[app-release/download]", error)
    return NextResponse.json({ error: "Failed to serve APK download" }, { status: 500 })
  }
}
