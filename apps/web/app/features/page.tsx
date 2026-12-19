import type { Metadata } from "next"
import Link from "next/link"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckCircle2, Scissors, ShoppingBag, TrendingUp } from "lucide-react"
import { getServerDictionary } from "@/lib/i18n-server"

export const metadata: Metadata = {
  title: "Platform Features | TailorHub",
  description:
    "Explore TailorHub features: expert custom tailoring, curated ready-made apparel, verified measurement profiles, and live order tracking.",
  alternates: { canonical: "/features" },
  openGraph: {
    title: "Platform Features | TailorHub",
    description: "Expert tailoring, ready-made commerce, and live progress tracking.",
    url: "/features",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "TailorHub Features" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Platform Features | TailorHub",
    description: "Expert tailoring, ready-made commerce, and live progress tracking.",
    images: ["/twitter-image"],
  },
}

export default async function FeaturesPage() {
  const dict = await getServerDictionary()
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  const featureCards = [
    {
      icon: <Scissors className="w-8 h-8" />,
      title: dict.featuresPage.expertTitle,
      description: dict.featuresPage.expertDesc,
    },
    {
      icon: <ShoppingBag className="w-8 h-8" />,
      title: dict.featuresPage.ecommerceTitle,
      description: dict.featuresPage.ecommerceDesc,
    },
    {
      icon: <TrendingUp className="w-8 h-8" />,
      title: dict.featuresPage.trackingTitle,
      description: dict.featuresPage.trackingDesc,
    },
  ]

  const points = dict.featuresPage.points
  const pageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: dict.featuresPage.title,
    description: dict.featuresPage.subtitle,
    url: `${baseUrl}/features`,
  }
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dict.common.home, item: baseUrl },
      { "@type": "ListItem", position: 2, name: dict.navbar.features, item: `${baseUrl}/features` },
    ],
  }
  const featureListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: dict.featuresPage.title,
    itemListElement: featureCards.map((feature, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: feature.title,
      description: feature.description,
    })),
  }

  return (
    <main className="min-h-screen bg-background">
      <GlobalNavbar />
      <section className="mx-auto max-w-7xl space-y-10 px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(featureListSchema) }} />
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">{dict.featuresPage.title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            {dict.featuresPage.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-6">
          {featureCards.map((feature, index) => (
            <Card key={feature.title} className={`space-y-3 p-6 ${index === 2 ? "sm:col-span-2 lg:col-span-1" : ""}`}>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-accent">
                {feature.icon}
              </div>
              <h2 className="text-xl font-semibold">{feature.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
            </Card>
          ))}
        </div>

        <Card className="bg-secondary/35 p-6 sm:p-8">
          <h2 className="mb-5 text-2xl font-semibold">{dict.featuresPage.whatUsersCanDo}</h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm sm:text-base">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/products">{dict.featuresPage.shopProducts}</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/custom-stitching">{dict.featuresPage.bookCustomStitching}</Link>
          </Button>
        </div>
      </section>
      <SiteFooter />
    </main>
  )
}
