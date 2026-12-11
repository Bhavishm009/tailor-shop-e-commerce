import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

export async function GET() {
  try {
    const { response } = await requireRole("CUSTOMER_CARE")
    if (response) return response

    const [customOrders, readyMadeOrders] = await Promise.all([
      db.stitchingOrder.findMany({
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true } },
          assignment: {
            include: {
              tailor: { select: { id: true, name: true } },
            },
          },
        },
      }),
      db.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true } },
          items: {
            include: {
              product: { select: { name: true } },
            },
          },
        },
      }),
    ])

    return NextResponse.json({ customOrders, readyMadeOrders })
  } catch (error) {
    console.error("[customer-care/orders]", error)
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 })
  }
}
