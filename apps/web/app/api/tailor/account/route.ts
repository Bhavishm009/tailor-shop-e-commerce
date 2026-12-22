import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { loadUnifiedStaffPayoutLedger } from "@/lib/staff-payouts"

export async function GET() {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

    const [staffUser, ledger] = await Promise.all([
      db.user.findUnique({
        where: { id: session.user.id },
        include: { tailorProfile: true },
      }),
      loadUnifiedStaffPayoutLedger(session.user.id),
    ])

    if (!staffUser) {
      return NextResponse.json({ error: "Staff account not found" }, { status: 404 })
    }

    const summary = ledger.tailors.find((item) => item.id === staffUser.id)
    const rows = ledger.assignments.map((row) => ({
      id: row.id,
      rowType: row.rowType,
      staffRole: row.staffRole,
      totalDue: row.totalDue,
      paidAmount: row.paidAmount,
      pendingAmount: row.pendingAmount,
      payoutStatus: row.payoutStatus,
      assignedAt: row.assignedAt,
      paidAt: row.paidAt,
      payments: row.payments,
      stitchingOrder: {
        id: row.orderId,
        stitchingService: row.service,
        status: row.orderStatus,
        createdAt: row.assignedAt,
      },
    }))

    return NextResponse.json({
      id: staffUser.id,
      name: staffUser.name,
      email: staffUser.email,
      phone: staffUser.phone,
      role: staffUser.role,
      specializations: staffUser.tailorProfile?.specializations || "",
      totalAssigned: summary?.totalAssigned || rows.length,
      completed: summary?.completed || 0,
      totalPayout: summary?.totalPayout || 0,
      paid: summary?.paid || 0,
      advancePaid: summary?.advancePaid || 0,
      totalPaidWithAdvance: summary?.totalPaidWithAdvance || 0,
      pending: summary?.pending || 0,
      assignments: rows,
      paymentHistory: ledger.paymentHistory,
    })
  } catch (error) {
    console.error("[tailor/account/get]", error)
    return NextResponse.json({ error: "Failed to load account data" }, { status: 500 })
  }
}
