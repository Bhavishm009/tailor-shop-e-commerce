"use client"

import { useEffect, useMemo, useState } from "react"
import { Download, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandMark } from "@/components/brand-logo"
import { useSiteAppearance } from "@/components/providers"

const INSTALL_DISMISSED_KEY = "tailorhub_pwa_install_dismissed"
const INSTALL_COMPLETED_KEY = "tailorhub_pwa_install_completed"

type DeferredInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
}

type AndroidReleaseMeta = {
  versionName: string
  apkUrl: string
}

type ClientOs = "android" | "ios" | "web"

function detectClientOs(): ClientOs {
  if (typeof window === "undefined") return "web"
  const ua = window.navigator.userAgent || ""
  if (/Android/i.test(ua)) return "android"
  if (/iPad|iPhone|iPod/.test(ua)) return "ios"
  return "web"
}

function isStandaloneMode() {
  if (typeof window === "undefined") return false
  const mediaStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  return Boolean(mediaStandalone || iosStandalone)
}

export function PwaInstallPrompt() {
  const appearance = useSiteAppearance()
  const brand = appearance.brandName || "TailorHub"
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<DeferredInstallPromptEvent | null>(null)
  const [androidRelease, setAndroidRelease] = useState<AndroidReleaseMeta>({
    versionName: "1.2.0",
    apkUrl: "/api/app-release/download",
  })

  const clientOs = useMemo<ClientOs>(() => detectClientOs(), [])

  useEffect(() => {
    if (clientOs !== "android") return
    void (async () => {
      try {
        const res = await fetch("/api/app-release?platform=android", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as Partial<AndroidReleaseMeta>
        setAndroidRelease({
          versionName: data.versionName || "1.2.0",
          apkUrl: data.apkUrl || "/api/app-release/download",
        })
      } catch {
        // fallback to default download url
      }
    })()
  }, [clientOs])

  useEffect(() => {
    if (typeof window === "undefined") return
    if (isStandaloneMode()) return
    if (window.localStorage.getItem(INSTALL_DISMISSED_KEY) === "1") return

    const handler = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as DeferredInstallPromptEvent)
      setShow(true)
    }
    const installedHandler = () => {
      window.localStorage.setItem(INSTALL_COMPLETED_KEY, "1")
      setShow(false)
      setDeferredPrompt(null)
    }

    window.addEventListener("beforeinstallprompt", handler)
    window.addEventListener("appinstalled", installedHandler)

    const timer = window.setTimeout(() => {
      if (!isStandaloneMode()) {
        setShow(true)
      }
    }, 1800)

    return () => {
      window.removeEventListener("beforeinstallprompt", handler)
      window.removeEventListener("appinstalled", installedHandler)
      window.clearTimeout(timer)
    }
  }, [])

  const dismiss = () => {
    setShow(false)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, "1")
    }
  }

  const installPwa = async () => {
    if (!deferredPrompt) {
      dismiss()
      return
    }
    setBusy(true)
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === "accepted" && typeof window !== "undefined") {
        window.localStorage.setItem(INSTALL_COMPLETED_KEY, "1")
      }
      setDeferredPrompt(null)
      dismiss()
    } finally {
      setBusy(false)
    }
  }

  // On Desktop/Web only show PWA prompt when browser supports install prompt
  if (clientOs === "web" && !deferredPrompt) return null
  if (!show || isStandaloneMode()) return null

  return (
    <div className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] left-3 right-3 z-[121] rounded-2xl border border-border bg-card/95 p-4 text-card-foreground shadow-xl backdrop-blur-md md:bottom-5 md:left-auto md:right-5 md:max-w-md">
      <div className="flex items-start gap-3">
        <BrandMark size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold">
              {clientOs === "android"
                ? `Download ${brand} for Android`
                : clientOs === "ios"
                  ? `Install ${brand} iOS App`
                  : `Install ${brand} Web App`}
            </p>
            {clientOs === "android" ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-accent">
                v{androidRelease.versionName}
              </span>
            ) : null}
          </div>

          <p className="mt-1 text-xs text-muted-foreground">
            {clientOs === "android"
              ? "Get the native Android APK with live order notifications and automatic in-app updates."
              : clientOs === "ios"
                ? "On iPhone or iPad: tap the Share button in Safari and select 'Add to Home Screen'."
                : "Install TailorHub as a fast desktop/web app for one-click access."}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {clientOs === "android" ? (
              <>
                <Button type="button" size="sm" asChild>
                  <a href={androidRelease.apkUrl} onClick={dismiss}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Download APK
                  </a>
                </Button>
                {deferredPrompt ? (
                  <Button type="button" size="sm" variant="outline" onClick={installPwa} disabled={busy}>
                    <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                    {busy ? "Opening..." : "Install Web App"}
                  </Button>
                ) : null}
              </>
            ) : clientOs === "web" && deferredPrompt ? (
              <Button type="button" size="sm" onClick={installPwa} disabled={busy}>
                <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                {busy ? "Opening..." : "Install Web App (PWA)"}
              </Button>
            ) : null}

            <Button type="button" size="sm" variant="ghost" onClick={dismiss} disabled={busy}>
              {clientOs === "ios" ? "Got it" : "Later"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
