import type { Metadata } from "next"
import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { auth } from "@/auth"
import { db } from "@/lib/db"
import { Prisma } from "@prisma/client"
import { CheckCircle2, ShieldCheck, Star, Truck } from "lucide-react"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { AddToCartButton } from "@/components/add-to-cart-button"
import { ProductMediaCarousel } from "@/components/product-media-carousel"
import { WishlistToggleButton } from "@/components/wishlist-toggle-button"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { ProductRailCarousel } from "@/components/product-rail-carousel"
import { ProductReviewsSection } from "@/components/product-reviews-section"
import { getServerDictionary, getServerLanguage } from "@/lib/i18n-server"
import { getLocalizedText, localizeCatalogLabel } from "@/lib/localize"
import { getCanonicalProductUrl, getProductPath } from "@/lib/slug"

type ProductDetailsProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ color?: string; size?: string }>
}

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"

const toStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
}

function isMissingProductReviewTable(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  const metaTable =
    typeof error === "object" && error !== null && "meta" in error
      ? String(((error as { meta?: { table?: unknown } }).meta?.table as string | undefined) ?? "")
      : ""
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : ""

  return (
    (error instanceof Prisma.PrismaClientKnownRequestError || code === "P2021") &&
    (metaTable.includes("ProductReview") || message.includes("ProductReview") || message.includes("does not exist"))
  )
}

async function getProduct(idOrSlug: string) {
  const key = decodeURIComponent(idOrSlug).trim()
  if (!key) return null
  return db.product.findFirst({
    where: {
      isActive: true,
      OR: [{ slug: key }, { id: key }],
    },
    include: {
      faqs: {
        include: { faq: true },
        orderBy: { order: "asc" },
      },
      masterSelections: {
        include: {
          master: true,
        },
      },
    },
  })
}

export async function generateMetadata({ params, searchParams }: ProductDetailsProps): Promise<Metadata> {
  const { id } = await params
  const query = await searchParams
  const product = await getProduct(id)

  if (!product) {
    return {
      title: "Product Not Found | TailorHub",
    }
  }

  const selectedColor = (query.color || "").trim()
  const selectedSize = (query.size || "").trim()
  const queryString = new URLSearchParams()
  if (selectedColor) queryString.set("color", selectedColor)
  if (selectedSize) queryString.set("size", selectedSize)
  const productPath = getProductPath(product)
  const baseCanonical = getCanonicalProductUrl(baseUrl, product)
  const canonicalPath = `${baseCanonical}${queryString.toString() ? `?${queryString}` : ""}`
  const variantTitle = [selectedColor ? `Color: ${selectedColor}` : "", selectedSize ? `Size: ${selectedSize}` : ""]
    .filter(Boolean)
    .join(" | ")
  const ogTitle = product.seoTitle || `${product.name}${variantTitle ? ` (${variantTitle})` : ""} | TailorHub`
  const ogDesc = product.seoDescription || product.description || `Buy ${product.name} online at TailorHub.`
  const dynamicOgUrl = `${baseUrl}${productPath}/opengraph-image`

  return {
    title: ogTitle,
    description: ogDesc,
    keywords: product.seoKeywords || [product.category, product.material, product.clothType, product.name].filter(Boolean).join(","),
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: ogTitle,
      description: ogDesc,
      url: canonicalPath,
      type: "website",
      images: [
        { url: dynamicOgUrl, width: 1200, height: 630, alt: product.name },
        ...(product.image ? [{ url: product.image, alt: product.name }] : []),
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDesc,
      images: [dynamicOgUrl],
    },
  }
}

export default async function ProductDetailsPage({ params, searchParams }: ProductDetailsProps) {
  const { id } = await params
  const query = await searchParams
  const [dict, lang] = await Promise.all([getServerDictionary(), getServerLanguage()])
  const product = await getProduct(id)

  if (!product) {
    notFound()
  }

  if (product.slug && id === product.id && id !== product.slug) {
    const qs = new URLSearchParams()
    if (query.color) qs.set("color", query.color)
    if (query.size) qs.set("size", query.size)
    permanentRedirect(`${getProductPath(product)}${qs.toString() ? `?${qs}` : ""}`)
  }

  const session = await auth()
  const userId = session?.user?.id

  const recommendationRules = [
    ...(product.material ? [{ material: product.material }] : []),
    ...(product.clothType ? [{ clothType: product.clothType }] : []),
  ]

  const [related, recommendedBase, reviews, aggregate] = await Promise.all([
    db.product.findMany({
      where: {
        isActive: true,
        category: product.category,
        id: { not: product.id },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    db.product.findMany({
      where:
        recommendationRules.length > 0
          ? {
            isActive: true,
            id: { not: product.id },
            OR: recommendationRules,
          }
          : {
            isActive: true,
            id: { not: product.id },
          },
      orderBy: { createdAt: "desc" },
      take: 18,
    }),
    db.productReview
      .findMany({
        where: {
          productId: product.id,
          isApproved: true,
        },
        include: {
          customer: {
            select: {
              name: true,
              profileImage: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      })
      .catch((error) => {
        if (isMissingProductReviewTable(error)) return []
        throw error
      }),
    db.productReview
      .aggregate({
        where: {
          productId: product.id,
          isApproved: true,
        },
        _avg: { rating: true },
        _count: { _all: true },
      })
      .catch((error) => {
        if (isMissingProductReviewTable(error)) {
          return { _avg: { rating: null }, _count: { _all: 0 } }
        }
        throw error
      }),
  ])

  const relatedIds = new Set(related.map((item) => item.id))
  const recommended = recommendedBase.filter((item) => !relatedIds.has(item.id)).slice(0, 12)

  let canReview = false
  let reviewReason: "not-signed-in" | "not-customer" | "not-delivered" | "already-reviewed" | "eligible" = "not-signed-in"

  if (session?.user?.role === "CUSTOMER" && userId) {
    const [deliveredItem, existingReview] = await Promise.all([
      db.orderItem.findFirst({
        where: {
          productId: product.id,
          order: {
            customerId: userId,
            status: "DELIVERED",
          },
        },
        select: { id: true },
      }),
      db.productReview
        .findFirst({
          where: {
            productId: product.id,
            customerId: userId,
          },
          select: { id: true },
        })
        .catch((error) => {
          if (isMissingProductReviewTable(error)) return null
          throw error
        }),
    ])

    if (!deliveredItem) {
      reviewReason = "not-delivered"
    } else if (existingReview) {
      reviewReason = "already-reviewed"
    } else {
      reviewReason = "eligible"
      canReview = true
    }
  } else if (session?.user?.id) {
    reviewReason = "not-customer"
  }

  const images = Array.from(new Set([product.image, ...toStringArray(product.images)].filter(Boolean) as string[]))
  const rawColorImages =
    product.colorImages && typeof product.colorImages === "object" && !Array.isArray(product.colorImages)
      ? (product.colorImages as Record<string, unknown>)
      : {}
  const videos = toStringArray(product.videos)
  const colors = Array.from(
    new Set([
      ...toStringArray(product.colors),
      ...product.masterSelections.filter((entry) => entry.master.type === "COLOR").map((entry) => entry.master.name),
    ]),
  )
  const sizes = Array.from(
    new Set([
      ...(product.size ? [product.size] : []),
      ...product.masterSelections.filter((entry) => entry.master.type === "SIZE").map((entry) => entry.master.name),
    ]),
  )
  const highlights = toStringArray(product.highlights)
  const queryColor = (query.color || "").trim()
  const querySize = (query.size || "").trim()
  const selectedColor = colors.includes(queryColor) ? queryColor : colors[0] || ""
  const selectedSize = sizes.includes(querySize) ? querySize : sizes[0] || ""
  const selectedColorImages = selectedColor ? toStringArray(rawColorImages[selectedColor]) : []
  const displayImages = selectedColorImages.length > 0 ? selectedColorImages : images
  const localizedName = getLocalizedText(product.name, lang, product.name)
  const localizedDescription = getLocalizedText(product.description, lang, product.description || dict.common.noDescription)

  const productPath = getProductPath(product)

  const buildVariantHref = (next: { color?: string; size?: string }) => {
    const queryString = new URLSearchParams()
    const nextColor = next.color === undefined ? selectedColor : next.color
    const nextSize = next.size === undefined ? selectedSize : next.size
    if (nextColor) queryString.set("color", nextColor)
    if (nextSize) queryString.set("size", nextSize)
    return `${productPath}${queryString.toString() ? `?${queryString}` : ""}`
  }

  const canonicalPath = getCanonicalProductUrl(baseUrl, product)
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.common.home, item: baseUrl },
      { "@type": "ListItem", position: 2, name: dict.common.products, item: `${baseUrl}/products` },
      { "@type": "ListItem", position: 3, name: localizedName, item: canonicalPath },
    ],
  }

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || "",
    image: images,
    sku: product.id,
    url: canonicalPath,
    brand: {
      "@type": "Brand",
      name: "TailorHub",
    },
    category: product.category,
    material: product.material || undefined,
    color: selectedColor || product.color || undefined,
    aggregateRating:
      aggregate._count._all > 0
        ? {
          "@type": "AggregateRating",
          ratingValue: Number((aggregate._avg.rating || 0).toFixed(1)),
          reviewCount: aggregate._count._all,
        }
        : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: product.price,
      itemCondition: "https://schema.org/NewCondition",
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: canonicalPath,
    },
  }

  const faqSchema =
    product.faqs.length > 0
      ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: product.faqs.map((entry) => ({
          "@type": "Question",
          name: entry.faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: entry.faq.answer,
          },
        })),
      }
      : null

  const relatedCarouselSchema =
    related.length > 0
      ? {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Related Products Carousel",
        itemListElement: related.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `${baseUrl}${getProductPath(item)}`,
        })),
      }
      : null

  const recommendedCarouselSchema =
    recommended.length > 0
      ? {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Recommended Products Carousel",
        itemListElement: recommended.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `${baseUrl}${getProductPath(item)}`,
        })),
      }
      : null

  return (
    <main className="min-h-screen bg-background">
      <GlobalNavbar />
      <section className="mx-auto max-w-7xl space-y-8 px-4 pb-10 pt-3 sm:px-6 md:pt-4 lg:px-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
        {faqSchema ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} /> : null}
        {relatedCarouselSchema ? (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(relatedCarouselSchema) }} />
        ) : null}
        {recommendedCarouselSchema ? (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(recommendedCarouselSchema) }} />
        ) : null}

        <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground sm:text-sm">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="transition-colors hover:text-foreground hover:underline">
                {dict.common.home}
              </Link>
            </li>
            <li>/</li>
            <li>
              <Link href="/products" className="transition-colors hover:text-foreground hover:underline">
                {dict.common.products}
              </Link>
            </li>
            <li>/</li>
            <li className="truncate font-medium text-foreground">{localizedName}</li>
          </ol>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
          {/* Left Sticky Gallery */}
          <div className="rounded-2xl border border-border bg-card p-3 sm:p-4 lg:sticky lg:top-[69px]">
            <ProductMediaCarousel images={displayImages} videos={videos} productName={localizedName} />
          </div>

          {/* Right Atelier Buy Box */}
          <div className="space-y-6">
            <div className="space-y-3 border-b border-border pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  {[
                    localizeCatalogLabel(product.category, lang) || product.category,
                    product.clothType ? localizeCatalogLabel(product.clothType, lang) || product.clothType : "",
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </p>
                <Badge variant={product.stock > 0 ? "secondary" : "destructive"} className="text-xs">
                  {product.stock > 0 ? `In Stock (${product.stock})` : "Out of Stock"}
                </Badge>
              </div>

              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {localizedName}
              </h1>

              <div className="flex flex-wrap items-baseline justify-between gap-3 pt-1">
                <div>
                  <p className="text-3xl font-semibold tracking-tight tabular-nums text-accent dark:text-primary">
                    Rs. {product.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Inclusive of taxes • Free shipping on orders Rs. 1,999+
                  </p>
                </div>

                {aggregate._count._all > 0 ? (
                  <a
                    href="#reviews"
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium hover:bg-secondary"
                  >
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                    <span className="tabular-nums">{(aggregate._avg.rating || 0).toFixed(1)}</span>
                    <span className="text-muted-foreground">({aggregate._count._all})</span>
                  </a>
                ) : null}
              </div>
            </div>

            {/* Variants */}
            {colors.length > 0 || sizes.length > 0 ? (
              <div className="space-y-4">
                {colors.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wider text-muted-foreground">Color</span>
                      <span className="font-medium text-foreground">
                        {localizeCatalogLabel(selectedColor, lang) || selectedColor}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {colors.map((entry) => (
                        <Link
                          key={entry}
                          href={buildVariantHref({ color: entry })}
                          className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                            selectedColor === entry
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-secondary"
                          }`}
                        >
                          {localizeCatalogLabel(entry, lang) || entry}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}

                {sizes.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold uppercase tracking-wider text-muted-foreground">Size</span>
                      <span className="font-medium text-foreground">{selectedSize}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sizes.map((entry) => (
                        <Link
                          key={entry}
                          href={buildVariantHref({ size: entry })}
                          className={`min-w-11 rounded-lg border px-3.5 py-1.5 text-center text-xs font-medium transition-colors ${
                            selectedSize === entry
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-secondary"
                          }`}
                        >
                          {entry}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Primary Actions */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
              <AddToCartButton
                className="h-11 w-full text-sm font-semibold"
                id={product.id}
                slug={product.slug}
                name={localizedName}
                price={product.price}
                image={displayImages[0] || null}
                stock={product.stock}
              />
              <WishlistToggleButton
                className="h-11 px-5"
                id={product.id}
                slug={product.slug}
                name={localizedName}
                price={product.price}
                image={displayImages[0] || null}
              />
            </div>

            {/* Description & Highlights */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Description</h2>
              <p className="text-sm leading-relaxed text-foreground/90">{localizedDescription}</p>
              {highlights.length > 0 ? (
                <ul className="space-y-1.5 pt-1 text-sm text-muted-foreground">
                  {highlights.map((entry) => (
                    <li key={entry} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{entry}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {/* Divided Specs Table */}
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card text-sm">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-muted-foreground">{dict.common.material}</span>
                <span className="font-medium text-foreground">
                  {localizeCatalogLabel(product.material, lang) || product.material || dict.common.na}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-muted-foreground">{dict.common.color}</span>
                <span className="font-medium text-foreground">
                  {localizeCatalogLabel(selectedColor || product.color, lang) || selectedColor || product.color || dict.common.na}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-muted-foreground">{dict.common.size}</span>
                <span className="font-medium text-foreground">{selectedSize || product.size || dict.common.na}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-muted-foreground">{dict.common.stock}</span>
                <span className="font-medium tabular-nums text-foreground">{product.stock}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs text-muted-foreground sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-card/60 px-3.5 py-2.5">
                <Truck className="h-4 w-4 shrink-0 text-accent" />
                <span>Tracked doorstep delivery</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-card/60 px-3.5 py-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-accent" />
                <span>Quality checked before dispatch</span>
              </div>
            </div>
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">Product FAQs</h2>
          {product.faqs.length === 0 ? (
            <Card className="p-6 text-sm text-muted-foreground">No FAQs available for this product yet.</Card>
          ) : (
            <Card className="p-2 md:p-4">
              <Accordion type="single" collapsible className="w-full">
                {product.faqs.map((entry) => (
                  <AccordionItem key={entry.id} value={entry.id} className="px-3">
                    <AccordionTrigger className="text-base font-semibold hover:no-underline">{entry.faq.question}</AccordionTrigger>
                    <AccordionContent className="text-sm leading-relaxed text-muted-foreground">{entry.faq.answer}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </Card>
          )}
        </section>

        {reviews.length > 0 ? (
          <div id="reviews">
            <ProductReviewsSection
              productId={product.id}
              canReview={canReview}
              reason={reviewReason}
              initialReviews={reviews.map((review) => ({
                id: review.id,
                rating: review.rating,
                title: review.title,
                comment: review.comment,
                photos: toStringArray(review.photos),
                createdAt: review.createdAt.toISOString(),
                customer: {
                  name: review.customer.name,
                  profileImage: review.customer.profileImage || null,
                },
              }))}
            />
          </div>
        ) : null}

        {related.length > 0 ? (
          <ProductRailCarousel
            title="Related Products"
            subtitle="Products from the same category"
            items={related}
          />
        ) : null}

        {recommended.length > 0 ? (
          <ProductRailCarousel
            title="Recommended For You"
            subtitle="Picked from similar styles and materials"
            items={recommended}
          />
        ) : null}
      </section>
      <SiteFooter />
    </main>
  )
}
