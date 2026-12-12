"use client"

import Image from "next/image"
import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { getOptimizedImageUrl } from "@/lib/media-url"

type Props = {
  images: string[]
  videos: string[]
  productName: string
}

type Slide = {
  kind: "image" | "video"
  url: string
}

export function ProductMediaCarousel({ images, videos, productName }: Props) {
  const slides = useMemo<Slide[]>(
    () => [
      ...images.map((url) => ({ kind: "image" as const, url })),
      ...videos.map((url) => ({ kind: "video" as const, url })),
    ],
    [images, videos],
  )
  const [index, setIndex] = useState(0)
  const [openPreview, setOpenPreview] = useState(false)

  useEffect(() => {
    setIndex(0)
  }, [images, videos])

  if (slides.length === 0) {
    return <div className="aspect-[3/4] max-h-[520px] w-full bg-muted rounded-md" />
  }

  const safeIndex = index < slides.length ? index : 0
  const active = slides[safeIndex]

  return (
    <div className="space-y-3">
      <div className="relative rounded-lg overflow-hidden bg-muted/25 border border-border/50">
        <button type="button" className="w-full block cursor-zoom-in" onClick={() => setOpenPreview(true)}>
          {active.kind === "image" ? (
            <div className="relative aspect-[3/4] max-h-[520px] w-full">
              <Image
                src={getOptimizedImageUrl(active.url, "detail")}
                alt={productName}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-contain"
              />
            </div>
          ) : (
            <video src={active.url} controls className="w-full aspect-[3/4] max-h-[520px] object-contain bg-black" />
          )}
        </button>
        {slides.length > 1 ? (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between px-3 pointer-events-none">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              aria-label="Previous media"
              className="pointer-events-auto rounded-full shadow-sm"
              onClick={() => setIndex((prev) => (prev <= 0 ? slides.length - 1 : prev - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              aria-label="Next media"
              className="pointer-events-auto rounded-full shadow-sm"
              onClick={() => setIndex((prev) => (prev + 1) % slides.length)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        ) : null}
      </div>

      {slides.length > 1 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {slides.map((slide, idx) => (
            <button
              key={`${slide.kind}-${slide.url}-${idx}`}
              type="button"
              onClick={() => setIndex(idx)}
              className={`h-16 w-14 rounded-md border bg-muted/25 overflow-hidden shrink-0 ${idx === safeIndex ? "ring-2 ring-primary border-primary" : "border-border"}`}
            >
              {slide.kind === "image" ? (
                <Image
                  src={getOptimizedImageUrl(slide.url, "thumb")}
                  alt={`${productName}-${idx + 1}`}
                  width={120}
                  height={160}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="h-full w-full bg-black text-white text-xs flex items-center justify-center">Video</div>
              )}
            </button>
          ))}
        </div>
      ) : null}

      <Dialog open={openPreview} onOpenChange={setOpenPreview}>
        <DialogContent
          showCloseButton={false}
          className="w-[92vw] max-w-4xl sm:max-w-4xl p-4 bg-background border shadow-2xl rounded-xl"
        >
          <DialogTitle className="sr-only">{productName}</DialogTitle>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setOpenPreview(false)}
            aria-label="Close preview"
            className="absolute right-3 top-3 z-20 h-8 w-8 rounded-full bg-background/95 text-foreground shadow-sm hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </Button>
          <div className="relative rounded-lg overflow-hidden bg-muted/25 flex items-center justify-center">
            {active.kind === "image" ? (
              <Image
                src={getOptimizedImageUrl(active.url, "detail")}
                alt={productName}
                width={1600}
                height={1600}
                className="w-full max-h-[80vh] object-contain"
              />
            ) : (
              <video src={active.url} controls className="w-full max-h-[80vh] object-contain bg-black" />
            )}
            {slides.length > 1 ? (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between px-3 pointer-events-none">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Previous media"
                  className="pointer-events-auto rounded-full shadow-sm"
                  onClick={() => setIndex((prev) => (prev <= 0 ? slides.length - 1 : prev - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Next media"
                  className="pointer-events-auto rounded-full shadow-sm"
                  onClick={() => setIndex((prev) => (prev + 1) % slides.length)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
