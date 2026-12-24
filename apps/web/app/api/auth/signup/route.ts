import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { generateSystemPasswordHash } from "@/lib/auth-utils"
import { normalizeIndianPhone, validateEmail, validateIndianMobile } from "@/lib/validation"
import { issuePasskeyLoginToken } from "@/lib/passkey-login-store"
import { getAuthSecret } from "@/lib/auth-secret"
import { signMobileToken } from "@/lib/mobile-auth"
import { getEffectivePermissionsForUser } from "@/lib/permissions"
import { getDashboardByRole, ROLE_LABELS } from "@/lib/role-routes"
import { findExistingUserConflict } from "@/lib/user-lookup"

export async function POST(request: NextRequest) {
  try {
    const { email, name, phone, dateOfBirth } = await request.json()
    const normalizedEmail = String(email || "").trim().toLowerCase()
    const trimmedName = String(name || "").trim()
    const rawPhone = String(phone || "").trim()

    if (!trimmedName || !rawPhone) {
      return NextResponse.json({ error: "Full name and 10-digit mobile number are required." }, { status: 400 })
    }

    if (normalizedEmail && !validateEmail(normalizedEmail)) {
      return NextResponse.json({ error: "Enter a valid email address or leave email blank." }, { status: 400 })
    }

    if (!validateIndianMobile(rawPhone)) {
      return NextResponse.json({ error: "Valid 10-digit Indian mobile number is required." }, { status: 400 })
    }

    const normalizedPhone = normalizeIndianPhone(rawPhone)
    const conflict = await findExistingUserConflict({
      email: normalizedEmail || null,
      phone: normalizedPhone,
    })

    if (conflict) {
      return NextResponse.json({ error: conflict }, { status: 400 })
    }

    let parsedDob: Date | null = null
    if (dateOfBirth !== undefined && dateOfBirth !== null && String(dateOfBirth).trim() !== "") {
      const candidate = new Date(String(dateOfBirth).trim())
      if (Number.isNaN(candidate.getTime())) {
        return NextResponse.json({ error: "Invalid date of birth" }, { status: 400 })
      }
      parsedDob = candidate
    }

    const hashedPassword = await generateSystemPasswordHash()

    const user = await db.user.create({
      data: {
        email: normalizedEmail || null,
        name: trimmedName,
        password: hashedPassword,
        phone: normalizedPhone,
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
              email: user.email || null,
              phone: user.phone || null,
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
          email: user.email || "",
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
