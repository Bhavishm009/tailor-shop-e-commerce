"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import seedMedia from "@/lib/seed-media-urls.json"

const HERO_SLIDES = [
  {
    id: "offer",
    badge: "SEASONAL ATELIER OFFER",
    title: "Free Doorstep Delivery on Orders Rs. 1,999+",
    subtitle:
      "Shop signature ready-made apparel or commission made-to-measure garments backed by our 100% Fit Guarantee.",
    primaryCta: { label: "Shop Offers & Catalog", href: "/products" },
    secondaryCta: { label: "Book Custom Stitching", href: "/custom-stitching" },
    highlights: ["Free Shipping Rs. 1,999+", "7-Day Turnaround", "100% Fit Support"],
    image: seedMedia.banners["offer-atelier"],
    imageAlt: "TailorHub boutique rack of linen shirts and tailored blazers",
  },
  {
    id: "custom",
    badge: "BESPOKE CUSTOM STUDIO",
    title: "Tailored Shirts, Kurtas, Suits & Lehengas to Your Exact Fit",
    subtitle:
      "Pick a garment service, choose curated atelier fabric or send your own cloth, and track every stitch live.",
    primaryCta: { label: "Start Custom Order", href: "/custom-stitching" },
    secondaryCta: { label: "Explore Features", href: "/features" },
    highlights: ["50+ Curated Fabrics", "Saved Fit Profiles", "Live Tailor Chat"],
    image: seedMedia.banners["custom-studio"],
    imageAlt: "Bespoke tailor worktable with fabric rolls, brass shears, and measuring tape",
  },
  {
    id: "ready",
    badge: "READY-MADE COLLECTION",
    title: "Curated Linen, Cotton, Wool & Silk Essentials",
    subtitle:
      "Handpicked silhouettes crafted with atelier finishing — ready to add to bag and ship straight to your door.",
    primaryCta: { label: "Browse Ready-Made", href: "/products" },
    secondaryCta: { label: "Download Android App", href: "/api/app-release/download" },
    highlights: ["Transparent Pricing", "Live Stock Updates", "Wishlist & Quick Bag"],
    image: seedMedia.banners["signature-collection"],
    imageAlt: "Curated folded luxury apparel beside a tailored jacket",
  },
]

export function MainHeroCarousel() {
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length)
    }, 5500)
    return () => window.clearInterval(timer)
  }, [])

  const slide = HERO_SLIDES[activeIndex]

  const prevSlide = () => setActiveIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
  const nextSlide = () => setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length)

  return (
    <section className="relative overflow-hidden border-b border-border/70 bg-card/55">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 md:py-8 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
          <div className="grid grid-cols-1 items-stretch lg:grid-cols-[1.08fr_0.92fr]">
            <div key={slide.id} className="flex flex-col justify-between p-6 sm:p-8 lg:p-10 th-animate-fade-up">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/70 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                  <span>{slide.badge}</span>
                </div>

                <h1 className="font-display text-3xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                  {slide.title}
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {slide.subtitle}
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {slide.highlights.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                  <Button size="lg" asChild>
                    <Link href={slide.primaryCta.href}>
                      {slide.primaryCta.label}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    {slide.secondaryCta.href.startsWith("/api/") ? (
                      <a href={slide.secondaryCta.href}>{slide.secondaryCta.label}</a>
                    ) : (
                      <Link href={slide.secondaryCta.href}>{slide.secondaryCta.label}</Link>
                    )}
                  </Button>
                </div>
              </div>

              {/* Carousel Controls */}
              <div className="mt-6 flex items-center justify-between border-t border-border/60 pt-4">
                <div className="flex items-center gap-2">
                  {HERO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Go to slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeIndex ? "w-7 bg-accent" : "w-2 bg-border hover:bg-muted-foreground"
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon-sm" onClick={prevSlide} aria-label="Previous slide">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button type="button" variant="outline" size="icon-sm" onClick={nextSlide} aria-label="Next slide">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Visual Editorial Banner Image with Smooth Crossfade */}
            <div className="relative order-first aspect-[16/9] min-h-[210px] w-full overflow-hidden bg-secondary lg:order-last lg:aspect-auto lg:min-h-[380px]">
              {HERO_SLIDES.map((item, idx) => (
                <Image
                  key={item.id}
                  src={item.image}
                  alt={item.imageAlt}
                  fill
                  priority={idx === 0}
                  fetchPriority={idx === 0 ? "high" : "low"}
                  loading={idx === 0 ? "eager" : "lazy"}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className={`object-cover transition-all duration-700 ease-out ${
                    idx === activeIndex ? "scale-100 opacity-100" : "pointer-events-none scale-105 opacity-0"
                  }`}
                />
              ))}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent lg:bg-gradient-to-r lg:from-card/20 lg:via-transparent lg:to-transparent" />
              <span className="absolute bottom-3 right-3 rounded-full border border-white/25 bg-black/55 px-3 py-1 text-[11px] font-semibold tracking-wider text-white backdrop-blur-sm">
                0{activeIndex + 1} / 0{HERO_SLIDES.length}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
