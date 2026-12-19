import React, { useEffect, useMemo, useState } from "react"
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { CheckCircle2, Heart, Minus, Plus, ShoppingBag, Sparkles, Star } from "lucide-react-native"
import type { ProductItem } from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useCartWishlist } from "../context/CartWishlistContext"
import { CustomerHeader } from "../components/CustomerHeader"
import { AnimatedPressable } from "../components/Motion"

type ProductReview = {
  id: string
  rating: number
  comment?: string | null
  createdAt?: string
  customer?: { name?: string } | null
}

type FullProductDetail = ProductItem & {
  highlights?: unknown
  tags?: unknown
}

export function ProductDetailsScreen({
  product,
  onBack,
  onGoBag,
  onGoSearch,
  onGoNotifications,
}: {
  product: ProductItem
  onBack: () => void
  onGoBag: () => void
  onGoSearch: () => void
  onGoNotifications: () => void
}) {
  const { width: screenWidth } = useWindowDimensions()
  const { tokens, apiBaseUrl } = useMobileTheme()
  const { addToCart, toggleWishlist, isInWishlist } = useCartWishlist()

  const [detail, setDetail] = useState<FullProductDetail>(product)
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [loadingExtra, setLoadingExtra] = useState(false)

  const colorsList = useMemo(() => {
    if (Array.isArray(detail.colors) && detail.colors.length > 0) return detail.colors.filter(Boolean)
    return (detail.color || "")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
  }, [detail.color, detail.colors])

  const sizesList = useMemo(
    () =>
      (detail.size || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [detail.size],
  )

  const [chosenColor, setChosenColor] = useState(colorsList[0] || "")
  const [chosenSize, setChosenSize] = useState(sizesList[0] || "")
  const [qty, setQty] = useState(1)
  const [imgIdx, setImgIdx] = useState(0)

  useEffect(() => {
    setDetail(product)
    setChosenColor(
      (Array.isArray(product.colors) && product.colors[0]) ||
        (product.color || "").split(",")[0]?.trim() ||
        "",
    )
    setChosenSize((product.size || "").split(",")[0]?.trim() || "")
    setQty(1)
    setImgIdx(0)

    let active = true
    setLoadingExtra(true)
    void (async () => {
      try {
        const [pRes, rRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/products/${product.id}`),
          fetch(`${apiBaseUrl}/api/products/${product.id}/reviews`).catch(() => null),
        ])
        if (active && pRes.ok) {
          const full = (await pRes.json()) as FullProductDetail
          if (full?.id) setDetail(full)
        }
        if (active && rRes && rRes.ok) {
          const rData = (await rRes.json()) as ProductReview[] | { reviews?: ProductReview[] }
          setReviews(Array.isArray(rData) ? rData : rData.reviews || [])
        }
      } catch {
        // fallback cleanly to list payload
      } finally {
        if (active) setLoadingExtra(false)
      }
    })()

    return () => {
      active = false
    }
  }, [apiBaseUrl, product])

  const galleryUrls = useMemo(() => {
    const raw: string[] = []
    if (chosenColor && detail.colorImages && typeof detail.colorImages === "object" && !Array.isArray(detail.colorImages)) {
      const colorImgs = (detail.colorImages as Record<string, unknown>)[chosenColor]
      if (Array.isArray(colorImgs)) {
        colorImgs.forEach((u) => {
          if (typeof u === "string" && u.trim()) raw.push(u.trim())
        })
      }
    }
    if (detail.image) raw.push(detail.image)
    if (Array.isArray(detail.images)) {
      detail.images.forEach((u) => {
        if (typeof u === "string" && u.trim()) raw.push(u.trim())
      })
    }
    const seen = new Set<string>()
    return raw
      .map((u) => (u.startsWith("/") ? `${apiBaseUrl}${u}` : u))
      .filter((u) => {
        if (seen.has(u)) return false
        seen.add(u)
        return true
      })
  }, [apiBaseUrl, chosenColor, detail.colorImages, detail.image, detail.images])

  const highlights = useMemo(
    () => (Array.isArray(detail.highlights) ? detail.highlights.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : []),
    [detail.highlights],
  )

  const wished = isInWishlist(detail.id)
  const slideW = Math.max(280, screenWidth - 28)

  const handleAdd = (goCheckout: boolean) => {
    addToCart(
      {
        id: detail.id,
        slug: detail.slug,
        name: detail.name,
        price: detail.price,
        image: galleryUrls[0] || detail.image,
        size: chosenSize || null,
        color: chosenColor || null,
      },
      qty,
    )
    if (goCheckout) onGoBag()
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <CustomerHeader
        title={detail.category}
        subtitle={detail.name}
        onBack={onBack}
        onGoSearch={onGoSearch}
        onGoNotifications={onGoNotifications}
        rightExtra={
          <Pressable
            onPress={() =>
              toggleWishlist({
                id: detail.id,
                slug: detail.slug,
                name: detail.name,
                price: detail.price,
                image: detail.image,
              })
            }
            style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Toggle wishlist"
          >
            <Heart
              size={17}
              color={wished ? tokens.destructive : tokens.foreground}
              fill={wished ? tokens.destructive : "none"}
            />
          </Pressable>
        }
      />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody}>
        {/* Studio Image Carousel */}
        <View style={[styles.galleryCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
          {galleryUrls.length > 0 ? (
            <>
              <ScrollView
                key={chosenColor || "default"}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / slideW)
                  setImgIdx(idx)
                }}
              >
                {galleryUrls.map((uri) => (
                  <View key={uri} style={{ width: slideW, height: 340, backgroundColor: tokens.secondary }}>
                    <Image source={{ uri }} style={styles.heroImg} resizeMode="contain" />
                  </View>
                ))}
              </ScrollView>
              {galleryUrls.length > 1 ? (
                <View style={styles.dots}>
                  {galleryUrls.map((u, idx) => (
                    <View
                      key={u}
                      style={[
                        styles.dot,
                        { width: idx === imgIdx ? 18 : 6, backgroundColor: idx === imgIdx ? tokens.accent : tokens.border },
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <View style={{ height: 280, alignItems: "center", justifyContent: "center", backgroundColor: tokens.secondary }}>
              <ShoppingBag size={40} color={tokens.mutedForeground} />
            </View>
          )}
        </View>

        {/* Core Metadata */}
        <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 }]}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent, textTransform: "uppercase", letterSpacing: 0.7 }}>
              {[detail.category, detail.clothType, detail.material].filter(Boolean).join(" • ")}
            </Text>
            <View
              style={[
                styles.stockBadge,
                { backgroundColor: detail.stock > 0 ? "rgba(22,163,74,0.12)" : "rgba(200,40,40,0.12)" },
              ]}
            >
              <Text style={{ fontSize: 10, fontWeight: "700", color: detail.stock > 0 ? "#16A34A" : tokens.destructive }}>
                {detail.stock > 0 ? `In Stock (${detail.stock})` : "Out of Stock"}
              </Text>
            </View>
          </View>

          <Text style={{ fontSize: 22, fontWeight: "700", color: tokens.foreground }}>{detail.name}</Text>
          <Text style={{ fontSize: 22, fontWeight: "700", color: tokens.accent }}>
            Rs. {detail.price.toLocaleString("en-IN")}
          </Text>

          {colorsList.length > 0 ? (
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text style={styles.optLabel(tokens)}>COLOR: {chosenColor || "Default"}</Text>
              <View style={styles.wrapRow}>
                {colorsList.map((c) => {
                  const active = chosenColor === c
                  return (
                    <Pressable
                      key={c}
                      onPress={() => {
                        setChosenColor(c)
                        setImgIdx(0)
                      }}
                      style={[
                        styles.optChip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.secondary,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {c}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          ) : null}

          {sizesList.length > 0 ? (
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text style={styles.optLabel(tokens)}>SIZE: {chosenSize || "Standard"}</Text>
              <View style={styles.wrapRow}>
                {sizesList.map((s) => {
                  const active = chosenSize === s
                  return (
                    <Pressable
                      key={s}
                      onPress={() => setChosenSize(s)}
                      style={[
                        styles.optChip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.secondary,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {s}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          ) : null}

          {/* Quantity + Action Buttons */}
          <View style={styles.qtyActionRow}>
            <View style={[styles.qtyBox, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}>
              <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}>
                <Minus size={14} color={tokens.foreground} />
              </Pressable>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground, minWidth: 24, textAlign: "center" }}>
                {qty}
              </Text>
              <Pressable onPress={() => setQty((q) => Math.min(Math.max(1, detail.stock), q + 1))} style={styles.qtyBtn}>
                <Plus size={14} color={tokens.foreground} />
              </Pressable>
            </View>

            <AnimatedPressable
              disabled={detail.stock <= 0}
              onPress={() => handleAdd(false)}
              style={[
                styles.ctaBtn,
                {
                  flex: 1,
                  backgroundColor: tokens.secondary,
                  borderColor: tokens.border,
                  borderWidth: 1,
                  borderRadius: tokens.radius,
                  opacity: detail.stock > 0 ? 1 : 0.5,
                },
              ]}
            >
              <ShoppingBag size={15} color={tokens.foreground} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>Add to Bag</Text>
            </AnimatedPressable>

            <AnimatedPressable
              disabled={detail.stock <= 0}
              onPress={() => handleAdd(true)}
              style={[
                styles.ctaBtn,
                {
                  flex: 1,
                  backgroundColor: tokens.primary,
                  borderRadius: tokens.radius,
                  opacity: detail.stock > 0 ? 1 : 0.5,
                },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Buy Now</Text>
            </AnimatedPressable>
          </View>
        </View>

        {/* Description & Atelier Highlights */}
        {(detail.description || highlights.length > 0) ? (
          <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Sparkles size={15} color={tokens.accent} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>Craft &amp; Details</Text>
            </View>
            {detail.description ? (
              <Text style={{ fontSize: 13, lineHeight: 20, color: tokens.mutedForeground }}>{detail.description}</Text>
            ) : null}
            {highlights.map((h) => (
              <View key={h} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <CheckCircle2 size={14} color={tokens.accent} />
                <Text style={{ fontSize: 13, color: tokens.foreground, flex: 1 }}>{h}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Customer Reviews */}
        <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 }]}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Star size={15} color={tokens.accent} fill={tokens.accent} />
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>
                Verified Reviews ({reviews.length})
              </Text>
            </View>
            {loadingExtra ? <ActivityIndicator size="small" color={tokens.accent} /> : null}
          </View>

          {reviews.length === 0 ? (
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
              Crafted in small atelier batches with a 100% Fit &amp; Quality Guarantee.
            </Text>
          ) : (
            reviews.slice(0, 6).map((rev) => (
              <View key={rev.id} style={[styles.reviewRow, { borderTopColor: tokens.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    {rev.customer?.name || "Verified Buyer"}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>{rev.rating}/5 ★</Text>
                </View>
                {rev.comment ? (
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground, marginTop: 3 }}>{rev.comment}</Text>
                ) : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  )
}

const styles = {
  ...StyleSheet.create({
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    scrollBody: {
      padding: 14,
      gap: 14,
      paddingBottom: 120,
    },
    galleryCard: {
      borderWidth: 1,
      overflow: "hidden",
    },
    heroImg: {
      width: "100%",
      height: "100%",
    },
    dots: {
      flexDirection: "row",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
    },
    dot: {
      height: 6,
      borderRadius: 999,
    },
    infoCard: {
      borderWidth: 1,
      padding: 15,
      gap: 10,
    },
    rowBetween: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    stockBadge: {
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    wrapRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    optChip: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 13,
      paddingVertical: 6,
    },
    qtyActionRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 6,
    },
    qtyBox: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      height: 44,
    },
    qtyBtn: {
      paddingHorizontal: 10,
      height: "100%",
      justifyContent: "center",
    },
    ctaBtn: {
      height: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingHorizontal: 10,
    },
    reviewRow: {
      borderTopWidth: 1,
      paddingTop: 10,
    },
  }),
  optLabel: (tokens: { mutedForeground: string }) => ({
    fontSize: 11,
    fontWeight: "700" as const,
    color: tokens.mutedForeground,
    letterSpacing: 0.6,
  }),
}
