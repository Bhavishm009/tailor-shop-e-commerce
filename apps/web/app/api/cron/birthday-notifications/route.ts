import { NextResponse } from "next/server"
import { runBirthdayNotificationsIfDue } from "@/lib/birthday-notifications"

async function handleBirthdayCron(request: Request) {
  try {
    const expected = process.env.CRON_SECRET || ""
    const authHeader = request.headers.get("authorization") || ""
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
    const isVercelCron = request.headers.get("x-vercel-cron") === "1"

    if (expected && token !== expected && !isVercelCron) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const result = await runBirthdayNotificationsIfDue()
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("[cron/birthday-notifications]", error)
    return NextResponse.json({ error: "Failed to run birthday notifications" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return handleBirthdayCron(request)
}

export async function POST(request: Request) {
  return handleBirthdayCron(request)
}
