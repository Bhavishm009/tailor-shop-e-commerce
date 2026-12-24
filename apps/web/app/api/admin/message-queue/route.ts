import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import {
  isAutoWhatsAppConfigured,
  markOutboundMessageSentAndDelete,
  processOutboundMessageQueue,
} from "@/lib/message-queue"

export async function GET() {
  const { response } = await requireRole(["ADMIN", "MANAGER"])
  if (response) return response

  // Opportunistically drain any due automatic Email/WhatsApp items
  await processOutboundMessageQueue({ limit: 10 }).catch(() => undefined)

  const items = await db.outboundMessage.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  })

  return NextResponse.json({
    autoWhatsAppConfigured: isAutoWhatsAppConfigured(),
    items,
  })
}

export async function POST(request: Request) {
  const { response } = await requireRole(["ADMIN", "MANAGER"])
  if (response) return response

  const body = (await request.json().catch(() => ({}))) as {
    action?: "RETRY_ALL" | "RETRY_ONE" | "MARK_SENT_DELETE"
    id?: string
  }

  if (body.action === "MARK_SENT_DELETE" && body.id) {
    await markOutboundMessageSentAndDelete(body.id)
    return NextResponse.json({ ok: true, deletedId: body.id })
  }

  if (body.action === "RETRY_ONE" && body.id) {
    await db.outboundMessage
      .update({
        where: { id: body.id },
        data: { status: "PENDING", nextRetryAt: new Date() },
      })
      .catch(() => undefined)
    const res = await processOutboundMessageQueue({ ids: [body.id] })
    return NextResponse.json({ ok: true, ...res })
  }

  const res = await processOutboundMessageQueue({ limit: 30 })
  return NextResponse.json({ ok: true, ...res })
}
