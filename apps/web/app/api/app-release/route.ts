import { type NextRequest, NextResponse } from "next/server"
import { getLatestAppRelease } from "@/lib/app-release"

export async function GET(request: NextRequest) {
  try {
    const platform = request.nextUrl.searchParams.get("platform")?.trim().toLowerCase() || "android"
    const release = await getLatestAppRelease(platform)
    return NextResponse.json(release, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    })
  } catch (error) {
    console.error("[app-release/get]", error)
    return NextResponse.json({ error: "Failed to check app release" }, { status: 500 })
  }
}
