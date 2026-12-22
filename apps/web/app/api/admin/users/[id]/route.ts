import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"

import { ALL_ROLES, normalizeUserRoles, pickPrimaryRole, type AppRole } from "@/lib/role-routes"
import { emitToUser } from "@/lib/realtime-server"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("users", "view")
    if (response) return response

    const { id } = await params
    const user = await db.user.findUnique({
      where: { id },
      include: {
        tailorProfile: true,
      },
    })

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const [customerAddresses, measurements, orders, stitchingOrders] = await Promise.all([
      db.address
        .findMany({
          where: { userId: id },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        })
        .catch(() => []),
      db.measurement
        .findMany({
          where: { userId: id },
          orderBy: { createdAt: "desc" },
        })
        .catch(() => []),
      db.order
        .findMany({
          where: { customerId: id },
          select: {
            id: true,
            status: true,
            totalAmount: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        })
        .catch(() => []),
      db.stitchingOrder
        .findMany({
          where: { customerId: id },
          select: {
            id: true,
            status: true,
            price: true,
            stitchingService: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        })
        .catch(() => []),
    ])

    const summary = {
      readyMadeOrders: orders.length,
      customOrders: stitchingOrders.length,
      readyMadeAmount: orders.reduce((sum, item) => sum + item.totalAmount, 0),
      customAmount: stitchingOrders.reduce((sum, item) => sum + item.price, 0),
      measurements: measurements.length,
      verifiedMeasurements: measurements.filter((item) => item.isVerified).length,
    }

    const roles = normalizeUserRoles(user.role, user.roles)
    const hasCraftRole = roles.includes("TAILOR") || roles.includes("CUTTER")

    return NextResponse.json({
      ...user,
      roles,
      customerAddresses,
      measurements,
      orders,
      stitchingOrders,
      summary,
      status: hasCraftRole ? (user.tailorProfile?.isActive ? "active" : "inactive") : "active",
    })
  } catch (error) {
    console.error("[admin/users/id/get]", error)
    return NextResponse.json({ error: "Failed to load user details" }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requirePermission("users", "edit")
    if (response || !session) return response

    const { id } = await params
    const body = (await request.json()) as {
      role?: AppRole
      roles?: AppRole[]
      isActive?: boolean
    }

    const existing = await db.user.findUnique({
      where: { id },
      include: { tailorProfile: true },
    })

    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const incomingRoles = Array.isArray(body.roles)
      ? body.roles.filter((r) => ALL_ROLES.includes(r))
      : null
    if (incomingRoles && incomingRoles.length === 0) {
      return NextResponse.json({ error: "Select at least one valid role." }, { status: 400 })
    }

    const existingRoles = normalizeUserRoles(existing.role, existing.roles)
    let nextRoles = incomingRoles ? normalizeUserRoles(body.role || incomingRoles[0], incomingRoles) : existingRoles
    if (!incomingRoles && body.role && ALL_ROLES.includes(body.role)) {
      nextRoles = normalizeUserRoles(body.role, [...existingRoles.filter((r) => r !== existing.role), body.role])
    }

    if (id === session.user.id && !nextRoles.includes("ADMIN") && existingRoles.includes("ADMIN")) {
      return NextResponse.json({ error: "Cannot remove ADMIN role from your own account." }, { status: 400 })
    }

    const nextRole = pickPrimaryRole(nextRoles, body.role && nextRoles.includes(body.role) ? body.role : existing.role)

    const updatedUser = await db.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          role: nextRole,
          roles: nextRoles,
        },
      })

      if (nextRoles.includes("TAILOR") || nextRoles.includes("CUTTER") || typeof body.isActive === "boolean") {
        await tx.tailorProfile.upsert({
          where: { userId: id },
          create: {
            userId: id,
            isActive: typeof body.isActive === "boolean" ? body.isActive : true,
          },
          update: {
            isActive: typeof body.isActive === "boolean" ? body.isActive : undefined,
          },
        })
      }

      return user
    })

    emitToUser(id, "permissions:updated", { scope: "user", userId: id })
    return NextResponse.json({
      ...updatedUser,
      roles: normalizeUserRoles(updatedUser.role, updatedUser.roles),
    })
  } catch (error) {
    console.error("[admin/users/id/patch]", error)
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("users", "delete")
    if (response) return response

    const { id } = await params

    const existing = await db.user.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    await db.user.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[admin/users/id/delete]", error)
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 })
  }
}
