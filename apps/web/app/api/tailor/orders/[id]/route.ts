import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

    const { id } = await params
    const assignment = await db.assignment.findFirst({
      where: {
        stitchingOrderId: id,
        tailorId: session.user.id,
      },
      include: {
        stitchingOrder: {
          include: {
            customer: {
              select: {
                id: true,
                name: true,
              },
            },
            measurement: true,
          },
        },
      },
    })

    if (assignment) {
      return NextResponse.json({
        id: assignment.stitchingOrder.id,
        orderCode: `ST-${assignment.stitchingOrder.id.slice(-6).toUpperCase()}`,
        staffRole: "TAILOR",
        customer: assignment.stitchingOrder.customer,
        stitchingService: assignment.stitchingOrder.stitchingService,
        specialRequirements: assignment.stitchingOrder.specialRequirements ?? [],
        clothType: assignment.stitchingOrder.clothType,
        clothSource: assignment.stitchingOrder.clothSource,
        clothName: assignment.stitchingOrder.clothName,
        payoutRate: assignment.payoutRate,
        payoutAmount: assignment.payoutAmount,
        payoutStatus: assignment.payoutStatus,
        status: assignment.stitchingOrder.status,
        cutAt: assignment.stitchingOrder.cutAt,
        receivedBackAt: assignment.stitchingOrder.receivedBackAt,
        cutterName: assignment.stitchingOrder.cutterName,
        notes: assignment.stitchingOrder.notes,
        fabricImage: assignment.stitchingOrder.fabricImage,
        completedImage: assignment.stitchingOrder.completedImage,
        createdAt: assignment.stitchingOrder.createdAt,
        assignedAt: assignment.assignedAt,
        measurement: assignment.stitchingOrder.measurement,
      })
    }

    const cutterOrder = await db.stitchingOrder.findFirst({
      where: {
        id,
        cutterId: session.user.id,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
          },
        },
        measurement: true,
      },
    })

    if (!cutterOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    const cutterSvc = await db.stitchingService.findFirst({
      where: {
        OR: [{ key: cutterOrder.serviceKey || "" }, { name: cutterOrder.stitchingService }],
      },
      select: { cutterRate: true },
    })
    const cutterPayments = await db.payment.findMany({
      where: {
        customerId: session.user.id,
        status: "COMPLETED",
        notes: `CUTTER_PAYOUT:${cutterOrder.id}`,
      },
      select: { amount: true },
    })
    const cutterPaid = cutterPayments.reduce((sum, p) => sum + p.amount, 0)
    const cutterDue = cutterSvc?.cutterRate ?? 0
    const cutterPending = Math.max(0, cutterDue - cutterPaid)
    const cutterPayoutStatus =
      cutterDue > 0 && cutterPending <= 0
        ? "PAID"
        : cutterPaid > 0 ||
            Boolean(cutterOrder.receivedBackAt) ||
            ["STITCHING", "QC", "COMPLETED", "DELIVERED"].includes(cutterOrder.status)
          ? "APPROVED"
          : "PENDING"

    return NextResponse.json({
      id: cutterOrder.id,
      orderCode: `ST-${cutterOrder.id.slice(-6).toUpperCase()}`,
      staffRole: "CUTTER",
      customer: cutterOrder.customer,
      stitchingService: cutterOrder.stitchingService,
      specialRequirements: cutterOrder.specialRequirements ?? [],
      clothType: cutterOrder.clothType,
      clothSource: cutterOrder.clothSource,
      clothName: cutterOrder.clothName,
      payoutRate: cutterDue,
      payoutAmount: cutterDue,
      payoutStatus: cutterPayoutStatus,
      status: cutterOrder.status,
      cutAt: cutterOrder.cutAt,
      receivedBackAt: cutterOrder.receivedBackAt,
      cutterName: cutterOrder.cutterName,
      notes: cutterOrder.notes,
      fabricImage: cutterOrder.fabricImage,
      completedImage: cutterOrder.completedImage,
      createdAt: cutterOrder.createdAt,
      assignedAt: cutterOrder.cutAt || cutterOrder.createdAt,
      measurement: cutterOrder.measurement,
    })
  } catch (error) {
    console.error("[tailor/orders/id/get]", error)
    return NextResponse.json({ error: "Failed to load order details" }, { status: 500 })
  }
}
