import type { Metadata } from "next"
import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ProductsSideFilter, ProductsTopToolbar } from "@/components/products-side-filter"
import { ProductListingCard } from "@/components/product-listing-card"
import { getServerDictionary } from "@/lib/i18n-server"
import { getProductPath } from "@/lib/slug"
import { getSiteUrl } from "@/lib/site-url"
import { filterAndRankProducts, parseSmartSearchQuery } from "@/lib/search-ranking"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

type ProductsPageProps = {
  searchParams: Promise<{
    q?: string
    category?: string | string[]
    material?: string | string[]
    clothType?: string | string[]
    color?: string | string[]
    size?: string | string[]
    min?: string
    max?: string
    sort?: string
    page?: string
  }>
}

const PAGE_SIZE = 12

type ParsedProductsParams = {
  q: string
  categories: string[]
  materials: string[]
  clothTypes: string[]
  colors: string[]
  sizes: string[]
  min: number | undefined
  max: number | undefined
  sort: string
  page: number
}

function toPositiveNumber(value: string | undefined) {
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

function parseMultiParam(value: string | string[] | undefined): string[] {
  if (!value) return []
  const items = (Array.isArray(value) ? value : [value])
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter(Boolean)
  return Array.from(new Set(items))
}

const parseParams = (
  params: Awaited<ProductsPageProps["searchParams"]>,
): ParsedProductsParams => ({
  q: (params.q || "").trim(),
  categories: parseMultiParam(params.category),
  materials: parseMultiParam(params.material),
  clothTypes: parseMultiParam(params.clothType),
  colors: parseMultiParam(params.color),
  sizes: parseMultiParam(params.size),
  min: toPositiveNumber(params.min),
  max: toPositiveNumber(params.max),
  sort: params.sort || "newest",
  page: Math.max(1, Math.floor(Number(params.page || "1") || 1)),
})

function createProductsQuery(
  params: ParsedProductsParams,
  overrides?: Partial<Record<"q" | "category" | "material" | "clothType" | "color" | "size" | "min" | "max" | "sort" | "page", string | number | undefined>>,
) {
  const query = new URLSearchParams()
  const merged = {
    q: params.q,
    category: params.categories.join(","),
    material: params.materials.join(","),
    clothType: params.clothTypes.join(","),
    color: params.colors.join(","),
    size: params.sizes.join(","),
    min: params.min?.toString() || "",
    max: params.max?.toString() || "",
    sort: params.sort,
    page: params.page.toString(),
    ...(overrides || {}),
  }

  for (const [key, value] of Object.entries(merged)) {
    if (!value) continue
    if (key === "page" && value === "1") continue
    if (key === "sort" && value === "newest") continue
    query.set(key, String(value))
  }

  return query
}

function getPaginationSlots(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const slots: Array<number | "ellipsis"> = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)

  if (start > 2) slots.push("ellipsis")
  for (let page = start; page <= end; page += 1) {
    slots.push(page)
  }
  if (end < totalPages - 1) slots.push("ellipsis")
  slots.push(totalPages)

  return slots
}

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const parsed = parseParams(await searchParams)
  const tags = [
    ...parsed.categories,
    ...parsed.materials,
    ...parsed.clothTypes,
    ...parsed.colors,
    ...parsed.sizes,
  ].filter(Boolean)
  const titlePrefix = parsed.q ? `Search "${parsed.q}"` : tags.length > 0 ? tags.join(" | ") : "Products"
  const query = createProductsQuery(parsed)
  const canonicalPath = `/products${query.size > 0 ? `?${query.toString()}` : ""}`
  const description = parsed.q
    ? `Browse TailorHub products for "${parsed.q}" with ready-made clothing filters and pricing options.`
    : `Shop TailorHub products${tags.length > 0 ? ` in ${tags.join(", ")}` : ""} with filterable categories, colors, sizes, and materials.`

  return {
    title: `${titlePrefix} | TailorHub`,
    description,
    keywords: ["tailorhub", "ready-made clothing", "fashion", "online shopping", ...tags, parsed.q].filter(Boolean),
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: `${titlePrefix} | TailorHub`,
      description,
      url: canonicalPath,
      type: "website",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: "TailorHub products and custom tailoring",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${titlePrefix} | TailorHub`,
      description,
      images: ["/twitter-image"],
    },
  }
}

const getCachedActiveMasters = unstable_cache(
  async () =>
    db.productMaster.findMany({
      where: { isActive: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    }),
  ["active-product-masters"],
  { revalidate: 60 },
)

async function getActiveMasters() {
  try {
    return await getCachedActiveMasters()
  } catch {
    return []
  }
}

export default async function PublicProductsPage({ searchParams }: ProductsPageProps) {
  const dict = await getServerDictionary()
  const parsed = parseParams(await searchParams)
  const { q, categories: selectedCategories, materials: selectedMaterials, clothTypes: selectedClothTypes, colors: selectedColors, sizes: selectedSizes, min, max, page, sort } = parsed

  const parsedSmart = q ? parseSmartSearchQuery(q) : null
  const effectiveMin = min ?? parsedSmart?.minPrice
  const effectiveMax = max ?? parsedSmart?.maxPrice

  const andClauses: Array<Record<string, unknown>> = []

  if (selectedCategories.length > 0) {
    andClauses.push({ category: { in: selectedCategories } })
  }
  if (selectedMaterials.length > 0) {
    andClauses.push({ material: { in: selectedMaterials } })
  }
  if (selectedClothTypes.length > 0) {
    andClauses.push({ clothType: { in: selectedClothTypes } })
  }
  if (selectedColors.length > 0) {
    andClauses.push({
      OR: [
        ...selectedColors.map((item) => ({ colors: { array_contains: [item] } })),
        { color: { in: selectedColors } },
      ],
    })
  }
  if (selectedSizes.length > 0) {
    andClauses.push({
      OR: [
        { size: { in: selectedSizes } },
        {
          masterSelections: {
            some: {
              master: {
                type: "SIZE",
                name: { in: selectedSizes },
              },
            },
          },
        },
      ],
    })
  }
  if (effectiveMin !== undefined || effectiveMax !== undefined) {
    andClauses.push({
      price: {
        ...(effectiveMin !== undefined ? { gte: effectiveMin } : {}),
        ...(effectiveMax !== undefined ? { lte: effectiveMax } : {}),
      },
    })
  }

  const where = {
    isActive: true,
    ...(andClauses.length > 0 ? { AND: andClauses } : {}),
  }

  const orderBy =
    sort === "price_asc"
      ? ({ price: "asc" } as const)
      : sort === "price_desc"
        ? ({ price: "desc" } as const)
        : sort === "name_asc"
          ? ({ name: "asc" } as const)
          : ({ createdAt: "desc" } as const)

  let total = 0
  let masters: Awaited<ReturnType<typeof getActiveMasters>> = []
  let products: Awaited<ReturnType<typeof db.product.findMany>> = []
  let safePage = page
  let totalPages = 1

  if (q) {
    const [foundMasters, candidates] = await Promise.all([
      getActiveMasters(),
      db.product
        .findMany({
          where,
          orderBy,
          take: 250,
        })
        .catch(() => []),
    ])
    masters = foundMasters
    const ranked = filterAndRankProducts(candidates, q)
    if (sort === "price_asc") {
      ranked.sort((a, b) => a.price - b.price)
    } else if (sort === "price_desc") {
      ranked.sort((a, b) => b.price - a.price)
    } else if (sort === "name_asc") {
      ranked.sort((a, b) => a.name.localeCompare(b.name))
    }
    total = ranked.length
    totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    safePage = Math.min(page, totalPages)
    products = ranked.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  } else {
    const [foundTotal, foundMasters, initialProducts] = await Promise.all([
      db.product.count({ where }).catch(() => 0),
      getActiveMasters(),
      db.product
        .findMany({
          where,
          orderBy,
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
        })
        .catch(() => []),
    ])
    total = foundTotal
    masters = foundMasters
    totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    safePage = Math.min(page, totalPages)
    products =
      safePage === page
        ? initialProducts
        : await db.product
            .findMany({
              where,
              orderBy,
              skip: (safePage - 1) * PAGE_SIZE,
              take: PAGE_SIZE,
            })
            .catch(() => [])
  }

  const categories = masters.filter((item) => item.type === "CATEGORY").map((item) => item.name)
  const materials = masters.filter((item) => item.type === "MATERIAL").map((item) => item.name)
  const clothTypes = masters.filter((item) => item.type === "CLOTH_TYPE").map((item) => item.name)
  const sizes = masters.filter((item) => item.type === "SIZE").map((item) => item.name)
  const colors = masters.filter((item) => item.type === "COLOR").map((item) => item.name)
  const paginationSlots = getPaginationSlots(safePage, totalPages)

  const buildHref = (next: Partial<Record<"page", string>>) => {
    const query = createProductsQuery(parsed, { page: safePage, ...next })
    return `/products${query.toString() ? `?${query}` : ""}`
  }

  const siteUrl = getSiteUrl()
  const collectionPageSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: dict.productsPage.title,
    description: dict.productsPage.subtitle,
    url: `${siteUrl}${buildHref({})}`,
  }
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.common.home, item: siteUrl },
      { "@type": "ListItem", position: 2, name: dict.common.products, item: `${siteUrl}/products` },
    ],
  }
  const productsListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${dict.common.products} - Page ${safePage}`,
    numberOfItems: products.length,
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${siteUrl}${getProductPath(product)}`,
      item: {
        "@type": "Product",
        name: product.name,
        image: product.image || undefined,
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          price: product.price,
          availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          url: `${siteUrl}${getProductPath(product)}`,
        },
      },
    })),
  }

  const filterProps = {
    q,
    selectedCategories,
    selectedMaterials,
    selectedClothTypes,
    selectedColors,
    selectedSizes,
    min: min?.toString() || "",
    max: max?.toString() || "",
    sort,
    categories,
    materials,
    clothTypes,
    sizes,
    colors,
  }

  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-7xl space-y-4 px-4 pb-10 pt-3 sm:px-6 md:pt-4 lg:px-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionPageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productsListSchema) }} />

        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{dict.productsPage.title}</h1>
            <p className="text-sm text-muted-foreground">{dict.productsPage.subtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          <ProductsSideFilter {...filterProps} />

          <div className="min-w-0 space-y-4">
            <ProductsTopToolbar {...filterProps} total={total} />

            {products.length === 0 ? (
              <Card className="p-0">
                <Empty className="border-0 p-10">
                  <EmptyHeader>
                    <EmptyTitle>{dict.productsPage.noProductsTitle}</EmptyTitle>
                    <EmptyDescription>{dict.productsPage.noProductsDesc}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </Card>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:gap-4 xl:grid-cols-4">
                {products.map((product) => (
                  <ProductListingCard
                    key={product.id}
                    id={product.id}
                    slug={product.slug}
                    name={product.name}
                    description={product.description}
                    price={product.price}
                    category={product.category}
                    clothType={product.clothType}
                    material={product.material}
                    stock={product.stock}
                    image={product.image}
                    images={product.images}
                    videos={product.videos}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-4 sm:flex-row">
              <p className="text-sm text-muted-foreground">
                {dict.productsPage.showingPage} {safePage} of {totalPages} ({total} items)
              </p>

              <Pagination className="mx-0 w-auto">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href={buildHref({ page: String(Math.max(1, safePage - 1)) })}
                      aria-disabled={safePage <= 1}
                      tabIndex={safePage <= 1 ? -1 : undefined}
                      className={safePage <= 1 ? "pointer-events-none text-muted-foreground" : ""}
                    />
                  </PaginationItem>
                  {paginationSlots.map((slot, index) => (
                    <PaginationItem key={`${slot}-${index}`}>
                      {slot === "ellipsis" ? (
                        <PaginationEllipsis />
                      ) : (
                        <PaginationLink href={buildHref({ page: String(slot) })} isActive={slot === safePage}>
                          {slot}
                        </PaginationLink>
                      )}
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationNext
                      href={buildHref({ page: String(Math.min(totalPages, safePage + 1)) })}
                      aria-disabled={safePage >= totalPages}
                      tabIndex={safePage >= totalPages ? -1 : undefined}
                      className={safePage >= totalPages ? "pointer-events-none text-muted-foreground" : ""}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  )
}
