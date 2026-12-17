import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { emitToUser } from "@/lib/realtime-server"
import { generateDefaultUserPassword, hashPassword } from "@/lib/auth-utils"
import { sendUserCredentialsEmail } from "@/lib/email"
import { sendWhatsAppCredentialsMessage } from "@/lib/whatsapp"
import { BUSINESS_ROLES, type AppRole } from "@/lib/role-routes"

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

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requirePermission("roles_permissions", "edit")
    if (response || !session) return response

    const { id } = await params
    const body = (await request.json()) as {
      role?: AppRole
      name?: string
      email?: string
      phone?: string
      password?: string
      generatePassword?: boolean
    }

    if (body.role && !BUSINESS_ROLES.includes(body.role)) {
      return NextResponse.json({ error: "Invalid business role" }, { status: 400 })
    }

    if (id === session.user.id && body.role && body.role !== "ADMIN") {
      return NextResponse.json({ error: "Cannot demote your own Admin account." }, { status: 400 })
    }

    const generatedPassword = body.generatePassword ? generateDefaultUserPassword() : null
    const passwordToSet = generatedPassword || (body.password?.trim() || null)

    if (passwordToSet && passwordToSet.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 })
    }

    const data: Record<string, unknown> = {}
    if (body.role) data.role = body.role
    if (body.name?.trim()) data.name = body.name.trim()
    if (body.email?.trim()) data.email = body.email.trim().toLowerCase()
    if (body.phone !== undefined) data.phone = body.phone.trim() || null
    if (passwordToSet) {
      data.password = await hashPassword(passwordToSet)
      if (generatedPassword) {
        data.mustChangePassword = true
      }
    }

    const updated = await db.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    })

    if (body.role === "TAILOR" || body.role === "CUTTER") {
      await db.tailorProfile.upsert({
        where: { userId: id },
        create: {
          userId: id,
          bio: body.role === "CUTTER" ? "Master cutter" : "Atelier specialist tailor",
          specializations: body.role === "CUTTER" ? "Pattern & Cutting" : "Custom Stitching",
          isActive: true,
        },
        update: {},
      })
    }

    if (body.role) {
      emitToUser(id, "permissions:updated", { scope: "user", userId: id })
    }

    if (!passwordToSet) {
      return NextResponse.json(updated)
    }

    const siteUrl = resolveSiteUrl(request)
    const loginUrl = `${siteUrl}/login`
    const encodedCreds = Buffer.from(JSON.stringify({ e: updated.email, p: passwordToSet }), "utf8").toString("base64url")
    const embeddedLoginUrl = `${loginUrl}?c=${encodedCreds}`

    const [whatsappResult, emailSent] = await Promise.all([
      updated.phone
        ? sendWhatsAppCredentialsMessage({
            toPhone: updated.phone,
            name: updated.name,
            email: updated.email,
            defaultPassword: passwordToSet,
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
        to: updated.email,
        name: updated.name,
        defaultPassword: passwordToSet,
        loginUrl,
        embeddedLoginUrl,
      }).catch((err) => {
        console.error("[admin/roles/patch-email]", err)
        return false
      }),
    ])

    return NextResponse.json({
      ...updated,
      defaultPassword: passwordToSet,
      loginUrl,
      embeddedLoginUrl,
      emailSent: Boolean(emailSent),
      whatsappUrl: whatsappResult.whatsappUrl,
      whatsappMobileUrl: whatsappResult.whatsappMobileUrl,
      whatsappSent: whatsappResult.sent,
      whatsappSender: whatsappResult.senderNumber,
    })
  } catch (error) {
    console.error("[admin/roles/patch]", error)
    return NextResponse.json({ error: "Failed to update business user" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requirePermission("roles_permissions", "delete")
    if (response || !session) return response

    const { id } = await params
    if (id === session.user.id) {
      return NextResponse.json({ error: "Cannot delete your own account." }, { status: 400 })
    }

    await db.user.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[admin/roles/delete]", error)
    return NextResponse.json({ error: "Failed to delete business user" }, { status: 500 })
  }
}
