"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { applyThemeToDocument } from "@/components/theme-customizer-provider"
import {
  DEFAULT_APPEARANCE,
  type ButtonStyle,
  type CardStyle,
  type InputStyle,
  type SelectStyle,
  type SiteAppearanceConfig,
  type TableStyle,
} from "@/lib/theme-types"
import { toast } from "sonner"
import { Palette, RotateCcw, Save, Scissors, Sparkles } from "lucide-react"
import { usePermissions } from "@/hooks/use-permissions"

const PRESETS: Array<{ name: string; patch: Partial<SiteAppearanceConfig> }> = [
  {
    name: "Espresso & Gold",
    patch: {
      primaryColor: "#1C1917",
      accentColor: "#A16207",
      backgroundColor: "#FAFAF9",
      cardColor: "#FFFFFF",
      borderColor: "#E7E5E4",
      inputColor: "#D6D3D1",
    },
  },
  {
    name: "Midnight Navy & Amber",
    patch: {
      primaryColor: "#0F172A",
      accentColor: "#B45309",
      backgroundColor: "#F8FAFC",
      cardColor: "#FFFFFF",
      borderColor: "#CBD5E1",
      inputColor: "#94A3B8",
    },
  },
  {
    name: "Emerald & Ivory",
    patch: {
      primaryColor: "#064E3B",
      accentColor: "#B45309",
      backgroundColor: "#FBFBF9",
      cardColor: "#FFFFFF",
      borderColor: "#D1FAE5",
      inputColor: "#A7F3D0",
    },
  },
  {
    name: "Burgundy & Champagne",
    patch: {
      primaryColor: "#4C0519",
      accentColor: "#A16207",
      backgroundColor: "#FFFBFB",
      cardColor: "#FFFFFF",
      borderColor: "#FECDD3",
      inputColor: "#FDA4AF",
    },
  },
  {
    name: "Royal Indigo & Rose Gold",
    patch: {
      primaryColor: "#1E1B4B",
      accentColor: "#BE185D",
      backgroundColor: "#F8FAFC",
      cardColor: "#FFFFFF",
      borderColor: "#E0E7FF",
      inputColor: "#A5B4FC",
    },
  },
  {
    name: "Charcoal & Copper",
    patch: {
      primaryColor: "#27272A",
      accentColor: "#C2410C",
      backgroundColor: "#F4F4F5",
      cardColor: "#FFFFFF",
      borderColor: "#D4D4D8",
      inputColor: "#A1A1AA",
    },
  },
  {
    name: "Forest Sage & Terracotta",
    patch: {
      primaryColor: "#14532D",
      accentColor: "#9A3412",
      backgroundColor: "#F7F9F7",
      cardColor: "#FFFFFF",
      borderColor: "#BBF7D0",
      inputColor: "#86EFAC",
    },
  },
  {
    name: "Obsidian & Warm Silver",
    patch: {
      primaryColor: "#09090B",
      accentColor: "#52525B",
      backgroundColor: "#FAFAFA",
      cardColor: "#FFFFFF",
      borderColor: "#E4E4E7",
      inputColor: "#A1A1AA",
    },
  },
  {
    name: "Sandstone & Espresso",
    patch: {
      primaryColor: "#451A03",
      accentColor: "#D97706",
      backgroundColor: "#FEFCE8",
      cardColor: "#FFFFFF",
      borderColor: "#FDE68A",
      inputColor: "#D97706",
    },
  },
  {
    name: "Plum & Satin Brass",
    patch: {
      primaryColor: "#3B0764",
      accentColor: "#CA8A04",
      backgroundColor: "#FAF5FF",
      cardColor: "#FFFFFF",
      borderColor: "#E9D5FF",
      inputColor: "#C084FC",
    },
  },
]

export default function AppearanceCustomizerPage() {
  const { can } = usePermissions()
  const canEdit = can("settings", "edit")
  const [form, setForm] = useState<SiteAppearanceConfig>(DEFAULT_APPEARANCE)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/theme", { cache: "no-store" })
        if (res.ok) {
          const data = (await res.json()) as SiteAppearanceConfig
          setForm(data)
          applyThemeToDocument(data)
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const updateField = <K extends keyof SiteAppearanceConfig>(key: K, value: SiteAppearanceConfig[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      applyThemeToDocument(next)
      return next
    })
  }

  const applyPreset = (patch: Partial<SiteAppearanceConfig>) => {
    setForm((prev) => {
      const next = { ...prev, ...patch }
      applyThemeToDocument(next)
      return next
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (!res.ok) {
        toast.error("Failed to save theme settings")
        return
      }
      const saved = (await res.json()) as SiteAppearanceConfig
      setForm(saved)
      applyThemeToDocument(saved)
      window.dispatchEvent(new CustomEvent("tailorhub:theme-updated", { detail: saved }))
      toast.success("Theme & UI appearance saved for your shop")
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      })
      if (!res.ok) {
        toast.error("Failed to reset theme")
        return
      }
      const saved = (await res.json()) as SiteAppearanceConfig
      setForm(saved)
      applyThemeToDocument(saved)
      window.dispatchEvent(new CustomEvent("tailorhub:theme-updated", { detail: saved }))
      toast.success("Reset to default luxury theme")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Client Brand Studio</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Theme, Colors & UI Customizer</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Customize brand colors, card surfaces, input fields, button shapes, and corner radius live.
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void handleReset()} disabled={saving || loading}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset Defaults
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving || loading}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving..." : "Save Appearance"}
            </Button>
          </div>
        ) : null}
      </div>

      {/* Presets */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Palette className="h-4 w-4 text-accent" />
          Quick Luxury Palettes
        </div>
        <div className="flex flex-wrap gap-2.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => applyPreset(preset.patch)}
              className="cursor-pointer inline-flex items-center gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-medium transition hover:border-primary"
            >
              <span
                className="h-4 w-4 rounded-full border"
                style={{ backgroundColor: preset.patch.primaryColor }}
              />
              <span
                className="h-4 w-4 rounded-full border"
                style={{ backgroundColor: preset.patch.accentColor }}
              />
              {preset.name}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        {/* Controls */}
        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <h2 className="font-display text-xl font-semibold">Colors & Brand</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="brand-name">Shop Name</Label>
                <Input
                  id="brand-name"
                  value={form.brandName}
                  onChange={(e) => updateField("brandName", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="brand-tagline">Tagline</Label>
                <Input
                  id="brand-tagline"
                  value={form.tagline}
                  onChange={(e) => updateField("tagline", e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {(
                [
                  ["primaryColor", "Primary Color"],
                  ["accentColor", "Accent / Gold"],
                  ["backgroundColor", "Page Background"],
                  ["cardColor", "Card Surface"],
                  ["borderColor", "Border Color"],
                  ["inputColor", "Input Border"],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="space-y-1.5">
                  <Label htmlFor={`color-${field}`}>{label}</Label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`color-${field}`}
                      type="color"
                      value={form[field]}
                      onChange={(e) => updateField(field, e.target.value)}
                      className="h-10 w-12 cursor-pointer rounded-md border border-border bg-transparent p-1"
                    />
                    <Input
                      value={form[field]}
                      onChange={(e) => updateField(field, e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4 p-6">
            <h2 className="font-display text-xl font-semibold">Cards, Inputs, Selects, Tables & Buttons</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="card-style">Card Style</Label>
                <select
                  id="card-style"
                  value={form.cardStyle}
                  onChange={(e) => updateField("cardStyle", e.target.value as CardStyle)}
                  className="w-full"
                >
                  <option value="bordered">Bordered (Clean)</option>
                  <option value="elevated">Elevated (Soft Shadow)</option>
                  <option value="flat">Flat (Minimal)</option>
                  <option value="glass">Glassmorphic (Translucent)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="input-style">Input Field Style</Label>
                <select
                  id="input-style"
                  value={form.inputStyle}
                  onChange={(e) => updateField("inputStyle", e.target.value as InputStyle)}
                  className="w-full"
                >
                  <option value="outlined">Outlined (Default)</option>
                  <option value="filled">Filled (Soft Tint)</option>
                  <option value="underlined">Underlined (Editorial)</option>
                  <option value="blue">Blue Variant</option>
                  <option value="red">Red Variant</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="select-style">Select Dropdown Style</Label>
                <select
                  id="select-style"
                  value={form.selectStyle}
                  onChange={(e) => updateField("selectStyle", e.target.value as SelectStyle)}
                  className="w-full"
                >
                  <option value="outlined">Outlined (Default)</option>
                  <option value="filled">Filled (Soft Tint)</option>
                  <option value="underlined">Underlined</option>
                  <option value="pill">Pill Rounded</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="table-style">Table Style</Label>
                <select
                  id="table-style"
                  value={form.tableStyle}
                  onChange={(e) => updateField("tableStyle", e.target.value as TableStyle)}
                  className="w-full"
                >
                  <option value="bordered">Bordered (Default)</option>
                  <option value="striped">Zebra Striped</option>
                  <option value="minimal">Minimal (Borderless)</option>
                  <option value="elevated">Elevated Card Table</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="button-style">Button Shape</Label>
                <select
                  id="button-style"
                  value={form.buttonStyle}
                  onChange={(e) => updateField("buttonStyle", e.target.value as ButtonStyle)}
                  className="w-full"
                >
                  <option value="rounded">Rounded</option>
                  <option value="pill">Pill</option>
                  <option value="sharp">Sharp</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="border-radius">Corner Radius</Label>
                <select
                  id="border-radius"
                  value={form.borderRadius}
                  onChange={(e) => updateField("borderRadius", e.target.value)}
                  className="w-full"
                >
                  <option value="0.25rem">Sharp (4px)</option>
                  <option value="0.5rem">Compact (8px)</option>
                  <option value="0.75rem">Balanced (12px)</option>
                  <option value="1rem">Soft (16px)</option>
                  <option value="1.25rem">Luxury Pill (20px)</option>
                </select>
              </div>
            </div>
          </Card>
        </div>

        {/* Live Preview */}
        <div className="space-y-4">
          <Card className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <Badge variant="outline" className="gap-1.5">
                <Sparkles className="h-3 w-3 text-accent" />
                Live Component Preview
              </Badge>
              <Scissors className="h-5 w-5 text-primary" />
            </div>

            <div>
              <h3 className="font-display text-2xl font-semibold">{form.brandName}</h3>
              <p className="text-sm text-muted-foreground">{form.tagline}</p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="preview-input">Sample Measurement Input</Label>
                <Input id="preview-input" placeholder="Chest: 40 inches" />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="preview-select">Sample Select Dropdown</Label>
                <select id="preview-select" className="w-full" defaultValue="STITCHING">
                  <option value="PENDING">Pending</option>
                  <option value="STITCHING">Stitching</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>

              <div className="overflow-hidden rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Order</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    <tr className="bg-amber-50/70 dark:bg-amber-950/20">
                      <td className="px-3 py-2">ST-1042</td>
                      <td className="px-3 py-2 font-medium text-amber-700 dark:text-amber-300">PENDING</td>
                    </tr>
                    <tr className="bg-emerald-50/70 dark:bg-emerald-950/20">
                      <td className="px-3 py-2">ST-1043</td>
                      <td className="px-3 py-2 font-medium text-emerald-700 dark:text-emerald-300">COMPLETED</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button type="button">Primary Action</Button>
                <Button type="button" variant="outline">
                  Secondary Action
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
