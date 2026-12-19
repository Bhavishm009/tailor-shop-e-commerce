import { db } from "@/lib/db"
import { slugifyText } from "@/lib/slug"

export async function ensureUniqueProductSlug(nameOrSlug: string, excludeProductId?: string): Promise<string> {
  const base = slugifyText(nameOrSlug) || "product"
  let candidate = base
  let suffix = 2

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const existing = await db.product.findFirst({
      where: {
        slug: candidate,
        ...(excludeProductId ? { id: { not: excludeProductId } } : {}),
      },
      select: { id: true },
    })
    if (!existing) return candidate
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  return `${base}-${Date.now().toString(36)}`
}
