import { db } from "@/lib/db"
import {
  DEFAULT_SITE_APPEARANCE,
  sanitizeAppearanceInput,
  type SiteAppearanceConfig,
} from "@/lib/appearance"

export async function getSiteAppearance(): Promise<SiteAppearanceConfig> {
  try {
    const row = await db.siteAppearance.findUnique({ where: { id: "default" } })
    if (!row) return DEFAULT_SITE_APPEARANCE
    return {
      ...sanitizeAppearanceInput(row),
      updatedAt: row.updatedAt.toISOString(),
    }
  } catch {
    return DEFAULT_SITE_APPEARANCE
  }
}
