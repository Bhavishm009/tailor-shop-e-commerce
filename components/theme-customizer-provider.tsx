"use client"

import { useEffect } from "react"
import type { SiteAppearanceConfig } from "@/lib/theme-types"

export function syncPwaThemeColor(lightBg = "#FAFAF9") {
  if (typeof document === "undefined") return
  const isDark = document.documentElement.classList.contains("dark")
  const color = isDark ? "#0B0A09" : lightBg
  const metas = document.querySelectorAll('meta[name="theme-color"]')
  if (metas.length === 0) {
    const meta = document.createElement("meta")
    meta.name = "theme-color"
    meta.content = color
    document.head.appendChild(meta)
  } else {
    metas.forEach((m) => m.setAttribute("content", color))
  }
}

export function applyThemeToDocument(theme: SiteAppearanceConfig) {
  const root = document.documentElement
  root.style.setProperty("--custom-primary", theme.primaryColor)
  root.style.setProperty("--custom-accent", theme.accentColor)
  root.style.setProperty("--custom-background", theme.backgroundColor)
  root.style.setProperty("--custom-card", theme.cardColor)
  root.style.setProperty("--custom-border", theme.borderColor)
  root.style.setProperty("--custom-input", theme.inputColor)
  root.style.setProperty("--radius", theme.borderRadius)

  root.setAttribute("data-card-style", theme.cardStyle || "bordered")
  root.setAttribute("data-input-style", theme.inputStyle || "outlined")
  root.setAttribute("data-button-style", theme.buttonStyle || "rounded")
  root.setAttribute("data-table-style", theme.tableStyle || "bordered")
  root.setAttribute("data-select-style", theme.selectStyle || "outlined")
  syncPwaThemeColor(theme.backgroundColor || "#FAFAF9")
}

export function ThemeCustomizerProvider({ initialTheme }: { initialTheme?: SiteAppearanceConfig }) {
  useEffect(() => {
    if (initialTheme) {
      applyThemeToDocument(initialTheme)
    }

    let cancelled = false

    const load = async () => {
      try {
        const res = await fetch("/api/theme", { cache: "no-store" })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as SiteAppearanceConfig
        if (!cancelled) applyThemeToDocument(data)
      } catch {
        // Fallback to SSR initialTheme / CSS defaults
      }
    }

    void load()

    const onUpdated = (event: Event) => {
      const custom = event as CustomEvent<SiteAppearanceConfig>
      if (custom.detail) {
        applyThemeToDocument(custom.detail)
      }
    }

    window.addEventListener("tailorhub:theme-updated", onUpdated)

    const observer = new MutationObserver(() => {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--custom-background").trim() || "#FAFAF9"
      syncPwaThemeColor(bg)
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })

    return () => {
      cancelled = true
      window.removeEventListener("tailorhub:theme-updated", onUpdated)
      observer.disconnect()
    }
  }, [initialTheme])

  return null
}
