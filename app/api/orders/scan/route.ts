import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"

function normalizeCode(rawCode: string) {
  const cleaned = rawCode.trim()
  const urlMatch = /[?&]code=([^&]+)/i.exec(cleaned)
  const target = (urlMatch ? decodeURIComponent(urlMatch[1]) : cleaned).toUpperCase()
  const match = /^ST-([A-Z0-9]{4,})$/.exec(target)
  return match ? match[1].toLowerCase() : ""
}

function buildOrderSummary(order: any) {
  return {
    id: order.id,
    orderCode: `ST-${order.id.slice(-6).toUpperCase()}`,
    stitchingService: order.stitchingService,
    clothType: order.clothType,
    status: order.status,
    cutterId: order.cutterId,
    cutterName: order.cutterName,
    cutAt: order.cutAt,
    receivedBackAt: order.receivedBackAt,
    deliveryMethod: order.deliveryMethod,
    deliveredAt: order.deliveredAt,
    customer: order.customer,
    tailor: order.assignment?.tailor || null,
    measurement: order.measurement,
    notes: order.notes,
  }
}

export async function POST(request: Request) {
  try {
    const { session, response } = await requireRole(["ADMIN", "MANAGER", "TAILOR", "CUTTER"])
    if (response || !session) return response

    const body = (await request.json().catch(() => ({}))) as {
      code?: string
      deliveryAction?: "PICKUP" | "HOME_DELIVERY"
    }

    const suffix = normalizeCode(body.code || "")
    if (!suffix) {
      return NextResponse.json({ error: "Invalid QR code format (expected ST-XXXXXX)." }, { status: 400 })
    }

    const order = await db.stitchingOrder.findFirst({
      where: {
        id: {
          endsWith: suffix,
          mode: "insensitive",
        },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        measurement: true,
        assignment: {
          include: {
            tailor: { select: { id: true, name: true, role: true } },
          },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found for this QR code." }, { status: 404 })
    }

    if (order.status === "CANCELLED") {
      return NextResponse.json({ error: "This order is cancelled." }, { status: 409 })
    }

    const role = session.user.role
    const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
    const siteUrl = new URL(request.url).origin

    // 1. CUTTER STAGE
    if (role === "CUTTER") {
      if (order.cutAt) {
        if (order.cutterId === session.user.id) {
          return NextResponse.json({
            order: buildOrderSummary(order),
            actionTaken: "ALREADY_CUTTER",
            message: "You already scanned this order. Waiting for Tailor to scan.",
          })
        }
        return NextResponse.json(
          {
            error: `Already scanned by Cutter (${order.cutterName || "another cutter"}). Waiting for Tailor.`,
            order: buildOrderSummary(order),
          },
          { status: 409 },
        )
      }

      const updated = await db.stitchingOrder.update({
        where: { id: order.id },
        data: {
          cutterId: session.user.id,
          cutterName: session.user.name || "Cutter",
          cutAt: new Date(),
          status: "ASSIGNED",
        },
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          measurement: true,
          assignment: { include: { tailor: { select: { id: true, name: true, role: true } } } },
        },
      })

      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_CUTTER_ASSIGNED",
        title: `Order ${orderCode} scanned by Cutter`,
        message: `${order.stitchingService} (${orderCode}) is now with Cutter ${session.user.name || ""} for cutting.`,
        targetUserIds: [session.user.id, order.customerId],
        includeStaff: true,
        link: "/tailor/orders",
        siteUrl,
      })

      return NextResponse.json({
        order: buildOrderSummary(updated),
        actionTaken: "CUTTER_ASSIGNED",
        message: `Order ${orderCode} assigned to Cutter (${session.user.name || "you"}).`,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    // 2. TAILOR STAGE (strictly requires Cutter scan first)
    if (role === "TAILOR") {
      if (!order.cutAt) {
        return NextResponse.json(
          {
            error: "Waiting for Cutter! Cutter must scan this QR slip before a Tailor can take this order.",
            stageBlocked: "WAITING_FOR_CUTTER",
            order: buildOrderSummary(order),
          },
          { status: 409 },
        )
      }

      if (order.assignment) {
        if (order.assignment.tailorId === session.user.id) {
          return NextResponse.json({
            order: buildOrderSummary(order),
            actionTaken: "ALREADY_TAILOR",
            message: "Order is already assigned to you.",
          })
        }
        return NextResponse.json(
          {
            error: `Order is already assigned to Tailor ${order.assignment.tailor?.name || "another tailor"}.`,
            order: buildOrderSummary(order),
          },
          { status: 409 },
        )
      }

      const [tailorUser, service] = await Promise.all([
        db.user.findUnique({
          where: { id: session.user.id },
          include: { tailorProfile: true },
        }),
        db.stitchingService.findFirst({
          where: {
            OR: [{ key: order.serviceKey || "" }, { name: order.stitchingService }],
          },
        }),
      ])

      const payoutRate = service?.tailorRate || 0

      await db.$transaction(async (tx) => {
        await tx.stitchingOrder.update({
          where: { id: order.id },
          data: { status: "STITCHING" },
        })
        await tx.assignment.create({
          data: {
            stitchingOrderId: order.id,
            tailorId: session.user.id,
            tailorProfileId: tailorUser?.tailorProfile?.id,
            payoutRate,
            payoutAmount: payoutRate,
            payoutStatus: "PENDING",
          },
        })
      })

      const updated = await db.stitchingOrder.findUnique({
        where: { id: order.id },
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          measurement: true,
          assignment: { include: { tailor: { select: { id: true, name: true, role: true } } } },
        },
      })

      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_TAILOR_ASSIGNED",
        title: `Order ${orderCode} started stitching`,
        message: `${order.stitchingService} (${orderCode}) scanned by Tailor ${session.user.name || ""} and moved to STITCHING.`,
        targetUserIds: [session.user.id, order.customerId],
        includeStaff: true,
        link: "/tailor/orders",
        siteUrl,
      })

      return NextResponse.json({
        order: buildOrderSummary(updated),
        actionTaken: "TAILOR_ASSIGNED",
        message: `Order ${orderCode} assigned to you & moved to STITCHING.`,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    // 3 & 4. ADMIN / MANAGER STAGE (Receive back from Tailor, then Pickup or Home Delivery)
    if (body.deliveryAction === "PICKUP" || body.deliveryAction === "HOME_DELIVERY") {
      if (!order.cutAt || !order.assignment) {
        return NextResponse.json(
          { error: "Order must complete Cutter and Tailor steps before delivery." },
          { status: 409 },
        )
      }

      const updated = await db.stitchingOrder.update({
        where: { id: order.id },
        data: {
          receivedBackAt: order.receivedBackAt || new Date(),
          deliveryMethod: body.deliveryAction,
          status: "DELIVERED",
          deliveredAt: new Date(),
        },
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          measurement: true,
          assignment: { include: { tailor: { select: { id: true, name: true, role: true } } } },
        },
      })

      const deliveryLabel = body.deliveryAction === "HOME_DELIVERY" ? "Home Delivery" : "Direct Pickup"
      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_DELIVERED",
        title: `Order ${orderCode} — ${deliveryLabel}`,
        message: `${order.stitchingService} (${orderCode}) marked DELIVERED via ${deliveryLabel}.`,
        targetUserIds: [order.customerId, order.assignment.tailorId],
        includeStaff: true,
        link: `/customer/orders/custom/${order.id}`,
        siteUrl,
      })

      return NextResponse.json({
        order: buildOrderSummary(updated),
        actionTaken: "DELIVERED",
        message: `Order ${orderCode} marked DELIVERED (${deliveryLabel}).`,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    if (!order.cutAt) {
      return NextResponse.json(
        {
          error: "Waiting for Cutter! Cutter must scan this QR slip first.",
          stageBlocked: "WAITING_FOR_CUTTER",
          order: buildOrderSummary(order),
        },
        { status: 409 },
      )
    }

    if (!order.assignment) {
      return NextResponse.json(
        {
          error: `Cutter (${order.cutterName || "Cutter"}) finished. Waiting for Tailor to scan & stitch.`,
          stageBlocked: "WAITING_FOR_TAILOR",
          order: buildOrderSummary(order),
        },
        { status: 409 },
      )
    }

    if (!order.receivedBackAt) {
      const updated = await db.$transaction(async (tx) => {
        const ord = await tx.stitchingOrder.update({
          where: { id: order.id },
          data: {
            receivedBackAt: new Date(),
            status: "COMPLETED",
          },
          include: {
            customer: { select: { id: true, name: true, phone: true } },
            measurement: true,
            assignment: { include: { tailor: { select: { id: true, name: true, role: true } } } },
          },
        })

        await tx.assignment.update({
          where: { id: order.assignment!.id },
          data: {
            completedAt: new Date(),
            payoutStatus: "APPROVED",
          },
        })

        return ord
      })

      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_RECEIVED_BACK",
        title: `Order ${orderCode} received from Tailor`,
        message: `${order.stitchingService} (${orderCode}) received back at shop and ready for Direct Pickup or Home Delivery.`,
        targetUserIds: [order.customerId, order.assignment.tailorId],
        includeStaff: true,
        link: `/customer/orders/custom/${order.id}`,
        siteUrl,
      })

      return NextResponse.json({
        order: buildOrderSummary(updated),
        actionTaken: "ADMIN_RECEIVED_BACK",
        needsDeliveryChoice: true,
        message: `Order ${orderCode} marked Received Back! Select Direct Pickup or Home Delivery.`,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    return NextResponse.json({
      order: buildOrderSummary(order),
      actionTaken: order.status === "DELIVERED" ? "ALREADY_DELIVERED" : "READY_FOR_DELIVERY",
      needsDeliveryChoice: order.status !== "DELIVERED",
      message:
        order.status === "DELIVERED"
          ? `Order ${orderCode} was already delivered (${order.deliveryMethod === "HOME_DELIVERY" ? "Home Delivery" : "Direct Pickup"}).`
          : `Order ${orderCode} is received back. Choose Direct Pickup or Home Delivery.`,
    })
  } catch (error) {
    console.error("[orders/scan/post]", error)
    return NextResponse.json({ error: "Failed to process QR scan" }, { status: 500 })
  }
}
