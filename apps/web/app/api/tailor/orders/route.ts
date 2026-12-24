import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

export async function GET() {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

    const [assignments, cutterOrders, services, cutterPayments] = await Promise.all([
      db.assignment.findMany({
        where: { tailorId: session.user.id },
        include: {
          stitchingOrder: {
            include: {
              customer: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
              measurement: true,
            },
          },
        },
        orderBy: {
          assignedAt: "desc",
        },
      }),
      db.stitchingOrder.findMany({
        where: { cutterId: session.user.id },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          measurement: true,
          assignment: {
            select: { tailorId: true },
          },
        },
        orderBy: {
          cutAt: "desc",
        },
      }),
      db.stitchingService.findMany({
        select: { key: true, name: true, cutterRate: true },
      }),
      db.payment.findMany({
        where: {
          customerId: session.user.id,
          status: "COMPLETED",
          notes: { startsWith: "CUTTER_PAYOUT:" },
        },
        select: { amount: true, notes: true },
      }),
    ])

    const serviceByKey = new Map<string, number>()
    const serviceByName = new Map<string, number>()
    for (const svc of services) {
      serviceByKey.set(svc.key.toLowerCase(), svc.cutterRate)
      serviceByName.set(svc.name.toLowerCase(), svc.cutterRate)
    }

    const paidByCutterOrder = new Map<string, number>()
    for (const p of cutterPayments) {
      if (!p.notes?.startsWith("CUTTER_PAYOUT:")) continue
      const orderId = p.notes.slice("CUTTER_PAYOUT:".length).trim()
      if (!orderId) continue
      paidByCutterOrder.set(orderId, (paidByCutterOrder.get(orderId) || 0) + p.amount)
    }

    const assignmentRows = assignments.map((assignment) => ({
      id: assignment.stitchingOrder.id,
      assignmentId: assignment.id,
      staffRole: "TAILOR" as const,
      customerId: assignment.stitchingOrder.customer.id,
      customerName: assignment.stitchingOrder.customer.name,
      customerEmail: assignment.stitchingOrder.customer.email,
      serviceKey: assignment.stitchingOrder.serviceKey,
      stitchingService: assignment.stitchingOrder.stitchingService,
      specialRequirements: assignment.stitchingOrder.specialRequirements ?? [],
      clothType: assignment.stitchingOrder.clothType,
      clothSource: assignment.stitchingOrder.clothSource,
      clothName: assignment.stitchingOrder.clothName,
      fabricImage: assignment.stitchingOrder.fabricImage,
      completedImage: assignment.stitchingOrder.completedImage,
      cutAt: assignment.stitchingOrder.cutAt,
      receivedBackAt: assignment.stitchingOrder.receivedBackAt,
      cutterName: assignment.stitchingOrder.cutterName,
      status: assignment.stitchingOrder.status,
      payoutRate: assignment.payoutRate,
      payoutAmount: assignment.payoutAmount,
      payoutStatus: assignment.payoutStatus,
      assignedAt: assignment.assignedAt,
      createdAt: assignment.stitchingOrder.createdAt,
      notes: assignment.stitchingOrder.notes,
      measurement: assignment.stitchingOrder.measurement,
    }))

    const seenOrderIds = new Set(assignmentRows.map((row) => row.id))
    const cutterRows = cutterOrders
      .filter((order) => !seenOrderIds.has(order.id) && order.assignment?.tailorId !== session.user.id)
      .map((order) => {
        const cutterRate =
          (order.serviceKey ? serviceByKey.get(order.serviceKey.toLowerCase()) : undefined) ??
          serviceByName.get(order.stitchingService.toLowerCase()) ??
          0
        const paid = paidByCutterOrder.get(order.id) || 0
        const pending = Math.max(0, cutterRate - paid)
        const isCuttingDone =
          Boolean(order.receivedBackAt) ||
          ["STITCHING", "QC", "COMPLETED", "DELIVERED"].includes(order.status)
        const payoutStatus =
          cutterRate > 0 && pending <= 0
            ? "PAID"
            : paid > 0 || isCuttingDone
              ? "APPROVED"
              : "PENDING"
        return {
          id: order.id,
          assignmentId: `cutter-${order.id}`,
          staffRole: "CUTTER" as const,
          customerId: order.customer.id,
          customerName: order.customer.name,
          customerEmail: order.customer.email,
          serviceKey: order.serviceKey,
          stitchingService: order.stitchingService,
          specialRequirements: order.specialRequirements ?? [],
          clothType: order.clothType,
          clothSource: order.clothSource,
          clothName: order.clothName,
          fabricImage: order.fabricImage,
          completedImage: order.completedImage,
          cutAt: order.cutAt,
          receivedBackAt: order.receivedBackAt,
          cutterName: order.cutterName,
          status: order.status,
          payoutRate: cutterRate,
          payoutAmount: cutterRate,
          payoutStatus,
          assignedAt: order.cutAt || order.createdAt,
          createdAt: order.createdAt,
          notes: order.notes,
          measurement: order.measurement,
        }
      })

    const combined = [...assignmentRows, ...cutterRows].sort(
      (a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime(),
    )

    return NextResponse.json(combined)
  } catch (error) {
    console.error("[tailor/orders/get]", error)
    return NextResponse.json({ error: "Failed to load assigned orders" }, { status: 500 })
  }
}
