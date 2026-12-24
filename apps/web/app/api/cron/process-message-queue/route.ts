import { NextResponse } from "next/server"
import { processOutboundMessageQueue } from "@/lib/message-queue"

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || ""
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
    const expected = process.env.CRON_SECRET || ""

    if (!expected || token !== expected) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const result = await processOutboundMessageQueue({ limit: 50 })
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("[cron/process-message-queue]", error)
    return NextResponse.json({ error: "Failed to process message queue" }, { status: 500 })
  }
}
