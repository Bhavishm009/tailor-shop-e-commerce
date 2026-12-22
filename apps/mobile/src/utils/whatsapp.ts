import { Alert, Linking } from "react-native"

export type MobileWhatsAppLink = {
  userId?: string
  name?: string | null
  recipientName?: string | null
  role?: string
  phone?: string
  whatsappUrl?: string
  whatsappMobileUrl?: string
  message?: string
}

export async function openWhatsAppUrl(
  primaryUrl?: string | null,
  fallbackUrl?: string | null,
  onUnavailable?: () => void,
): Promise<boolean> {
  const target = primaryUrl || fallbackUrl || ""
  if (!target) {
    onUnavailable?.()
    return false
  }
  try {
    await Linking.openURL(target)
    return true
  } catch {
    if (fallbackUrl && fallbackUrl !== target) {
      try {
        await Linking.openURL(fallbackUrl)
        return true
      } catch {
        onUnavailable?.()
        return false
      }
    }
    onUnavailable?.()
    return false
  }
}

export function promptWhatsAppShare(params: {
  title: string
  message: string
  whatsappMobileUrl?: string | null
  whatsappUrl?: string | null
  primaryLabel?: string
  secondaryLabel?: string
  onAfter?: () => void
  onError?: (msg: string) => void
}) {
  const hasUrl = Boolean(params.whatsappMobileUrl || params.whatsappUrl)
  if (!hasUrl) {
    Alert.alert(params.title, params.message, [
      { text: params.secondaryLabel || "OK", onPress: params.onAfter },
    ])
    return
  }

  Alert.alert(params.title, params.message, [
    {
      text: params.secondaryLabel || "Later",
      style: "cancel",
      onPress: params.onAfter,
    },
    {
      text: params.primaryLabel || "Send on WhatsApp",
      onPress: () => {
        void openWhatsAppUrl(params.whatsappMobileUrl, params.whatsappUrl, () => {
          params.onError?.("Could not open WhatsApp on this device.")
        }).finally(() => {
          params.onAfter?.()
        })
      },
    },
  ])
}
