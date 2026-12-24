import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getAuthSecret } from "@/lib/auth-secret"
import { extractBearerToken, signMobileToken, verifyMobileToken } from "@/lib/mobile-auth"
import { getEffectivePermissionsForUser } from "@/lib/permissions"
import { formatRolesLabel, getDashboardByRole, normalizeUserRoles, ROLE_LABELS, type AppRole } from "@/lib/role-routes"

/**
 * Refreshes a mobile biometric vault session & permissions cleanly.
 */
export async function POST(request: Request) {
  try {
    const bearer = extractBearerToken(request.headers.get("authorization"))
    const secret = getAuthSecret()
    if (!bearer || !secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const decoded = await verifyMobileToken(bearer, secret)
    if (!decoded) {
      return NextResponse.json({ error: "Saved biometric session expired. Please sign in again." }, { status: 401 })
    }

    const user = await db.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        roles: true,
        phone: true,
        profileImage: true,
        tenantId: true,
        tenant: { select: { name: true } },
      },
    })
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 401 })
    }

    const role = user.role as AppRole
    const userRoles = normalizeUserRoles(user.role, user.roles)
    const [token, permissions] = await Promise.all([
      signMobileToken(
        {
          id: user.id,
          email: user.email || null,
          phone: user.phone || null,
          name: user.name,
          role,
          roles: userRoles,
          tenantId: user.tenantId || null,
          image: user.profileImage || null,
        },
        secret,
      ),
      getEffectivePermissionsForUser(user.id, userRoles),
    ])

    return NextResponse.json({
      token,
      user: {
        id: user.id,
        email: user.email || "",
        name: user.name,
        role,
        roles: userRoles,
        roleLabel: formatRolesLabel(role, userRoles),
        roleLabels: userRoles.map((r) => ROLE_LABELS[r] ?? r),
        dashboardRoute: getDashboardByRole(role),
        phone: user.phone,
        profileImage: user.profileImage,
        tenantId: user.tenantId,
        tenantName: user.tenant?.name || null,
      },
      permissions,
    })
  } catch (error) {
    console.error("[auth/biometric-refresh]", error)
    return NextResponse.json({ error: "Failed to refresh biometric session" }, { status: 500 })
  }
}
