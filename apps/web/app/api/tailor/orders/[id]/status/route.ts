import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"

type CraftActionStatus = "STITCHING" | "COMPLETED" | "CUTTING_COMPLETED"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

    const { id } = await params
    const body = (await request.json()) as {
      status?: CraftActionStatus
      completedImage?: string
    }

    if (!body.status || !["STITCHING", "COMPLETED", "CUTTING_COMPLETED"].includes(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 })
    }

    // 1. Cutter marks cutting completed (independent of Tailor's stitching workflow)
    if (body.status === "CUTTING_COMPLETED") {
      const order = await db.stitchingOrder.findFirst({
        where: { id, cutterId: session.user.id },
        include: { assignment: { select: { tailorId: true } } },
      })
      if (!order) {
        return NextResponse.json({ error: "Cutter job not found for this user." }, { status: 403 })
      }
      const updated = await db.stitchingOrder.update({
        where: { id: order.id },
        data: {
          cutAt: order.cutAt || new Date(),
          receivedBackAt: order.receivedBackAt || new Date(),
        },
      })
      const orderCode = `ST-${id.slice(-6).toUpperCase()}`
      const siteUrl = new URL(request.url).origin
      const notifyTargets = [order.customerId, session.user.id]
      if (order.assignment?.tailorId) notifyTargets.push(order.assignment.tailorId)
      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_STATUS_UPDATED",
        title: `Cutting completed for ${orderCode}`,
        message: `${order.stitchingService} (${orderCode}) cutting finished by ${order.cutterName || "Cutter"}. Ready for tailoring.`,
        targetUserIds: notifyTargets,
        includeStaff: true,
        link: `/admin/custom-orders/${id}`,
        siteUrl,
      })
      return NextResponse.json({
        id: updated.id,
        receivedBackAt: updated.receivedBackAt,
        status: updated.status,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    // 2. Tailor updates stitching lifecycle
    const assignment = await db.assignment.findFirst({
      where: {
        stitchingOrderId: id,
        tailorId: session.user.id,
      },
      include: {
        stitchingOrder: true,
      },
    })

    if (!assignment) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const currentStatus = assignment.stitchingOrder.status
    if (body.status === "STITCHING" && currentStatus !== "ASSIGNED") {
      return NextResponse.json({ error: "Order must be ASSIGNED before STITCHING" }, { status: 400 })
    }
    if (body.status === "COMPLETED" && currentStatus !== "STITCHING") {
      return NextResponse.json({ error: "Order must be STITCHING before COMPLETED" }, { status: 400 })
    }

    const updated = await db.$transaction(async (tx) => {
      const order = await tx.stitchingOrder.update({
        where: { id },
        data: {
          status: body.status as "STITCHING" | "COMPLETED",
          completedImage:
            body.status === "COMPLETED"
              ? body.completedImage || assignment.stitchingOrder.completedImage
              : assignment.stitchingOrder.completedImage,
        },
      })

      await tx.assignment.update({
        where: { id: assignment.id },
        data: {
          completedAt: body.status === "COMPLETED" ? new Date() : assignment.completedAt,
          payoutStatus: body.status === "COMPLETED" ? "APPROVED" : assignment.payoutStatus,
        },
      })

      return order
    })

    const orderCode = `ST-${id.slice(-6).toUpperCase()}`
    const siteUrl = new URL(request.url).origin
    const notifyResult = await notifyOrderLifecycle({
      type: "CUSTOM_ORDER_STATUS_UPDATED",
      title: `Order ${orderCode} marked ${body.status}`,
      message: `${assignment.stitchingOrder.stitchingService} (${orderCode}) stage updated to ${body.status}.`,
      targetUserIds: [assignment.stitchingOrder.customerId, session.user.id],
      includeStaff: true,
      link: `/customer/orders/custom/${id}`,
      siteUrl,
    })

    return NextResponse.json({
      id: updated.id,
      status: updated.status,
      completedImage: updated.completedImage,
      whatsappLinks: notifyResult.whatsappLinks,
    })
  } catch (error) {
    console.error("[tailor/orders/status]", error)
    return NextResponse.json({ error: "Failed to update order status" }, { status: 500 })
  }
}
