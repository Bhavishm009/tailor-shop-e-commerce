"use client"

import type React from "react"
import { useEffect } from "react"
import { SessionProvider } from "next-auth/react"
import { ThemeProvider, useTheme } from "next-themes"
import { CartProvider } from "@/components/cart-provider"
import { I18nProvider } from "@/components/i18n-provider"
import { Toaster } from "@/components/ui/sonner"
import { ThemeCustomizerProvider } from "@/components/theme-customizer-provider"
import type { LanguageCode } from "@/lib/i18n"
import type { SiteAppearanceConfig } from "@/lib/theme-types"

function ThemeColorMetaSync() {
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const isDark = resolvedTheme === "dark"
    const color = isDark ? "#0B0A09" : "#FAFAF9"
    document.documentElement.style.colorScheme = isDark ? "dark" : "light"

    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
    if (!meta) {
      meta = document.createElement("meta")
      meta.name = "theme-color"
      document.head.appendChild(meta)
    }
    meta.content = color

    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"][media]').forEach((el) => {
      el.content = color
    })
  }, [resolvedTheme])

  return null
}

export function Providers({
  children,
  initialLanguage,
  initialTheme,
}: {
  children: React.ReactNode
  initialLanguage: LanguageCode
  initialTheme?: SiteAppearanceConfig
}) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <ThemeColorMetaSync />
      <SessionProvider refetchOnWindowFocus={false} refetchWhenOffline={false}>
        <I18nProvider initialLanguage={initialLanguage}>
          <CartProvider>
            <ThemeCustomizerProvider initialTheme={initialTheme} />
            {children}
            <Toaster position="top-center" />
          </CartProvider>
        </I18nProvider>
      </SessionProvider>
    </ThemeProvider>
  )
}
