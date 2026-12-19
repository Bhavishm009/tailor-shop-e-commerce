"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { BrandMark } from "@/components/brand-logo"
import { getOrCreateVisitorId } from "@/lib/visitor-id"
import { buildPushUserAgent } from "@/lib/push-client-id"

const PROMPT_DISMISSED_KEY = "tailorhub_notification_prompt_dismissed"

function isValidVapidPublicKey(value: string | undefined) {
  if (!value) return false
  const trimmed = value.trim()
  return /^[A-Za-z0-9\-_]+$/.test(trimmed) && trimmed.length >= 70
}

async function persistPushSubscription(payload: {
  endpoint: string
  keys?: { p256dh?: string; auth?: string }
  userAgent: string
}) {
  const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" }).catch(() => null)
  const sessionData = sessionResponse
    ? ((await sessionResponse.json().catch(() => ({}))) as { user?: { id?: string } })
    : {}

  if (sessionData?.user?.id) {
    const userResponse = await fetch("/api/notifications/push-subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (userResponse.ok) return
  }

  await fetch("/api/notifications/guest-subscription", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      visitorId: getOrCreateVisitorId(),
      ...payload,
    }),
  })
}

export function NotificationPermissionPrompt() {
  const [showPrompt, setShowPrompt] = useState(false)
  const [busy, setBusy] = useState(false)

  const askPermission = useCallback(async (auto = false) => {
    if (!("Notification" in window)) return

    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission === "granted" && "serviceWorker" in navigator) {
        const vapidKey = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY
        if (isValidVapidPublicKey(vapidKey)) {
          const safeVapidKey = vapidKey?.trim() || ""
          let registration = await navigator.serviceWorker.getRegistration()
          if (!registration) {
            await navigator.serviceWorker.register("/sw.js", { scope: "/" })
            registration = await navigator.serviceWorker.ready
          }
          if (registration) {
            let subscription = await registration.pushManager.getSubscription()
            if (!subscription) {
              subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(safeVapidKey),
              })
            }

            const payload = {
              endpoint: subscription.endpoint,
              keys: subscription.toJSON().keys,
              userAgent: buildPushUserAgent(),
            }
            if (payload.keys?.p256dh && payload.keys?.auth) {
              await persistPushSubscription(payload)
            }
          }
        } else {
          console.error("Invalid NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY")
        }
      }

      if (permission !== "default") {
        window.localStorage.setItem(PROMPT_DISMISSED_KEY, "1")
      }
      if (permission === "granted" || (!auto && permission !== "default")) {
        setShowPrompt(false)
      }
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return

    getOrCreateVisitorId()

    const dismissed = window.localStorage.getItem(PROMPT_DISMISSED_KEY) === "1"
    if (Notification.permission === "default" && !dismissed) {
      setShowPrompt(true)
    }
  }, [askPermission])

  const dismiss = () => {
    setShowPrompt(false)
    window.localStorage.setItem(PROMPT_DISMISSED_KEY, "1")
  }

  if (!showPrompt) return null

  return (
    <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-[120] rounded-xl border border-border bg-card/95 p-4 text-card-foreground shadow-xl backdrop-blur-md md:left-auto md:right-4 md:max-w-md">
      <div className="flex items-start gap-3">
        <BrandMark size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Enable notifications for order and offer updates.</p>
          <div className="mt-3 flex items-center gap-2">
            <Button type="button" size="sm" onClick={() => void askPermission(false)} disabled={busy}>
              {busy ? "Requesting..." : "Allow Notifications"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={dismiss} disabled={busy}>
              Maybe Later
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}
