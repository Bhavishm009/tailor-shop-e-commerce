import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("stitching_services", "edit")
    if (response) return response

    const { id } = await params
    const existing = await db.specialRequirement.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Special requirement not found" }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      description?: string | null
      category?: string | null
      extraPrice?: number
      isActive?: boolean
    }

    const extraPrice = body.extraPrice !== undefined ? Number(body.extraPrice) : existing.extraPrice
    const updated = await db.specialRequirement.update({
      where: { id },
      data: {
        name: body.name?.trim() || existing.name,
        description: body.description !== undefined ? body.description?.trim() || null : existing.description,
        category: body.category !== undefined ? body.category?.trim() || null : existing.category,
        extraPrice: Number.isFinite(extraPrice) && extraPrice >= 0 ? extraPrice : existing.extraPrice,
        isActive: typeof body.isActive === "boolean" ? body.isActive : existing.isActive,
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error("[admin/special-requirements/patch]", error)
    return NextResponse.json({ error: "Failed to update special requirement" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("stitching_services", "delete")
    if (response) return response

    const { id } = await params
    await db.specialRequirement.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[admin/special-requirements/delete]", error)
    return NextResponse.json({ error: "Failed to delete special requirement" }, { status: 500 })
  }
}
