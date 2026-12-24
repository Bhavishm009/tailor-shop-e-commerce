import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"

export async function GET() {
  try {
    const { response } = await requirePermission("stitching_services", "view")
    if (response) return response

    const items = await db.specialRequirement.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    })
    return NextResponse.json(items)
  } catch (error) {
    console.error("[admin/special-requirements/get]", error)
    return NextResponse.json({ error: "Failed to load special requirements" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { response } = await requirePermission("stitching_services", "add")
    if (response) return response

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      description?: string | null
      category?: string | null
      extraPrice?: number
      isActive?: boolean
    }

    const name = body.name?.trim()
    if (!name) {
      return NextResponse.json({ error: "Requirement name is required." }, { status: 400 })
    }

    const extraPrice = Number(body.extraPrice)
    const created = await db.specialRequirement.create({
      data: {
        name,
        description: body.description?.trim() || null,
        category: body.category?.trim() || null,
        extraPrice: Number.isFinite(extraPrice) && extraPrice >= 0 ? extraPrice : 0,
        isActive: body.isActive ?? true,
      },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error("[admin/special-requirements/post]", error)
    return NextResponse.json({ error: "Failed to create special requirement" }, { status: 500 })
  }
}
