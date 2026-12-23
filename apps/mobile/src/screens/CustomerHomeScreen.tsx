import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native"
import {
  ArrowRight,
  Heart,
  Scissors,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from "lucide-react-native"
import type { ProductItem } from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useCartWishlist } from "../context/CartWishlistContext"
import { useNotificationsAndUpdate } from "../context/NotificationAndUpdateContext"
import { useStoreData } from "../context/StoreDataContext"
import { ProductImage } from "../components/ProductImage"
import { CustomerHeader } from "../components/CustomerHeader"
import { AnimatedPressable } from "../components/Motion"
import { buildMobileSearchSuggestions } from "../utils/smartSearch"

type OfferSlide = {
  id: string
  badge: string
  title: string
  desc: string
  ctaLabel: string
  target: "shop" | "custom"
  image: ImageSourcePropType
}

const MAIN_OFFER_SLIDES: OfferSlide[] = [
  {
    id: "offer",
    badge: "SEASONAL ATELIER OFFER",
    title: "Free Shipping on Orders Rs. 1,999+",
    desc: "Shop signature ready-made outfits or book bespoke tailoring with our 100% Fit Guarantee.",
    ctaLabel: "Shop Offers",
    target: "shop",
    image: require("../../assets/banners/offer-atelier.jpg"),
  },
  {
    id: "custom",
    badge: "BESPOKE CUSTOM STUDIO",
    title: "Made-to-Measure in 7 Days",
    desc: "Pick garment, choose atelier fabric or send your cloth, and track every stitch live.",
    ctaLabel: "Book Custom Order",
    target: "custom",
    image: require("../../assets/banners/custom-studio.jpg"),
  },
  {
    id: "collection",
    badge: "SIGNATURE COLLECTION",
    title: "Linen, Cotton, Silk & Wool Craft",
    desc: "Curated ready-made silhouettes crafted with atelier finishing and doorstep delivery.",
    ctaLabel: "Explore Ready-Made",
    target: "shop",
    image: require("../../assets/banners/signature-collection.jpg"),
  },
]

export function CustomerHomeScreen({
  onGoShop,
  onGoCustom,
  onGoBag,
  onGoNotifications,
  onOpenProduct,
}: {
  onGoShop: (category?: string, query?: string) => void
  onGoCustom: (serviceKey?: string) => void
  onGoBag: () => void
  onGoNotifications: () => void
  onOpenProduct: (product: ProductItem) => void
}) {
  const { width: screenWidth } = useWindowDimensions()
  const { tokens } = useMobileTheme()
  const { addToCart, toggleWishlist, isInWishlist } = useCartWishlist()
  const { availableUpdate, showUpdateModal, currentVersionName } = useNotificationsAndUpdate()
  const { products, services, loading, refreshing, refreshStoreData } = useStoreData()

  const [slideIdx, setSlideIdx] = useState(0)
  const [homeQuery, setHomeQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const carouselRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null)
  const homeSuggestionData = useMemo(
    () => buildMobileSearchSuggestions(products, services, homeQuery),
    [products, services, homeQuery],
  )

  const slideWidth = Math.max(280, screenWidth - 28)
  const gridCardWidth = Math.floor((screenWidth - 28 - 12) / 2)

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIdx((prev) => {
        const next = (prev + 1) % MAIN_OFFER_SLIDES.length
        carouselRef.current?.scrollTo({ x: next * slideWidth, animated: true })
        return next
      })
    }, 5200)
    return () => clearInterval(timer)
  }, [slideWidth])

  const onRefresh = async () => {
    await refreshStoreData()
  }

  const featured = products.slice(0, 8)
  const bestSellers = products.slice(0, 4)
  const categories = Array.from(new Set(products.map((p) => p.category).filter(Boolean))).slice(0, 8)

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <CustomerHeader onGoSearch={() => onGoShop("All", homeQuery)} onGoNotifications={onGoNotifications} />

      <View style={[styles.homeSearchWrap, { borderBottomColor: tokens.border, backgroundColor: tokens.background }]}>
        <View style={[styles.homeSearchBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          <Search size={15} color={tokens.mutedForeground} />
          <TextInput
            value={homeQuery}
            onFocus={() => setSearchFocused(true)}
            onChangeText={(txt) => {
              setHomeQuery(txt)
              setSearchFocused(true)
            }}
            onSubmitEditing={() => {
              setSearchFocused(false)
              onGoShop("All", homeQuery.trim())
            }}
            placeholder="Search blue shirt, shirt under 500 rupees..."
            placeholderTextColor={tokens.mutedForeground}
            returnKeyType="search"
            style={[styles.homeSearchInput, { color: tokens.foreground }]}
          />
          {homeQuery || searchFocused ? (
            <Pressable
              onPress={() => {
                if (homeQuery) setHomeQuery("")
                else setSearchFocused(false)
              }}
            >
              <X size={15} color={tokens.mutedForeground} />
            </Pressable>
          ) : null}
        </View>

        {searchFocused ? (
          <View style={[styles.homeSuggestCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground, letterSpacing: 0.6 }}>
              {homeQuery.trim() ? "POSSIBLE SEARCHES" : "POPULAR & POSSIBLE SEARCHES"}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {homeSuggestionData.suggestions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => {
                    setHomeQuery(s)
                    setSearchFocused(false)
                    onGoShop("All", s)
                  }}
                  style={[styles.catChip, { backgroundColor: tokens.secondary, borderColor: tokens.border, paddingVertical: 5 }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.foreground }}>{s}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {homeQuery.trim() ? (
              homeSuggestionData.matchingProducts.length > 0 ? (
                homeSuggestionData.matchingProducts.slice(0, 3).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setSearchFocused(false)
                      onOpenProduct(item)
                    }}
                    style={[styles.homeSuggestRow, { borderTopColor: tokens.border }]}
                  >
                    <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tokens.foreground }} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                      Rs. {item.price.toLocaleString("en-IN")}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                  No direct product matches for &quot;{homeQuery.trim()}&quot;. Press search to explore all.
                </Text>
              )
            ) : null}
          </View>
        ) : null}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollBody}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={tokens.accent} />}
      >
        {availableUpdate ? (
          <Pressable
            onPress={showUpdateModal}
            style={[
              styles.updateBanner,
              {
                backgroundColor: tokens.sidebarAccent,
                borderColor: tokens.accent,
                borderRadius: tokens.radius,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                App Update Ready: v{availableUpdate.versionName}
              </Text>
              <Text style={{ fontSize: 11, color: tokens.foreground }}>
                Tap to download and install the latest TailorHub build.
              </Text>
            </View>
            <ArrowRight size={16} color={tokens.sidebarAccentForeground} />
          </Pressable>
        ) : null}

        {/* Main Visual Offer / Custom / Collection Carousel */}
        <View style={{ gap: 8 }}>
          <ScrollView
            ref={carouselRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const x = e.nativeEvent.contentOffset.x
              setSlideIdx(Math.round(x / slideWidth))
            }}
          >
            {MAIN_OFFER_SLIDES.map((slide, idx) => (
              <View
                key={slide.id}
                style={[
                  styles.heroSlide,
                  {
                    width: slideWidth,
                    backgroundColor: tokens.card,
                    borderColor: tokens.border,
                    borderRadius: tokens.radius + 4,
                  },
                ]}
              >
                <View style={styles.heroImageWrap}>
                  <Image source={slide.image} style={styles.heroImage} resizeMode="cover" />
                  <View style={styles.heroImageBadge}>
                    <Text style={{ fontSize: 10, fontWeight: "700", color: "#FFFFFF" }}>
                      0{idx + 1} / 0{MAIN_OFFER_SLIDES.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.heroBody}>
                  <View style={[styles.pill, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border }]}>
                    {slide.id === "offer" ? (
                      <Tag size={12} color={tokens.sidebarAccentForeground} />
                    ) : (
                      <Sparkles size={12} color={tokens.sidebarAccentForeground} />
                    )}
                    <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                      {slide.badge}
                    </Text>
                  </View>

                  <Text style={[styles.heroTitle, { color: tokens.foreground }]}>{slide.title}</Text>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: tokens.mutedForeground }}>{slide.desc}</Text>

                  <AnimatedPressable
                    onPress={() => (slide.target === "custom" ? onGoCustom() : onGoShop())}
                    style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                      {slide.ctaLabel}
                    </Text>
                    <ArrowRight size={14} color={tokens.primaryForeground} />
                  </AnimatedPressable>
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={styles.dotsRow}>
            {MAIN_OFFER_SLIDES.map((s, idx) => (
              <View
                key={s.id}
                style={[
                  styles.dot,
                  {
                    width: idx === slideIdx ? 20 : 6,
                    backgroundColor: idx === slideIdx ? tokens.accent : tokens.border,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        {/* Category Quick Pills */}
        {categories.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {categories.map((cat) => (
              <AnimatedPressable
                key={cat}
                onPress={() => onGoShop(cat)}
                style={[styles.catChip, { backgroundColor: tokens.card, borderColor: tokens.border }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.foreground }}>{cat}</Text>
              </AnimatedPressable>
            ))}
          </ScrollView>
        ) : null}

        {/* Custom Tailoring Services Rail */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <View>
              <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: tokens.accent }}>
                BESPOKE TAILORING
              </Text>
              <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Custom Services</Text>
            </View>
            <Pressable onPress={() => onGoCustom()}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Book now</Text>
            </Pressable>
          </View>

          {services.length > 0 ? (
            <View style={{ gap: 10 }}>
              <View style={styles.grid}>
                {services.slice(0, 6).map((svc) => (
                  <AnimatedPressable
                    key={svc.id}
                    onPress={() => onGoCustom(svc.key)}
                    style={[
                      styles.serviceGridCard,
                      {
                        width: gridCardWidth,
                        backgroundColor: tokens.card,
                        borderColor: tokens.border,
                        borderRadius: tokens.radius,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.serviceThumbBox,
                        { backgroundColor: tokens.secondary, borderRadius: Math.max(8, tokens.radius - 4) },
                      ]}
                    >
                      {svc.image ? (
                        <ProductImage image={svc.image} iconSize={18} />
                      ) : (
                        <View style={[styles.serviceIconBox, { backgroundColor: tokens.sidebarAccent }]}>
                          <Scissors size={18} color={tokens.sidebarAccentForeground} />
                        </View>
                      )}
                    </View>
                    <Text style={{ fontSize: 10, color: tokens.mutedForeground, textTransform: "uppercase" }} numberOfLines={1}>
                      {svc.category}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {svc.name}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                      Rs. {svc.customerPrice.toLocaleString("en-IN")}
                    </Text>
                  </AnimatedPressable>
                ))}
              </View>
              {services.length > 6 ? (
                <AnimatedPressable
                  onPress={() => onGoCustom()}
                  style={[
                    styles.cardActionBtn,
                    {
                      backgroundColor: tokens.secondary,
                      borderColor: tokens.border,
                      borderWidth: 1,
                      borderRadius: tokens.radius,
                      height: 40,
                    },
                  ]}
                >
                  <Scissors size={14} color={tokens.foreground} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                    Browse All {services.length} Stitching Services
                  </Text>
                  <ArrowRight size={14} color={tokens.mutedForeground} />
                </AnimatedPressable>
              ) : null}
            </View>
          ) : (
            <Pressable
              onPress={() => onGoCustom()}
              style={[
                styles.spotlightCard,
                { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border, borderRadius: tokens.radius + 2 },
              ]}
            >
              <View style={[styles.spotlightIcon, { backgroundColor: tokens.primary }]}>
                <Scissors size={18} color={tokens.primaryForeground} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>
                  Custom Stitching Studio
                </Text>
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                  Shirts, Kurtas, Suits &amp; Lehengas tailored to your saved fit profile.
                </Text>
              </View>
              <ArrowRight size={18} color={tokens.accent} />
            </Pressable>
          )}
        </View>

        {/* Larger Editorial Featured Products Carousel */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <View>
              <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: tokens.accent }}>
                CURATED HIGHLIGHTS
              </Text>
              <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Featured Products</Text>
            </View>
            <Pressable onPress={() => onGoShop()}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>View all</Text>
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carouselRow}>
              {featured.map((item) => {
                const wished = isInWishlist(item.id)
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => onOpenProduct(item)}
                    style={[
                      styles.carouselCard,
                      { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 },
                    ]}
                  >
                    <View
                      style={[
                        styles.carouselImgBox,
                        { backgroundColor: tokens.secondary, borderRadius: Math.max(8, tokens.radius - 2) },
                      ]}
                    >
                      <ProductImage
                        image={item.image}
                        images={item.images}
                        colorImages={item.colorImages}
                        label={`${item.category} ${item.name}`}
                        resizeMode="cover"
                      />
                      <Pressable
                        onPress={() =>
                          toggleWishlist({ id: item.id, slug: item.slug, name: item.name, price: item.price, image: item.image })
                        }
                        style={[styles.heartFloat, { backgroundColor: tokens.card, borderColor: tokens.border }]}
                      >
                        <Heart
                          size={15}
                          color={wished ? tokens.destructive : tokens.foreground}
                          fill={wished ? tokens.destructive : "none"}
                        />
                      </Pressable>
                    </View>

                    <View style={{ gap: 3, paddingTop: 2 }}>
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground, textTransform: "uppercase", fontWeight: "600" }} numberOfLines={1}>
                        {[item.category, item.clothType].filter(Boolean).join(" • ")}
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.accent }}>
                        Rs. {item.price.toLocaleString("en-IN")}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => {
                        addToCart({ id: item.id, slug: item.slug, name: item.name, price: item.price, image: item.image })
                        onGoBag()
                      }}
                      style={[styles.cardActionBtn, { backgroundColor: tokens.primary, borderRadius: Math.max(8, tokens.radius - 2) }]}
                    >
                      <ShoppingBag size={13} color={tokens.primaryForeground} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>Add to Bag</Text>
                    </Pressable>
                  </Pressable>
                )
              })}
            </ScrollView>
          )}
        </View>

        {/* Larger Best Sellers 2-Column Grid */}
        {bestSellers.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Best Sellers</Text>
            <View style={styles.grid}>
              {bestSellers.map((item) => {
                const wished = isInWishlist(item.id)
                return (
                  <Pressable
                    key={`best-${item.id}`}
                    onPress={() => onOpenProduct(item)}
                    style={[
                      styles.gridCard,
                      {
                        width: gridCardWidth,
                        backgroundColor: tokens.card,
                        borderColor: tokens.border,
                        borderRadius: tokens.radius + 2,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.gridImgBox,
                        { backgroundColor: tokens.secondary, borderRadius: Math.max(8, tokens.radius - 2) },
                      ]}
                    >
                      <ProductImage
                        image={item.image}
                        images={item.images}
                        colorImages={item.colorImages}
                        label={`${item.category} ${item.name}`}
                        resizeMode="cover"
                      />
                      <Pressable
                        onPress={() =>
                          toggleWishlist({ id: item.id, slug: item.slug, name: item.name, price: item.price, image: item.image })
                        }
                        style={[styles.heartFloat, { backgroundColor: tokens.card, borderColor: tokens.border }]}
                      >
                        <Heart
                          size={14}
                          color={wished ? tokens.destructive : tokens.foreground}
                          fill={wished ? tokens.destructive : "none"}
                        />
                      </Pressable>
                    </View>
                    <View style={{ gap: 2 }}>
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground, textTransform: "uppercase" }} numberOfLines={1}>
                        {item.category}
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                        Rs. {item.price.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        <Text style={{ textAlign: "center", fontSize: 11, color: tokens.mutedForeground, marginTop: 4 }}>
          TailorHub Android v{currentVersionName}
        </Text>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  brandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
    paddingRight: 8,
  },
  brandName: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeDot: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  homeSearchWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  homeSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 40,
  },
  homeSearchInput: {
    flex: 1,
    fontSize: 13,
  },
  homeSuggestCard: {
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  homeSuggestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 7,
  },
  scrollBody: {
    padding: 14,
    gap: 18,
    paddingBottom: 118,
  },
  updateBanner: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  heroSlide: {
    borderWidth: 1,
    overflow: "hidden",
  },
  heroImageWrap: {
    width: "100%",
    height: 178,
    overflow: "hidden",
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  heroImageBadge: {
    position: "absolute",
    bottom: 10,
    right: 10,
    backgroundColor: "rgba(0,0,0,0.58)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroBody: {
    padding: 14,
    gap: 9,
  },
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 25,
  },
  primaryBtn: {
    height: 42,
    marginTop: 2,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 999,
  },
  chipRow: {
    gap: 8,
  },
  catChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  section: {
    gap: 10,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: "700",
  },
  carouselRow: {
    gap: 14,
    paddingRight: 8,
  },
  serviceGridCard: {
    borderWidth: 1,
    padding: 10,
    gap: 5,
  },
  serviceThumbBox: {
    width: "100%",
    height: 132,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  serviceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  carouselCard: {
    width: 210,
    borderWidth: 1,
    padding: 11,
    gap: 9,
  },
  carouselImgBox: {
    height: 215,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  heartFloat: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cardActionBtn: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  spotlightCard: {
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  spotlightIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  gridCard: {
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  gridImgBox: {
    height: 185,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
})
