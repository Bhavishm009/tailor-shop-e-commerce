import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { generateSystemPasswordHash } from "@/lib/auth-utils"
import { normalizeIndianPhone, validateIndianMobile } from "@/lib/validation"
import { issuePasskeyLoginToken } from "@/lib/passkey-login-store"
import { getAuthSecret } from "@/lib/auth-secret"
import { signMobileToken } from "@/lib/mobile-auth"
import { getEffectivePermissionsForUser } from "@/lib/permissions"
import { getDashboardByRole, ROLE_LABELS } from "@/lib/role-routes"

export async function POST(request: NextRequest) {
  try {
    const { email, name, phone, dateOfBirth } = await request.json()
    const normalizedEmail = String(email || "").trim().toLowerCase()

    if (!normalizedEmail || !name || !phone || !dateOfBirth) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (!validateIndianMobile(phone)) {
      return NextResponse.json({ error: "Valid Indian mobile number is required" }, { status: 400 })
    }

    // Check if user exists
    const existingUser = await db.user.findUnique({
      where: { email: normalizedEmail },
    })

    if (existingUser) {
      return NextResponse.json({ error: "Email already registered" }, { status: 400 })
    }

    const parsedDob = new Date(dateOfBirth)
    if (Number.isNaN(parsedDob.getTime())) {
      return NextResponse.json({ error: "Invalid date of birth" }, { status: 400 })
    }

    const hashedPassword = await generateSystemPasswordHash()

    const user = await db.user.create({
      data: {
        email: normalizedEmail,
        name: String(name).trim(),
        password: hashedPassword,
        phone: normalizeIndianPhone(phone),
        role: "CUSTOMER",
        dateOfBirth: parsedDob,
      },
    })

    const secret = getAuthSecret()
    const [loginToken, mobileToken, permissions] = await Promise.all([
      Promise.resolve(issuePasskeyLoginToken({ userId: user.id, email: user.email })),
      secret
        ? signMobileToken(
            {
              id: user.id,
              email: user.email,
              name: user.name,
              role: "CUSTOMER",
              tenantId: user.tenantId || null,
              image: user.profileImage || null,
            },
            secret,
          )
        : Promise.resolve(null),
      getEffectivePermissionsForUser(user.id, "CUSTOMER"),
    ])

    return NextResponse.json(
      {
        message: "Account created! Signing you in...",
        loginToken,
        token: mobileToken,
        permissions,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          roleLabel: ROLE_LABELS.CUSTOMER,
          dashboardRoute: getDashboardByRole("CUSTOMER"),
          phone: user.phone,
          profileImage: user.profileImage,
          tenantId: user.tenantId,
          tenantName: null,
        },
      },
      { status: 201 },
    )
  } catch (error) {
    console.error("[auth/signup]", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
