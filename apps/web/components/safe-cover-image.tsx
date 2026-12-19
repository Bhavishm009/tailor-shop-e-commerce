"use client"

import Image from "next/image"
import { useState } from "react"
import { FileText } from "lucide-react"
import { cn } from "@/lib/utils"

type SafeCoverImageProps = {
  src: string
  alt: string
  width: number
  height: number
  blurDataURL?: string
  className?: string
  fallbackClassName?: string
}

export function SafeCoverImage({
  src,
  alt,
  width,
  height,
  blurDataURL,
  className,
  fallbackClassName,
}: SafeCoverImageProps) {
  const [broken, setBroken] = useState(false)

  if (broken || !src) {
    return (
      <div
        className={cn(
          "flex w-full items-center justify-center rounded-lg border border-border/60 bg-secondary/45 text-muted-foreground",
          fallbackClassName || className,
        )}
      >
        <FileText className="h-8 w-8 opacity-40" />
      </div>
    )
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      placeholder={blurDataURL ? "blur" : "empty"}
      blurDataURL={blurDataURL || undefined}
      onError={() => setBroken(true)}
      className={className}
    />
  )
}
