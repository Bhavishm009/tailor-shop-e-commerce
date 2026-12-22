import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { hashPassword } from "@/lib/auth-utils"
import { sendPasswordResetOtpEmail } from "@/lib/email"
import { issuePasswordResetOtp, verifyAndConsumePasswordResetOtp } from "@/lib/otp-store"
import { validateEmail } from "@/lib/validation"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      step?: "request" | "reset"
      email?: string
      otp?: string
      newPassword?: string
    }

    const email = body.email?.trim().toLowerCase() || ""
    if (!email || !validateEmail(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 })
    }

    const isResetStep = body.step === "reset" || (typeof body.otp === "string" && typeof body.newPassword === "string")

    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    })

    if (!user) {
      return NextResponse.json({ error: "No account found with this email address." }, { status: 404 })
    }

    if (!isResetStep) {
      const { code } = await issuePasswordResetOtp(user.email)
      const sent = await sendPasswordResetOtpEmail(user.email, code)
      if (!sent) {
        return NextResponse.json({ error: "Failed to send password reset OTP email." }, { status: 500 })
      }
      return NextResponse.json({
        ok: true,
        message: "Password reset OTP sent to your email.",
      })
    }

    const otp = body.otp?.trim() || ""
    const newPassword = body.newPassword || ""

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json({ error: "Enter the 6-digit OTP sent to your email." }, { status: 400 })
    }

    if (newPassword.trim().length < 6) {
      return NextResponse.json({ error: "New password must be at least 6 characters long." }, { status: 400 })
    }

    const verified = await verifyAndConsumePasswordResetOtp(user.email, otp)
    if (!verified) {
      return NextResponse.json({ error: "Invalid or expired OTP code." }, { status: 400 })
    }

    const hashedPassword = await hashPassword(newPassword)
    await db.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        mustChangePassword: false,
      },
    })

    return NextResponse.json({
      ok: true,
      message: "Password updated successfully. You can now sign in with your new password.",
    })
  } catch (error) {
    console.error("[auth/forgot-password]", error)
    return NextResponse.json({ error: "Failed to process password reset request." }, { status: 500 })
  }
}
