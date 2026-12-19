"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useSession } from "next-auth/react"
import { Scissors } from "lucide-react"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n-provider"

type ServicePreview = {
  id: string
  key: string
  name: string
  category: string
  image?: string | null
  customerPrice: number
}

export default function CustomStitchingPage() {
  const { data: session } = useSession()
  const { dictionary } = useI18n()
  const role = session?.user?.role
  const [services, setServices] = useState<ServicePreview[]>([])

  useEffect(() => {
    let mounted = true
    fetch("/api/stitching-services", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (mounted && Array.isArray(data)) setServices(data)
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  const bookingHref = useMemo(() => {
    if (!session?.user) return "/login?callbackUrl=%2Fcustomer%2Forders%2Fcustom"
    if (role === "CUSTOMER") return "/customer/orders/custom"
    if (role === "TAILOR") return "/tailor/dashboard"
    if (role === "ADMIN") return "/admin/dashboard"
    return "/customer/orders/custom"
  }, [role, session?.user])

  const bookingLabel = useMemo(() => {
    if (!session?.user) return dictionary.customStitching.bookNow
    if (role === "CUSTOMER") return dictionary.customStitching.continueBooking
    return dictionary.customStitching.openDashboard
  }, [dictionary.customStitching.bookNow, dictionary.customStitching.continueBooking, dictionary.customStitching.openDashboard, role, session?.user])
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: dictionary.customStitching.title,
    description: dictionary.customStitching.subtitle,
    provider: {
      "@type": "Organization",
      name: "TailorHub",
      url: baseUrl,
    },
    areaServed: "IN",
    url: `${baseUrl}/custom-stitching`,
  }
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dictionary.common.home, item: baseUrl },
      { "@type": "ListItem", position: 2, name: dictionary.navbar.customStitching, item: `${baseUrl}/custom-stitching` },
    ],
  }

  return (
    <main className="min-h-screen bg-background">
      <GlobalNavbar />
      <section className="mx-auto max-w-6xl space-y-8 px-4 pb-10 pt-4 sm:px-6 lg:px-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
        <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-8 lg:p-10">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-accent">{dictionary.customStitching.badge}</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">{dictionary.customStitching.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {dictionary.customStitching.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="p-6">
            <span className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-accent">
              01
            </span>
            <h2 className="mb-2 text-xl font-semibold">{dictionary.customStitching.step1Title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{dictionary.customStitching.step1Desc}</p>
          </Card>
          <Card className="p-6">
            <span className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-accent">
              02
            </span>
            <h2 className="mb-2 text-xl font-semibold">{dictionary.customStitching.step2Title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{dictionary.customStitching.step2Desc}</p>
          </Card>
          <Card className="p-6 sm:col-span-2 lg:col-span-1">
            <span className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-accent">
              03
            </span>
            <h2 className="mb-2 text-xl font-semibold">{dictionary.customStitching.step3Title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{dictionary.customStitching.step3Desc}</p>
          </Card>
        </div>

        {services.length > 0 ? (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Atelier Catalog</p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Available Tailoring Services</h2>
              </div>
              <Button variant="outline" asChild size="sm">
                <Link href={bookingHref}>{bookingLabel}</Link>
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((svc) => {
                const serviceHref =
                  !session?.user
                    ? `/login?callbackUrl=${encodeURIComponent(`/customer/orders/custom?service=${svc.key}`)}`
                    : role === "CUSTOMER"
                      ? `/customer/orders/custom?service=${encodeURIComponent(svc.key)}`
                      : bookingHref
                return (
                  <Link
                    key={svc.id}
                    href={serviceHref}
                    className="group flex items-center gap-4 rounded-2xl border border-border/80 bg-card p-3.5 transition-all hover:border-accent/50 hover:shadow-sm"
                  >
                    <div className="flex aspect-[3/4] w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-secondary/40">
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
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{svc.category}</p>
                      <h3 className="truncate text-base font-semibold text-foreground">{svc.name}</h3>
                      <p className="text-sm font-bold text-accent">Rs. {svc.customerPrice.toLocaleString("en-IN")}</p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        ) : null}

        <Card className="space-y-4 bg-secondary/35 p-6 sm:p-8">
          <h3 className="text-2xl font-semibold">{dictionary.customStitching.readyTitle}</h3>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {session?.user
              ? role === "CUSTOMER"
                ? dictionary.customStitching.signedInCustomer
                : dictionary.customStitching.signedInOtherRole
              : dictionary.customStitching.notSignedIn}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href={bookingHref}>{bookingLabel}</Link>
            </Button>
            {!session?.user ? (
              <Button variant="outline" asChild className="bg-card">
                <Link href="/signup">{dictionary.customStitching.createAccount}</Link>
              </Button>
            ) : null}
          </div>
        </Card>
      </section>
      <SiteFooter />
    </main>
  )
}
