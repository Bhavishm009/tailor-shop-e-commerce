import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import {
  DEFAULT_APPEARANCE,
  type ButtonStyle,
  type CardStyle,
  type InputStyle,
  type SelectStyle,
  type SiteAppearanceConfig,
  type TableStyle,
} from "@/lib/theme-types"

export {
  DEFAULT_APPEARANCE,
  type ButtonStyle,
  type CardStyle,
  type InputStyle,
  type SelectStyle,
  type SiteAppearanceConfig,
  type TableStyle,
}

export const getSiteAppearance = unstable_cache(
  async (): Promise<SiteAppearanceConfig> => {
    const record = await db.siteAppearance.upsert({
      where: { id: "default" },
      create: { id: "default", ...DEFAULT_APPEARANCE },
      update: {},
    })

    return {
      brandName: record.brandName,
      tagline: record.tagline,
      primaryColor: record.primaryColor,
      accentColor: record.accentColor,
      backgroundColor: record.backgroundColor,
      cardColor: record.cardColor,
      borderColor: record.borderColor,
      inputColor: record.inputColor,
      borderRadius: record.borderRadius,
      cardStyle: (record.cardStyle as CardStyle) || "bordered",
      inputStyle: (record.inputStyle as InputStyle) || "outlined",
      buttonStyle: (record.buttonStyle as ButtonStyle) || "rounded",
      tableStyle: (record.tableStyle as TableStyle) || "bordered",
      selectStyle: (record.selectStyle as SelectStyle) || "outlined",
    }
  },
  ["site-appearance"],
  { revalidate: 300, tags: ["site-theme"] },
)
