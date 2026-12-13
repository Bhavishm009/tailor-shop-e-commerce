import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { emitToUser } from "@/lib/realtime-server"
import { hashPassword } from "@/lib/auth-utils"
import { ALL_ROLES, type AppRole } from "@/lib/role-routes"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireRole("ADMIN")
    if (response || !session) return response

    const { id } = await params
    const body = (await request.json()) as {
      role?: AppRole
      name?: string
      phone?: string
      password?: string
    }

    if (body.role && !ALL_ROLES.includes(body.role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 })
    }

    if (id === session.user.id && body.role && body.role !== "ADMIN") {
      return NextResponse.json({ error: "Cannot demote your own Admin account." }, { status: 400 })
    }

    const data: Record<string, unknown> = {}
    if (body.role) data.role = body.role
    if (body.name?.trim()) data.name = body.name.trim()
    if (body.phone !== undefined) data.phone = body.phone.trim() || null
    if (body.password && body.password.trim().length >= 6) {
      data.password = await hashPassword(body.password.trim())
    }

    const updated = await db.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    })

    if (body.role === "TAILOR") {
      await db.tailorProfile.upsert({
        where: { userId: id },
        create: {
          userId: id,
          bio: "Atelier specialist tailor",
          specializations: "Custom Stitching",
          isActive: true,
        },
        update: {},
      })
    }

    if (body.role) {
      emitToUser(id, "permissions:updated", { scope: "user", userId: id })
    }

    return NextResponse.json(updated)
  } catch (error) {
    console.error("[admin/roles/patch]", error)
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 })
  }
}
