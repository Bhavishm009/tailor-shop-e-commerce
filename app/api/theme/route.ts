import { NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { DEFAULT_APPEARANCE, getSiteAppearance, type SiteAppearanceConfig } from "@/lib/theme-settings"

export async function GET() {
  try {
    const theme = await getSiteAppearance()
    return NextResponse.json(theme, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    })
  } catch (error) {
    console.error("[theme/get]", error)
    return NextResponse.json(DEFAULT_APPEARANCE, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    })
  }
}

export async function PUT(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const body = (await request.json()) as Partial<SiteAppearanceConfig> & { reset?: boolean }

    const data: SiteAppearanceConfig = body.reset
      ? { ...DEFAULT_APPEARANCE }
      : {
          brandName: body.brandName?.trim() || DEFAULT_APPEARANCE.brandName,
          tagline: body.tagline?.trim() || DEFAULT_APPEARANCE.tagline,
          primaryColor: body.primaryColor?.trim() || DEFAULT_APPEARANCE.primaryColor,
          accentColor: body.accentColor?.trim() || DEFAULT_APPEARANCE.accentColor,
          backgroundColor: body.backgroundColor?.trim() || DEFAULT_APPEARANCE.backgroundColor,
          cardColor: body.cardColor?.trim() || DEFAULT_APPEARANCE.cardColor,
          borderColor: body.borderColor?.trim() || DEFAULT_APPEARANCE.borderColor,
          inputColor: body.inputColor?.trim() || DEFAULT_APPEARANCE.inputColor,
          borderRadius: body.borderRadius?.trim() || DEFAULT_APPEARANCE.borderRadius,
          cardStyle: body.cardStyle || DEFAULT_APPEARANCE.cardStyle,
          inputStyle: body.inputStyle || DEFAULT_APPEARANCE.inputStyle,
          buttonStyle: body.buttonStyle || DEFAULT_APPEARANCE.buttonStyle,
          tableStyle: body.tableStyle || DEFAULT_APPEARANCE.tableStyle,
          selectStyle: body.selectStyle || DEFAULT_APPEARANCE.selectStyle,
        }

    const updated = await db.siteAppearance.upsert({
      where: { id: "default" },
      create: { id: "default", ...data },
      update: data,
    })

    revalidateTag("site-theme", "max")
    return NextResponse.json(updated, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    })
  } catch (error) {
    console.error("[theme/put]", error)
    return NextResponse.json({ error: "Failed to save theme settings" }, { status: 500 })
  }
}
