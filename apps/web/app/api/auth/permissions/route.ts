import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/api-auth"
import { getEffectivePermissionsForUser } from "@/lib/permissions"
import { ALL_ROLES, normalizeUserRoles, type AppRole } from "@/lib/role-routes"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const { session, response } = await requireAuth()
    if (response || !session) return response

    const role = session.user.role as AppRole
    if (!ALL_ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid role session. Please sign in again." }, { status: 401 })
    }

    const freshUser = await db.user
      .findUnique({
        where: { id: session.user.id },
        select: { role: true, roles: true },
      })
      .catch(() => null)
    const userRoles = freshUser
      ? normalizeUserRoles(freshUser.role, freshUser.roles)
      : normalizeUserRoles(role, (session.user as { roles?: AppRole[] }).roles)

    const permissions = await getEffectivePermissionsForUser(session.user.id, userRoles)
    return NextResponse.json(
      {
        role: freshUser?.role || session.user.role,
        roles: userRoles,
        userId: session.user.id,
        permissions,
      },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    )
  } catch (error) {
    console.error("[auth/permissions]", error)
    return NextResponse.json({ error: "Failed to load permissions" }, { status: 500 })
  }
}
