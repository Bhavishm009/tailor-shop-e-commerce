import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { generateDefaultUserPassword, hashPassword } from "@/lib/auth-utils"
import { sendUserCredentialsEmail } from "@/lib/email"
import { sendWhatsAppCredentialsMessage } from "@/lib/whatsapp"
import { normalizeIndianPhone, validateIndianMobile } from "@/lib/validation"
import { ALL_ROLES, normalizeUserRoles, pickPrimaryRole, type AppRole } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

export async function GET(request: Request) {
  try {
    const { response } = await requirePermission("users", "view")
    if (response) return response

    const { searchParams } = new URL(request.url)
    const role = searchParams.get("role")

    const whereClause = role && ALL_ROLES.includes(role as AppRole) ? roleWhere(role as AppRole) : {}

    const users = await db.user.findMany({
      where: whereClause,
      include: {
        tailorProfile: {
          select: {
            isActive: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    return NextResponse.json(
      users.map((user) => {
        const roles = normalizeUserRoles(user.role, user.roles)
        const hasCraftRole = roles.includes("TAILOR") || roles.includes("CUTTER")
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          dateOfBirth: user.dateOfBirth,
          role: user.role,
          roles,
          status: hasCraftRole ? (user.tailorProfile?.isActive ? "active" : "inactive") : "active",
          createdAt: user.createdAt,
        }
      }),
    )
  } catch (error) {
    console.error("[admin/users/get]", error)
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 })
  }
}

type AddressPayload = {
  label?: string
  street?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
  latitude?: number | null
  longitude?: number | null
  isDefault?: boolean
}

function asCoord(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

export async function POST(request: Request) {
  try {
    const { session, response } = await requirePermission("users", "add")
    if (response || !session) return response

    const body = (await request.json()) as {
      name?: string
      email?: string
      phone?: string
      role?: AppRole
      roles?: AppRole[]
      dateOfBirth?: string
      address?: AddressPayload
      addresses?: AddressPayload[]
      measurement?: {
        name?: string
        serviceKey?: string
        measurementType?: string
        measurementData?: Record<string, number | string | null>
        notes?: string
        chest?: number | string
        waist?: number | string
        hip?: number | string
        shoulder?: number | string
        sleeveLength?: number | string
        garmentLength?: number | string
      }
      measurements?: Array<{
        name?: string
        serviceKey?: string
        measurementType?: string
        measurementData?: Record<string, number | string | null>
        notes?: string
        chest?: number | string
        waist?: number | string
        hip?: number | string
        shoulder?: number | string
        sleeveLength?: number | string
        garmentLength?: number | string
      }>
    }

    const name = body.name?.trim() || ""
    const email = body.email?.trim().toLowerCase() || ""
    const phone = body.phone?.trim() || ""
    const rawRoles = Array.isArray(body.roles) ? body.roles.filter((r) => ALL_ROLES.includes(r)) : []
    const requestedSingleRole = body.role && ALL_ROLES.includes(body.role) ? body.role : undefined
    const roles = normalizeUserRoles(requestedSingleRole || rawRoles[0] || "CUSTOMER", rawRoles)
    const role = pickPrimaryRole(roles, requestedSingleRole)

    if (!name || !email || !phone) {
      return NextResponse.json({ error: "Name, email and phone are required" }, { status: 400 })
    }

    if (!validateIndianMobile(phone)) {
      return NextResponse.json({ error: "Valid Indian mobile number is required" }, { status: 400 })
    }

    let parsedDob: Date | null = null
    if (body.dateOfBirth) {
      parsedDob = new Date(body.dateOfBirth)
      if (Number.isNaN(parsedDob.getTime())) {
        return NextResponse.json({ error: "Invalid date of birth" }, { status: 400 })
      }
    }

    const rawAddressList: AddressPayload[] = [
      ...(Array.isArray(body.addresses) ? body.addresses : []),
      ...(body.address ? [body.address] : []),
    ]
    const validAddresses: Array<{
      label: string | null
      street: string
      city: string
      state: string
      postalCode: string
      country: string
      latitude: number | null
      longitude: number | null
      isDefault: boolean
    }> = []

    for (const addr of rawAddressList) {
      const hasAny = [addr?.street, addr?.city, addr?.state, addr?.postalCode, addr?.country].some(
        (v) => typeof v === "string" && v.trim().length > 0,
      )
      if (!hasAny) continue
      const complete =
        typeof addr.street === "string" &&
        typeof addr.city === "string" &&
        typeof addr.state === "string" &&
        typeof addr.postalCode === "string" &&
        typeof addr.country === "string" &&
        addr.street.trim() &&
        addr.city.trim() &&
        addr.state.trim() &&
        addr.postalCode.trim() &&
        addr.country.trim()
      if (!complete) {
        return NextResponse.json({ error: "Provide complete address or leave it empty." }, { status: 400 })
      }
      if (!/^\d{6}$/.test(addr.postalCode!.trim())) {
        return NextResponse.json({ error: "PIN code must be 6 digits" }, { status: 400 })
      }
      validAddresses.push({
        label: addr.label?.trim() || null,
        street: addr.street!.trim(),
        city: addr.city!.trim(),
        state: addr.state!.trim(),
        postalCode: addr.postalCode!.trim(),
        country: addr.country!.trim(),
        latitude: asCoord(addr.latitude),
        longitude: asCoord(addr.longitude),
        isDefault: Boolean(addr.isDefault),
      })
    }

    if (validAddresses.length > 0 && !validAddresses.some((a) => a.isDefault)) {
      validAddresses[0].isDefault = true
    }

    const existing = await db.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: "Email already registered" }, { status: 400 })
    }

    const defaultPassword = generateDefaultUserPassword()
    const hashedPassword = await hashPassword(defaultPassword)
    const user = await db.$transaction(async (tx) => {
      const asNumber = (value: unknown) => {
        const parsed = Number(value)
        return Number.isFinite(parsed) ? parsed : undefined
      }
      let createdMeasurementId: string | null = null
      const createdMeasurementIds: string[] = []

      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          phone: normalizeIndianPhone(phone),
          role,
          roles,
          dateOfBirth: parsedDob,
          mustChangePassword: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          roles: true,
          dateOfBirth: true,
          createdAt: true,
        },
      })

      if (roles.includes("TAILOR") || roles.includes("CUTTER")) {
        await tx.tailorProfile.create({
          data: {
            userId: createdUser.id,
            bio: roles.includes("CUTTER") && !roles.includes("TAILOR") ? "Master cutter" : "Atelier specialist tailor",
            specializations: roles.includes("CUTTER") && !roles.includes("TAILOR") ? "Pattern & Cutting" : "Custom Stitching",
          },
        })
      }

      if (validAddresses.length > 0) {
        let defaultAssigned = false
        for (const addr of validAddresses) {
          const isDef = addr.isDefault && !defaultAssigned
          if (isDef) defaultAssigned = true
          await tx.address.create({
            data: {
              userId: createdUser.id,
              label: addr.label,
              street: addr.street,
              city: addr.city,
              state: addr.state,
              postalCode: addr.postalCode,
              country: addr.country,
              latitude: addr.latitude,
              longitude: addr.longitude,
              isDefault: isDef,
            },
          })
        }
      }

      const incomingMeasurements = [
        ...(Array.isArray(body.measurements) ? body.measurements : []),
        ...(body.measurement ? [body.measurement] : []),
      ].filter((m) => Boolean(m?.name?.trim()))

      if ((roles.includes("CUSTOMER") || createdUser.role === "CUSTOMER") && incomingMeasurements.length > 0) {
        for (const itemMeas of incomingMeasurements) {
          const measurementData = itemMeas.measurementData || {}
          const measurement = await tx.measurement.create({
            data: {
              userId: createdUser.id,
              name: itemMeas.name!.trim(),
              notes: itemMeas.notes?.trim() || "Added and verified by admin",
              isVerified: true,
              source: "ADMIN",
              verifiedByAdminId: session.user.id,
              verifiedAt: new Date(),
              measurementType: itemMeas.measurementType || null,
              measurementData,
              chest: asNumber(itemMeas.chest ?? measurementData.chest),
              waist: asNumber(itemMeas.waist ?? measurementData.waist),
              hip: asNumber(itemMeas.hip ?? measurementData.hip),
              shoulder: asNumber(itemMeas.shoulder ?? measurementData.shoulder),
              sleeveLength: asNumber(itemMeas.sleeveLength ?? measurementData.sleeveLength),
              garmentLength: asNumber(itemMeas.garmentLength ?? measurementData.garmentLength),
            },
          })
          createdMeasurementIds.push(measurement.id)
        }
        createdMeasurementId = createdMeasurementIds[0] ?? null
      }

      return {
        ...createdUser,
        createdMeasurementId,
        createdMeasurementIds,
      }
    })

    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
    const forwardedHost =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim()
    const requestOrigin = forwardedHost
      ? `${forwardedProto || (forwardedHost.startsWith("localhost") || forwardedHost.startsWith("127.0.0.1") ? "http" : "https")}://${forwardedHost}`
      : new URL(request.url).origin
    const siteUrl = (
      requestOrigin ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXTAUTH_URL ||
      ""
    ).replace(/\/+$/, "")
    const loginUrl = `${siteUrl}/login`
    const encodedCreds = Buffer.from(
      JSON.stringify({ e: user.email, p: defaultPassword }),
      "utf8",
    ).toString("base64url")
    const embeddedLoginUrl = `${loginUrl}?c=${encodedCreds}`

    const appDownloadUrl = `${siteUrl}/api/app-release/download`

    const [whatsappResult, emailSent] = await Promise.all([
      sendWhatsAppCredentialsMessage({
        toPhone: user.phone || phone,
        name: user.name,
        email: user.email,
        defaultPassword,
        loginUrl,
        embeddedLoginUrl,
        roles: user.roles,
        appDownloadUrl,
      }),
      sendUserCredentialsEmail({
        to: user.email,
        name: user.name,
        defaultPassword,
        loginUrl,
        embeddedLoginUrl,
      }).catch((err) => {
        console.error("[admin/users/email]", err)
        return false
      }),
    ])

    return NextResponse.json(
      {
        ...user,
        defaultPassword,
        loginUrl,
        embeddedLoginUrl,
        emailSent: Boolean(emailSent),
        whatsappUrl: whatsappResult.whatsappUrl,
        whatsappMobileUrl: whatsappResult.whatsappMobileUrl,
        whatsappSent: whatsappResult.sent,
        whatsappProvider: whatsappResult.provider,
        whatsappSender: whatsappResult.senderNumber,
        whatsappMessage: whatsappResult.message,
      },
      { status: 201 },
    )
  } catch (error) {
    console.error("[admin/users/post]", error)
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 })
  }
}
