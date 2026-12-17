import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"

function normalizeCode(rawCode: string) {
  const cleaned = rawCode.trim()
  const urlMatch = /[?&]code=([^&]+)/i.exec(cleaned)
  const target = (urlMatch ? decodeURIComponent(urlMatch[1]) : cleaned).toUpperCase()
  const match = /^ST-([A-Z0-9]{4,})$/.exec(target)
  return match ? match[1].toLowerCase() : ""
}

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { response } = await requirePermission("custom_orders", "edit")
    if (response) return response

    const { code } = await params
    const suffix = normalizeCode(code)
    if (!suffix) {
      return NextResponse.json({ error: "Invalid order code format" }, { status: 400 })
    }

    const order = await db.stitchingOrder.findFirst({
      where: {
        id: {
          endsWith: suffix,
          mode: "insensitive",
        },
      },
      include: {
        customer: { select: { id: true, name: true } },
        assignment: { select: { id: true, tailorId: true, tailor: { select: { name: true } } } },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    const nextStatus = order.status === "COMPLETED" ? "DELIVERED" : "COMPLETED"

    const updated = await db.$transaction(async (tx) => {
      const updatedOrder = await tx.stitchingOrder.update({
        where: { id: order.id },
        data: { status: nextStatus },
      })

      if (order.assignment) {
        await tx.assignment.update({
          where: { id: order.assignment.id },
          data: {
            completedAt: new Date(),
            payoutStatus: "APPROVED",
          },
        })
      }

      return updatedOrder
    })

    const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
    const siteUrl = new URL(request.url).origin
    const notifyResult = await notifyOrderLifecycle({
      type: "CUSTOM_ORDER_RECEIVED_BACK",
      title: nextStatus === "COMPLETED" ? `Order ${orderCode} received from tailor` : `Order ${orderCode} delivered`,
      message:
        nextStatus === "COMPLETED"
          ? `${order.stitchingService} (${orderCode}) was scanned & received back at the shop and is ready.`
          : `${order.stitchingService} (${orderCode}) has been marked DELIVERED.`,
      targetUserIds: [order.customerId, ...(order.assignment?.tailorId ? [order.assignment.tailorId] : [])],
      includeStaff: true,
      link: `/customer/orders/custom/${order.id}`,
      siteUrl,
    })

    return NextResponse.json({
      id: updated.id,
      orderCode,
      stitchingService: updated.stitchingService,
      status: updated.status,
      customerName: order.customer.name,
      tailorName: order.assignment?.tailor?.name || null,
      whatsappLinks: notifyResult.whatsappLinks,
    })
  } catch (error) {
    console.error("[admin/custom-orders/scan/post]", error)
    return NextResponse.json({ error: "Failed to scan & receive order" }, { status: 500 })
  }
}
