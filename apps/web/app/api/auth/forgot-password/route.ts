import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { hashPassword } from "@/lib/auth-utils"
import { sendPasswordResetOtpEmail } from "@/lib/email"
import { enqueueOutboundMessages, isAutoWhatsAppConfigured } from "@/lib/message-queue"
import { issuePasswordResetOtp, verifyAndConsumePasswordResetOtp } from "@/lib/otp-store"
import { getUserOtpTargetKey, resolveUserByIdentifier } from "@/lib/user-lookup"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      step?: "request" | "reset"
      email?: string
      identifier?: string
      otp?: string
      newPassword?: string
    }

    const identifier = body.identifier?.trim() || body.email?.trim() || ""
    if (!identifier) {
      return NextResponse.json({ error: "Please enter your mobile number or email address." }, { status: 400 })
    }

    const isResetStep = body.step === "reset" || (typeof body.otp === "string" && typeof body.newPassword === "string")

    const user = await resolveUserByIdentifier(identifier)

    if (!user) {
      return NextResponse.json({ error: "No account found with this mobile number or email." }, { status: 404 })
    }

    const otpKey = getUserOtpTargetKey(user)

    if (!isResetStep) {
      const { code } = await issuePasswordResetOtp(otpKey)
      let emailSent = false
      if (user.email) {
        emailSent = await sendPasswordResetOtpEmail(user.email, code)
      }
      let waSent = false
      if (user.phone && isAutoWhatsAppConfigured()) {
        const q = await enqueueOutboundMessages(
          [
            {
              channel: "WHATSAPP",
              eventType: "PASSWORD_RESET_OTP",
              recipientRole: user.role,
              recipientUserId: user.id,
              recipientName: user.name,
              recipientPhone: user.phone,
              subject: "Reset TailorHub Password",
              bodyText: `Your TailorHub password reset OTP is *${code}*. It expires in 5 minutes.`,
            },
          ],
          { flushNow: true },
        )
        waSent = q.sentDeletedCount > 0
      }

      if (!emailSent && !waSent) {
        return NextResponse.json(
          { error: "Unable to send reset OTP automatically. Contact Atelier support to reset your password." },
          { status: 400 },
        )
      }
      return NextResponse.json({
        ok: true,
        message: emailSent && waSent
          ? "Password reset OTP sent to your email and WhatsApp."
          : waSent
            ? "Password reset OTP sent to your WhatsApp."
            : "Password reset OTP sent to your email.",
      })
    }

    const otp = body.otp?.trim() || ""
    const newPassword = body.newPassword || ""

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json({ error: "Enter the 6-digit OTP code." }, { status: 400 })
    }

    if (newPassword.trim().length < 6) {
      return NextResponse.json({ error: "New password must be at least 6 characters long." }, { status: 400 })
    }

    const verified =
      (await verifyAndConsumePasswordResetOtp(otpKey, otp)) ||
      (user.email ? await verifyAndConsumePasswordResetOtp(user.email, otp) : false)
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
