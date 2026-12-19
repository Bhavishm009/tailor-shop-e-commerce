"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { ArrowRight, ChevronLeft, ChevronRight, Heart, ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCart } from "@/components/cart-provider"
import { getOptimizedImageUrl } from "@/lib/media-url"

export type StorefrontProductPreview = {
  id: string
  slug: string | null
  name: string
  price: number
  image: string | null
  category: string
  clothType: string | null
  stock: number
}

export function FeaturedProductsCarousel({ products }: { products: StorefrontProductPreview[] }) {
  const railRef = useRef<HTMLDivElement | null>(null)
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({})
  const { addItem, toggleWishlist, isInWishlist } = useCart()

  const markBroken = (id: string) => {
    setBrokenIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }))
  }

  if (products.length === 0) return null

  const featured = products.slice(0, 8)
  const bestSellers = products.slice(0, 4)

  const scrollRail = (dir: "left" | "right") => {
    if (!railRef.current) return
    const delta = dir === "left" ? -300 : 300
    railRef.current.scrollBy({ left: delta, behavior: "smooth" })
  }

  return (
    <section className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      {/* Horizontal Featured Products Carousel */}
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Curated Highlights</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Featured Ready-Made Pieces
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => scrollRail("left")}
              aria-label="Scroll featured left"
              className="hidden sm:inline-flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => scrollRail("right")}
              aria-label="Scroll featured right"
              className="hidden sm:inline-flex"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/products">
                View all <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>

        <div
          ref={railRef}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 no-scrollbar"
        >
          {featured.map((product) => {
            const wished = isInWishlist(product.id)
            const href = `/products/${encodeURIComponent(product.slug || product.id)}`
            return (
              <div
                key={product.id}
                className="th-card-hover w-[220px] shrink-0 snap-start rounded-xl border border-border/80 bg-card p-3 transition-all hover:border-accent/50 hover:shadow-md sm:w-[250px]"
              >
                <div className="relative mb-3 aspect-[3/4] overflow-hidden rounded-lg bg-secondary/45">
                  <Link href={href} className="block h-full w-full">
                    {product.image && !brokenIds[product.id] ? (
                      <Image
                        src={getOptimizedImageUrl(product.image, "card")}
                        alt={product.name}
                        fill
                        sizes="250px"
                        onError={() => markBroken(product.id)}
                        className="object-cover transition-transform duration-300 hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                        <ShoppingBag className="h-8 w-8" />
                      </div>
                    )}
                  </Link>
                  <button
                    type="button"
                    aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
                    onClick={() =>
                      toggleWishlist({
                        id: product.id,
                        slug: product.slug,
                        name: product.name,
                        price: product.price,
                        image: product.image,
                      })
                    }
                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-card/90 shadow-xs backdrop-blur-sm"
                  >
                    <Heart className={`h-4 w-4 ${wished ? "fill-destructive text-destructive" : "text-foreground"}`} />
                  </button>
                </div>

                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {[product.category, product.clothType].filter(Boolean).join(" • ")}
                </p>
                <Link href={href} className="mt-0.5 block truncate text-sm font-semibold hover:text-accent">
                  {product.name}
                </Link>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-accent">Rs. {product.price.toLocaleString("en-IN")}</span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={product.stock <= 0}
                    onClick={() =>
                      addItem({
                        id: product.id,
                        slug: product.slug,
                        name: product.name,
                        price: product.price,
                        image: product.image,
                      })
                    }
                    className="h-8 px-3 text-xs"
                  >
                    {product.stock > 0 ? "Add to Bag" : "Sold Out"}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Best Sellers 4-Card Showcase */}
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Popular Now</p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">Best Sellers</h2>
          </div>
          <Link href="/products" className="text-sm font-medium text-accent hover:underline">
            Explore full catalog
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {bestSellers.map((product) => {
            const href = `/products/${encodeURIComponent(product.slug || product.id)}`
            return (
              <Link
                key={`best-${product.id}`}
                href={href}
                className="th-card-hover group rounded-xl border border-border/80 bg-card p-3 transition-all hover:border-accent/50 hover:shadow-md"
              >
                <div className="relative mb-3 aspect-[3/4] overflow-hidden rounded-lg bg-secondary/45">
                  {product.image && !brokenIds[product.id] ? (
                    <Image
                      src={getOptimizedImageUrl(product.image, "card")}
                      alt={product.name}
                      fill
                      sizes="300px"
                      onError={() => markBroken(product.id)}
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                      <ShoppingBag className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <p className="truncate text-[11px] font-medium text-muted-foreground">{product.category}</p>
                <p className="truncate text-sm font-semibold text-foreground">{product.name}</p>
                <p className="mt-1 text-sm font-bold text-accent">Rs. {product.price.toLocaleString("en-IN")}</p>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
