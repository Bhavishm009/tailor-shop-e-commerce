import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { hasRoleAccess, type AppRole } from "@/lib/role-routes"
import { getEffectivePermissionsForUser, type PermissionAction } from "@/lib/permissions"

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

export async function requirePermission(moduleKey: string, action: PermissionAction) {
  const { session, response } = await requireAuth()
  if (response || !session) {
    return { session: null, response }
  }

  const perms = await getEffectivePermissionsForUser(session.user.id, session.user.role as AppRole)
  const flags = perms[moduleKey]
  const allowed = flags
    ? action === "view"
      ? flags.canView
      : action === "add"
        ? flags.canAdd
        : action === "edit"
          ? flags.canEdit
          : flags.canDelete
    : false

  if (!allowed) {
    return {
      session: null,
      response: NextResponse.json({ error: `Forbidden: missing ${moduleKey}:${action} permission` }, { status: 403 }),
    }
  }

  return { session, response: null }
}

export async function requireRolePermission(
  _role: AppRole | AppRole[],
  moduleKey: string,
  action: PermissionAction,
) {
  return requirePermission(moduleKey, action)
}
