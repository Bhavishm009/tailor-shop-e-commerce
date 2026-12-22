import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/api-auth"
import { broadcastSystemNotification } from "@/lib/broadcast-notification"

export async function POST(request: Request) {
  try {
    const { session, response } = await requirePermission("settings", "add")
    if (response || !session) return response

    const body = (await request.json()) as {
      title?: string
      message?: string
      link?: string
      type?: string
    }

    const title = body.title?.trim() || ""
    const message = body.message?.trim() || ""
    const link = body.link?.trim() || "/"
    const type = body.type?.trim() || "ADMIN_BROADCAST"

    if (!title || !message) {
      return NextResponse.json({ error: "Title and message are required." }, { status: 400 })
    }

    const summary = await broadcastSystemNotification({
      title,
      message,
      type,
      link,
    })

    return NextResponse.json({
      success: true,
      ...summary,
    })
  } catch (error) {
    console.error("[admin/notifications/broadcast/post]", error)
    return NextResponse.json({ error: "Failed to send broadcast notification." }, { status: 500 })
  }
}
