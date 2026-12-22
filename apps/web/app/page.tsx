import Link from "next/link"
import type { Metadata } from "next"
import { unstable_cache } from "next/cache"
import {
  ArrowRight,
  CheckCircle2,
  Headphones,
  Ruler,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { SiteFooter } from "@/components/site-footer"
import { MainHeroCarousel } from "@/components/main-hero-carousel"
import { FeaturedProductsCarousel } from "@/components/featured-products-carousel"
import { getServerDictionary } from "@/lib/i18n-server"
import { SpotlightCard } from "@/components/react-bits"
import { db } from "@/lib/db"
import { getSiteAppearance } from "@/lib/appearance-server"
import { getSiteUrl } from "@/lib/site-url"

export async function generateMetadata(): Promise<Metadata> {
  const appearance = await getSiteAppearance()
  return {
    title: `${appearance.brandName} | ${appearance.tagline}`,
    description:
      "Order bespoke custom stitching, shop curated ready-made fashion, and track every stitch with TailorHub.",
    alternates: { canonical: "/" },
    openGraph: {
      title: `${appearance.brandName} | Custom Stitching & Ready-Made Fashion`,
      description: appearance.tagline,
      url: "/",
      type: "website",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: appearance.brandName }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${appearance.brandName} | Custom Stitching & Ready-Made Fashion`,
      description: appearance.tagline,
      images: ["/twitter-image"],
    },
  }
}

const PROCESS_STEPS = [
  {
    step: "01",
    title: "Select Garment & Fabric",
    desc: "Choose from our luxury fabric catalog or send your own cloth with instant transparent pricing.",
    icon: Scissors,
  },
  {
    step: "02",
    title: "Precision Measurements",
    desc: "Use guided measurement templates or saved profiles verified by our master pattern makers.",
    icon: Ruler,
  },
  {
    step: "03",
    title: "Master Tailor Craft",
    desc: "Assigned to specialist tailors with live progress tracking, direct chat, and quality inspection.",
    icon: Sparkles,
  },
  {
    step: "04",
    title: "QC & Doorstep Delivery",
    desc: "Multi-point finishing check, doorstep delivery, and dedicated Customer Care fit support.",
    icon: Truck,
  },
]

const ATELIER_METRICS = [
  { value: "7 Days", label: "Bespoke Turnaround" },
  { value: "100%", label: "Fit Guarantee" },
  { value: "50+ Fabrics", label: "Curated Mills" },
  { value: "Live Chat", label: "Tailor & Care Desk" },
]

const getCachedHomeShowcase = unstable_cache(
  async () => {
    const [productCount, serviceCount, featuredProducts, featuredServices] = await Promise.all([
      db.product.count({ where: { isActive: true } }),
      db.stitchingService.count({ where: { isActive: true } }),
      db.product.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          slug: true,
          name: true,
          price: true,
          image: true,
          category: true,
          clothType: true,
          stock: true,
        },
      }),
      db.stitchingService.findMany({
        where: { isActive: true },
        orderBy: [{ category: "asc" }, { name: "asc" }],
        take: 9,
        select: {
          id: true,
          key: true,
          name: true,
          category: true,
          image: true,
          customerPrice: true,
        },
      }),
    ])
    return { productCount, serviceCount, featuredProducts, featuredServices }
  },
  ["home-showcase"],
  { revalidate: 30 },
)

async function getHomeShowcase() {
  try {
    return await getCachedHomeShowcase()
  } catch {
    return { productCount: 0, serviceCount: 0, featuredProducts: [], featuredServices: [] }
  }
}

export default async function Home() {
  const [dict, appearance, showcase] = await Promise.all([
    getServerDictionary(),
    getSiteAppearance(),
    getHomeShowcase(),
  ])
  const { productCount, serviceCount, featuredProducts, featuredServices } = showcase
  const baseUrl = getSiteUrl()
  const storeJsonLd = {
    "@context": "https://schema.org",
    "@type": "ClothingStore",
    name: appearance.brandName,
    description: appearance.tagline,
    url: baseUrl,
    image: `${baseUrl}/opengraph-image`,
    priceRange: "Rs. 499 - Rs. 25,000",
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: `${appearance.brandName} Catalog`,
      itemListElement: [
        {
          "@type": "OfferCatalog",
          name: `Ready-Made Apparel (${productCount})`,
          url: `${baseUrl}/products`,
        },
        {
          "@type": "OfferCatalog",
          name: `Custom Stitching Services (${serviceCount})`,
          url: `${baseUrl}/custom-stitching`,
        },
      ],
    },
  }

  return (
    <main className="min-h-screen bg-background">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(storeJsonLd) }} />

      {/* Main Offer, Custom Stitching & Collection Carousel */}
      <MainHeroCarousel />

      {/* Split Editorial Hero */}
      <section className="relative overflow-hidden border-b border-border/70">
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 md:pb-16 md:pt-8 lg:px-8 lg:py-14">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
            <div className="space-y-6 text-center lg:text-left th-animate-fade-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-accent shadow-xs">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>Bespoke Atelier & Ready-Made Commerce</span>
              </div>

              <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                {dict.home.heroTitle}
              </h1>

              <p className="mx-auto max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg lg:mx-0">
                {dict.home.heroDescription}
              </p>

              <div className="flex flex-col justify-center gap-3 pt-1 sm:flex-row lg:justify-start">
                <Button size="lg" className="h-12 px-7 text-sm font-semibold" asChild>
                  <Link href="/custom-stitching">
                    {dict.home.startCustomOrder}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" className="h-12 px-7 text-sm font-semibold" asChild>
                  <Link href="/products">
                    <ShoppingBag className="mr-2 h-4 w-4" />
                    {dict.home.browseProducts}
                  </Link>
                </Button>
              </div>
            </div>

            {/* Structured Atelier Quick-Summary Panel */}
            <Card className="th-animate-scale-in border-border/80 bg-card/95 p-5 shadow-sm sm:p-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-border/70 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">Atelier Standards</p>
                    <p className="mt-1 font-display text-2xl font-semibold text-foreground">Made to Measure & Ready to Wear</p>
                  </div>
                  <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:inline-flex">
                    <Scissors className="h-5 w-5" />
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {ATELIER_METRICS.map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-border/70 bg-secondary/45 p-3.5 sm:p-4"
                    >
                      <p className="font-display text-2xl font-semibold text-foreground sm:text-3xl">{stat.value}</p>
                      <p className="mt-1 text-xs font-medium text-muted-foreground">{stat.label}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
                  <span>QR garment tracking & saved measurement profiles</span>
                  <Link href="/features" className="font-semibold text-foreground underline-offset-4 hover:text-accent hover:underline">
                    Explore features
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Featured Products Carousel & Best Sellers */}
      <FeaturedProductsCarousel products={featuredProducts} />

      {/* Custom Stitching Services Showcase */}
      {featuredServices.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Bespoke Studio</p>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Custom Tailoring Services
              </h2>
            </div>
            <Link href="/custom-stitching" className="text-sm font-medium text-accent hover:underline">
              View all services
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredServices.map((svc) => (
              <Link
                key={svc.id}
                href={`/custom-stitching?service=${encodeURIComponent(svc.key)}`}
                className="th-card-hover group flex items-center gap-3.5 rounded-xl border border-border/80 bg-card p-3.5 transition-all hover:border-accent/50 hover:shadow-sm"
              >
                <div className="relative flex aspect-[3/4] w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-secondary/40">
                  {svc.image ? (
                    <img
                      src={svc.image}
                      alt={svc.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <Scissors className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {svc.category}
                  </p>
                  <p className="truncate font-semibold text-foreground">{svc.name}</p>
                  <p className="mt-1 text-sm font-bold text-accent">
                    Rs. {svc.customerPrice.toLocaleString("en-IN")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Dual-Track Commerce Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-20 lg:px-8">
        <div className="mb-10 flex flex-col items-start justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Two Worlds, One Atelier</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight md:text-4xl">
              {dict.home.servicesTitle}
            </h2>
          </div>
          <p className="max-w-md text-sm text-muted-foreground">
            Commission bespoke garments from our master tailors or shop curated ready-made collections with transparent pricing.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <SpotlightCard className="flex flex-col justify-between border-border/80 bg-card p-6 sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <Scissors className="h-6 w-6" />
                </span>
                <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                  Bespoke Fit
                </span>
              </div>
              <h3 className="mt-5 font-display text-2xl font-semibold sm:text-3xl">{dict.home.customStitchingTitle}</h3>
              <ul className="mt-5 space-y-2.5 text-sm text-foreground/90">
                {dict.home.customPoints.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-8 border-t border-border/60 pt-5">
              <Button asChild className="w-full sm:w-auto">
                <Link href="/custom-stitching">
                  {dict.home.startCustomOrder}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </SpotlightCard>

          <SpotlightCard className="flex flex-col justify-between border-border/80 bg-secondary/45 p-6 sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-xs">
                  <ShoppingBag className="h-6 w-6" />
                </span>
                <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
                  Curated Catalog
                </span>
              </div>
              <h3 className="mt-5 font-display text-2xl font-semibold sm:text-3xl">{dict.home.readyMadeTitle}</h3>
              <ul className="mt-5 space-y-2.5 text-sm text-foreground/90">
                {dict.home.readyMadePoints.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-8 border-t border-border/60 pt-5">
              <Button variant="outline" asChild className="w-full bg-card sm:w-auto">
                <Link href="/products">
                  {dict.home.browseProducts}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </SpotlightCard>
        </div>
      </section>

      {/* 4-Step Craft Process */}
      <section className="border-y border-border/70 bg-card/75 py-14 md:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">How It Works</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight md:text-4xl">
              From Measurement to Masterpiece
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PROCESS_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.step}
                  className="relative flex flex-col justify-between rounded-xl border border-border/75 bg-background p-6 transition-colors hover:border-accent/50"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-border/60 pb-4">
                      <span className="font-display text-3xl font-semibold text-accent">{item.step}</span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Atelier Operations & Concierge Strip */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-20 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-6">
            <ShieldCheck className="h-6 w-6 text-accent" />
            <h3 className="mt-4 font-display text-xl font-semibold">{dict.home.expertTailoringTitle}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{dict.home.expertTailoringDesc}</p>
          </div>
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-6">
            <Headphones className="h-6 w-6 text-accent" />
            <h3 className="mt-4 font-display text-xl font-semibold">Dedicated Customer Care</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Real-time order chat, proactive alteration support, and rapid complaint resolution.
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-6">
            <Truck className="h-6 w-6 text-accent" />
            <h3 className="mt-4 font-display text-xl font-semibold">{dict.home.easyTrackingTitle}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{dict.home.easyTrackingDesc}</p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Mobile App</p>
            <h3 className="mt-1 font-display text-2xl font-semibold">Shop &amp; Track Orders on Android</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Install the TailorHub Android app for instant order alerts, custom tailoring booking, and automatic app updates.
            </p>
          </div>
          <Button asChild size="lg" className="shrink-0">
            <a href="/api/app-release/download">Download Android App (.apk)</a>
          </Button>
        </div>
      </section>

      <SiteFooter />
    </main>
  )
}
