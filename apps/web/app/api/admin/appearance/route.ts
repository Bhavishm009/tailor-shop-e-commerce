import { NextRequest, NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import {
  DEFAULT_SITE_APPEARANCE,
  sanitizeAppearanceInput,
} from "@/lib/appearance"
import { getSiteAppearance } from "@/lib/appearance-server"

export async function GET() {
  const { response } = await requirePermission("settings", "view")
  if (response) return response

  const appearance = await getSiteAppearance()
  return NextResponse.json(appearance)
}

export async function PATCH(req: NextRequest) {
  const { response } = await requirePermission("settings", "edit")
  if (response) return response

  try {
    const body = (await req.json()) as Record<string, unknown>
    const reset = body?.reset === true
    const clean = reset ? DEFAULT_SITE_APPEARANCE : sanitizeAppearanceInput(body)

    const saved = await db.siteAppearance.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        brandName: clean.brandName,
        tagline: clean.tagline,
        logoUrl: clean.logoUrl,
        primaryColor: clean.primaryColor,
        accentColor: clean.accentColor,
        backgroundColor: clean.backgroundColor,
        cardColor: clean.cardColor,
        borderColor: clean.borderColor,
        inputColor: clean.inputColor,
        borderRadius: clean.borderRadius,
        cardStyle: clean.cardStyle,
        buttonStyle: clean.buttonStyle,
        tableStyle: clean.tableStyle,
        inputStyle: "underline",
        selectStyle: "underline",
      },
      update: {
        brandName: clean.brandName,
        tagline: clean.tagline,
        logoUrl: clean.logoUrl,
        primaryColor: clean.primaryColor,
        accentColor: clean.accentColor,
        backgroundColor: clean.backgroundColor,
        cardColor: clean.cardColor,
        borderColor: clean.borderColor,
        inputColor: clean.inputColor,
        borderRadius: clean.borderRadius,
        cardStyle: clean.cardStyle,
        buttonStyle: clean.buttonStyle,
        tableStyle: clean.tableStyle,
        inputStyle: "underline",
        selectStyle: "underline",
      },
    })

    revalidateTag("site-appearance", { expire: 0 })
    revalidatePath("/", "layout")
    revalidatePath("/manifest.webmanifest")
    revalidatePath("/opengraph-image")
    revalidatePath("/twitter-image")

    return NextResponse.json({
      ...sanitizeAppearanceInput(saved),
      updatedAt: saved.updatedAt.toISOString(),
    })
  } catch (error) {
    console.error("[admin/appearance][PATCH]", error)
    return NextResponse.json({ error: "Failed to save site appearance settings." }, { status: 500 })
  }
}
