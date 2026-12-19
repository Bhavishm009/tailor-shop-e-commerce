import { NextResponse } from "next/server"
import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

const getCachedAccountantOverview = unstable_cache(
  async () => {
    const [ecommerceAgg, stitchingAgg, pendingAgg, approvedAgg, paidAgg, recentPayments] = await Promise.all([
      db.order.aggregate({ _sum: { totalAmount: true }, _count: { id: true } }),
      db.stitchingOrder.aggregate({ _sum: { price: true }, _count: { id: true } }),
      db.assignment.aggregate({ where: { payoutStatus: "PENDING" }, _sum: { payoutAmount: true }, _count: { id: true } }),
      db.assignment.aggregate({ where: { payoutStatus: "APPROVED" }, _sum: { payoutAmount: true }, _count: { id: true } }),
      db.assignment.aggregate({ where: { payoutStatus: "PAID" }, _sum: { payoutAmount: true }, _count: { id: true } }),
      db.payment.findMany({
        orderBy: { createdAt: "desc" },
        take: 15,
        include: {
          customer: { select: { name: true, email: true } },
        },
      }),
    ])

    const ecommerceRevenue = ecommerceAgg._sum.totalAmount ?? 0
    const stitchingRevenue = stitchingAgg._sum.price ?? 0

    return {
      ecommerceRevenue,
      ecommerceCount: ecommerceAgg._count.id,
      stitchingRevenue,
      stitchingCount: stitchingAgg._count.id,
      totalRevenue: ecommerceRevenue + stitchingRevenue,
      pendingPayoutAmount: pendingAgg._sum.payoutAmount ?? 0,
      pendingPayoutCount: pendingAgg._count.id,
      approvedPayoutAmount: approvedAgg._sum.payoutAmount ?? 0,
      paidPayoutAmount: paidAgg._sum.payoutAmount ?? 0,
      recentPayments,
    }
  },
  ["accountant-overview"],
  { revalidate: 20, tags: ["accountant-overview"] },
)

export async function GET() {
  try {
    const { response } = await requireRole("ACCOUNTANT")
    if (response) return response

    const data = await getCachedAccountantOverview()
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, max-age=15, stale-while-revalidate=60" },
    })
  } catch (error) {
    console.error("[accountant/overview]", error)
    return NextResponse.json({ error: "Failed to load financial overview" }, { status: 500 })
  }
}
