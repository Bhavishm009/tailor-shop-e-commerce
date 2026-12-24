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

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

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
        OR: [
          { status: "PENDING" },
          { assignment: { is: { tailorId: session.user.id } } },
        ],
      },
      include: {
        customer: { select: { id: true, name: true } },
        measurement: true,
        assignment: { select: { tailorId: true, assignedAt: true } },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found or assigned to another user" }, { status: 404 })
    }

    return NextResponse.json({
      id: order.id,
      orderCode: `ST-${order.id.slice(-6).toUpperCase()}`,
      stitchingService: order.stitchingService,
      specialRequirements: order.specialRequirements ?? [],
      clothType: order.clothType,
      clothSource: order.clothSource,
      clothName: order.clothName,
      fabricImage: order.fabricImage,
      completedImage: order.completedImage,
      cutterName: order.cutterName,
      cutAt: order.cutAt,
      receivedBackAt: order.receivedBackAt,
      status: order.status,
      customer: order.customer,
      notes: order.notes,
      measurement: order.measurement,
      createdAt: order.createdAt,
      assignedAt: order.assignment?.assignedAt || null,
      assignedToMe: order.assignment?.tailorId === session.user.id,
    })
  } catch (error) {
    console.error("[tailor/orders/scan/get]", error)
    return NextResponse.json({ error: "Failed to fetch scanned order" }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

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
        measurement: true,
        assignment: { select: { tailorId: true, assignedAt: true } },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    let autoAssigned = false
    if (!order.assignment && order.status === "PENDING") {
      const [staffUser, service] = await Promise.all([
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

      const payoutRate =
        staffUser?.role === "CUTTER"
          ? service?.cutterRate || service?.tailorRate || 0
          : service?.tailorRate || 0

      await db.$transaction(async (tx) => {
        await tx.stitchingOrder.update({
          where: { id: order.id },
          data: { status: "ASSIGNED" },
        })
        await tx.assignment.upsert({
          where: { stitchingOrderId: order.id },
          create: {
            stitchingOrderId: order.id,
            tailorId: session.user.id,
            tailorProfileId: staffUser?.tailorProfile?.id,
            payoutRate,
            payoutAmount: payoutRate,
            payoutStatus: "PENDING",
          },
          update: {
            tailorId: session.user.id,
            tailorProfileId: staffUser?.tailorProfile?.id,
            payoutRate,
            payoutAmount: payoutRate,
            payoutStatus: "PENDING",
            assignedAt: new Date(),
          },
        })
      })

      autoAssigned = true
      const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
      const siteUrl = new URL(request.url).origin
      await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_ASSIGNED",
        title: `Order ${orderCode} auto-assigned via QR`,
        message: `${order.stitchingService} (${orderCode}) was scanned and assigned to ${staffUser?.name || "Staff"} (${staffUser?.role || "TAILOR"}).`,
        targetUserIds: [session.user.id, order.customerId],
        includeStaff: true,
        link: "/tailor/orders",
        siteUrl,
      })
    } else if (order.assignment?.tailorId !== session.user.id) {
      return NextResponse.json({ error: "Order is already assigned to another tailor/cutter" }, { status: 403 })
    }

    const latest = await db.stitchingOrder.findUnique({
      where: { id: order.id },
      include: {
        customer: { select: { id: true, name: true } },
        measurement: true,
        assignment: { select: { tailorId: true, assignedAt: true } },
      },
    })

    return NextResponse.json({
      id: latest?.id || order.id,
      orderCode: `ST-${(latest?.id || order.id).slice(-6).toUpperCase()}`,
      stitchingService: latest?.stitchingService || order.stitchingService,
      specialRequirements: latest?.specialRequirements ?? order.specialRequirements ?? [],
      clothType: latest?.clothType || order.clothType,
      clothSource: latest?.clothSource || order.clothSource,
      clothName: latest?.clothName ?? order.clothName,
      fabricImage: latest?.fabricImage ?? order.fabricImage,
      completedImage: latest?.completedImage ?? order.completedImage,
      cutterName: latest?.cutterName ?? order.cutterName,
      cutAt: latest?.cutAt ?? order.cutAt,
      receivedBackAt: latest?.receivedBackAt ?? order.receivedBackAt,
      status: latest?.status || order.status,
      customer: latest?.customer || order.customer,
      notes: latest?.notes ?? order.notes,
      measurement: latest?.measurement ?? order.measurement,
      createdAt: latest?.createdAt || order.createdAt,
      assignedAt: latest?.assignment?.assignedAt || null,
      assignedToMe: true,
      autoAssigned,
    })
  } catch (error) {
    console.error("[tailor/orders/scan/post]", error)
    return NextResponse.json({ error: "Failed to scan & assign order" }, { status: 500 })
  }
}
