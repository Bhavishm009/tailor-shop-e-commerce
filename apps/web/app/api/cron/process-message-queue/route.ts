import { NextResponse } from "next/server"
import { processOutboundMessageQueue } from "@/lib/message-queue"

async function handleMessageQueueCron(request: Request) {
  try {
    const expected = process.env.CRON_SECRET || ""
    const authHeader = request.headers.get("authorization") || ""
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : ""
    const isVercelCron = request.headers.get("x-vercel-cron") === "1"

    if (expected && token !== expected && !isVercelCron) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const result = await processOutboundMessageQueue({ limit: 50 })
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error("[cron/process-message-queue]", error)
    return NextResponse.json({ error: "Failed to process message queue" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return handleMessageQueueCron(request)
}

export async function POST(request: Request) {
  return handleMessageQueueCron(request)
}
