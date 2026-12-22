import { NextResponse } from "next/server"
import { requireRole } from "@/lib/api-auth"
import { loadUnifiedStaffPayoutLedger } from "@/lib/staff-payouts"

export async function GET() {
  try {
    const { session, response } = await requireRole(["TAILOR", "CUTTER"])
    if (response || !session) return response

    const ledger = await loadUnifiedStaffPayoutLedger(session.user.id)
    const summary = ledger.tailors.find((item) => item.id === session.user.id)
    const rows = ledger.assignments

    const completedRows = rows.filter(
      (item) =>
        item.orderStatus === "COMPLETED" ||
        item.orderStatus === "DELIVERED" ||
        (item.staffRole === "CUTTER" && ["STITCHING", "QC"].includes(item.orderStatus)),
    )

    const now = new Date()
    const currentMonth = now.getMonth()
    const currentYear = now.getFullYear()
    const thisMonthRows = completedRows.filter((item) => {
      const createdAt = new Date(item.assignedAt)
      return createdAt.getMonth() === currentMonth && createdAt.getFullYear() === currentYear
    })
    const thisMonthEarnings = thisMonthRows.reduce((sum, item) => sum + item.totalDue, 0)

    const monthlyMap = new Map<string, { month: string; earnings: number; orders: number }>()
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(currentYear, currentMonth - offset, 1)
      const key = `${date.getFullYear()}-${date.getMonth()}`
      monthlyMap.set(key, { month: date.toLocaleString("en-US", { month: "short" }), earnings: 0, orders: 0 })
    }
    for (const row of completedRows) {
      const date = new Date(row.assignedAt)
      const key = `${date.getFullYear()}-${date.getMonth()}`
      const bucket = monthlyMap.get(key)
      if (!bucket) continue
      bucket.earnings += row.totalDue
      bucket.orders += 1
    }

    return NextResponse.json({
      role: session.user.role,
      totalAssignments: summary?.totalAssigned || rows.length,
      completedAssignments: completedRows.length,
      totalEarnings: summary?.totalPayout || 0,
      paidEarnings: summary?.paid || 0,
      advancePaid: summary?.advancePaid || 0,
      totalPaidWithAdvance: summary?.totalPaidWithAdvance || 0,
      approvedPending: summary?.pending || 0,
      thisMonthEarnings,
      thisMonthOrders: thisMonthRows.length,
      monthlyTrend: Array.from(monthlyMap.values()),
      paymentHistory: ledger.paymentHistory,
    })
  } catch (error) {
    console.error("[tailor/earnings/get]", error)
    return NextResponse.json({ error: "Failed to load earnings" }, { status: 500 })
  }
}
