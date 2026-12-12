"use client"

import Image from "next/image"
import Link from "next/link"
import { useMemo, useState } from "react"
import { ShoppingBag } from "lucide-react"
import { Card } from "@/components/ui/card"
import { WishlistToggleButton } from "@/components/wishlist-toggle-button"
import { getOptimizedImageUrl } from "@/lib/media-url"
import { useI18n } from "@/components/i18n-provider"
import { getLocalizedText } from "@/lib/localize"

type ProductListingCardProps = {
  id: string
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
    const candidates = [props.image, ...toStringArray(props.images)].filter(Boolean) as string[]
    return candidates[0] || ""
  }, [props.image, props.images])

  const localizedName = getLocalizedText(props.name, language, props.name)

  return (
    <Link href={`/products/${props.id}`} className="block group focus:outline-none">
      <Card className="p-2.5 gap-2.5 overflow-hidden transition-all duration-200 hover:shadow-md hover:border-border group-focus-visible:ring-2 group-focus-visible:ring-ring">
        <div className="relative rounded-md overflow-hidden aspect-[3/4] bg-muted/25">
          {primaryImage && !imgBroken ? (
            <Image
              src={getOptimizedImageUrl(primaryImage, "card")}
              alt={localizedName}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
              onError={() => setImgBroken(true)}
              className="object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-muted/40 text-muted-foreground">
              <ShoppingBag className="h-8 w-8 opacity-40" />
            </div>
          )}

          <div
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
          >
            <WishlistToggleButton
              id={props.id}
              name={localizedName}
              price={props.price}
              image={props.image}
              iconOnly
              className="absolute right-2 top-2 h-8 w-8 p-0 rounded-full bg-background/90 hover:bg-background shadow-xs z-10"
            />
          </div>
        </div>

        <div className="space-y-0.5 px-0.5 pb-0.5">
          <h2 className="font-semibold text-sm leading-snug line-clamp-1 text-foreground">{localizedName}</h2>
          <p className="text-sm font-bold text-foreground">Rs. {props.price.toFixed(0)}</p>
        </div>
      </Card>
    </Link>
  )
}
