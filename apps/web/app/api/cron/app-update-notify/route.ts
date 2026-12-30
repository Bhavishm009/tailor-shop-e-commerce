import { NextResponse } from "next/server"
import { getLatestAppRelease, syncReleaseManifestAndNotify } from "@/lib/app-release"

async function handleSync(request: Request) {
  try {
    const expected = process.env.CRON_SECRET || ""
    if (expected) {
      const authHeader = request.headers.get("authorization") || ""
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
      const isVercelCron = request.headers.get("x-vercel-cron") === "1"
      if (token !== expected && !isVercelCron) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
    }

    await syncReleaseManifestAndNotify()
    const latest = await getLatestAppRelease("android")
    return NextResponse.json({ success: true, release: latest })
  } catch (error) {
    console.error("[cron/app-update-notify]", error)
    return NextResponse.json({ error: "Failed to sync app update notifications" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return handleSync(request)
}

export async function POST(request: Request) {
  return handleSync(request)
}
