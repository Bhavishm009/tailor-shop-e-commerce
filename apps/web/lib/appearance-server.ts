import { cache } from "react"
import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import {
  DEFAULT_SITE_APPEARANCE,
  sanitizeAppearanceInput,
  type SiteAppearanceConfig,
} from "@/lib/appearance"

const getCachedSiteAppearance = unstable_cache(
  async (): Promise<SiteAppearanceConfig> => {
    const row = await db.siteAppearance.findUnique({ where: { id: "default" } })
    if (!row) return DEFAULT_SITE_APPEARANCE
    return {
      ...sanitizeAppearanceInput(row),
      updatedAt: row.updatedAt.toISOString(),
    }
  },
  ["site-appearance"],
  { revalidate: 60, tags: ["site-appearance"] },
)

export const getSiteAppearance = cache(async (): Promise<SiteAppearanceConfig> => {
  try {
    return await getCachedSiteAppearance()
  } catch {
    return DEFAULT_SITE_APPEARANCE
  }
})
