export type SiteAppearanceConfig = {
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
  cardStyle: "bordered" | "elevated" | "flat"
  buttonStyle: "rounded" | "pill" | "sharp"
  tableStyle: "bordered" | "minimal"
  updatedAt?: string
}

export const DEFAULT_SITE_APPEARANCE: SiteAppearanceConfig = {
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
  cardStyle: "bordered",
  buttonStyle: "rounded",
  tableStyle: "bordered",
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const ALLOWED_RADII = new Set(["0rem", "0.25rem", "0.5rem", "0.75rem", "1rem", "1.25rem"])
const ALLOWED_CARD_STYLES = new Set(["bordered", "elevated", "flat"])
const ALLOWED_BUTTON_STYLES = new Set(["rounded", "pill", "sharp"])
const ALLOWED_TABLE_STYLES = new Set(["bordered", "minimal"])

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback
}

export function sanitizeLogoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.startsWith("/") || trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed.slice(0, 1000)
  }
  return null
}

export function sanitizeAppearanceInput(input: Partial<Record<keyof SiteAppearanceConfig, unknown>>): SiteAppearanceConfig {
  const cardStyle = typeof input.cardStyle === "string" && ALLOWED_CARD_STYLES.has(input.cardStyle)
    ? (input.cardStyle as SiteAppearanceConfig["cardStyle"])
    : DEFAULT_SITE_APPEARANCE.cardStyle

  const buttonStyle = typeof input.buttonStyle === "string" && ALLOWED_BUTTON_STYLES.has(input.buttonStyle)
    ? (input.buttonStyle as SiteAppearanceConfig["buttonStyle"])
    : DEFAULT_SITE_APPEARANCE.buttonStyle

  const tableStyle = typeof input.tableStyle === "string" && ALLOWED_TABLE_STYLES.has(input.tableStyle)
    ? (input.tableStyle as SiteAppearanceConfig["tableStyle"])
    : DEFAULT_SITE_APPEARANCE.tableStyle

  const borderRadius = typeof input.borderRadius === "string" && ALLOWED_RADII.has(input.borderRadius.trim())
    ? input.borderRadius.trim()
    : DEFAULT_SITE_APPEARANCE.borderRadius

  return {
    brandName:
      typeof input.brandName === "string" && input.brandName.trim()
        ? input.brandName.trim().slice(0, 60)
        : DEFAULT_SITE_APPEARANCE.brandName,
    tagline:
      typeof input.tagline === "string" && input.tagline.trim()
        ? input.tagline.trim().slice(0, 140)
        : DEFAULT_SITE_APPEARANCE.tagline,
    logoUrl: sanitizeLogoUrl(input.logoUrl),
    primaryColor: sanitizeHexColor(input.primaryColor, DEFAULT_SITE_APPEARANCE.primaryColor),
    accentColor: sanitizeHexColor(input.accentColor, DEFAULT_SITE_APPEARANCE.accentColor),
    backgroundColor: sanitizeHexColor(input.backgroundColor, DEFAULT_SITE_APPEARANCE.backgroundColor),
    cardColor: sanitizeHexColor(input.cardColor, DEFAULT_SITE_APPEARANCE.cardColor),
    borderColor: sanitizeHexColor(input.borderColor, DEFAULT_SITE_APPEARANCE.borderColor),
    inputColor: sanitizeHexColor(input.inputColor, DEFAULT_SITE_APPEARANCE.inputColor),
    borderRadius,
    cardStyle,
    buttonStyle,
    tableStyle,
  }
}

function getRelativeLuminance(hex: string): number {
  const clean = hex.replace("#", "")
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  const linear = [r, g, b].map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

export function getContrastForeground(hex: string): string {
  return getRelativeLuminance(hex) > 0.42 ? "#141417" : "#FAFAFA"
}

export function ensureDarkReadableAccent(hex: string): string {
  const lum = getRelativeLuminance(hex)
  if (lum >= 0.28) return hex
  const clean = hex.replace("#", "")
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * 0.45 + 140))
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * 0.45 + 125))
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * 0.45 + 110))
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`
}

export function buildAppearanceCss(appearance: SiteAppearanceConfig): string {
  const primaryFg = getContrastForeground(appearance.primaryColor)
  const accentFg = getContrastForeground(appearance.accentColor)
  const darkAccent = ensureDarkReadableAccent(appearance.accentColor)
  const darkAccentFg = getContrastForeground(darkAccent)

  return `
html:not(.dark) {
  --primary: ${appearance.primaryColor};
  --primary-foreground: ${primaryFg};
  --accent: ${appearance.accentColor};
  --accent-foreground: ${accentFg};
  --ring: ${appearance.accentColor};
  --background: ${appearance.backgroundColor};
  --card: ${appearance.cardColor};
  --popover: ${appearance.cardColor};
  --border: ${appearance.borderColor};
  --input: ${appearance.inputColor};
  --radius: ${appearance.borderRadius};
  --sidebar-primary: ${appearance.primaryColor};
  --sidebar-primary-foreground: ${primaryFg};
  --sidebar-ring: ${appearance.accentColor};
}
html.dark {
  --primary: ${darkAccent};
  --primary-foreground: ${darkAccentFg};
  --accent: ${darkAccent};
  --accent-foreground: ${darkAccentFg};
  --ring: ${darkAccent};
  --radius: ${appearance.borderRadius};
  --sidebar-primary: ${darkAccent};
  --sidebar-primary-foreground: ${darkAccentFg};
  --sidebar-ring: ${darkAccent};
}
`.trim()
}
