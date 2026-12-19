import { config } from "dotenv"
config({ path: process.env.SEED_ENV_FILE || ".env.local", override: true })
config()

import { ProductMasterType } from "@prisma/client"
import seedMedia from "../lib/seed-media-urls.json"
import { DEFAULT_STITCHING_SERVICES } from "../lib/stitching-service-defaults"

const ALL_COLORS = [
  "Black",
  "White",
  "Navy",
  "Grey",
  "Maroon",
  "Olive",
  "Cream",
  "Red",
  "Blue",
  "Green",
  "Brown",
  "Pink",
] as const

type GarmentKey = keyof typeof seedMedia.colorVariants

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
}

function resolveGarmentKey(category: string, name: string): GarmentKey {
  const key = `${category} ${name}`.toLowerCase()
  if (key.includes("blouse")) return "blouse"
  if (key.includes("kurta") || key.includes("ethnic")) return "kurta"
  if (key.includes("blazer")) return "blazer"
  if (key.includes("jacket")) return "jacket"
  if (key.includes("jean")) return "jeans"
  if (key.includes("trouser") || key.includes("pant")) return "trousers"
  if (key.includes("saree")) return "saree"
  if (key.includes("dress")) return "dress"
  if (key.includes("lehenga")) return "lehenga"
  return "shirt"
}

function buildProductColorPayload(garmentKey: GarmentKey, preferredColor?: string | null) {
  const palette = seedMedia.colorVariants[garmentKey] as Record<string, string>
  const heroColor =
    preferredColor && (ALL_COLORS as readonly string[]).includes(preferredColor) ? preferredColor : ALL_COLORS[0]
  const orderedColors = [heroColor, ...ALL_COLORS.filter((c) => c !== heroColor)]
  const colorImages: Record<string, string[]> = {}
  for (const colorName of orderedColors) {
    const url = palette[colorName]
    if (url) colorImages[colorName] = [url]
  }
  const primaryImage = palette[heroColor] || seedMedia.products[garmentKey]
  const galleryImages = orderedColors
    .slice(0, 5)
    .map((c) => palette[c])
    .filter((u): u is string => Boolean(u))

  return {
    heroColor,
    orderedColors,
    colorImages,
    primaryImage,
    galleryImages: galleryImages.length > 0 ? galleryImages : [primaryImage],
  }
}

function resolveServiceImage(key: string, name: string, category: string): string {
  const token = `${key} ${name} ${category}`.toLowerCase()
  if (token.includes("blouse")) return seedMedia.products.blouse
  if (token.includes("lehenga")) return seedMedia.products.lehenga
  if (token.includes("saree")) return seedMedia.products.saree
  if (token.includes("blazer") || token.includes("bandhgala") || token.includes("suit")) return seedMedia.products.blazer
  if (token.includes("jacket") || token.includes("nehru")) return seedMedia.products.jacket
  if (token.includes("pant") || token.includes("trouser") || token.includes("chino")) return seedMedia.products.trousers
  if (token.includes("dress") || token.includes("palazzo") || token.includes("anarkali") || token.includes("salwar")) return seedMedia.products.dress
  if (token.includes("kurta")) return seedMedia.products.kurta
  return seedMedia.products.shirt
}

const CURATED_NEW_PRODUCTS = [
  {
    name: "Linen Atelier Shirt — Sky Blue",
    slug: "linen-atelier-shirt-sky-blue",
    category: "Shirts",
    subcategory: "Casual Wear",
    clothType: "Casual",
    material: "Linen",
    price: 2499,
    stock: 18,
    primaryColor: "Blue",
    size: "M",
    description: "Breathable woven European linen shirt with bespoke mother-of-pearl buttons and crisp collar.",
  },
  {
    name: "Ivory & Terracotta Festive Kurta Set",
    slug: "ivory-terracotta-festive-kurta-set",
    category: "Ethnic Sets",
    subcategory: "Festive Wear",
    clothType: "Traditional",
    material: "Silk",
    price: 4299,
    stock: 14,
    primaryColor: "Cream",
    size: "L",
    description: "Embroidered chanderi-silk kurta paired with tailored trousers and hand-loomed terracotta stole.",
  },
  {
    name: "Camel Wool Bespoke Blazer",
    slug: "camel-wool-bespoke-blazer",
    category: "Blazers",
    subcategory: "Formal Wear",
    clothType: "Formal",
    material: "Wool",
    price: 6899,
    stock: 10,
    primaryColor: "Brown",
    size: "L",
    description: "Half-canvas camel wool tailored blazer with hand-finished lapel roll and Bemberg lining.",
  },
  {
    name: "Charcoal Tailored Pleated Trousers",
    slug: "charcoal-tailored-pleated-trousers",
    category: "Trousers",
    subcategory: "Office Wear",
    clothType: "Formal",
    material: "Wool",
    price: 2899,
    stock: 22,
    primaryColor: "Grey",
    size: "32",
    description: "Sharp double-pleat dress trousers tailored for clean drape and all-day comfort.",
  },
  {
    name: "Sage & Zari Handwoven Silk Saree",
    slug: "sage-zari-handwoven-silk-saree",
    category: "Sarees",
    subcategory: "Wedding Collection",
    clothType: "Wedding",
    material: "Silk",
    price: 7499,
    stock: 9,
    primaryColor: "Green",
    size: "M",
    description: "Lustrous sage woven silk saree finished with hand-knotted tassels and pure zari border.",
  },
  {
    name: "Charcoal Olive Structured Field Jacket",
    slug: "charcoal-olive-structured-field-jacket",
    category: "Jackets",
    subcategory: "Outerwear",
    clothType: "Casual",
    material: "Cotton",
    price: 4599,
    stock: 15,
    primaryColor: "Olive",
    size: "L",
    description: "Multi-pocket tailored cotton-twill field jacket cut cleanly for structured layering.",
  },
  {
    name: "Selvedge Indigo Tailored Jeans",
    slug: "selvedge-indigo-tailored-jeans",
    category: "Jeans",
    subcategory: "Denim",
    clothType: "Daily Wear",
    material: "Denim",
    price: 3199,
    stock: 24,
    primaryColor: "Navy",
    size: "32",
    description: "13oz Japanese-inspired dark indigo selvedge denim tapered with clean chain-stitch hems.",
  },
  {
    name: "Terracotta Pleated Atelier Dress",
    slug: "terracotta-pleated-atelier-dress",
    category: "Dresses",
    subcategory: "Occasion Wear",
    clothType: "Party Wear",
    material: "Georgette",
    price: 3899,
    stock: 16,
    primaryColor: "Red",
    size: "S",
    description: "Fluid pleated occasion dress tailored with a sculpted bodice and airy flowing skirt.",
  },
  {
    name: "Champagne & Maroon Bridal Lehenga",
    slug: "champagne-maroon-bridal-lehenga",
    category: "Lehengas",
    subcategory: "Bridal",
    clothType: "Wedding",
    material: "Silk",
    price: 12999,
    stock: 6,
    primaryColor: "Maroon",
    size: "M",
    description: "Heirloom bridal lehenga embroidered in antique gold threads with custom-fitted choli.",
  },
  {
    name: "Maroon Zari Silk Saree Blouse",
    slug: "maroon-zari-silk-saree-blouse",
    category: "Kurtas",
    subcategory: "Ethnic Essentials",
    clothType: "Traditional",
    material: "Silk",
    price: 2199,
    stock: 19,
    primaryColor: "Maroon",
    size: "M",
    description: "Ready-to-wear padded silk saree blouse adorned with bespoke zari neck and sleeve motifs.",
  },
]

const BLOG_BANNERS = [
  seedMedia.banners["offer-atelier"],
  seedMedia.banners["custom-studio"],
  seedMedia.banners["signature-collection"],
]

async function main() {
  const { db } = await import("@/lib/db")
  try {
    // 0. Ensure all 12 COLOR ProductMasters exist & are active
    const colorMasterIds: string[] = []
    for (const colorName of ALL_COLORS) {
      const colorSlug = slugify(colorName)
      const existing = await db.productMaster.findFirst({
        where: { type: ProductMasterType.COLOR, slug: colorSlug },
        select: { id: true, isActive: true },
      })
      if (existing) {
        if (!existing.isActive) {
          await db.productMaster.update({ where: { id: existing.id }, data: { isActive: true } })
        }
        colorMasterIds.push(existing.id)
      } else {
        const created = await db.productMaster.create({
          data: {
            name: colorName,
            slug: colorSlug,
            type: ProductMasterType.COLOR,
            isActive: true,
          },
          select: { id: true },
        })
        colorMasterIds.push(created.id)
      }
    }

    // 1. Update ALL existing products with full 12-color palette + dedicated ImageKit colorImages + masterSelections
    const products = await db.product.findMany({
      select: { id: true, name: true, slug: true, category: true, color: true },
    })

    const curatedColorBySlug = new Map(CURATED_NEW_PRODUCTS.map((item) => [item.slug, item.primaryColor]))
    let updatedProducts = 0
    for (const p of products) {
      const garmentKey = resolveGarmentKey(p.category, p.name)
      const preferred = (p.slug ? curatedColorBySlug.get(p.slug) : undefined) || p.color
      const payload = buildProductColorPayload(garmentKey, preferred)

      await db.product.update({
        where: { id: p.id },
        data: {
          image: payload.primaryImage,
          images: payload.galleryImages,
          color: payload.heroColor,
          colors: payload.orderedColors,
          colorImages: payload.colorImages,
        },
      })

      await db.productMasterSelection.createMany({
        data: colorMasterIds.map((masterId) => ({
          productId: p.id,
          masterId,
        })),
        skipDuplicates: true,
      })
      updatedProducts += 1
    }

    // 2. Add curated products if missing (idempotent by slug)
    let createdProducts = 0
    const existingSlugs = new Set(products.map((p) => p.slug).filter(Boolean))
    for (const item of CURATED_NEW_PRODUCTS) {
      if (existingSlugs.has(item.slug)) continue
      const garmentKey = resolveGarmentKey(item.category, item.name)
      const payload = buildProductColorPayload(garmentKey, item.primaryColor)
      const created = await db.product.create({
        data: {
          name: item.name,
          slug: item.slug,
          description: item.description,
          price: item.price,
          image: payload.primaryImage,
          images: payload.galleryImages,
          colorImages: payload.colorImages,
          videos: [],
          category: item.category,
          subcategory: item.subcategory,
          clothType: item.clothType,
          material: item.material,
          color: payload.heroColor,
          colors: payload.orderedColors,
          size: item.size,
          tags: ["featured", "atelier", item.category.toLowerCase()],
          highlights: ["Bespoke Atelier Finish", "12 Studio Colorways", "3:4 Studio Verified"],
          seoTitle: `${item.name} | TailorHub`,
          seoDescription: item.description,
          stock: item.stock,
          isActive: true,
        },
      })

      await db.productMasterSelection.createMany({
        data: colorMasterIds.map((masterId) => ({
          productId: created.id,
          masterId,
        })),
        skipDuplicates: true,
      })
      createdProducts += 1
    }

    // 3. Upsert & update Stitching Services with crisp ImageKit studio images (including single-pair trousers)
    const existingServices = await db.stitchingService.findMany()
    let updatedServices = 0
    for (const svc of existingServices) {
      const target = resolveServiceImage(svc.key, svc.name, svc.category)
      if (!svc.image || !svc.image.includes("ik.imagekit.io/fofqaymw9") || svc.image.includes("trousers_AlHDzdS-N")) {
        await db.stitchingService.update({
          where: { id: svc.id },
          data: { image: target },
        })
        updatedServices += 1
      }
    }

    let createdServices = 0
    const existingKeys = new Set(existingServices.map((s) => s.key))
    for (const def of DEFAULT_STITCHING_SERVICES) {
      if (existingKeys.has(def.key)) continue
      await db.stitchingService.create({
        data: {
          key: def.key,
          category: def.category,
          name: def.name,
          measurementType: def.measurementType,
          image: def.image,
          measurementGuideImage: def.measurementGuideImage,
          measurementFields: def.measurementFields,
          customerPrice: def.customerPrice,
          tailorRate: def.tailorRate,
          cutterRate: def.cutterRate || 0,
          isActive: true,
        },
      })
      createdServices += 1
    }

    // 4. Sync Blogs & Fabrics to real ImageKit URLs
    const blogs = await db.blogPost.findMany({ select: { id: true, coverImage: true, ogImage: true } })
    let updatedBlogs = 0
    for (let i = 0; i < blogs.length; i += 1) {
      const b = blogs[i]
      const banner = BLOG_BANNERS[i % BLOG_BANNERS.length]
      const fixCover = !b.coverImage || !b.coverImage.includes("ik.imagekit.io/fofqaymw9")
      const fixOg = !b.ogImage || !b.ogImage.includes("ik.imagekit.io/fofqaymw9")
      if (fixCover || fixOg) {
        await db.blogPost.update({
          where: { id: b.id },
          data: {
            ...(fixCover ? { coverImage: banner } : {}),
            ...(fixOg ? { ogImage: banner } : {}),
          },
        })
        updatedBlogs += 1
      }
    }

    const fabrics = await db.fabricOption.findMany({ select: { id: true, image: true } })
    let updatedFabrics = 0
    for (const f of fabrics) {
      if (!f.image || !f.image.includes("ik.imagekit.io/fofqaymw9")) {
        await db.fabricOption.update({
          where: { id: f.id },
          data: { image: seedMedia.banners["custom-studio"] },
        })
        updatedFabrics += 1
      }
    }

    console.log(
      JSON.stringify({
        envFile: process.env.SEED_ENV_FILE || ".env.local",
        colorMastersSynced: colorMasterIds.length,
        updatedProducts,
        createdProducts,
        updatedServices,
        createdServices,
        updatedBlogs,
        updatedFabrics,
      }),
    )
  } finally {
    await db.$disconnect()
  }
}

main().catch((err) => {
  console.error("Failed populating ImageKit catalog:", err)
  process.exit(1)
})
