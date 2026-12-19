import { config } from "dotenv"
config({ path: process.env.SEED_ENV_FILE || ".env.local", override: true })
config()

function isDemoPlaceholderUrl(url: unknown): boolean {
  return typeof url !== "string" || !url.trim() || url.includes("ik.imagekit.io/demo/")
}

function resolveStudioProductImage(category: string, name: string): string {
  const key = `${category} ${name}`.toLowerCase()
  if (key.includes("kurta") || key.includes("ethnic")) return "/products/kurta.jpg"
  if (key.includes("blazer") || key.includes("jacket")) return "/products/blazer.jpg"
  if (key.includes("trouser") || key.includes("pant") || key.includes("jean")) return "/products/trousers.jpg"
  if (key.includes("dress") || key.includes("saree")) return "/products/dress.jpg"
  if (key.includes("lehenga")) return "/products/lehenga.jpg"
  return "/products/shirt.jpg"
}

const BLOG_BANNERS = [
  "/banners/offer-atelier.jpg",
  "/banners/custom-studio.jpg",
  "/banners/signature-collection.jpg",
]

async function main() {
  const { db } = await import("@/lib/db")
  try {
  const products = await db.product.findMany({
    select: { id: true, name: true, category: true, image: true, images: true, videos: true },
  })

  let updatedProducts = 0
  for (const product of products) {
    const fallback = resolveStudioProductImage(product.category, product.name)
    const rawImages = Array.isArray(product.images)
      ? product.images.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : []
    const validImages = rawImages.filter((url) => !isDemoPlaceholderUrl(url))
    const rawVideos = Array.isArray(product.videos)
      ? product.videos.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : []
    const validVideos = rawVideos.filter((url) => !isDemoPlaceholderUrl(url))

    const needsImageFix = isDemoPlaceholderUrl(product.image)
    const needsArrayFix = rawImages.length !== validImages.length || (validImages.length === 0 && needsImageFix)
    const needsVideoFix = rawVideos.length !== validVideos.length

    if (needsImageFix || needsArrayFix || needsVideoFix) {
      const nextPrimary = needsImageFix ? validImages[0] || fallback : product.image
      const nextImages = validImages.length > 0 ? validImages : [nextPrimary as string]
      await db.product.update({
        where: { id: product.id },
        data: {
          image: nextPrimary,
          images: nextImages,
          videos: validVideos,
        },
      })
      updatedProducts += 1
    }
  }

  const blogs = await db.blogPost.findMany({
    select: { id: true, coverImage: true, ogImage: true },
  })
  let updatedBlogs = 0
  for (let i = 0; i < blogs.length; i += 1) {
    const blog = blogs[i]
    const banner = BLOG_BANNERS[i % BLOG_BANNERS.length]
    const fixCover = isDemoPlaceholderUrl(blog.coverImage)
    const fixOg = isDemoPlaceholderUrl(blog.ogImage)
    if (fixCover || fixOg) {
      await db.blogPost.update({
        where: { id: blog.id },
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
  for (const fabric of fabrics) {
    if (isDemoPlaceholderUrl(fabric.image)) {
      await db.fabricOption.update({
        where: { id: fabric.id },
        data: { image: "/banners/custom-studio.jpg" },
      })
      updatedFabrics += 1
    }
  }

  const stitchingOrders = await db.stitchingOrder.findMany({ select: { id: true, fabricImage: true } })
  let updatedStitching = 0
  for (const order of stitchingOrders) {
    if (typeof order.fabricImage === "string" && order.fabricImage.includes("ik.imagekit.io/demo/")) {
      await db.stitchingOrder.update({
        where: { id: order.id },
        data: { fabricImage: "/banners/custom-studio.jpg" },
      })
      updatedStitching += 1
    }
  }

  const reviews = await db.productReview.findMany({ select: { id: true, photos: true } })
  let updatedReviews = 0
  for (const review of reviews) {
    const list = Array.isArray(review.photos)
      ? review.photos.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
      : []
    const cleaned = list.filter((u) => !isDemoPlaceholderUrl(u))
    if (cleaned.length !== list.length) {
      await db.productReview.update({
        where: { id: review.id },
        data: { photos: cleaned },
      })
      updatedReviews += 1
    }
  }

  console.log(
    JSON.stringify({
      updatedProducts,
      totalProducts: products.length,
      updatedBlogs,
      updatedFabrics,
      updatedStitching,
      updatedReviews,
    }),
  )
  } finally {
    await db.$disconnect()
  }
}

main().catch((error) => {
  console.error("Failed syncing studio images in DB:", error)
  process.exit(1)
})
