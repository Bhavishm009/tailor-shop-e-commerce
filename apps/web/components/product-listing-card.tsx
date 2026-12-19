"use client"

import Image from "next/image"
import Link from "next/link"
import { useMemo, useState } from "react"
import { ShoppingBag } from "lucide-react"
import { SpotlightCard } from "@/components/react-bits"
import { WishlistToggleButton } from "@/components/wishlist-toggle-button"
import { Badge } from "@/components/ui/badge"
import { getOptimizedImageUrl } from "@/lib/media-url"
import { useI18n } from "@/components/i18n-provider"
import { getLocalizedText } from "@/lib/localize"
import { getProductPath } from "@/lib/slug"

type ProductListingCardProps = {
  id: string
  slug?: string | null
  name: string
  description?: string | null
  price: number
  category: string
  clothType?: string | null
  material?: string | null
  stock: number
  image: string | null
  images: unknown
  videos?: unknown
}

const toStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
}

export function ProductListingCard(props: ProductListingCardProps) {
  const { language } = useI18n()
  const [imgBroken, setImgBroken] = useState(false)

  const primaryImage = useMemo(() => {
    const candidates = [props.image, ...toStringArray(props.images)].filter(Boolean)
    return candidates[0] || ""
  }, [props.image, props.images])

  const displayImage = primaryImage && !imgBroken ? getOptimizedImageUrl(primaryImage, "card") : ""

  const localizedName = getLocalizedText(props.name, language, props.name)

  return (
    <Link href={getProductPath({ id: props.id, slug: props.slug })} className="group block h-full focus:outline-none">
      <SpotlightCard className="th-card-hover flex h-full flex-col gap-3 overflow-hidden p-2.5 transition-all duration-300 hover:border-primary/35 hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring sm:p-3">
        <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-secondary/45">
          {displayImage ? (
            <Image
              src={displayImage}
              alt={localizedName}
              fill
              loading="eager"
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              onError={() => setImgBroken(true)}
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-muted/40 text-muted-foreground">
              <ShoppingBag className="h-8 w-8 opacity-40" />
            </div>
          )}

          {props.stock <= 0 ? (
            <Badge variant="secondary" className="absolute left-2 top-2 z-10 text-[10px]">
              Out of stock
            </Badge>
          ) : null}

          <div
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
          >
            <WishlistToggleButton
              id={props.id}
              slug={props.slug}
              name={localizedName}
              price={props.price}
              image={props.image}
              iconOnly
              className="absolute right-2 top-2 z-10 h-8 w-8 rounded-full bg-background/92 p-0 shadow-xs hover:bg-background"
            />
          </div>
        </div>

        <div className="min-w-0 space-y-1 px-0.5 pb-0.5">
          <p className="line-clamp-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {[props.category, props.clothType].filter(Boolean).join(" • ")}
          </p>
          <h2 className="line-clamp-1 font-sans text-sm font-semibold leading-snug text-foreground">
            {localizedName}
          </h2>
          <p className="text-sm font-semibold tabular-nums text-accent dark:text-primary">
            Rs. {props.price.toLocaleString("en-IN")}
          </p>
        </div>
      </SpotlightCard>
    </Link>
  )
}
