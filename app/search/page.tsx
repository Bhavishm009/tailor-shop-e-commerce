import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Scissors } from "lucide-react"
import { db } from "@/lib/db"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ProductListingCard } from "@/components/product-listing-card"
import { scoreProductSearch } from "@/lib/search-ranking"

type SearchParams = {
  q?: string
  type?: "all" | "products" | "services"
}

type SearchPageProps = {
  searchParams: Promise<SearchParams>
}

function buildSearchQuery(q: string, type: string) {
  const query = new URLSearchParams()
  if (q) query.set("q", q)
  if (type && type !== "all") query.set("type", type)
  return query
}

function tokenizeQuery(input: string) {
  return input.toLowerCase().trim().split(/\s+/).filter(Boolean)
}

function buildProductCandidateWhere(query: string) {
  const tokens = Array.from(new Set(tokenizeQuery(query))).slice(0, 5)
  const tokenClauses = tokens.flatMap((token) => [
    { name: { contains: token, mode: "insensitive" as const } },
    { description: { contains: token, mode: "insensitive" as const } },
    { category: { contains: token, mode: "insensitive" as const } },
    { material: { contains: token, mode: "insensitive" as const } },
    { clothType: { contains: token, mode: "insensitive" as const } },
  ])

  return {
    isActive: true,
    OR: [
      { name: { contains: query, mode: "insensitive" as const } },
      { description: { contains: query, mode: "insensitive" as const } },
      { category: { contains: query, mode: "insensitive" as const } },
      { material: { contains: query, mode: "insensitive" as const } },
      { clothType: { contains: query, mode: "insensitive" as const } },
      ...tokenClauses,
    ],
  }
}

async function getRankedProducts(query: string) {
  const candidates = await db.product.findMany({
    where: buildProductCandidateWhere(query),
    orderBy: { createdAt: "desc" },
  })

  if (candidates.length < 20) {
    const fallback = await db.product.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" },
    })
    const seen = new Set(candidates.map((product) => product.id))
    for (const product of fallback) {
      if (!seen.has(product.id)) candidates.push(product)
    }
  }

  return candidates
    .map((product) => ({ product, score: scoreProductSearch(product, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return new Date(b.product.createdAt).getTime() - new Date(a.product.createdAt).getTime()
    })
    .map((item) => item.product)
}

async function getMatchingServices(query: string) {
  const tokens = Array.from(new Set(tokenizeQuery(query))).slice(0, 5)
  const tokenClauses = tokens.flatMap((token) => [
    { name: { contains: token, mode: "insensitive" as const } },
    { category: { contains: token, mode: "insensitive" as const } },
    { key: { contains: token, mode: "insensitive" as const } },
  ])

  const services = await db.stitchingService.findMany({
    where: {
      isActive: true,
      OR: [
        { name: { contains: query, mode: "insensitive" as const } },
        { category: { contains: query, mode: "insensitive" as const } },
        { key: { contains: query, mode: "insensitive" as const } },
        ...tokenClauses,
      ],
    },
    orderBy: { createdAt: "desc" },
  })

  const qLower = query.toLowerCase()
  return services.sort((a, b) => {
    const aExact = a.name.toLowerCase().includes(qLower) ? 1 : 0
    const bExact = b.name.toLowerCase().includes(qLower) ? 1 : 0
    return bExact - aExact
  })
}

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const params = await searchParams
  const q = (params.q || "").trim()
  const type = params.type === "products" || params.type === "services" ? params.type : "all"
  const query = buildSearchQuery(q, type)
  const canonicalPath = `/search${query.toString() ? `?${query}` : ""}`

  if (!q) {
    return {
      title: "Search Products & Stitching Services | TailorHub",
      description: "Search TailorHub ready-made products and bespoke stitching services.",
      alternates: { canonical: "/search" },
      openGraph: {
        title: "Search Products & Stitching Services | TailorHub",
        description: "Search TailorHub ready-made products and bespoke stitching services.",
        url: "/search",
        type: "website",
      },
    }
  }

  return {
    title: `${q} in ${type === "all" ? "Products & Services" : type === "products" ? "Products" : "Services"} | TailorHub`,
    description: `Search results for "${q}" on TailorHub ${type === "all" ? "across products and stitching services" : `in ${type}`}.`,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title: `${q} | TailorHub Search`,
      description: `Explore TailorHub search results for "${q}".`,
      url: canonicalPath,
      type: "website",
    },
  }
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams
  const q = (params.q || "").trim()
  const type = params.type === "products" || params.type === "services" ? params.type : "all"

  const buildHref = (next: Partial<{ q: string; type: "all" | "products" | "services" }>) => {
    const query = buildSearchQuery(next.q ?? q, next.type ?? type)
    return `/search${query.toString() ? `?${query}` : ""}`
  }

  if (!q) {
    const [latestProducts, activeServices] = await Promise.all([
      db.product.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      db.stitchingService.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
      }),
    ])

    return (
      <main className="min-h-screen bg-background">
        <GlobalNavbar />
        <section className="mx-auto max-w-7xl space-y-6 px-4 pb-10 pt-4 sm:px-6 lg:px-8">
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Search TailorHub</h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Find ready-made products and bespoke stitching services.
            </p>
            <form action="/search" className="flex max-w-2xl flex-col gap-2 sm:flex-row">
              <input
                name="q"
                placeholder="Search products, stitching services, colors..."
                className="h-10 flex-1 px-2 text-sm"
              />
              <Button type="submit" className="h-10 px-5">
                Search
              </Button>
            </form>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="space-y-3 p-5">
              <h2 className="font-semibold">Trending Searches</h2>
              <div className="flex flex-wrap gap-2">
                {["shirt", "kurta", "blazer", "lehenga", "trouser", "sherwani"].map((term) => (
                  <Link
                    key={term}
                    href={`/search?q=${encodeURIComponent(term)}`}
                    className="rounded-full border border-border px-3 py-1 text-xs hover:bg-secondary"
                  >
                    {term}
                  </Link>
                ))}
              </div>
            </Card>
            <Card className="space-y-3 p-5">
              <h2 className="font-semibold">Quick Navigation</h2>
              <div className="grid grid-cols-1 gap-2 text-sm">
                <Link href="/products" className="text-accent hover:underline dark:text-primary">
                  Browse all products
                </Link>
                <Link href="/custom-stitching" className="text-accent hover:underline dark:text-primary">
                  Book custom stitching
                </Link>
                <Link href="/features" className="text-accent hover:underline dark:text-primary">
                  Explore atelier features
                </Link>
              </div>
            </Card>
            <Card className="space-y-2 p-5">
              <h2 className="font-semibold">Search Scope</h2>
              <p className="text-sm text-muted-foreground">Products: name, category, material, and cloth type.</p>
              <p className="text-sm text-muted-foreground">Services: stitching category, garment type, and pricing.</p>
            </Card>
          </div>

          {activeServices.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Stitching Services</h2>
                <Link href="/custom-stitching" className="text-sm text-accent hover:underline dark:text-primary">
                  Start custom order
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {activeServices.map((service) => (
                  <Card key={service.id} className="flex flex-col justify-between gap-3 p-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">{service.category}</Badge>
                        <Scissors className="h-4 w-4 text-accent" />
                      </div>
                      <h3 className="font-semibold">{service.name}</h3>
                      <p className="text-sm font-semibold tabular-nums text-accent dark:text-primary">
                        From Rs. {service.customerPrice.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" asChild className="w-fit">
                      <Link href="/custom-stitching">
                        Book Service <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </Card>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Latest Products</h2>
              <Link href="/products" className="text-sm text-accent hover:underline dark:text-primary">
                Browse catalog
              </Link>
            </div>
            {latestProducts.length === 0 ? (
              <Card className="p-6 text-muted-foreground">No products found.</Card>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 md:gap-4">
                {latestProducts.map((product) => (
                  <ProductListingCard
                    key={product.id}
                    id={product.id}
                    slug={product.slug}
                    name={product.name}
                    price={product.price}
                    category={product.category}
                    clothType={product.clothType}
                    material={product.material}
                    stock={product.stock}
                    image={product.image}
                    images={product.images}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
        <SiteFooter />
      </main>
    )
  }

  const [rankedProducts, matchingServices] = await Promise.all([getRankedProducts(q), getMatchingServices(q)])

  const totalProducts = rankedProducts.length
  const totalServices = matchingServices.length
  const showProducts = type === "all" || type === "products"
  const showServices = type === "all" || type === "services"

  return (
    <main className="min-h-screen bg-background">
      <GlobalNavbar />
      <section className="mx-auto max-w-7xl space-y-8 px-4 pb-10 pt-4 sm:px-6 lg:px-8">
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Search Results for &quot;{q}&quot;</h1>
          <form action="/search" className="flex max-w-2xl flex-col gap-2 sm:flex-row">
            <input name="q" defaultValue={q} className="h-10 flex-1 px-2 text-sm" />
            <Button type="submit" className="h-10 px-5">
              Search
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={buildHref({ type: "all" })}
              className={
                type === "all"
                  ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs text-primary-foreground"
                  : "rounded-full border border-border px-3 py-1 text-xs hover:bg-secondary"
              }
            >
              All ({totalProducts + totalServices})
            </Link>
            <Link
              href={buildHref({ type: "products" })}
              className={
                type === "products"
                  ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs text-primary-foreground"
                  : "rounded-full border border-border px-3 py-1 text-xs hover:bg-secondary"
              }
            >
              Products ({totalProducts})
            </Link>
            <Link
              href={buildHref({ type: "services" })}
              className={
                type === "services"
                  ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs text-primary-foreground"
                  : "rounded-full border border-border px-3 py-1 text-xs hover:bg-secondary"
              }
            >
              Services ({totalServices})
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">
            Showing all {type === "all" ? `${totalProducts} products and ${totalServices} stitching services` : type === "products" ? `${totalProducts} products` : `${totalServices} stitching services`} for &quot;{q}&quot;.
          </p>
        </div>

        {showProducts ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Products ({totalProducts})</h2>
              <Link href="/products" className="text-sm text-accent hover:underline dark:text-primary">
                Browse catalog
              </Link>
            </div>
            {rankedProducts.length === 0 ? (
              <Card className="p-6 text-muted-foreground">No matching products found.</Card>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 md:gap-4">
                {rankedProducts.map((product) => (
                  <ProductListingCard
                    key={product.id}
                    id={product.id}
                    slug={product.slug}
                    name={product.name}
                    price={product.price}
                    category={product.category}
                    clothType={product.clothType}
                    material={product.material}
                    stock={product.stock}
                    image={product.image}
                    images={product.images}
                  />
                ))}
              </div>
            )}
          </div>
        ) : null}

        {showServices ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Stitching Services ({totalServices})</h2>
              <Link href="/custom-stitching" className="text-sm text-accent hover:underline dark:text-primary">
                Start custom order
              </Link>
            </div>
            {matchingServices.length === 0 ? (
              <Card className="p-6 text-muted-foreground">No matching stitching services found.</Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {matchingServices.map((service) => (
                  <Card key={service.id} className="flex flex-col justify-between gap-3 p-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">{service.category}</Badge>
                        <Scissors className="h-4 w-4 text-accent" />
                      </div>
                      <h3 className="font-semibold">{service.name}</h3>
                      <p className="text-sm font-semibold tabular-nums text-accent dark:text-primary">
                        From Rs. {service.customerPrice.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" asChild className="w-fit">
                      <Link href="/custom-stitching">
                        Book Service <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </Card>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>
      <SiteFooter />
    </main>
  )
}
