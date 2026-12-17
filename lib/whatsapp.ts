export const BUSINESS_WHATSAPP_NUMBER =
  process.env.WHATSAPP_SENDER_NUMBER?.trim() || "9970538195"

export function normalizeWhatsAppNumber(phone?: string | null): string {
  const digits = (phone || "").replace(/\D+/g, "")
  if (!digits) return ""
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 12 && digits.startsWith("91")) return digits
  return digits
}

export function buildUserCredentialsMessage(params: {
  name: string
  email: string
  defaultPassword: string
  loginUrl: string
  embeddedLoginUrl: string
  senderNumber?: string
}) {
  const sender = params.senderNumber || BUSINESS_WHATSAPP_NUMBER
  return [
    `Hello ${params.name},`,
    ``,
    `Your TailorHub account has been created.`,
    ``,
    `Quick Auto-Fill Login:`,
    `${params.embeddedLoginUrl}`,
    ``,
    `Normal Login URL:`,
    `${params.loginUrl}`,
    ``,
    `Username / Email: ${params.email}`,
    `Default Password: ${params.defaultPassword}`,
    ``,
    `Please log in and change your default password on your first login (or skip for later).`,
    ``,
    `- TailorHub Support (${sender})`,
  ].join("\n")
}

export function buildWhatsAppDeepLink(toPhone: string, message: string): string {
  const normalized = normalizeWhatsAppNumber(toPhone)
  if (!normalized) return ""
  return `https://web.whatsapp.com/send?phone=${normalized}&text=${encodeURIComponent(message)}`
}

export function buildWhatsAppMobileLink(toPhone: string, message: string): string {
  const normalized = normalizeWhatsAppNumber(toPhone)
  if (!normalized) return ""
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
}

export function buildOrderWhatsAppLinks(params: {
  toPhone?: string | null
  recipientName?: string | null
  title: string
  message: string
  orderUrl?: string
}) {
  const normalized = normalizeWhatsAppNumber(params.toPhone)
  if (!normalized) return null
  const text = [
    params.recipientName ? `Hello ${params.recipientName},` : "Hello,",
    "",
    params.title,
    params.message,
    params.orderUrl ? `Order Link: ${params.orderUrl}` : "",
    "",
    `- TailorHub (${BUSINESS_WHATSAPP_NUMBER})`,
  ]
    .filter(Boolean)
    .join("\n")

  return {
    phone: params.toPhone || "",
    whatsappUrl: buildWhatsAppDeepLink(normalized, text),
    whatsappMobileUrl: buildWhatsAppMobileLink(normalized, text),
    message: text,
  }
}

export async function sendWhatsAppCredentialsMessage(params: {
  toPhone: string
  name: string
  email: string
  defaultPassword: string
  loginUrl: string
  embeddedLoginUrl: string
}): Promise<{
  sent: boolean
  provider: "webhook" | "wa_web"
  senderNumber: string
  whatsappUrl: string
  whatsappMobileUrl: string
  message: string
  error?: string
}> {
  const senderNumber = BUSINESS_WHATSAPP_NUMBER
  const message = buildUserCredentialsMessage({
    ...params,
    senderNumber,
  })
  const whatsappUrl = buildWhatsAppDeepLink(params.toPhone, message)
  const whatsappMobileUrl = buildWhatsAppMobileLink(params.toPhone, message)
  const recipientNormalized = normalizeWhatsAppNumber(params.toPhone)

  if (!recipientNormalized) {
    return {
      sent: false,
      provider: "wa_web",
      senderNumber,
      whatsappUrl: "",
      whatsappMobileUrl: "",
      message,
      error: "Invalid recipient phone number",
    }
  }

  // Optional free self-hosted WhatsApp Web webhook bridge (e.g. Baileys / WPPConnect / Evolution API)
  const freeWebhookUrl = process.env.WHATSAPP_FREE_WEBHOOK_URL?.trim()
  if (freeWebhookUrl) {
    try {
      const res = await fetch(freeWebhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.WHATSAPP_FREE_WEBHOOK_SECRET
            ? { Authorization: `Bearer ${process.env.WHATSAPP_FREE_WEBHOOK_SECRET}` }
            : {}),
        },
        body: JSON.stringify({
          from: normalizeWhatsAppNumber(senderNumber),
          to: recipientNormalized,
          message,
          name: params.name,
          email: params.email,
          loginUrl: params.loginUrl,
        }),
      })
      if (res.ok) {
        return {
          sent: true,
          provider: "webhook",
          senderNumber,
          whatsappUrl,
          whatsappMobileUrl,
          message,
        }
      }
      const errText = await res.text().catch(() => "")
      console.error("[whatsapp/webhook]", res.status, errText)
    } catch (error) {
      console.error("[whatsapp/webhook]", error)
    }
  }

  // Free zero-API fallback: pre-filled WhatsApp Web link (wa.me)
  return {
    sent: false,
    provider: "wa_web",
    senderNumber,
    whatsappUrl,
    whatsappMobileUrl,
    message,
  }
}
