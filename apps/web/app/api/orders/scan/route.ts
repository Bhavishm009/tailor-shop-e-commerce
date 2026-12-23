import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireAuth } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

function normalizeCode(rawCode: string) {
  const cleaned = rawCode.trim()
  const urlMatch = /[?&]code=([^&]+)/i.exec(cleaned)
  const target = (urlMatch ? decodeURIComponent(urlMatch[1]) : cleaned).toUpperCase()
  const match = /^ST-([A-Z0-9]{4,})$/.exec(target)
  if (match) return match[1].toLowerCase()
  const plainHex = /^([A-F0-9]{6,})$/.exec(target)
  return plainHex ? plainHex[1].toLowerCase() : ""
}

const ORDER_SCAN_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true } },
  measurement: true,
  assignment: {
    include: {
      tailor: { select: { id: true, name: true, role: true, roles: true } },
    },
  },
} as const

function buildOrderSummary(
  order: {
    id: string
    stitchingService: string
    clothType: string
    clothSource: string
    clothName: string | null
    fabricImage: string | null
    completedImage: string | null
    status: string
    price: number
    cutterId: string | null
    cutterName: string | null
    cutAt: Date | null
    receivedBackAt: Date | null
    deliveryMethod: string
    deliveredAt: Date | null
    customer: { id: string; name: string; phone: string | null }
    assignment: {
      tailorId: string
      payoutAmount: number
      payoutStatus: string
      tailor: { id: string; name: string; role: string }
    } | null
    measurement: unknown
    notes: string | null
  },
  opts?: { hidePrice?: boolean; hideCustomerPhone?: boolean },
) {
  return {
    id: order.id,
    orderCode: `ST-${order.id.slice(-6).toUpperCase()}`,
    stitchingService: order.stitchingService,
    clothType: order.clothType,
    clothSource: order.clothSource,
    clothName: order.clothName,
    fabricImage: order.fabricImage,
    completedImage: order.completedImage,
    status: order.status,
    ...(opts?.hidePrice ? {} : { price: order.price }),
    cutterId: order.cutterId,
    cutterName: order.cutterName,
    cutAt: order.cutAt,
    receivedBackAt: order.receivedBackAt,
    deliveryMethod: order.deliveryMethod,
    deliveredAt: order.deliveredAt,
    customer: {
      id: order.customer.id,
      name: order.customer.name,
      ...(opts?.hideCustomerPhone ? {} : { phone: order.customer.phone }),
    },
    tailor: order.assignment?.tailor || null,
    measurement: order.measurement,
    notes: order.notes,
  }
}

async function loadWorkshopCandidates() {
  const staff = await db.user.findMany({
    where: {
      AND: [
        roleWhere(["CUTTER", "TAILOR"]),
        { OR: [{ tailorProfile: null }, { tailorProfile: { is: { isActive: true } } }] },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      roles: true,
      tailorProfile: { select: { specializations: true, isActive: true } },
    },
    orderBy: { name: "asc" },
  })

  const activeOrders = await db.stitchingOrder.findMany({
    where: { status: { in: ["ASSIGNED", "STITCHING", "QC"] } },
    select: { cutterId: true, receivedBackAt: true, assignment: { select: { tailorId: true } } },
  })

  const cutterLoads = new Map<string, number>()
  const tailorLoads = new Map<string, number>()
  for (const ord of activeOrders) {
    if (ord.cutterId && !ord.receivedBackAt) {
      cutterLoads.set(ord.cutterId, (cutterLoads.get(ord.cutterId) || 0) + 1)
    }
    if (ord.assignment?.tailorId) {
      tailorLoads.set(ord.assignment.tailorId, (tailorLoads.get(ord.assignment.tailorId) || 0) + 1)
    }
  }

  const availableCutters: Array<{ id: string; name: string; specializations: string; activeOrders: number }> = []
  const availableTailors: Array<{ id: string; name: string; specializations: string; activeOrders: number }> = []

  for (const u of staff) {
    const uRoles = normalizeUserRoles(u.role, u.roles)
    const specs = u.tailorProfile?.specializations || ""
    if (uRoles.includes("CUTTER")) {
      availableCutters.push({
        id: u.id,
        name: u.name,
        specializations: specs,
        activeOrders: cutterLoads.get(u.id) || 0,
      })
    }
    if (uRoles.includes("TAILOR")) {
      availableTailors.push({
        id: u.id,
        name: u.name,
        specializations: specs,
        activeOrders: tailorLoads.get(u.id) || 0,
      })
    }
  }

  return { availableCutters, availableTailors }
}

export async function GET(request: Request) {
  try {
    const { session, response } = await requireAuth()
    if (response || !session) return response

    const url = new URL(request.url)
    const suffix = normalizeCode(url.searchParams.get("code") || "")
    if (!suffix) {
      return NextResponse.json({ error: "Invalid QR code format (expected ST-XXXXXX)." }, { status: 400 })
    }

    const order = await db.stitchingOrder.findFirst({
      where: { id: { endsWith: suffix, mode: "insensitive" } },
      include: ORDER_SCAN_INCLUDE,
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found for this QR code." }, { status: 404 })
    }

    const userRoles = normalizeUserRoles(session.user.role, session.user.roles)
    const isAdminOrManager = userRoles.includes("ADMIN") || userRoles.includes("MANAGER")
    const isStaffOnly =
      !isAdminOrManager && (userRoles.includes("TAILOR") || userRoles.includes("CUTTER"))

    if (!isAdminOrManager && !isStaffOnly && !userRoles.includes("CUSTOMER_CARE") && !userRoles.includes("ACCOUNTANT")) {
      if (order.customerId !== session.user.id) {
        return NextResponse.json({ error: "You can only scan your own order QR code." }, { status: 403 })
      }
    }

    const candidates = isAdminOrManager ? await loadWorkshopCandidates() : { availableCutters: [], availableTailors: [] }

    return NextResponse.json({
      order: buildOrderSummary(order, {
        hidePrice: isStaffOnly,
        hideCustomerPhone: isStaffOnly,
      }),
      ...candidates,
    })
  } catch (error) {
    console.error("[orders/scan/get]", error)
    return NextResponse.json({ error: "Failed to lookup QR code" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { session, response } = await requireAuth()
    if (response || !session) return response

    const body = (await request.json().catch(() => ({}))) as {
      code?: string
      action?:
        | "LOOKUP"
        | "ASSIGN_CUTTER"
        | "CUTTING_COMPLETED"
        | "ASSIGN_TAILOR"
        | "START_STITCHING"
        | "COMPLETE_STITCHING"
        | "RECEIVE_BACK"
        | "PICKUP"
        | "HOME_DELIVERY"
      cutterId?: string
      tailorId?: string
      completedImage?: string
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
      include: ORDER_SCAN_INCLUDE,
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found for this QR code." }, { status: 404 })
    }

    const userRoles = normalizeUserRoles(session.user.role, session.user.roles)
    const isAdminOrManager = userRoles.includes("ADMIN") || userRoles.includes("MANAGER")
    const isCutter = userRoles.includes("CUTTER")
    const isTailor = userRoles.includes("TAILOR")
    const isWorkshopOnly = !isAdminOrManager && (isCutter || isTailor)
    const isOfficeStaff = isAdminOrManager || userRoles.includes("CUSTOMER_CARE") || userRoles.includes("ACCOUNTANT")

    const summaryOpts = {
      hidePrice: isWorkshopOnly,
      hideCustomerPhone: isWorkshopOnly,
    }

    // Customer or Office Viewer scan (read-only live tracking + shared images)
    if (!isAdminOrManager && !isCutter && !isTailor) {
      if (!isOfficeStaff && order.customerId !== session.user.id) {
        return NextResponse.json({ error: "You can only scan your own order QR code." }, { status: 403 })
      }
      return NextResponse.json({
        order: buildOrderSummary(order, summaryOpts),
        actionTaken: "TRACKING_VIEW",
        message: `Order ST-${order.id.slice(-6).toUpperCase()} status: ${order.status}.`,
      })
    }

    if (order.status === "CANCELLED") {
      return NextResponse.json(
        { error: "This order is cancelled.", order: buildOrderSummary(order, summaryOpts) },
        { status: 409 },
      )
    }

    const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
    const siteUrl = new URL(request.url).origin
    const requestedAction = body.deliveryAction || body.action

    // Pure Lookup (returns full info + candidates for Admin)
    if (requestedAction === "LOOKUP") {
      const candidates = isAdminOrManager ? await loadWorkshopCandidates() : { availableCutters: [], availableTailors: [] }
      return NextResponse.json({
        order: buildOrderSummary(order, summaryOpts),
        actionTaken: "LOOKUP",
        message: `Loaded ${orderCode} (${order.stitchingService}) — ${order.status}.`,
        ...candidates,
      })
    }

    // 1. ADMIN / MANAGER EXPLICIT SCAN ACTIONS (Assign Cutter, Mark Cutting Done & Assign Tailor, Receive, Delivery)
    if (isAdminOrManager) {
      const candidates = await loadWorkshopCandidates()

      if (requestedAction === "ASSIGN_CUTTER") {
        if (!body.cutterId) {
          return NextResponse.json({ error: "Select a cutter to assign.", ...candidates }, { status: 400 })
        }
        const cutter = await db.user.findFirst({
          where: { id: body.cutterId, ...roleWhere("CUTTER") },
          select: { id: true, name: true },
        })
        if (!cutter) {
          return NextResponse.json({ error: "Selected cutter not found.", ...candidates }, { status: 404 })
        }
        const updated = await db.stitchingOrder.update({
          where: { id: order.id },
          data: {
            cutterId: cutter.id,
            cutterName: cutter.name,
            cutAt: new Date(),
            status: order.status === "PENDING" ? "ASSIGNED" : order.status,
          },
          include: ORDER_SCAN_INCLUDE,
        })
        const notifyRes = await notifyOrderLifecycle({
          type: "CUSTOM_ORDER_CUTTER_ASSIGNED",
          title: `Order ${orderCode} assigned to Cutter`,
          message: `${order.stitchingService} (${orderCode}) assigned to Cutter ${cutter.name} via QR scan.`,
          targetUserIds: [cutter.id, order.customerId],
          includeStaff: true,
          link: "/tailor/orders",
          siteUrl,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "CUTTER_ASSIGNED",
          message: `Assigned ${orderCode} to Cutter ${cutter.name}.`,
          whatsappLinks: notifyRes.whatsappLinks,
          ...candidates,
        })
      }

      if (requestedAction === "CUTTING_COMPLETED") {
        const updated = await db.stitchingOrder.update({
          where: { id: order.id },
          data: {
            cutAt: order.cutAt || new Date(),
            receivedBackAt: new Date(),
          },
          include: ORDER_SCAN_INCLUDE,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "CUTTING_COMPLETED",
          message: `Marked ${orderCode} returned from Cutter. Ready to assign Tailor.`,
          ...candidates,
        })
      }

      if (requestedAction === "ASSIGN_TAILOR") {
        let tailorId = body.tailorId
        if (!tailorId) {
          const fallback = candidates.availableTailors.sort((a, b) => a.activeOrders - b.activeOrders)[0]
          if (!fallback) {
            return NextResponse.json({ error: "No active tailor found.", ...candidates }, { status: 400 })
          }
          tailorId = fallback.id
        }
        if (["COMPLETED", "DELIVERED", "CANCELLED"].includes(order.status)) {
        return NextResponse.json({
          order: buildOrderSummary(order, summaryOpts),
          actionTaken: "LOOKUP",
          message: `Order ${orderCode} is already ${order.status}.`,
        })
      }

      const [tailorUser, service] = await Promise.all([
          db.user.findUnique({
            where: { id: tailorId },
            include: { tailorProfile: true },
          }),
          db.stitchingService.findFirst({
            where: { OR: [{ key: order.serviceKey || "" }, { name: order.stitchingService }] },
          }),
        ])
        if (!tailorUser) {
          return NextResponse.json({ error: "Selected tailor not found.", ...candidates }, { status: 404 })
        }
        const payoutRate = service?.tailorRate || 0

        await db.$transaction(async (tx) => {
          await tx.stitchingOrder.update({
            where: { id: order.id },
            data: {
              status: "ASSIGNED",
              receivedBackAt: order.receivedBackAt || (order.cutAt ? new Date() : null),
            },
          })
          await tx.assignment.upsert({
            where: { stitchingOrderId: order.id },
            create: {
              stitchingOrderId: order.id,
              tailorId: tailorUser.id,
              tailorProfileId: tailorUser.tailorProfile?.id,
              payoutRate,
              payoutAmount: payoutRate,
              payoutStatus: "PENDING",
            },
            update: {
              tailorId: tailorUser.id,
              tailorProfileId: tailorUser.tailorProfile?.id,
              payoutRate,
              payoutAmount: payoutRate,
              payoutStatus: "PENDING",
              paidAt: null,
              assignedAt: new Date(),
              completedAt: null,
            },
          })
        })

        const updated = await db.stitchingOrder.findUnique({
          where: { id: order.id },
          include: ORDER_SCAN_INCLUDE,
        })
        const notifyRes = await notifyOrderLifecycle({
          type: "CUSTOM_ORDER_ASSIGNED",
          title: `Order ${orderCode} assigned to Tailor`,
          message: `${order.stitchingService} (${orderCode}) assigned to Tailor ${tailorUser.name} via QR scan.`,
          targetUserIds: [tailorUser.id, order.customerId],
          includeStaff: true,
          link: "/tailor/orders",
          siteUrl,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated!, summaryOpts),
          actionTaken: "TAILOR_ASSIGNED",
          message: `Assigned ${orderCode} to Tailor ${tailorUser.name}.`,
          whatsappLinks: notifyRes.whatsappLinks,
          ...candidates,
        })
      }

      if (requestedAction === "PICKUP" || requestedAction === "HOME_DELIVERY") {
        const updated = await db.stitchingOrder.update({
          where: { id: order.id },
          data: {
            receivedBackAt: order.receivedBackAt || new Date(),
            deliveryMethod: requestedAction,
            status: "DELIVERED",
            deliveredAt: new Date(),
          },
          include: ORDER_SCAN_INCLUDE,
        })
        const deliveryLabel = requestedAction === "HOME_DELIVERY" ? "Home Delivery" : "Direct Pickup"
        const notifyRes = await notifyOrderLifecycle({
          type: "CUSTOM_ORDER_DELIVERED",
          title: `Order ${orderCode} — ${deliveryLabel}`,
          message: `${order.stitchingService} (${orderCode}) marked DELIVERED via ${deliveryLabel}.`,
          targetUserIds: [order.customerId, ...(order.assignment?.tailorId ? [order.assignment.tailorId] : [])],
          includeStaff: true,
          link: `/customer/orders/custom/${order.id}`,
          siteUrl,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "DELIVERED",
          message: `Order ${orderCode} marked DELIVERED (${deliveryLabel}).`,
          whatsappLinks: notifyRes.whatsappLinks,
          ...candidates,
        })
      }

      if (requestedAction === "RECEIVE_BACK") {
        const updated = await db.$transaction(async (tx) => {
          const ord = await tx.stitchingOrder.update({
            where: { id: order.id },
            data: {
              receivedBackAt: new Date(),
              status: "COMPLETED",
            },
            include: ORDER_SCAN_INCLUDE,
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
          return ord
        })
        const notifyRes = await notifyOrderLifecycle({
          type: "CUSTOM_ORDER_RECEIVED_BACK",
          title: `Order ${orderCode} received from Tailor`,
          message: `${order.stitchingService} (${orderCode}) received back at shop and ready for Direct Pickup or Home Delivery.`,
          targetUserIds: [order.customerId, ...(order.assignment?.tailorId ? [order.assignment.tailorId] : [])],
          includeStaff: true,
          link: `/customer/orders/custom/${order.id}`,
          siteUrl,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "ADMIN_RECEIVED_BACK",
          needsDeliveryChoice: true,
          message: `Order ${orderCode} marked Completed & Received Back! Select Direct Pickup or Home Delivery.`,
          whatsappLinks: notifyRes.whatsappLinks,
          ...candidates,
        })
      }

      // Default Admin scan with no explicit action -> Lookup cleanly so Admin can pick Cutter/Tailor/Receive
      return NextResponse.json({
        order: buildOrderSummary(order, summaryOpts),
        actionTaken: "LOOKUP",
        needsDeliveryChoice: order.status === "COMPLETED",
        message: `Loaded ${orderCode} (${order.stitchingService}). Choose an action below.`,
        ...candidates,
      })
    }

    // 2. CUTTER SCAN FLOW
    if (isCutter && (!isTailor || requestedAction === "CUTTING_COMPLETED" || !order.cutAt)) {
      if (requestedAction === "CUTTING_COMPLETED") {
        if (order.cutterId && order.cutterId !== session.user.id) {
          return NextResponse.json({ error: "Order is assigned to another cutter." }, { status: 403 })
        }
        const updated = await db.stitchingOrder.update({
          where: { id: order.id },
          data: {
            cutterId: order.cutterId || session.user.id,
            cutterName: order.cutterName || session.user.name || "Cutter",
            cutAt: order.cutAt || new Date(),
            receivedBackAt: new Date(),
          },
          include: ORDER_SCAN_INCLUDE,
        })
        const notifyRes = await notifyOrderLifecycle({
          type: "CUSTOM_ORDER_CUTTING_COMPLETED",
          title: `Cutting done for ${orderCode}`,
          message: `${order.stitchingService} (${orderCode}) cutting completed by ${session.user.name || "Cutter"}. Ready for Tailor.`,
          targetUserIds: [session.user.id, order.customerId, ...(order.assignment?.tailorId ? [order.assignment.tailorId] : [])],
          includeStaff: true,
          link: "/admin/custom-orders",
          siteUrl,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "CUTTING_COMPLETED",
          message: `Cutting completed for ${orderCode}. Your cutter payout is ready for approval.`,
          whatsappLinks: notifyRes.whatsappLinks,
        })
      }

      if (order.cutAt) {
        if (order.cutterId === session.user.id) {
          return NextResponse.json({
            order: buildOrderSummary(order, summaryOpts),
            actionTaken: "ALREADY_CUTTER",
            message: order.receivedBackAt
              ? `Cutting already completed for ${orderCode}.`
              : `You claimed ${orderCode}. Tap "Mark Cutting Done" once cutting finishes.`,
          })
        }
        return NextResponse.json(
          {
            error: `Already assigned to Cutter (${order.cutterName || "another cutter"}).`,
            order: buildOrderSummary(order, summaryOpts),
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
        include: ORDER_SCAN_INCLUDE,
      })

      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_CUTTER_ASSIGNED",
        title: `Order ${orderCode} scanned by Cutter`,
        message: `${order.stitchingService} (${orderCode}) claimed by Cutter ${session.user.name || ""} via QR.`,
        targetUserIds: [session.user.id, order.customerId],
        includeStaff: true,
        link: "/tailor/orders",
        siteUrl,
      })

      return NextResponse.json({
        order: buildOrderSummary(updated, summaryOpts),
        actionTaken: "CUTTER_ASSIGNED",
        message: `Order ${orderCode} assigned to you for cutting.`,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    // 3. TAILOR SCAN FLOW
    if (isTailor) {
      if (requestedAction === "START_STITCHING") {
        if (order.assignment?.tailorId && order.assignment.tailorId !== session.user.id) {
          return NextResponse.json({ error: "Order is assigned to another tailor." }, { status: 403 })
        }
        const updated = await db.stitchingOrder.update({
          where: { id: order.id },
          data: { status: "STITCHING" },
          include: ORDER_SCAN_INCLUDE,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "START_STITCHING",
          message: `Started stitching ${orderCode}.`,
        })
      }

      if (requestedAction === "COMPLETE_STITCHING") {
        if (order.assignment?.tailorId && order.assignment.tailorId !== session.user.id) {
          return NextResponse.json({ error: "Order is assigned to another tailor." }, { status: 403 })
        }
        const updated = await db.$transaction(async (tx) => {
          const ord = await tx.stitchingOrder.update({
            where: { id: order.id },
            data: {
              status: "COMPLETED",
              completedImage: body.completedImage || order.completedImage,
            },
            include: ORDER_SCAN_INCLUDE,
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
          return ord
        })
        const notifyRes = await notifyOrderLifecycle({
          type: "CUSTOM_ORDER_COMPLETED",
          title: `Order ${orderCode} stitching completed`,
          message: `${order.stitchingService} (${orderCode}) completed by Tailor ${session.user.name || ""}.`,
          targetUserIds: [session.user.id, order.customerId],
          includeStaff: true,
          link: `/customer/orders/custom/${order.id}`,
          siteUrl,
        })
        return NextResponse.json({
          order: buildOrderSummary(updated, summaryOpts),
          actionTaken: "COMPLETE_STITCHING",
          message: `Marked ${orderCode} stitching completed!`,
          whatsappLinks: notifyRes.whatsappLinks,
        })
      }

      if (order.assignment) {
        if (order.assignment.tailorId === session.user.id) {
          return NextResponse.json({
            order: buildOrderSummary(order, summaryOpts),
            actionTaken: "ALREADY_TAILOR",
            message: `Order ${orderCode} is in your queue (${order.status}).`,
          })
        }
        return NextResponse.json(
          {
            error: `Order is already assigned to Tailor ${order.assignment.tailor?.name || "another tailor"}.`,
            order: buildOrderSummary(order, summaryOpts),
          },
          { status: 409 },
        )
      }

      if (["COMPLETED", "DELIVERED", "CANCELLED"].includes(order.status)) {
        return NextResponse.json({
          order: buildOrderSummary(order, summaryOpts),
          actionTaken: "LOOKUP",
          message: `Order ${orderCode} is already ${order.status}.`,
        })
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
          data: {
            status: "STITCHING",
            receivedBackAt: order.receivedBackAt || (order.cutAt ? new Date() : null),
          },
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
        include: ORDER_SCAN_INCLUDE,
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
        order: buildOrderSummary(updated!, summaryOpts),
        actionTaken: "TAILOR_ASSIGNED",
        message: `Order ${orderCode} assigned to you & moved to STITCHING.`,
        whatsappLinks: notifyResult.whatsappLinks,
      })
    }

    return NextResponse.json({
      order: buildOrderSummary(order, summaryOpts),
      actionTaken: "LOOKUP",
      message: `Loaded ${orderCode}.`,
    })
  } catch (error) {
    console.error("[orders/scan/post]", error)
    return NextResponse.json({ error: "Failed to process QR scan" }, { status: 500 })
  }
}
