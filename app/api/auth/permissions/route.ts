import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/api-auth"
import { getEffectivePermissionsForUser } from "@/lib/permissions"
import { ALL_ROLES, type AppRole } from "@/lib/role-routes"

export async function GET() {
  try {
    const { session, response } = await requireAuth()
    if (response || !session) return response

    const role = session.user.role as AppRole
    if (!ALL_ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid role session. Please sign in again." }, { status: 401 })
    }

    const permissions = await getEffectivePermissionsForUser(session.user.id, role)
    return NextResponse.json(
      {
        role: session.user.role,
        userId: session.user.id,
        permissions,
      },
      {
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
        },
      },
    )
  } catch (error) {
    console.error("[auth/permissions]", error)
    return NextResponse.json({ error: "Failed to load permissions" }, { status: 500 })
  }
}
