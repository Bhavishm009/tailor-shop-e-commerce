import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/api-auth"
import { loadUnifiedStaffPayoutLedger } from "@/lib/staff-payouts"

export async function GET() {
  try {
    const { response } = await requirePermission("tailor_payouts", "view")
    if (response) return response

    const ledger = await loadUnifiedStaffPayoutLedger()
    return NextResponse.json(ledger)
  } catch (error) {
    console.error("[admin/tailor-accounts/get]", error)
    return NextResponse.json({ error: "Failed to load tailor and cutter accounts" }, { status: 500 })
  }
}
