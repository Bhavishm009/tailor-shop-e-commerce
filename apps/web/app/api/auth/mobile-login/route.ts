import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { verifyPassword } from "@/lib/auth-utils"
import { verifyAndConsumeLoginOtp } from "@/lib/otp-store"
import { getAuthSecret } from "@/lib/auth-secret"
import { signMobileToken } from "@/lib/mobile-auth"
import { getEffectivePermissionsForUser } from "@/lib/permissions"
import { ALL_ROLES, formatRolesLabel, getDashboardByRole, normalizeUserRoles, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { getUserOtpTargetKey, resolveUserByIdentifier } from "@/lib/user-lookup"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      mode?: "password" | "otp"
      email?: string
      identifier?: string
      password?: string
      otp?: string
    }

    const identifier = body.identifier?.trim() || body.email?.trim() || ""
    const mode = body.mode === "otp" || (body.otp && !body.password) ? "otp" : "password"

    if (!identifier) {
      return NextResponse.json({ error: "Mobile number or email is required." }, { status: 400 })
    }

    const matched = await resolveUserByIdentifier(identifier)
    const user = matched
      ? await db.user.findUnique({
          where: { id: matched.id },
          select: {
            id: true,
            email: true,
            name: true,
            password: true,
            role: true,
            roles: true,
            phone: true,
            profileImage: true,
            tenantId: true,
            tenant: { select: { name: true } },
          },
        })
      : null

    if (!user) {
      return NextResponse.json({ error: "Invalid mobile number, email, or credentials." }, { status: 401 })
    }

    if (mode === "otp") {
      const code = body.otp?.trim() || ""
      if (!code) {
        return NextResponse.json({ error: "OTP code is required." }, { status: 400 })
      }
      const otpKey = getUserOtpTargetKey(user)
      const valid =
        (await verifyAndConsumeLoginOtp(otpKey, code)) ||
        (user.email ? await verifyAndConsumeLoginOtp(user.email, code) : false)
      if (!valid) {
        return NextResponse.json({ error: "Invalid or expired OTP code." }, { status: 401 })
      }
    } else {
      const password = body.password || ""
      if (!password) {
        return NextResponse.json({ error: "Password is required." }, { status: 400 })
      }
      const valid = await verifyPassword(password, user.password)
      if (!valid) {
        return NextResponse.json({ error: "Invalid login credentials." }, { status: 401 })
      }
    }

    const role = user.role as AppRole
    const userRoles = normalizeUserRoles(user.role, user.roles)
    if (!ALL_ROLES.includes(role)) {
      return NextResponse.json({ error: "Account role is not active." }, { status: 403 })
    }

    const secret = getAuthSecret()
    if (!secret) {
      return NextResponse.json({ error: "Auth secret is not configured on the server." }, { status: 500 })
    }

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
    console.error("[auth/mobile-login]", error)
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 })
  }
}
