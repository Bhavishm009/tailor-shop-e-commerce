import React, { useEffect, useMemo, useState } from "react"
import { ShoppingBag } from "lucide-react-native"
import { Image, type ImageResizeMode, StyleSheet, View } from "react-native"
import { useMobileTheme } from "../context/ThemeContext"

function collectUrls(
  image: string | null | undefined,
  images: unknown,
  colorImages: unknown,
  apiBaseUrl: string,
): string[] {
  const raw: string[] = []
  if (typeof image === "string" && image.trim()) raw.push(image.trim())
  if (Array.isArray(images)) {
    for (const u of images) {
      if (typeof u === "string" && u.trim()) raw.push(u.trim())
    }
  }
  if (colorImages && typeof colorImages === "object" && !Array.isArray(colorImages)) {
    for (const val of Object.values(colorImages as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        for (const u of val) {
          if (typeof u === "string" && u.trim()) raw.push(u.trim())
        }
      }
    }
  }

  const seen = new Set<string>()
  const resolved: string[] = []
  for (const item of raw) {
    const url = item.startsWith("/") ? `${apiBaseUrl}${item}` : item
    if (!seen.has(url)) {
      seen.add(url)
      resolved.push(url)
    }
  }
  return resolved
}

export function ProductImage({
  image,
  images,
  colorImages,
  resizeMode = "cover",
  iconSize = 26,
}: {
  image?: string | null
  images?: unknown
  colorImages?: unknown
  label?: string
  resizeMode?: ImageResizeMode
  iconSize?: number
}) {
  const { apiBaseUrl, tokens } = useMobileTheme()
  const urls = useMemo(
    () => collectUrls(image, images, colorImages, apiBaseUrl),
    [apiBaseUrl, colorImages, image, images],
  )
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    setIdx(0)
  }, [urls])

  const currentUrl = urls[idx]

  if (!currentUrl) {
    return (
      <View style={[styles.placeholder, { backgroundColor: tokens.secondary }]}>
        <ShoppingBag size={iconSize} color={tokens.mutedForeground} />
      </View>
    )
  }

  return (
    <Image
      source={{ uri: currentUrl }}
      style={styles.img}
      resizeMode={resizeMode}
      onError={() => setIdx((prev) => prev + 1)}
    />
  )
}

const styles = StyleSheet.create({
  img: {
    width: "100%",
    height: "100%",
  },
  placeholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
})
