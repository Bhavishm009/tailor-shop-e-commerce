"use client"

import { useEffect, useState } from "react"
import { ProductListingCard } from "@/components/product-listing-card"
import { Carousel, CarouselApi, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel"

type ProductRailItem = {
  id: string
  slug?: string | null
  name: string
  price: number
  image: string | null
  images: unknown
  category: string
  clothType: string | null
  stock: number
}

export function ProductRailCarousel({
  items,
  title,
  subtitle,
}: {
  items: ProductRailItem[]
  title: string
  subtitle: string
}) {
  const [api, setApi] = useState<CarouselApi | null>(null)
  const [showControls, setShowControls] = useState(false)

  useEffect(() => {
    if (!api) return

    const refresh = () => {
      setShowControls(api.canScrollPrev() || api.canScrollNext())
    }

    refresh()
    api.on("reInit", refresh)
    api.on("select", refresh)

    return () => {
      api.off("reInit", refresh)
      api.off("select", refresh)
    }
  }, [api])

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      <Carousel opts={{ align: "start" }} className="px-0 sm:px-12" setApi={setApi}>
        <CarouselContent>
          {items.map((item) => (
            <CarouselItem key={item.id} className="basis-[72%] sm:basis-[48%] lg:basis-[31%] xl:basis-[24%]">
              <ProductListingCard
                id={item.id}
                slug={item.slug}
                name={item.name}
                price={item.price}
                category={item.category}
                clothType={item.clothType}
                stock={item.stock}
                image={item.image}
                images={item.images}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
        {showControls ? <CarouselPrevious className="hidden sm:flex left-2" /> : null}
        {showControls ? <CarouselNext className="hidden sm:flex right-2" /> : null}
      </Carousel>
    </section>
  )
}
