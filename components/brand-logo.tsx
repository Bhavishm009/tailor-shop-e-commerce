"use client"

import { useEffect, useState } from "react"
import { Scissors } from "lucide-react"
import { useSiteAppearance } from "@/components/providers"
import { cn } from "@/lib/utils"

export function BrandMark({
  logoUrl: propLogoUrl,
  brandName: propBrandName,
  size = "md",
  className,
}: {
  logoUrl?: string | null
  brandName?: string
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const appearance = useSiteAppearance()
  const resolvedLogoUrl = propLogoUrl !== undefined ? propLogoUrl : appearance.logoUrl
  const resolvedName = propBrandName || appearance.brandName || "TailorHub"
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [resolvedLogoUrl])

  const dimClass =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-11 w-11" : "h-9 w-9"
  const iconClass = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-5 w-5" : "h-4 w-4"

  if (resolvedLogoUrl && !imgFailed) {
    return (
      <span
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-card shadow-xs",
          dimClass,
          className,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedLogoUrl}
          alt={resolvedName}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-0.5"
        />
      </span>
    )
  }

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs",
        dimClass,
        className,
      )}
    >
      <Scissors className={iconClass} />
    </span>
  )
}
