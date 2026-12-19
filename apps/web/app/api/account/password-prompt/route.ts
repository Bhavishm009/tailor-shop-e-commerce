import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/auth"
import { db } from "@/lib/db"
import { hashPassword } from "@/lib/auth-utils"

export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ mustChangePassword: false })
    }

    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: { mustChangePassword: true },
    })

    return NextResponse.json({
      mustChangePassword: Boolean(user?.mustChangePassword),
    })
  } catch (error) {
    console.error("[account/password-prompt/get]", error)
    return NextResponse.json({ mustChangePassword: false })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: "skip" | "change"
      newPassword?: string
      confirmPassword?: string
    }

    if (body.action === "skip") {
      await db.user.update({
        where: { id: session.user.id },
        data: { mustChangePassword: false },
      })
      return NextResponse.json({ ok: true, skipped: true })
    }

    if (body.action === "change") {
      const newPassword = body.newPassword || ""
      const confirmPassword = body.confirmPassword || ""

      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: "Password must be at least 8 characters long." },
          { status: 400 },
        )
      }
      if (newPassword !== confirmPassword) {
        return NextResponse.json(
          { error: "Passwords do not match." },
          { status: 400 },
        )
      }

      const hashedPassword = await hashPassword(newPassword)
      await db.user.update({
        where: { id: session.user.id },
        data: {
          password: hashedPassword,
          mustChangePassword: false,
        },
      })
      return NextResponse.json({ ok: true, changed: true })
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (error) {
    console.error("[account/password-prompt/post]", error)
    return NextResponse.json({ error: "Failed to update password preference" }, { status: 500 })
  }
}
