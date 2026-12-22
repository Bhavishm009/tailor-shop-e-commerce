"use client"

import { toast } from "sonner"

export type WhatsAppLinkItem = {
  userId?: string
  name?: string | null
  recipientName?: string | null
  role?: string
  phone?: string
  whatsappUrl: string
  whatsappMobileUrl?: string
  message?: string
}

export function pickWhatsAppTargetUrl(whatsappUrl?: string | null, whatsappMobileUrl?: string | null): string {
  const isMobileDevice =
    typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  if (isMobileDevice) {
    return whatsappMobileUrl || whatsappUrl || ""
  }
  return whatsappUrl || whatsappMobileUrl || ""
}

export function openWhatsAppUrl(whatsappUrl?: string | null, whatsappMobileUrl?: string | null): boolean {
  const target = pickWhatsAppTargetUrl(whatsappUrl, whatsappMobileUrl)
  if (!target || typeof window === "undefined") return false
  const win = window.open(target, "_blank", "noopener,noreferrer")
  if (!win) {
    toast.info("Popup blocked — tap Send on WhatsApp to open manually.", {
      action: {
        label: "Send on WhatsApp",
        onClick: () => {
          window.open(target, "_blank", "noopener,noreferrer")
        },
      },
      duration: 10000,
    })
    return false
  }
  return true
}

export function promptWhatsAppToast(params: {
  title: string
  whatsappUrl?: string | null
  whatsappMobileUrl?: string | null
}) {
  const target = pickWhatsAppTargetUrl(params.whatsappUrl, params.whatsappMobileUrl)
  if (!target) return
  toast.success(params.title, {
    duration: 10000,
    action: {
      label: "Send on WhatsApp",
      onClick: () => {
        window.open(target, "_blank", "noopener,noreferrer")
      },
    },
  })
}
