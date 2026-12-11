import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

export async function GET() {
  try {
    const { response } = await requireRole("CUSTOMER_CARE")
    if (response) return response

    const complaints = await db.returnComplaint.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        raisedBy: { select: { id: true, name: true, email: true, role: true } },
        handledBy: { select: { id: true, name: true } },
        stitchingOrder: {
          select: {
            id: true,
            stitchingService: true,
            status: true,
            price: true,
          },
        },
      },
    })

    return NextResponse.json(complaints)
  } catch (error) {
    console.error("[customer-care/complaints]", error)
    return NextResponse.json({ error: "Failed to load complaints" }, { status: 500 })
  }
}
