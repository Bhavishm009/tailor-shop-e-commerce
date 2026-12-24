import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { AppState, Platform, useColorScheme } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { ANDROID_DEPLOYMENT_API_URL } from "../config/deployment"

const THEME_PREF_KEY = "tailorhub_mobile_theme"
const API_URL_KEY = "tailorhub_mobile_api_url"
const APPEARANCE_CACHE_KEY = "tailorhub_mobile_appearance"

function normalizeApiUrl(raw?: string | null): string {
  return (raw || "").trim().replace(/\/+$/, "")
}

function resolveProductionApiUrl(): string {
  // Release APKs get their deployment URL baked in by scripts/release-android.mjs.
  const releaseApiUrl = normalizeApiUrl(ANDROID_DEPLOYMENT_API_URL)
  if (releaseApiUrl) return releaseApiUrl

  const envApiUrl = normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL)
  if (envApiUrl) return envApiUrl

  // Local Expo runs: `yarn dev` sets EXPO_PUBLIC_API_URL to the LAN address.
  // These defaults cover a plain `expo start` on an emulator/simulator.
  return Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000"
}

export const PRODUCTION_API_URL = resolveProductionApiUrl()

export type AppearancePayload = {
  brandName: string
  tagline: string
  logoUrl: string | null
  primaryColor: string
  accentColor: string
  backgroundColor: string
  cardColor: string
  borderColor: string
  inputColor: string
  borderRadius: string
  updatedAt?: string
}

const DEFAULT_APPEARANCE: AppearancePayload = {
  brandName: "TailorHub",
  tagline: "Bespoke Atelier & Ready-Made Fashion",
  logoUrl: null,
  primaryColor: "#18181B",
  accentColor: "#B35B28",
  backgroundColor: "#F8F8FA",
  cardColor: "#FFFFFF",
  borderColor: "#E4E4E9",
  inputColor: "#C6C6D0",
  borderRadius: "0.75rem",
}

function parseRadiusPx(radiusStr: string): number {
  const num = parseFloat(radiusStr)
  if (!Number.isFinite(num)) return 12
  return radiusStr.includes("rem") ? Math.round(num * 16) : Math.round(num)
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace("#", "")
  if (clean.length !== 6) return 0
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  const linear = [r, g, b].map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function getContrastForeground(hex: string): string {
  return getRelativeLuminance(hex) > 0.42 ? "#141417" : "#FAFAFA"
}

function ensureDarkAccent(hex: string): string {
  if (!hex || hex.toUpperCase() === "#B35B28") return "#E5A97C"
  if (getRelativeLuminance(hex) >= 0.28) return hex
  const clean = hex.replace("#", "")
  if (clean.length !== 6) return "#E5A97C"
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * 0.45 + 140))
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * 0.45 + 125))
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * 0.45 + 110))
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`
}

export type ThemeTokens = {
  isDark: boolean
  brandName: string
  tagline: string
  logoUrl: string | null
  background: string
  card: string
  secondary: string
  muted: string
  foreground: string
  mutedForeground: string
  primary: string
  primaryForeground: string
  accent: string
  accentForeground: string
  border: string
  input: string
  destructive: string
  sidebar: string
  sidebarForeground: string
  sidebarAccent: string
  sidebarAccentForeground: string
  sidebarBorder: string
  radius: number
}

type ThemeContextValue = {
  tokens: ThemeTokens
  isDark: boolean
  toggleTheme: () => void
  apiBaseUrl: string
  setApiBaseUrl: (url: string) => Promise<void>
  refreshAppearance: () => Promise<void>
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function MobileThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme()
  const [themePref, setThemePref] = useState<"light" | "dark" | "system">("system")
  const [apiBaseUrl] = useState(PRODUCTION_API_URL)
  const [appearance, setAppearance] = useState<AppearancePayload>(DEFAULT_APPEARANCE)

  const isDark = themePref === "dark" || (themePref === "system" && systemScheme === "dark")

  const fetchAppearance = useCallback(async (baseUrl: string) => {
    try {
      const res = await fetch(`${baseUrl}/api/appearance?t=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      })
      if (!res.ok) return
      const data = (await res.json()) as Partial<AppearancePayload>
      setAppearance((prev) => {
        const merged = { ...prev, ...data }
        void AsyncStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(merged))
        return merged
      })
    } catch {
      // keep cached/default theme offline
    }
  }, [])

  useEffect(() => {
    void (async () => {
      const [savedTheme, savedAppearance] = await Promise.all([
        AsyncStorage.getItem(THEME_PREF_KEY),
        AsyncStorage.getItem(APPEARANCE_CACHE_KEY),
        AsyncStorage.removeItem(API_URL_KEY),
      ])
      if (savedTheme === "light" || savedTheme === "dark") {
        setThemePref(savedTheme)
      }
      if (savedAppearance) {
        try {
          setAppearance((prev) => ({ ...prev, ...(JSON.parse(savedAppearance) as Partial<AppearancePayload>) }))
        } catch {
          // ignore corrupt cache
        }
      }
      await fetchAppearance(PRODUCTION_API_URL)
    })()

    let lastFetchedAt = Date.now()
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() - lastFetchedAt >= 60_000) {
        lastFetchedAt = Date.now()
        void fetchAppearance(PRODUCTION_API_URL)
      }
    })

    return () => {
      appSub.remove()
    }
  }, [fetchAppearance])

  const toggleTheme = useCallback(() => {
    const next = isDark ? "light" : "dark"
    setThemePref(next)
    void AsyncStorage.setItem(THEME_PREF_KEY, next)
  }, [isDark])

  const setApiBaseUrl = useCallback(async () => {
    await fetchAppearance(PRODUCTION_API_URL)
  }, [fetchAppearance])

  const refreshAppearance = useCallback(async () => {
    await fetchAppearance(PRODUCTION_API_URL)
  }, [fetchAppearance])

  const tokens = useMemo<ThemeTokens>(() => {
    const radius = parseRadiusPx(appearance.borderRadius)
    let resolvedLogo: string | null = appearance.logoUrl || null
    if (resolvedLogo && resolvedLogo.startsWith("/")) {
      resolvedLogo = `${apiBaseUrl}${resolvedLogo}`
    }
    if (resolvedLogo && /^https?:\/\//i.test(resolvedLogo) && appearance.updatedAt) {
      const sep = resolvedLogo.includes("?") ? "&" : "?"
      resolvedLogo = `${resolvedLogo}${sep}v=${encodeURIComponent(appearance.updatedAt)}`
    }

    if (isDark) {
      const darkAccent = ensureDarkAccent(appearance.accentColor)
      const darkAccentFg =
        darkAccent.toUpperCase() === "#E5A97C" ? "#140F0B" : getContrastForeground(darkAccent)
      return {
        isDark: true,
        brandName: appearance.brandName || "TailorHub",
        tagline: appearance.tagline || DEFAULT_APPEARANCE.tagline,
        logoUrl: resolvedLogo,
        background: "#0C0C0E",
        card: "#141417",
        secondary: "#1C1C21",
        muted: "#1E1E24",
        foreground: "#F4F4F6",
        mutedForeground: "#9696A2",
        primary: darkAccent,
        primaryForeground: darkAccentFg,
        accent: darkAccent,
        accentForeground: darkAccentFg,
        border: "#26262D",
        input: "#3A3A44",
        destructive: "#F87171",
        sidebar: "#101013",
        sidebarForeground: "#E4E4E7",
        sidebarAccent: "#1F1B18",
        sidebarAccentForeground: darkAccent,
        sidebarBorder: "#222228",
        radius,
      }
    }

    const primary = appearance.primaryColor || "#18181B"
    const accent = appearance.accentColor || "#B35B28"
    return {
      isDark: false,
      brandName: appearance.brandName || "TailorHub",
      tagline: appearance.tagline || DEFAULT_APPEARANCE.tagline,
      logoUrl: resolvedLogo,
      background: appearance.backgroundColor || "#F8F8FA",
      card: appearance.cardColor || "#FFFFFF",
      secondary: "#F1F1F4",
      muted: "#ECECF0",
      foreground: "#131316",
      mutedForeground: "#5C5C66",
      primary,
      primaryForeground: getContrastForeground(primary),
      accent,
      accentForeground: getContrastForeground(accent),
      border: appearance.borderColor || "#E4E4E9",
      input: appearance.inputColor || "#C6C6D0",
      destructive: "#C82828",
      sidebar: "#F3F3F6",
      sidebarForeground: "#18181B",
      sidebarAccent: "#F4E7DF",
      sidebarAccentForeground: accent.toUpperCase() === "#B35B28" ? "#9D4B1E" : accent,
      sidebarBorder: appearance.borderColor || "#E4E4E9",
      radius,
    }
  }, [appearance, apiBaseUrl, isDark])

  return (
    <ThemeContext.Provider value={{ tokens, isDark, toggleTheme, apiBaseUrl, setApiBaseUrl, refreshAppearance }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useMobileTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useMobileTheme must be used inside MobileThemeProvider")
  return ctx
}
