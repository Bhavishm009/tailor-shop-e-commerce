import { formatRolesLabel, type AppRole } from "@/lib/role-routes"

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
  email?: string | null
  phone?: string | null
  defaultPassword: string
  loginUrl: string
  embeddedLoginUrl: string
  roles?: string[]
  roleLabel?: string
  appDownloadUrl?: string
  senderNumber?: string
}) {
  const sender = params.senderNumber || BUSINESS_WHATSAPP_NUMBER
  const rolesText =
    params.roleLabel ||
    (params.roles && params.roles.length > 0 ? formatRolesLabel(undefined, params.roles as AppRole[]) : "")
  const loginIdentity = params.phone || params.email || "Registered Phone/Email"
  return [
    `Hello ${params.name},`,
    ``,
    `Welcome to TailorHub! Your account is ready.${rolesText ? `\nRole(s): ${rolesText}` : ""}`,
    ``,
    `Quick One-Tap Login:`,
    `${params.embeddedLoginUrl}`,
    ``,
    `Web Login URL:`,
    `${params.loginUrl}`,
    ``,
    `Login With (Mobile / Email): ${loginIdentity}`,
    params.email && params.phone ? `Email: ${params.email}` : "",
    `Default Password: ${params.defaultPassword}`,
    params.appDownloadUrl ? `\nAndroid App Download:\n${params.appDownloadUrl}` : "",
    ``,
    `Please log in and change your password whenever convenient.`,
    ``,
    `- TailorHub Support (${sender})`,
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n")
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

export function buildCustomOrderWhatsAppLinks(params: {
  toPhone?: string | null
  customerName?: string | null
  orderCodes: string[]
  services: string[]
  totalAmount: number
  orderUrl?: string
}) {
  const normalized = normalizeWhatsAppNumber(params.toPhone)
  if (!normalized) return null
  const text = [
    params.customerName ? `Hello ${params.customerName},` : "Hello,",
    "",
    `Your custom stitching order has been booked with TailorHub.`,
    `Order Code(s): ${params.orderCodes.join(", ")}`,
    `Garment Service(s): ${params.services.join(", ")}`,
    `Total Amount: Rs. ${params.totalAmount.toFixed(2)}`,
    params.orderUrl ? `Track Order: ${params.orderUrl}` : "",
    "",
    `- TailorHub (${BUSINESS_WHATSAPP_NUMBER})`,
  ]
    .filter(Boolean)
    .join("\n")

  return {
    phone: params.toPhone || "",
    recipientName: params.customerName || "Customer",
    role: "CUSTOMER",
    whatsappUrl: buildWhatsAppDeepLink(normalized, text),
    whatsappMobileUrl: buildWhatsAppMobileLink(normalized, text),
    message: text,
  }
}

export function buildPayoutWhatsAppLinks(params: {
  toPhone?: string | null
  recipientName?: string | null
  staffRole: string
  amountPaid: number
  method?: string
  service?: string
  orderCode?: string
  pendingAfter: number
  accountUrl?: string
}) {
  const normalized = normalizeWhatsAppNumber(params.toPhone)
  if (!normalized) return null
  const text = [
    params.recipientName ? `Hello ${params.recipientName},` : "Hello,",
    "",
    `Your TailorHub ${params.staffRole.toLowerCase()} payout has been processed.`,
    `Amount Paid: Rs. ${params.amountPaid.toFixed(2)}${params.method ? ` (${params.method})` : ""}`,
    params.orderCode ? `Order Code: ${params.orderCode}` : "",
    params.service ? `Garment / Work: ${params.service}` : "",
    `Remaining Pending Balance: Rs. ${params.pendingAfter.toFixed(2)}`,
    params.accountUrl ? `View Account Ledger: ${params.accountUrl}` : "",
    "",
    `- TailorHub Accounts (${BUSINESS_WHATSAPP_NUMBER})`,
  ]
    .filter(Boolean)
    .join("\n")

  return {
    phone: params.toPhone || "",
    recipientName: params.recipientName || params.staffRole,
    role: params.staffRole,
    whatsappUrl: buildWhatsAppDeepLink(normalized, text),
    whatsappMobileUrl: buildWhatsAppMobileLink(normalized, text),
    message: text,
  }
}

export async function sendWhatsAppCredentialsMessage(params: {
  toPhone: string
  name: string
  email?: string | null
  phone?: string | null
  defaultPassword: string
  loginUrl: string
  embeddedLoginUrl: string
  roles?: string[]
  roleLabel?: string
  appDownloadUrl?: string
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
          email: params.email || null,
          phone: params.phone || params.toPhone,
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
