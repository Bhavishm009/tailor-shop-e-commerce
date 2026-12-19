import fs from "fs"
import { NextResponse } from "next/server"
import { getLatestAppRelease, readJsonReleaseFallback, resolveLatestApkFilePath } from "@/lib/app-release"

export async function GET(request: Request) {
  try {
    const release = await getLatestAppRelease("android")
    const bundledMeta = readJsonReleaseFallback()
    const bundledVersionCode = Number(bundledMeta?.versionCode || 0)
    const apkFile = resolveLatestApkFilePath()

    // Prefer an external HTTPS APK URL if no bundled APK exists OR DB points to a newer versionCode
    if (
      release.apkUrl &&
      /^https?:\/\//i.test(release.apkUrl) &&
      (!apkFile || release.versionCode > bundledVersionCode)
    ) {
      return NextResponse.redirect(release.apkUrl, 302)
    }

    if (apkFile) {
      const buffer = fs.readFileSync(apkFile)
      const safeVer = release.versionName.replace(/[^a-zA-Z0-9._-]/g, "") || "latest"
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.android.package-archive",
          "Content-Disposition": `attachment; filename="TailorHub-v${safeVer}.apk"`,
          "Content-Length": String(buffer.byteLength),
          "Cache-Control": "no-store",
        },
      })
    }

    if (release.apkUrl && /^https?:\/\//i.test(release.apkUrl)) {
      return NextResponse.redirect(release.apkUrl, 302)
    }

    const envApkUrl = process.env.APK_DOWNLOAD_URL?.trim()
    if (envApkUrl && /^https?:\/\//i.test(envApkUrl)) {
      return NextResponse.redirect(envApkUrl, 302)
    }

    const origin = new URL(request.url).origin
    return NextResponse.json(
      {
        error: "Android APK file not uploaded yet on this host.",
        expectedPath: `${origin}/downloads/TailorHub-latest.apk`,
      },
      { status: 404 },
    )
  } catch (error) {
    console.error("[app-release/download]", error)
    return NextResponse.json({ error: "Failed to serve APK download" }, { status: 500 })
  }
}
