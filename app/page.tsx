import Link from "next/link"
import type { Metadata } from "next"
import { ArrowRight, CheckCircle2, Headphones, Ruler, Scissors, ShieldCheck, ShoppingBag, Sparkles, Truck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { getServerDictionary } from "@/lib/i18n-server"
import { BlurText, ShinyText, SpotlightCard } from "@/components/react-bits"

export const metadata: Metadata = {
  title: "Custom Stitching & Premium Ready-Made Clothing",
  description:
    "Order bespoke custom stitching, shop curated ready-made fashion, and track every stitch with TailorHub.",
  alternates: { canonical: "/" },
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

export default async function Home() {
  const dict = await getServerDictionary()

  return (
    <main className="min-h-screen bg-background">
      <GlobalNavbar />

      {/* Editorial Hero */}
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="mx-auto max-w-7xl px-4 py-16 md:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-foreground shadow-xs">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <ShinyText text="Bespoke Atelier & Ready-Made Commerce" />
            </div>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl md:text-6xl">
              <BlurText text={dict.home.heroTitle} />
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg leading-relaxed">
              {dict.home.heroDescription}
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3.5 sm:flex-row">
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

          {/* Craft Metrics Strip */}
          <div className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { value: "7 Days", label: "Bespoke Turnaround" },
              { value: "100%", label: "Fit Guarantee" },
              { value: "50+ Fabrics", label: "Curated Mills" },
              { value: "Live Chat", label: "Tailor & Care Desk" },
            ].map((stat) => (
              <SpotlightCard key={stat.label} className="bg-card/85 p-4 text-center backdrop-blur-xs">
                <p className="font-display text-2xl font-semibold text-foreground">{stat.value}</p>
                <p className="mt-1 text-xs font-medium text-muted-foreground">{stat.label}</p>
              </SpotlightCard>
            ))}
          </div>
        </div>
      </section>

      {/* Dual-Track Commerce Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-14 md:py-20">
        <div className="mb-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Two Worlds, One Atelier</p>
          <h2 className="mt-2 font-display text-3xl font-semibold md:text-4xl">{dict.home.servicesTitle}</h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="group flex flex-col justify-between border-border/80 p-8 transition hover:border-primary/40 hover:shadow-md">
            <div>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Scissors className="h-6 w-6" />
              </span>
              <h3 className="mt-5 font-display text-2xl font-semibold">{dict.home.customStitchingTitle}</h3>
              <ul className="mt-5 space-y-2 text-sm text-foreground/90">
                {dict.home.customPoints.map((point) => (
                  <li key={point} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-accent" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-8">
              <Button asChild className="w-full sm:w-auto">
                <Link href="/custom-stitching">
                  Configure Custom Order <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </Card>

          <Card className="group flex flex-col justify-between border-border/80 p-8 transition hover:border-primary/40 hover:shadow-md">
            <div>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <ShoppingBag className="h-6 w-6" />
              </span>
              <h3 className="mt-5 font-display text-2xl font-semibold">{dict.home.readyMadeTitle}</h3>
              <ul className="mt-5 space-y-2 text-sm text-foreground/90">
                {dict.home.readyMadePoints.map((point) => (
                  <li key={point} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-accent" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-8">
              <Button variant="outline" asChild className="w-full sm:w-auto">
                <Link href="/products">
                  Shop Ready-Made Collection <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </Card>
        </div>
      </section>

      {/* 4-Step Craft Process */}
      <section className="border-y border-border/60 bg-card/50 py-14 md:py-20">
        <div className="mx-auto max-w-7xl px-4">
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">How It Works</p>
            <h2 className="mt-2 font-display text-3xl font-semibold md:text-4xl">From Measurement to Masterpiece</h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PROCESS_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.step} className="border-border/70 p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-3xl font-semibold text-accent/80">{item.step}</span>
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      {/* Atelier Operations & Concierge Strip */}
      <section className="mx-auto max-w-7xl px-4 py-14 md:py-20">
        <div className="grid gap-6 md:grid-cols-3">
          <Card className="p-6">
            <ShieldCheck className="h-6 w-6 text-accent" />
            <h3 className="mt-4 font-display text-xl font-semibold">{dict.home.expertTailoringTitle}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{dict.home.expertTailoringDesc}</p>
          </Card>
          <Card className="p-6">
            <Headphones className="h-6 w-6 text-accent" />
            <h3 className="mt-4 font-display text-xl font-semibold">Dedicated Customer Care</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Real-time order chat, proactive alteration support, and rapid complaint resolution.
            </p>
          </Card>
          <Card className="p-6">
            <Truck className="h-6 w-6 text-accent" />
            <h3 className="mt-4 font-display text-xl font-semibold">{dict.home.easyTrackingTitle}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{dict.home.easyTrackingDesc}</p>
          </Card>
        </div>
      </section>

      <SiteFooter />
    </main>
  )
}
