"use client"

import type React from "react"
import { SessionProvider } from "next-auth/react"
import { ThemeProvider } from "next-themes"
import { CartProvider } from "@/components/cart-provider"
import { I18nProvider } from "@/components/i18n-provider"
import { Toaster } from "@/components/ui/sonner"
import { ThemeCustomizerProvider } from "@/components/theme-customizer-provider"
import type { LanguageCode } from "@/lib/i18n"
import type { SiteAppearanceConfig } from "@/lib/theme-types"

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
