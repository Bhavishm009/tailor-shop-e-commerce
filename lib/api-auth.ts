import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { hasRoleAccess, type AppRole } from "@/lib/role-routes"

export async function requireAuth() {
  const session = await auth()
  if (!session?.user?.id || !session.user.role) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    }
  }

  return { session, response: null }
}

export async function requireRole(role: AppRole | AppRole[]) {
  const { session, response } = await requireAuth()
  if (response || !session) {
    return { session: null, response }
  }

  if (!hasRoleAccess(session.user.role, role)) {
    return {
      session: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    }
  }

  return { session, response: null }
}
