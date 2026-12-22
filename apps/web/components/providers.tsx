"use client"

import type React from "react"
import { createContext, useContext, useEffect, useState } from "react"
import { SessionProvider } from "next-auth/react"
import { ThemeProvider, useTheme } from "@/components/theme-provider"
import { CartProvider } from "@/components/cart-provider"
import { I18nProvider } from "@/components/i18n-provider"
import { Toaster } from "@/components/ui/sonner"
import type { LanguageCode } from "@/lib/i18n"
import { DEFAULT_SITE_APPEARANCE, type SiteAppearanceConfig } from "@/lib/appearance"

const SiteAppearanceContext = createContext<SiteAppearanceConfig>(DEFAULT_SITE_APPEARANCE)

export function useSiteAppearance() {
  return useContext(SiteAppearanceContext)
}

function ThemeColorMetaSync({ lightBgColor }: { lightBgColor: string }) {
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const isDark =
      resolvedTheme === "dark" ||
      (!resolvedTheme && document.documentElement.classList.contains("dark"))
    const color = isDark ? "#0C0C0E" : lightBgColor || "#F8F8FA"

    document.documentElement.style.colorScheme = isDark ? "dark" : "light"
    document.documentElement.style.backgroundColor = color
    document.body.style.backgroundColor = color

    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
      meta.content = color
    })
  }, [resolvedTheme, lightBgColor])

  return null
}

export function Providers({
  children,
  initialLanguage,
  initialAppearance = DEFAULT_SITE_APPEARANCE,
}: {
  children: React.ReactNode
  initialLanguage: LanguageCode
  initialAppearance?: SiteAppearanceConfig
}) {
  const [appearance, setAppearance] = useState<SiteAppearanceConfig>(initialAppearance)

  useEffect(() => {
    setAppearance(initialAppearance)
  }, [initialAppearance])

  useEffect(() => {
    const handleUpdate = (event: Event) => {
      const detail = (event as CustomEvent<SiteAppearanceConfig>).detail
      if (detail) setAppearance(detail)
    }
    window.addEventListener("tailorhub:appearance-updated", handleUpdate)
    return () => window.removeEventListener("tailorhub:appearance-updated", handleUpdate)
  }, [])

  return (
    <SiteAppearanceContext.Provider value={appearance}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <ThemeColorMetaSync lightBgColor={appearance.backgroundColor} />
        <SessionProvider refetchOnWindowFocus={false} refetchWhenOffline={false}>
          <I18nProvider initialLanguage={initialLanguage}>
            <CartProvider>
              {children}
              <Toaster position="top-center" />
            </CartProvider>
          </I18nProvider>
        </SessionProvider>
      </ThemeProvider>
    </SiteAppearanceContext.Provider>
  )
}
