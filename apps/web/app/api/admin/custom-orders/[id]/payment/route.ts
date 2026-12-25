import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("custom_orders", "edit")
    if (response) return response

    const { id } = await params
    const body = (await request.json().catch(() => ({}))) as {
      amount?: number
      notes?: string
    }

    const order = await db.stitchingOrder.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        payment: true,
      },
    })
    if (!order) {
      return NextResponse.json({ error: "Custom order not found" }, { status: 404 })
    }
    if (order.status === "CANCELLED") {
      return NextResponse.json({ error: "Cannot record payment on a cancelled order." }, { status: 400 })
    }

    const alreadyPaid = order.payment?.status === "COMPLETED" ? Number(order.payment.amount || 0) : 0
    const remaining = Math.max(0, Math.round((order.price - alreadyPaid) * 100) / 100)
    const payAmount = body.amount !== undefined ? Number(body.amount) : remaining

    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      return NextResponse.json({ error: "Payment amount must be greater than zero." }, { status: 400 })
    }
    if (payAmount > remaining + 0.01) {
      return NextResponse.json({ error: `Payment exceeds remaining balance (Rs. ${remaining.toFixed(2)}).` }, { status: 400 })
    }

    const nextTotalPaid = Math.min(order.price, Math.round((alreadyPaid + payAmount) * 100) / 100)
    const isPaidInFull = nextTotalPaid + 0.01 >= order.price
    const shouldAutoComplete = order.orderType === "FABRIC_ONLY" && isPaidInFull && order.status === "PENDING"

    const result = await db.$transaction(async (tx) => {
      const payment = order.payment
        ? await tx.payment.update({
            where: { id: order.payment.id },
            data: {
              amount: nextTotalPaid,
              status: "COMPLETED",
              notes: body.notes?.trim() || order.payment.notes || "ADMIN_COLLECTED",
            },
          })
        : await tx.payment.create({
            data: {
              stitchingOrderId: order.id,
              customerId: order.customerId,
              amount: nextTotalPaid,
              status: "COMPLETED",
              notes: body.notes?.trim() || "ADMIN_COLLECTED",
            },
          })

      const updatedOrder = shouldAutoComplete
        ? await tx.stitchingOrder.update({
            where: { id: order.id },
            data: { status: "COMPLETED" },
          })
        : order

      return { payment, updatedOrder }
    })

    if (shouldAutoComplete) {
      const code = `ST-${order.id.slice(-6).toUpperCase()}`
      const siteUrl = new URL(request.url).origin
      await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_COMPLETED",
        title: `Fabric order ${code} completed`,
        message: `Full payment received for ${order.stitchingService} (${code}). Your fabric order is now COMPLETED.`,
        targetUserIds: [order.customerId],
        link: "/customer/orders",
        siteUrl,
      }).catch((err) => console.error("[admin/custom-orders/payment/notify]", err))
    }

    return NextResponse.json({
      payment: result.payment,
      order: result.updatedOrder,
      autoCompleted: shouldAutoComplete,
      paidAmount: nextTotalPaid,
      remainingBalance: Math.max(0, Math.round((order.price - nextTotalPaid) * 100) / 100),
    })
  } catch (error) {
    console.error("[admin/custom-orders/payment/post]", error)
    return NextResponse.json({ error: "Failed to record order payment" }, { status: 500 })
  }
}
