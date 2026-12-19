import { NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"

export async function GET() {
  try {
    const { response } = await requireRole("ACCOUNTANT")
    if (response) return response

    const assignments = await db.assignment.findMany({
      orderBy: { assignedAt: "desc" },
      take: 150,
      include: {
        tailor: { select: { id: true, name: true, email: true } },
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

    return NextResponse.json(assignments)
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
