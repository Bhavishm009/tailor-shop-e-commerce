import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { generateDefaultUserPassword, hashPassword } from "@/lib/auth-utils"
import { sendUserCredentialsEmail } from "@/lib/email"
import { sendWhatsAppCredentialsMessage } from "@/lib/whatsapp"
import { ALL_ROLES, BUSINESS_ROLES, type AppRole } from "@/lib/role-routes"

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
          ? { role: roleFilter as AppRole }
          : { role: { in: BUSINESS_ROLES } }),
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
        createdAt: true,
      },
      take: 250,
    })

    return NextResponse.json(users)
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
      password?: string
    }

    const name = body.name?.trim()
    const email = body.email?.trim().toLowerCase()
    const rawPassword = body.password?.trim()
    const defaultPassword = rawPassword || generateDefaultUserPassword()
    const role = body.role

    if (!name || !email || defaultPassword.length < 6 || !role || !BUSINESS_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Name, valid email, and business role are required (password min 6 chars if provided)." },
        { status: 400 },
      )
    }

    const existing = await db.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: "User with this email already exists." }, { status: 409 })
    }

    const passwordHash = await hashPassword(defaultPassword)
    const created = await db.user.create({
      data: {
        name,
        email,
        phone: body.phone?.trim() || null,
        role,
        password: passwordHash,
        mustChangePassword: !rawPassword,
        ...(role === "TAILOR" || role === "CUTTER"
          ? {
              tailorProfile: {
                create: {
                  bio: role === "CUTTER" ? "Master cutter" : "Atelier specialist tailor",
                  specializations: role === "CUTTER" ? "Pattern & Cutting" : "Custom Stitching",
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
        createdAt: true,
      },
    })

    const siteUrl = resolveSiteUrl(request)
    const loginUrl = `${siteUrl}/login`
    const encodedCreds = Buffer.from(JSON.stringify({ e: created.email, p: defaultPassword }), "utf8").toString("base64url")
    const embeddedLoginUrl = `${loginUrl}?c=${encodedCreds}`

    const [whatsappResult, emailSent] = await Promise.all([
      created.phone
        ? sendWhatsAppCredentialsMessage({
            toPhone: created.phone,
            name: created.name,
            email: created.email,
            defaultPassword,
            loginUrl,
            embeddedLoginUrl,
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
