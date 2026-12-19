"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ImagePlus, Palette, RotateCcw, Scissors, Sparkles, Trash2 } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import {
  buildAppearanceCss,
  DEFAULT_SITE_APPEARANCE,
  type SiteAppearanceConfig,
} from "@/lib/appearance"

const THEME_PRESETS: Array<{ label: string; values: Partial<SiteAppearanceConfig> }> = [
  {
    label: "Warm Atelier (Default)",
    values: {
      primaryColor: "#18181B",
      accentColor: "#B35B28",
      backgroundColor: "#F8F8FA",
      cardColor: "#FFFFFF",
      borderColor: "#E4E4E9",
      inputColor: "#C6C6D0",
      borderRadius: "0.75rem",
    },
  },
  {
    label: "Royal Sapphire",
    values: {
      primaryColor: "#0F172A",
      accentColor: "#1D4ED8",
      backgroundColor: "#F8FAFC",
      cardColor: "#FFFFFF",
      borderColor: "#E2E8F0",
      inputColor: "#CBD5E1",
      borderRadius: "0.75rem",
    },
  },
  {
    label: "Emerald Craft",
    values: {
      primaryColor: "#14261C",
      accentColor: "#047857",
      backgroundColor: "#F6FAF7",
      cardColor: "#FFFFFF",
      borderColor: "#DCE7DF",
      inputColor: "#C2D3C7",
      borderRadius: "0.5rem",
    },
  },
  {
    label: "Burgundy Silk",
    values: {
      primaryColor: "#27141A",
      accentColor: "#9F1239",
      backgroundColor: "#FAF7F8",
      cardColor: "#FFFFFF",
      borderColor: "#EADFE2",
      inputColor: "#D6C5CA",
      borderRadius: "1rem",
    },
  },
]

const RADIUS_OPTIONS = [
  { value: "0rem", label: "Sharp (0px)" },
  { value: "0.25rem", label: "Crisp (4px)" },
  { value: "0.5rem", label: "Medium (8px)" },
  { value: "0.75rem", label: "Default (12px)" },
  { value: "1rem", label: "Soft (16px)" },
  { value: "1.25rem", label: "Extra Soft (20px)" },
]

export function AppearanceSettingsPanel({
  canEdit,
  onStatus,
}: {
  canEdit: boolean
  onStatus: (next: { error?: string; success?: string }) => void
}) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [config, setConfig] = useState<SiteAppearanceConfig>(DEFAULT_SITE_APPEARANCE)

  useEffect(() => {
    const loadAppearance = async () => {
      try {
        const res = await fetch("/api/admin/appearance", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as SiteAppearanceConfig
        setConfig({ ...DEFAULT_SITE_APPEARANCE, ...data })
      } catch {
        // fallback to default state
      } finally {
        setLoading(false)
      }
    }
    loadAppearance()
  }, [])

  const applyLivePreview = (next: SiteAppearanceConfig) => {
    const styleEl = document.getElementById("site-appearance-vars")
    if (styleEl) {
      styleEl.textContent = buildAppearanceCss(next)
    }
    document.documentElement.dataset.cardStyle = next.cardStyle
    document.documentElement.dataset.buttonStyle = next.buttonStyle
    document.documentElement.dataset.tableStyle = next.tableStyle
    window.dispatchEvent(new CustomEvent("tailorhub:appearance-updated", { detail: next }))
  }

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return
    onStatus({ error: "", success: "" })
    setUploadingLogo(true)
    try {
      const formData = new FormData()
      formData.append("file", file)
      formData.append("folder", "/tailorhub/branding")
      const res = await fetch("/api/uploads/imagekit", {
        method: "POST",
        body: formData,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) {
        onStatus({ error: data.error || "Failed to upload logo." })
        return
      }
      updateField("logoUrl", String(data.url))
      onStatus({ success: "Logo uploaded. Click Save Theme Settings to apply across site, app & notifications." })
    } catch {
      onStatus({ error: "Failed to upload logo." })
    } finally {
      setUploadingLogo(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const updateField = <K extends keyof SiteAppearanceConfig>(key: K, value: SiteAppearanceConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value }
      applyLivePreview(next)
      return next
    })
  }

  const handleSave = async () => {
    onStatus({ error: "", success: "" })
    setSaving(true)
    try {
      const res = await fetch("/api/admin/appearance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        onStatus({ error: data.error || "Failed to save appearance settings." })
        return
      }
      const nextConfig = { ...DEFAULT_SITE_APPEARANCE, ...(data as SiteAppearanceConfig) }
      setConfig(nextConfig)
      applyLivePreview(nextConfig)
      onStatus({ success: "Storefront theme, colors, and roundness saved to database." })
      router.refresh()
    } catch {
      onStatus({ error: "Failed to save appearance settings." })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    onStatus({ error: "", success: "" })
    setSaving(true)
    try {
      const res = await fetch("/api/admin/appearance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        onStatus({ error: data.error || "Failed to reset appearance settings." })
        return
      }
      const nextConfig = { ...DEFAULT_SITE_APPEARANCE, ...(data as SiteAppearanceConfig) }
      setConfig(nextConfig)
      applyLivePreview(nextConfig)
      onStatus({ success: "Theme reset to TailorHub defaults." })
      router.refresh()
    } catch {
      onStatus({ error: "Failed to reset appearance settings." })
    } finally {
      setSaving(false)
    }
  }

  const colorFields: Array<{ key: keyof SiteAppearanceConfig; label: string; help: string }> = [
    { key: "primaryColor", label: "Primary Color", help: "Buttons & active indicators" },
    { key: "accentColor", label: "Accent Color", help: "Prices, badges & focus rings" },
    { key: "backgroundColor", label: "Light Background", help: "Main light canvas surface" },
    { key: "cardColor", label: "Light Card Surface", help: "Product & panel containers" },
    { key: "borderColor", label: "Light Border Color", help: "Card & divider outlines" },
    { key: "inputColor", label: "Input Underline", help: "Bottom border of inputs/selects" },
  ]

  return (
    <Card className="space-y-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-accent" />
            <h2 className="text-lg font-semibold">Theme, Colors & Roundness</h2>
            <Badge variant="outline" className="text-[11px]">Saved to DB</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Customize storefront brand colors, corner roundness, and UI component styles globally for all visitors.
          </p>
        </div>
        {canEdit ? (
          <Button type="button" variant="outline" size="sm" onClick={handleReset} disabled={saving || loading}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset Defaults
          </Button>
        ) : null}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading site appearance settings...</p>
      ) : (
        <div className="space-y-6">
          {/* Quick Presets */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Quick Theme Presets</p>
            <div className="flex flex-wrap gap-2">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => {
                    const next = { ...config, ...preset.values }
                    setConfig(next)
                    applyLivePreview(next)
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-border"
                    style={{ backgroundColor: preset.values.accentColor }}
                  />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Brand Identity & Logo Upload */}
          <div className="space-y-4">
            <div className="rounded-xl border border-border/80 bg-background/60 p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  {config.logoUrl ? (
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={config.logoUrl} alt={config.brandName} className="h-full w-full object-contain" />
                    </div>
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                      <Scissors className="h-6 w-6" />
                    </div>
                  )}
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">Site, PWA App & Notification Logo</p>
                    <p className="text-xs text-muted-foreground">
                      Auto-updates Navbar, Footer, Sidebars, PWA App Icon, and Push Notifications.
                    </p>
                  </div>
                </div>

                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                      className="hidden"
                      onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingLogo ? (
                        <>
                          <Spinner className="mr-1.5" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                          Upload Logo
                        </>
                      )}
                    </Button>
                    {config.logoUrl ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => updateField("logoUrl", null)}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Use Default
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="mt-3 space-y-1">
                <label htmlFor="appearance-logo-url" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Or Logo Image URL
                </label>
                <input
                  id="appearance-logo-url"
                  type="url"
                  value={config.logoUrl || ""}
                  onChange={(e) => updateField("logoUrl", e.target.value.trim() || null)}
                  placeholder="https://... or /android-192x192.png (leave blank for default icon)"
                  disabled={!canEdit}
                  className="h-9 w-full px-1 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="appearance-brand" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Brand Name
                </label>
                <input
                  id="appearance-brand"
                  value={config.brandName}
                  onChange={(e) => updateField("brandName", e.target.value)}
                  disabled={!canEdit}
                  className="h-10 w-full px-1 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="appearance-tagline" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Site Tagline (SEO & OG)
                </label>
                <input
                  id="appearance-tagline"
                  value={config.tagline}
                  onChange={(e) => updateField("tagline", e.target.value)}
                  disabled={!canEdit}
                  className="h-10 w-full px-1 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Color Palette */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Color Palette</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {colorFields.map((field) => {
                const val = String(config[field.key] || "#000000")
                return (
                  <div key={field.key} className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/60 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{field.label}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{field.help}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <input
                        type="color"
                        aria-label={field.label}
                        value={val}
                        onChange={(e) => updateField(field.key, e.target.value as SiteAppearanceConfig[typeof field.key])}
                        disabled={!canEdit}
                        className="h-8 w-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
                      />
                      <span className="w-16 font-mono text-[11px] text-muted-foreground uppercase">{val}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Roundness & Surface Styles */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor="appearance-radius" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Corner Roundness
              </label>
              <select
                id="appearance-radius"
                value={config.borderRadius}
                onChange={(e) => updateField("borderRadius", e.target.value)}
                disabled={!canEdit}
                className="h-10 w-full px-1 text-sm"
              >
                {RADIUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="appearance-card-style" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Card Style
              </label>
              <select
                id="appearance-card-style"
                value={config.cardStyle}
                onChange={(e) => updateField("cardStyle", e.target.value as SiteAppearanceConfig["cardStyle"])}
                disabled={!canEdit}
                className="h-10 w-full px-1 text-sm"
              >
                <option value="bordered">Bordered (Clean)</option>
                <option value="elevated">Elevated Shadow</option>
                <option value="flat">Soft Flat</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="appearance-button-style" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Button Shape
              </label>
              <select
                id="appearance-button-style"
                value={config.buttonStyle}
                onChange={(e) => updateField("buttonStyle", e.target.value as SiteAppearanceConfig["buttonStyle"])}
                disabled={!canEdit}
                className="h-10 w-full px-1 text-sm"
              >
                <option value="rounded">Standard Rounded</option>
                <option value="pill">Pill Full-Rounded</option>
                <option value="sharp">Sharp Minimal</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="appearance-table-style" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Table Dividers
              </label>
              <select
                id="appearance-table-style"
                value={config.tableStyle}
                onChange={(e) => updateField("tableStyle", e.target.value as SiteAppearanceConfig["tableStyle"])}
                disabled={!canEdit}
                className="h-10 w-full px-1 text-sm"
              >
                <option value="bordered">Crisp Borders</option>
                <option value="minimal">Soft Minimal</option>
              </select>
            </div>
          </div>

          {/* Live Preview Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-secondary/35 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent" />
                <span className="text-sm font-semibold">{config.brandName} Live Preview</span>
                <Badge>Featured</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{config.tagline}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm">
                Secondary
              </Button>
              <Button type="button" size="sm">
                Primary Action
              </Button>
            </div>
          </div>

          {canEdit ? (
            <div className="flex justify-end">
              <Button type="button" size="lg" onClick={handleSave} disabled={saving} className="min-w-48">
                {saving ? (
                  <>
                    <Spinner className="mr-2" />
                    Saving Theme...
                  </>
                ) : (
                  "Save Theme Settings"
                )}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  )
}
