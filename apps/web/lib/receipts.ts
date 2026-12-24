import { BUSINESS_WHATSAPP_NUMBER, buildWhatsAppDeepLink, buildWhatsAppMobileLink } from "@/lib/whatsapp"
import { formatSpecialRequirementsSummary } from "@/lib/special-requirements"

export type ReceiptMeasurementSummary = {
  name?: string | null
  chest?: number | null
  waist?: number | null
  hip?: number | null
  shoulder?: number | null
  sleeveLength?: number | null
  garmentLength?: number | null
  measurementData?: Record<string, unknown> | null
  notes?: string | null
}

function formatMeasurementsLines(m?: ReceiptMeasurementSummary | null): string[] {
  if (!m) return []
  const pairs: string[] = []
  const pushNum = (label: string, val: unknown) => {
    const n = Number(val)
    if (Number.isFinite(n) && n > 0) pairs.push(`${label}: ${n}"`)
  }
  pushNum("Chest", m.chest ?? m.measurementData?.chest)
  pushNum("Waist", m.waist ?? m.measurementData?.waist)
  pushNum("Shoulder", m.shoulder ?? m.measurementData?.shoulder)
  pushNum("Sleeve", m.sleeveLength ?? m.measurementData?.sleeveLength)
  pushNum("Length", m.garmentLength ?? m.measurementData?.garmentLength)
  pushNum("Hip", m.hip ?? m.measurementData?.hip)

  if (m.measurementData && typeof m.measurementData === "object") {
    const standardKeys = new Set(["chest", "waist", "shoulder", "sleeveLength", "garmentLength", "hip"])
    for (const [k, v] of Object.entries(m.measurementData)) {
      if (standardKeys.has(k) || v === null || v === undefined || String(v).trim() === "") continue
      pairs.push(`${k}: ${v}`)
    }
  }

  const lines: string[] = []
  if (m.name) lines.push(`Fit Profile: ${m.name}`)
  if (pairs.length > 0) lines.push(`Measurements: ${pairs.join(" | ")}`)
  if (m.notes) lines.push(`Fit Notes: ${m.notes}`)
  return lines
}

function resolveAbsoluteMedia(siteUrl?: string, imageUrl?: string | null): string | null {
  const clean = imageUrl?.trim()
  if (!clean) return null
  if (/^https?:\/\//i.test(clean)) return clean
  if (siteUrl && clean.startsWith("/")) return `${siteUrl.replace(/\/+$/, "")}${clean}`
  return clean
}

export function buildCutterReceipt(params: {
  cutterName?: string | null
  cutterPhone?: string | null
  orderCode: string
  garmentName: string
  quantityLabel?: string
  clothType: string
  clothSource: string
  clothName?: string | null
  customerName?: string | null
  measurement?: ReceiptMeasurementSummary | null
  specialRequirements?: unknown
  notes?: string | null
  fabricImage?: string | null
  workshopUrl?: string
  siteUrl?: string
}) {
  const fabricMedia = resolveAbsoluteMedia(params.siteUrl, params.fabricImage)
  const measLines = formatMeasurementsLines(params.measurement)
  const reqSummary = formatSpecialRequirementsSummary(params.specialRequirements)

  // Privacy: Cutter slip NEVER includes customer billing price
  const text = [
    `Hello ${params.cutterName || "Master Cutter"},`,
    ``,
    `*CUTTER SLIP — ${params.orderCode}*`,
    `Garment: ${params.garmentName}${params.quantityLabel ? ` (${params.quantityLabel})` : ""}`,
    `Customer: ${params.customerName || "Atelier Client"}`,
    `Cloth: ${params.clothName || params.clothType} (${params.clothSource === "FROM_US" ? "Shop Fabric" : "Customer Fabric"})`,
    ...measLines,
    reqSummary ? `Special Requirements: ${reqSummary}` : "",
    params.notes ? `Cutting Notes: ${params.notes}` : "",
    fabricMedia ? `Fabric Reference Photo: ${fabricMedia}` : "",
    params.workshopUrl ? `Open Workshop & Scan: ${params.workshopUrl}` : "",
    ``,
    `Please verify measurements & mark Cut Ready once complete.`,
    `- TailorHub Workshop (${BUSINESS_WHATSAPP_NUMBER})`,
  ]
    .filter(Boolean)
    .join("\n")

  const mediaUrls = fabricMedia ? [fabricMedia] : []

  return {
    subject: `Cutter Slip ${params.orderCode}: ${params.garmentName}`,
    bodyText: text,
    bodyHtml: buildHtmlReceipt(params.cutterName, `Cutter Slip ${params.orderCode}`, text, mediaUrls, params.workshopUrl),
    mediaUrls,
    whatsappUrl: params.cutterPhone ? buildWhatsAppDeepLink(params.cutterPhone, text) : "",
    whatsappMobileUrl: params.cutterPhone ? buildWhatsAppMobileLink(params.cutterPhone, text) : "",
  }
}

export function buildTailorReceipt(params: {
  tailorName?: string | null
  tailorPhone?: string | null
  orderCode: string
  garmentName: string
  quantityLabel?: string
  clothType: string
  clothName?: string | null
  cutterName?: string | null
  measurement?: ReceiptMeasurementSummary | null
  specialRequirements?: unknown
  notes?: string | null
  fabricImage?: string | null
  payoutRate?: number
  workshopUrl?: string
  siteUrl?: string
}) {
  const fabricMedia = resolveAbsoluteMedia(params.siteUrl, params.fabricImage)
  const measLines = formatMeasurementsLines(params.measurement)
  const reqSummary = formatSpecialRequirementsSummary(params.specialRequirements)

  // Privacy: Tailor slip NEVER includes customer billing price
  const text = [
    `Hello ${params.tailorName || "Master Tailor"},`,
    ``,
    `*TAILOR STITCHING SLIP — ${params.orderCode}*`,
    `Garment: ${params.garmentName}${params.quantityLabel ? ` (${params.quantityLabel})` : ""}`,
    `Cloth: ${params.clothName || params.clothType}`,
    params.cutterName ? `Cut By: ${params.cutterName}` : "",
    ...measLines,
    reqSummary ? `Special Requirements: ${reqSummary}` : "",
    params.notes ? `Stitching Instructions: ${params.notes}` : "",
    typeof params.payoutRate === "number" && params.payoutRate > 0 ? `Your Stitching Rate: Rs. ${params.payoutRate.toFixed(0)}` : "",
    fabricMedia ? `Fabric Photo: ${fabricMedia}` : "",
    params.workshopUrl ? `Open & Update Progress: ${params.workshopUrl}` : "",
    ``,
    `- TailorHub Workshop (${BUSINESS_WHATSAPP_NUMBER})`,
  ]
    .filter(Boolean)
    .join("\n")

  const mediaUrls = fabricMedia ? [fabricMedia] : []

  return {
    subject: `Tailor Slip ${params.orderCode}: ${params.garmentName}`,
    bodyText: text,
    bodyHtml: buildHtmlReceipt(params.tailorName, `Tailor Slip ${params.orderCode}`, text, mediaUrls, params.workshopUrl),
    mediaUrls,
    whatsappUrl: params.tailorPhone ? buildWhatsAppDeepLink(params.tailorPhone, text) : "",
    whatsappMobileUrl: params.tailorPhone ? buildWhatsAppMobileLink(params.tailorPhone, text) : "",
  }
}

export function buildCustomerOrderReceipt(params: {
  customerName?: string | null
  customerPhone?: string | null
  orderCodes: string[]
  services: string[]
  totalAmount?: number
  statusLabel?: string
  measurement?: ReceiptMeasurementSummary | null
  specialRequirements?: unknown
  fabricImages?: Array<string | null | undefined>
  completedImage?: string | null
  trackingUrl?: string
  siteUrl?: string
}) {
  const uniqueMedia = Array.from(
    new Set(
      [...(params.fabricImages || []), params.completedImage]
        .map((u) => resolveAbsoluteMedia(params.siteUrl, u))
        .filter((u): u is string => Boolean(u)),
    ),
  )

  const measLines = formatMeasurementsLines(params.measurement)
  const reqSummary = formatSpecialRequirementsSummary(params.specialRequirements)

  const text = [
    `Hello ${params.customerName || "Customer"},`,
    ``,
    `*TAILORHUB ORDER RECEIPT*`,
    `Order Code(s): ${params.orderCodes.join(", ")}`,
    `Garment(s): ${params.services.join(", ")}`,
    params.statusLabel ? `Status: ${params.statusLabel}` : "",
    typeof params.totalAmount === "number" ? `Total Amount: Rs. ${params.totalAmount.toFixed(2)}` : "",
    ...measLines,
    reqSummary ? `Special Requirements: ${reqSummary}` : "",
    uniqueMedia.length > 0 ? `Reference Photo(s): ${uniqueMedia.join(" , ")}` : "",
    params.trackingUrl ? `Track Order & Invoice: ${params.trackingUrl}` : "",
    ``,
    `Thank you for choosing TailorHub!`,
    `- TailorHub (${BUSINESS_WHATSAPP_NUMBER})`,
  ]
    .filter(Boolean)
    .join("\n")

  return {
    subject: `TailorHub Order ${params.orderCodes.join(", ")}${params.statusLabel ? ` — ${params.statusLabel}` : ""}`,
    bodyText: text,
    bodyHtml: buildHtmlReceipt(params.customerName, `Order ${params.orderCodes.join(", ")}`, text, uniqueMedia, params.trackingUrl),
    mediaUrls: uniqueMedia,
    whatsappUrl: params.customerPhone ? buildWhatsAppDeepLink(params.customerPhone, text) : "",
    whatsappMobileUrl: params.customerPhone ? buildWhatsAppMobileLink(params.customerPhone, text) : "",
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function buildHtmlReceipt(
  recipientName: string | null | undefined,
  heading: string,
  plainText: string,
  mediaUrls: string[],
  ctaUrl?: string,
): string {
  const lines = plainText
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => `<p style="margin:6px 0;font-size:14px;line-height:1.5;">${escapeHtml(l)}</p>`)
    .join("")

  const photos = mediaUrls
    .map(
      (url) =>
        `<div style="margin:10px 0;"><img src="${escapeHtml(url)}" alt="Garment Reference" style="max-width:260px;border-radius:8px;border:1px solid #e4e4e7;" /></div>`,
    )
    .join("")

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:18px;border:1px solid #e4e4e7;border-radius:12px;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#18181b;">${escapeHtml(heading)}</h2>
      ${recipientName ? `<p style="margin:0 0 8px;color:#52525b;font-size:13px;">Recipient: ${escapeHtml(recipientName)}</p>` : ""}
      ${lines}
      ${photos}
      ${ctaUrl ? `<p style="margin-top:14px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#18181b;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600;font-size:13px;">Open in TailorHub</a></p>` : ""}
    </div>
  `
}
