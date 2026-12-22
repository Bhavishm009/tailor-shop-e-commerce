import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { generateDefaultUserPassword, hashPassword } from "@/lib/auth-utils"
import { sendUserCredentialsEmail } from "@/lib/email"
import { sendWhatsAppCredentialsMessage } from "@/lib/whatsapp"
import { ALL_ROLES, BUSINESS_ROLES, normalizeUserRoles, pickPrimaryRole, type AppRole } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

function resolveSiteUrl(request: Request) {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
  const forwardedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim()
  const requestOrigin = forwardedHost
    ? `${forwardedProto || (forwardedHost.startsWith("localhost") || forwardedHost.startsWith("127.0.0.1") ? "http" : "https")}://${forwardedHost}`
    : new URL(request.url).origin
  return (requestOrigin || process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || "").replace(/\/+$/, "")
}

export async function GET(request: Request) {
  try {
    const { response } = await requirePermission("roles_permissions", "view")
    if (response) return response

    const { searchParams } = new URL(request.url)
    const roleFilter = searchParams.get("role")
    const query = searchParams.get("q")?.trim()

    const users = await db.user.findMany({
      where: {
        ...(roleFilter && ALL_ROLES.includes(roleFilter as AppRole)
          ? roleWhere(roleFilter as AppRole)
          : roleWhere(BUSINESS_ROLES)),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { email: { contains: query, mode: "insensitive" } },
                { phone: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        roles: true,
        createdAt: true,
      },
      take: 250,
    })

    return NextResponse.json(
      users.map((u) => ({
        ...u,
        roles: normalizeUserRoles(u.role, u.roles),
      })),
    )
  } catch (error) {
    console.error("[admin/roles/get]", error)
    return NextResponse.json({ error: "Failed to load business users" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { response } = await requirePermission("roles_permissions", "add")
    if (response) return response

    const body = (await request.json()) as {
      name?: string
      email?: string
      phone?: string
      role?: AppRole
      roles?: AppRole[]
      password?: string
    }

    const name = body.name?.trim()
    const email = body.email?.trim().toLowerCase()
    const rawPassword = body.password?.trim()
    const defaultPassword = rawPassword || generateDefaultUserPassword()
    const incomingRoles = Array.isArray(body.roles)
      ? body.roles.filter((r) => ALL_ROLES.includes(r))
      : body.role && ALL_ROLES.includes(body.role)
        ? [body.role]
        : []
    const roles = normalizeUserRoles(body.role || incomingRoles[0], incomingRoles)
    const hasBusinessRole = roles.some((r) => BUSINESS_ROLES.includes(r))
    const role = pickPrimaryRole(roles, body.role)

    if (!name || !email || defaultPassword.length < 6 || incomingRoles.length === 0 || !hasBusinessRole) {
      return NextResponse.json(
        { error: "Name, valid email, and at least one business role are required (password min 6 chars if provided)." },
        { status: 400 },
      )
    }

    const existing = await db.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: "User with this email already exists." }, { status: 409 })
    }

    const passwordHash = await hashPassword(defaultPassword)
    const hasCraftRole = roles.includes("TAILOR") || roles.includes("CUTTER")
    const created = await db.user.create({
      data: {
        name,
        email,
        phone: body.phone?.trim() || null,
        role,
        roles,
        password: passwordHash,
        mustChangePassword: !rawPassword,
        ...(hasCraftRole
          ? {
              tailorProfile: {
                create: {
                  bio: roles.includes("CUTTER") && !roles.includes("TAILOR") ? "Master cutter" : "Atelier specialist tailor",
                  specializations: roles.includes("CUTTER") && !roles.includes("TAILOR") ? "Pattern & Cutting" : "Custom Stitching",
                  isActive: true,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        roles: true,
        createdAt: true,
      },
    })

    const siteUrl = resolveSiteUrl(request)
    const loginUrl = `${siteUrl}/login`
    const appDownloadUrl = `${siteUrl}/api/app-release/download`
    const encodedCreds = Buffer.from(JSON.stringify({ e: created.email, p: defaultPassword }), "utf8").toString("base64url")
    const embeddedLoginUrl = `${loginUrl}?c=${encodedCreds}`
    const normalizedCreatedRoles = normalizeUserRoles(created.role, created.roles)

    const [whatsappResult, emailSent] = await Promise.all([
      created.phone
        ? sendWhatsAppCredentialsMessage({
            toPhone: created.phone,
            name: created.name,
            email: created.email,
            defaultPassword,
            loginUrl,
            embeddedLoginUrl,
            roles: normalizedCreatedRoles,
            appDownloadUrl,
          })
        : Promise.resolve({
            sent: false,
            provider: "wa_web" as const,
            senderNumber: "9970538195",
            whatsappUrl: "",
            whatsappMobileUrl: "",
            message: "",
          }),
      sendUserCredentialsEmail({
        to: created.email,
        name: created.name,
        defaultPassword,
        loginUrl,
        embeddedLoginUrl,
      }).catch((err) => {
        console.error("[admin/roles/email]", err)
        return false
      }),
    ])

    return NextResponse.json(
      {
        ...created,
        roles: normalizeUserRoles(created.role, created.roles),
        defaultPassword,
        loginUrl,
        embeddedLoginUrl,
        emailSent: Boolean(emailSent),
        whatsappUrl: whatsappResult.whatsappUrl,
        whatsappMobileUrl: whatsappResult.whatsappMobileUrl,
        whatsappSent: whatsappResult.sent,
        whatsappSender: whatsappResult.senderNumber,
      },
      { status: 201 },
    )
  } catch (error) {
    console.error("[admin/roles/post]", error)
    return NextResponse.json({ error: "Failed to create business user" }, { status: 500 })
  }
}
