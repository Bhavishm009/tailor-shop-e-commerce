import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { createOrderNotification } from "@/lib/notifications"
import { loadUnifiedStaffPayoutLedger, serializePayoutMeta } from "@/lib/staff-payouts"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"
import { buildPayoutWhatsAppLinks } from "@/lib/whatsapp"

export async function POST(request: Request) {
  try {
    const { session, response } = await requirePermission("tailor_payouts", "add")
    if (response || !session) return response

    const body = (await request.json()) as {
      assignmentId?: string
      cutterOrderId?: string
      tailorId?: string
      amount?: number
      method?: string
      reference?: string
      note?: string
    }

    const rawAssignmentId = body.assignmentId?.trim() || ""
    const resolvedCutterOrderId =
      body.cutterOrderId?.trim() ||
      (rawAssignmentId.startsWith("cutter-") ? rawAssignmentId.slice("cutter-".length) : "")
    const resolvedAssignmentId = rawAssignmentId && !rawAssignmentId.startsWith("cutter-") ? rawAssignmentId : ""

    if ((!resolvedAssignmentId && !resolvedCutterOrderId && !body.tailorId) || !Number.isFinite(body.amount) || Number(body.amount) <= 0) {
      return NextResponse.json({ error: "assignmentId, cutterOrderId, or tailorId and valid amount are required" }, { status: 400 })
    }
    if (!Number.isInteger(Number(body.amount))) {
      return NextResponse.json({ error: "Amount must be a whole number (no decimals)." }, { status: 400 })
    }

    const amount = Number(body.amount)
    const payoutMeta = serializePayoutMeta({
      method: body.method || "CASH",
      reference: body.reference,
      note: body.note,
      paidById: session.user.id,
      paidByName: session.user.name || session.user.email || "Admin",
    })

    // 1. Advance Payout (Tailor or Cutter)
    if (body.tailorId && !resolvedAssignmentId && !resolvedCutterOrderId) {
      const staff = await db.user.findFirst({
        where: { id: body.tailorId, ...roleWhere(["TAILOR", "CUTTER"]) },
        select: { id: true, name: true, phone: true, role: true, roles: true },
      })
      if (!staff) {
        return NextResponse.json({ error: "Tailor or Cutter not found" }, { status: 404 })
      }

      const staffRoles = normalizeUserRoles(staff.role, staff.roles)
      const isCutterOnly = staffRoles.includes("CUTTER") && !staffRoles.includes("TAILOR")
      const advancePrefix = isCutterOnly ? "CUTTER_ADVANCE" : "TAILOR_ADVANCE"

      await db.payment.create({
        data: {
          customerId: staff.id,
          amount,
          status: "COMPLETED",
          notes: `${advancePrefix}:${staff.id}`,
          stripePaymentId: payoutMeta,
        },
      })

      try {
        await createOrderNotification({
          userId: staff.id,
          title: "Advance payout credited",
          message: `Rs. ${amount} advance payout (${body.method || "CASH"}) has been credited.`,
          type: "TAILOR_PAYOUT_PAID",
          link: "/tailor/account",
        })
      } catch (notificationError) {
        console.error("[admin/tailor-accounts/payout/post][advance-notification]", notificationError)
      }

      const origin = new URL(request.url).origin
      const wa = buildPayoutWhatsAppLinks({
        toPhone: staff.phone,
        recipientName: staff.name,
        staffRole: isCutterOnly ? "Cutter" : "Tailor",
        amountPaid: amount,
        method: body.method || "CASH",
        service: "Advance Payout",
        pendingAfter: 0,
        accountUrl: `${origin}/tailor/account`,
      })

      return NextResponse.json({
        ok: true,
        paidAmount: amount,
        pendingAfter: null,
        mode: "ADVANCE",
        whatsappLinks: wa ? [wa] : [],
      })
    }

    // 2. Cutter Order Payout (StitchingOrder.cutterId)
    if (resolvedCutterOrderId) {
      const order = await db.stitchingOrder.findUnique({
        where: { id: resolvedCutterOrderId },
        select: {
          id: true,
          cutterId: true,
          cutterName: true,
          serviceKey: true,
          stitchingService: true,
        },
      })

      if (!order || !order.cutterId) {
        return NextResponse.json({ error: "Cutter job not found on this order" }, { status: 404 })
      }

      const [service, existingPayments, cutterUser] = await Promise.all([
        db.stitchingService.findFirst({
          where: {
            OR: [{ key: order.serviceKey || "" }, { name: order.stitchingService }],
          },
          select: { cutterRate: true },
        }),
        db.payment.findMany({
          where: {
            customerId: order.cutterId,
            status: "COMPLETED",
            notes: { startsWith: `CUTTER_PAYOUT:${order.id}` },
          },
          select: { amount: true },
        }),
        db.user.findUnique({
          where: { id: order.cutterId },
          select: { id: true, name: true, phone: true },
        }),
      ])

      const totalDue = service?.cutterRate ?? 0
      const alreadyPaid = existingPayments.reduce((sum, item) => sum + item.amount, 0)
      const pendingBefore = Math.max(0, totalDue - alreadyPaid)

      if (pendingBefore <= 0) {
        return NextResponse.json({ error: "This cutter job is already fully paid." }, { status: 400 })
      }

      const payableAmount = Math.min(amount, pendingBefore)

      await db.payment.create({
        data: {
          customerId: order.cutterId,
          amount: payableAmount,
          status: "COMPLETED",
          notes: `CUTTER_PAYOUT:${order.id}`,
          stripePaymentId: payoutMeta,
        },
      })

      const pendingAfter = Math.max(0, pendingBefore - payableAmount)

      try {
        await createOrderNotification({
          userId: order.cutterId,
          title: "Cutting payout credited",
          message: `Rs. ${payableAmount.toFixed(2)} paid for cutting ${order.stitchingService}. Pending: Rs. ${pendingAfter.toFixed(2)}.`,
          type: "TAILOR_PAYOUT_PAID",
          link: "/tailor/account",
        })
      } catch (notificationError) {
        console.error("[admin/tailor-accounts/payout/post][cutter-notification]", notificationError)
      }

      const origin = new URL(request.url).origin
      const wa = buildPayoutWhatsAppLinks({
        toPhone: cutterUser?.phone,
        recipientName: cutterUser?.name || order.cutterName,
        staffRole: "Cutter",
        amountPaid: payableAmount,
        method: body.method || "CASH",
        orderCode: `ST-${order.id.slice(-6).toUpperCase()}`,
        service: order.stitchingService,
        pendingAfter,
        accountUrl: `${origin}/tailor/account`,
      })

      return NextResponse.json({
        ok: true,
        paidAmount: payableAmount,
        pendingAfter,
        mode: "CUTTER_ORDER",
        whatsappLinks: wa ? [wa] : [],
      })
    }

    // 3. Tailor Assignment Payout
    const assignment = await db.assignment.findUnique({
      where: { id: resolvedAssignmentId },
      include: {
        stitchingOrder: {
          select: {
            id: true,
            stitchingService: true,
          },
        },
        tailor: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
      },
    })

    if (!assignment) {
      return NextResponse.json({ error: "Assignment not found" }, { status: 404 })
    }

    const existingPayments = await db.payment.findMany({
      where: {
        customerId: assignment.tailorId,
        status: "COMPLETED",
        notes: {
          startsWith: `TAILOR_PAYOUT:${assignment.id}`,
        },
      },
      select: {
        amount: true,
      },
    })

    const alreadyPaid = existingPayments.reduce((sum, item) => sum + item.amount, 0)
    const totalDue = assignment.payoutAmount
    const pendingBefore = Math.max(0, totalDue - alreadyPaid)
    if (pendingBefore <= 0) {
      return NextResponse.json({ error: "This assignment is already fully paid." }, { status: 400 })
    }

    const payableAmount = Math.min(amount, pendingBefore)

    await db.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          customerId: assignment.tailorId,
          amount: payableAmount,
          status: "COMPLETED",
          notes: `TAILOR_PAYOUT:${assignment.id}`,
          stripePaymentId: payoutMeta,
        },
      })

      const paidAfter = alreadyPaid + payableAmount
      await tx.assignment.update({
        where: { id: assignment.id },
        data: {
          payoutStatus: paidAfter >= totalDue ? "PAID" : "APPROVED",
          paidAt: paidAfter >= totalDue ? new Date() : null,
        },
      })
    })

    const pendingAfter = Math.max(0, pendingBefore - payableAmount)

    try {
      await createOrderNotification({
        userId: assignment.tailor.id,
        title: "Payout credited",
        message: `Rs. ${payableAmount.toFixed(2)} paid for ${assignment.stitchingOrder.stitchingService}. Pending: Rs. ${pendingAfter.toFixed(2)}.`,
        type: "TAILOR_PAYOUT_PAID",
        link: "/tailor/account",
      })
    } catch (notificationError) {
      console.error("[admin/tailor-accounts/payout/post][order-notification]", notificationError)
    }

    const origin = new URL(request.url).origin
    const wa = buildPayoutWhatsAppLinks({
      toPhone: assignment.tailor.phone,
      recipientName: assignment.tailor.name,
      staffRole: "Tailor",
      amountPaid: payableAmount,
      method: body.method || "CASH",
      orderCode: `ST-${assignment.stitchingOrder.id.slice(-6).toUpperCase()}`,
      service: assignment.stitchingOrder.stitchingService,
      pendingAfter,
      accountUrl: `${origin}/tailor/account`,
    })

    return NextResponse.json({
      ok: true,
      paidAmount: payableAmount,
      pendingAfter,
      whatsappLinks: wa ? [wa] : [],
    })
  } catch (error) {
    console.error("[admin/tailor-accounts/payout/post]", error)
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    return NextResponse.json({ error: "Failed to record payout payment", detail: errorMessage }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    const { response } = await requirePermission("tailor_payouts", "view")
    if (response) return response

    const url = new URL(request.url)
    const assignmentId = url.searchParams.get("assignmentId")
    const cutterOrderId = url.searchParams.get("cutterOrderId")
    const staffId = url.searchParams.get("staffId")

    if (staffId) {
      const ledger = await loadUnifiedStaffPayoutLedger(staffId)
      return NextResponse.json(ledger.paymentHistory)
    }

    if (cutterOrderId) {
      const ledger = await loadUnifiedStaffPayoutLedger()
      return NextResponse.json(
        ledger.paymentHistory.filter((item) => item.targetType === "CUTTER_ORDER" && item.targetId === cutterOrderId),
      )
    }

    if (!assignmentId) {
      const ledger = await loadUnifiedStaffPayoutLedger()
      return NextResponse.json(ledger.paymentHistory)
    }

    const ledger = await loadUnifiedStaffPayoutLedger()
    if (assignmentId.startsWith("cutter-")) {
      const orderId = assignmentId.slice("cutter-".length)
      return NextResponse.json(
        ledger.paymentHistory.filter((item) => item.targetType === "CUTTER_ORDER" && item.targetId === orderId),
      )
    }

    return NextResponse.json(
      ledger.paymentHistory.filter((item) => item.targetType === "ASSIGNMENT" && item.targetId === assignmentId),
    )
  } catch (error) {
    console.error("[admin/tailor-accounts/payout/get]", error)
    return NextResponse.json({ error: "Failed to load payout payment history" }, { status: 500 })
  }
}
