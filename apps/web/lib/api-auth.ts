import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { getAuthSecret } from "@/lib/auth-secret"
import { extractBearerToken, verifyMobileToken } from "@/lib/mobile-auth"
import { hasRoleAccess, normalizeUserRoles, type AppRole } from "@/lib/role-routes"
import { getEffectivePermissionsForUser, type PermissionAction } from "@/lib/permissions"
import { db } from "@/lib/db"

export async function requireAuth() {
  const session = await auth()
  if (session?.user?.id && session.user.role) {
    return { session, response: null }
  }

  try {
    const reqHeaders = await headers()
    const bearer = extractBearerToken(reqHeaders.get("authorization"))
    if (bearer) {
      const mobileUser = await verifyMobileToken(bearer, getAuthSecret())
      if (mobileUser) {
        return {
          session: {
            user: {
              id: mobileUser.id,
              email: mobileUser.email,
              name: mobileUser.name,
              role: mobileUser.role,
              roles: normalizeUserRoles(mobileUser.role, mobileUser.roles),
              tenantId: mobileUser.tenantId,
              image: mobileUser.image,
            },
            expires: new Date(mobileUser.exp * 1000).toISOString(),
          },
          response: null,
        }
      }
    }
  } catch {
    // fallback to unauthorized when headers() unavailable
  }

  return {
    session: null,
    response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
  }
}

export async function requireRole(role: AppRole | AppRole[]) {
  const { session, response } = await requireAuth()
  if (response || !session) {
    return { session: null, response }
  }

  let effectiveRoles = normalizeUserRoles(
    session.user.role,
    (session.user as { roles?: AppRole[] }).roles,
  )
  if (!hasRoleAccess(effectiveRoles, role)) {
    const freshUser = await db.user
      .findUnique({
        where: { id: session.user.id },
        select: { role: true, roles: true },
      })
      .catch(() => null)
    if (freshUser) {
      effectiveRoles = normalizeUserRoles(freshUser.role, freshUser.roles)
    }
  }

  if (!hasRoleAccess(effectiveRoles, role)) {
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

  const userRoles = normalizeUserRoles(
    session.user.role,
    (session.user as { roles?: AppRole[] }).roles,
  )
  const perms = await getEffectivePermissionsForUser(session.user.id, userRoles)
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
