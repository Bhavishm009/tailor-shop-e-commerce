import { NextResponse } from "next/server"
import { issueLoginOtp } from "@/lib/otp-store"
import { sendLoginOtpEmail } from "@/lib/email"
import { enqueueOutboundMessages, isAutoWhatsAppConfigured } from "@/lib/message-queue"
import { getUserOtpTargetKey, resolveUserByIdentifier } from "@/lib/user-lookup"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; identifier?: string }

    const identifier = body.identifier?.trim() || body.email?.trim() || ""

    if (!identifier) {
      return NextResponse.json({ error: "Mobile number or email is required." }, { status: 400 })
    }

    const user = await resolveUserByIdentifier(identifier)

    if (!user) {
      return NextResponse.json({ error: "Account not found for this mobile number or email." }, { status: 404 })
    }

    const otpKey = getUserOtpTargetKey(user)
    const { code } = await issueLoginOtp(otpKey)

    let emailSent = false
    if (user.email) {
      emailSent = await sendLoginOtpEmail(user.email, code)
    }

    let whatsappQueuedSent = false
    if (user.phone && isAutoWhatsAppConfigured()) {
      const q = await enqueueOutboundMessages(
        [
          {
            channel: "WHATSAPP",
            eventType: "LOGIN_OTP",
            recipientRole: user.role,
            recipientUserId: user.id,
            recipientName: user.name,
            recipientPhone: user.phone,
            subject: "TailorHub Login OTP",
            bodyText: `Your TailorHub login OTP is *${code}*. It expires in 5 minutes.`,
          },
        ],
        { flushNow: true },
      )
      whatsappQueuedSent = q.sentDeletedCount > 0
    }

    if (!emailSent && !whatsappQueuedSent) {
      return NextResponse.json(
        {
          error: user.email
            ? "Failed to deliver OTP right now. Please sign in with Password."
            : "This mobile-only account cannot receive SMS/WhatsApp OTP until auto-messaging is configured. Sign in with Password.",
        },
        { status: 400 },
      )
    }

    return NextResponse.json({
      message: emailSent && whatsappQueuedSent
        ? "OTP sent to your email and WhatsApp."
        : whatsappQueuedSent
          ? "OTP sent to your WhatsApp."
          : "OTP sent to your email.",
    })
  } catch (error) {
    console.error("[auth/request-login-otp]", error)
    return NextResponse.json({ error: "Failed to process OTP request." }, { status: 500 })
  }
}
