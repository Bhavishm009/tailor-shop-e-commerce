import type { MetadataRoute } from "next"
import { getSiteAppearance } from "@/lib/appearance-server"

export const dynamic = "force-dynamic"

function getSizedIconUrl(url: string, size: number) {
  if (url.includes("ik.imagekit.io")) {
    const sep = url.includes("?") ? "&" : "?"
    return `${url}${sep}tr=w-${size},h-${size},cm-pad_resize`
  }
  return url
}

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const appearance = await getSiteAppearance()
  const brand = appearance.brandName || "TailorHub"
  const lightBg = appearance.backgroundColor || "#F8F8FA"
  const logoUrl = appearance.logoUrl

  const icons: MetadataRoute.Manifest["icons"] = logoUrl
    ? [
        {
          src: getSizedIconUrl(logoUrl, 192),
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: getSizedIconUrl(logoUrl, 512),
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: getSizedIconUrl(logoUrl, 192),
          sizes: "192x192",
          type: "image/png",
          purpose: "maskable",
        },
        {
          src: getSizedIconUrl(logoUrl, 512),
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ]
    : [
        {
          src: "/android-192x192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/android-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/maskable-192x192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "maskable",
        },
        {
          src: "/maskable-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ]

  return {
    id: "/",
    name: `${brand} - ${appearance.tagline}`,
    short_name: brand,
    description: appearance.tagline,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: lightBg,
    theme_color: lightBg,
    orientation: "portrait-primary",
    icons,
    categories: ["shopping", "lifestyle"],
    lang: "en",
    dir: "ltr",
    prefer_related_applications: false,
  }
}
