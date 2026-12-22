import { NextResponse } from "next/server"
import { getLatestAppRelease, syncReleaseManifestAndNotify } from "@/lib/app-release"

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || ""
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
    const expected = process.env.CRON_SECRET || ""

    if (!expected || token !== expected) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    await syncReleaseManifestAndNotify()
    const latest = await getLatestAppRelease("android")
    return NextResponse.json({ success: true, release: latest })
  } catch (error) {
    console.error("[cron/app-update-notify/post]", error)
    return NextResponse.json({ error: "Failed to sync app update notifications" }, { status: 500 })
  }
}
