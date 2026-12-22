import { NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { loadUnifiedStaffPayoutLedger } from "@/lib/staff-payouts"

export async function GET() {
  try {
    const { response } = await requireRole("ACCOUNTANT")
    if (response) return response

    const ledger = await loadUnifiedStaffPayoutLedger()
    const rows = ledger.assignments.map((row) => ({
      id: row.id,
      rowType: row.rowType,
      targetId: row.targetId,
      staffRole: row.staffRole,
      payoutRate: row.totalDue,
      payoutAmount: row.totalDue,
      paidAmount: row.paidAmount,
      pendingAmount: row.pendingAmount,
      payoutStatus: row.payoutStatus,
      assignedAt: row.assignedAt,
      paidAt: row.paidAt,
      payments: row.payments,
      tailor: {
        id: row.tailorId,
        name: row.tailorName,
        email: row.tailorEmail,
        role: row.staffRole,
      },
      stitchingOrder: {
        id: row.orderId,
        stitchingService: row.service,
        status: row.orderStatus,
        price: row.totalDue,
      },
    }))

    return NextResponse.json(rows)
  } catch (error) {
    console.error("[accountant/payouts/get]", error)
    return NextResponse.json({ error: "Failed to load payouts" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { response } = await requireRole("ACCOUNTANT")
    if (response) return response

    const body = (await request.json()) as {
      assignmentId?: string
      payoutStatus?: "PENDING" | "APPROVED" | "PAID"
    }

    if (!body.assignmentId || !body.payoutStatus || !["PENDING", "APPROVED", "PAID"].includes(body.payoutStatus)) {
      return NextResponse.json({ error: "Valid assignmentId and payoutStatus are required" }, { status: 400 })
    }

    if (body.assignmentId.startsWith("cutter-")) {
      return NextResponse.json(
        { error: "Use Record Payout Payment to settle cutter order amounts with full payment history." },
        { status: 400 },
      )
    }

    const updated = await db.assignment.update({
      where: { id: body.assignmentId },
      data: {
        payoutStatus: body.payoutStatus,
        paidAt: body.payoutStatus === "PAID" ? new Date() : null,
      },
    })

    revalidateTag("accountant-overview", "max")
    return NextResponse.json(updated)
  } catch (error) {
    console.error("[accountant/payouts/patch]", error)
    return NextResponse.json({ error: "Failed to update payout status" }, { status: 500 })
  }
}
