import { NextResponse } from "next/server"
import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

const getCachedCareOverview = unstable_cache(
  async () => {
    const [openComplaints, inReviewComplaints, resolvedComplaints, activeChats, pendingStitching, pendingReadyMade] =
      await Promise.all([
        db.returnComplaint.count({ where: { status: "OPEN" } }),
        db.returnComplaint.count({ where: { status: "IN_REVIEW" } }),
        db.returnComplaint.count({ where: { status: "RESOLVED" } }),
        db.orderConversation.count(),
        db.stitchingOrder.count({ where: { status: { in: ["PENDING", "ASSIGNED", "STITCHING", "QC"] } } }),
        db.order.count({ where: { status: { in: ["PENDING", "CONFIRMED", "PROCESSING"] } } }),
      ])

    return {
      openComplaints,
      inReviewComplaints,
      resolvedComplaints,
      activeChats,
      pendingStitching,
      pendingReadyMade,
    }
  },
  ["customer-care-overview"],
  { revalidate: 20, tags: ["customer-care-overview"] },
)

export async function GET() {
  try {
    const { response } = await requireRole("CUSTOMER_CARE")
    if (response) return response

    const data = await getCachedCareOverview()
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "private, max-age=10, stale-while-revalidate=30",
      },
    })
  } catch (error) {
    console.error("[customer-care/overview]", error)
    return NextResponse.json({ error: "Failed to load customer care overview" }, { status: 500 })
  }
}
