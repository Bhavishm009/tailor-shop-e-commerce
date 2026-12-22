import React, { useEffect, useMemo, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native"
import { Heart, Search, ShoppingBag, SlidersHorizontal, Sparkles, X } from "lucide-react-native"
import type { ProductItem } from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useCartWishlist } from "../context/CartWishlistContext"
import { useStoreData } from "../context/StoreDataContext"
import { CustomerHeader } from "../components/CustomerHeader"
import { ProductImage } from "../components/ProductImage"
import { UnderlineInput } from "../components/UnderlineInput"
import { SwipeableBottomSheet } from "../components/SwipeableBottomSheet"
import { AnimatedPressable } from "../components/Motion"
import { buildMobileSearchSuggestions, smartFilterAndRankProducts } from "../utils/smartSearch"

type SortOption = "newest" | "price_asc" | "price_desc"

function toggleInList(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
}

export function CustomerShopScreen({
  initialCategory = "All",
  initialQuery = "",
  onOpenProduct,
  onGoNotifications,
  isActive = true,
  onRegisterBackHandler,
}: {
  initialCategory?: string
  initialQuery?: string
  onOpenProduct: (product: ProductItem) => void
  onGoNotifications: () => void
  isActive?: boolean
  onRegisterBackHandler?: (fn: (() => boolean) | null) => void
}) {
  const { width: screenWidth } = useWindowDimensions()
  const { tokens } = useMobileTheme()
  const { addToCart, toggleWishlist, isInWishlist } = useCartWishlist()
  const { products, services, loading, refreshing, refreshStoreData } = useStoreData()

  const [query, setQuery] = useState(initialQuery)
  const [searchFocused, setSearchFocused] = useState(false)
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    initialCategory && initialCategory !== "All" ? [initialCategory] : [],
  )
  const [selectedClothTypes, setSelectedClothTypes] = useState<string[]>([])
  const [selectedColors, setSelectedColors] = useState<string[]>([])
  const [selectedSizes, setSelectedSizes] = useState<string[]>([])
  const [minPrice, setMinPrice] = useState("")
  const [maxPrice, setMaxPrice] = useState("")
  const [sortBy, setSortBy] = useState<SortOption>("newest")
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)

  useEffect(() => {
    if (!isActive || !onRegisterBackHandler) return
    onRegisterBackHandler(() => {
      if (filterSheetOpen) {
        setFilterSheetOpen(false)
        return true
      }
      return false
    })
  }, [filterSheetOpen, isActive, onRegisterBackHandler])

  useEffect(() => {
    if (initialCategory && initialCategory !== "All") {
      setSelectedCategories([initialCategory])
    } else if (initialCategory === "All") {
      setSelectedCategories([])
    }
  }, [initialCategory])

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery)
    }
  }, [initialQuery])

  const facets = useMemo(() => {
    const cats = new Set<string>()
    const cloths = new Set<string>()
    const colors = new Set<string>()
    const sizes = new Set<string>()

    products.forEach((p) => {
      if (p.category) cats.add(p.category)
      if (p.clothType) cloths.add(p.clothType)
      if (Array.isArray(p.colors)) {
        p.colors.forEach((c) => c && colors.add(c))
      } else if (p.color) {
        p.color.split(",").forEach((c) => c.trim() && colors.add(c.trim()))
      }
      if (p.size) {
        p.size.split(",").forEach((s) => s.trim() && sizes.add(s.trim()))
      }
    })

    return {
      categories: Array.from(cats).sort(),
      clothTypes: Array.from(cloths).sort(),
      colors: Array.from(colors).sort(),
      sizes: Array.from(sizes),
    }
  }, [products])

  const suggestionData = useMemo(
    () => buildMobileSearchSuggestions(products, services, query),
    [products, services, query],
  )

  const filtered = useMemo(() => {
    const min = Number(minPrice)
    const max = Number(maxPrice)

    const facetFiltered = products.filter((p) => {
      if (selectedCategories.length > 0 && !selectedCategories.includes(p.category)) return false
      if (selectedClothTypes.length > 0 && !selectedClothTypes.includes(p.clothType || "")) return false

      if (selectedColors.length > 0) {
        const pColors = Array.isArray(p.colors)
          ? p.colors
          : (p.color || "").split(",").map((c) => c.trim()).filter(Boolean)
        if (!selectedColors.some((c) => pColors.includes(c))) return false
      }

      if (selectedSizes.length > 0) {
        const pSizes = (p.size || "").split(",").map((s) => s.trim()).filter(Boolean)
        if (!selectedSizes.some((s) => pSizes.includes(s))) return false
      }

      if (minPrice.trim() && Number.isFinite(min) && p.price < min) return false
      if (maxPrice.trim() && Number.isFinite(max) && p.price > max) return false
      return true
    })

    const result = query.trim() ? smartFilterAndRankProducts(facetFiltered, query) : facetFiltered

    if (sortBy === "price_asc") {
      return [...result].sort((a, b) => a.price - b.price)
    }
    if (sortBy === "price_desc") {
      return [...result].sort((a, b) => b.price - a.price)
    }
    return result
  }, [maxPrice, minPrice, products, query, selectedCategories, selectedClothTypes, selectedColors, selectedSizes, sortBy])

  const activeFilterCount =
    selectedCategories.length +
    selectedClothTypes.length +
    selectedColors.length +
    selectedSizes.length +
    (minPrice.trim() ? 1 : 0) +
    (maxPrice.trim() ? 1 : 0)

  const clearAllFilters = () => {
    setSelectedCategories([])
    setSelectedClothTypes([])
    setSelectedColors([])
    setSelectedSizes([])
    setMinPrice("")
    setMaxPrice("")
    setSortBy("newest")
  }

  const cardWidth = Math.floor((screenWidth - 28 - 12) / 2)

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <CustomerHeader title="Clothing Store" subtitle={`${filtered.length} ready-made pieces`} onGoNotifications={onGoNotifications} />
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <View style={[styles.searchLine, { borderBottomColor: tokens.input }]}>
          <Search size={16} color={tokens.mutedForeground} />
          <TextInput
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChangeText={(txt) => {
              setQuery(txt)
              setSearchFocused(true)
            }}
            onSubmitEditing={() => setSearchFocused(false)}
            placeholder="Try: blue shirt, shirt under 500 rupees..."
            placeholderTextColor={tokens.mutedForeground}
            returnKeyType="search"
            style={[styles.searchInput, { color: tokens.foreground, backgroundColor: "transparent" }]}
          />
          {query || searchFocused ? (
            <Pressable
              onPress={() => {
                if (query) setQuery("")
                else setSearchFocused(false)
              }}
            >
              <X size={16} color={tokens.mutedForeground} />
            </Pressable>
          ) : null}
        </View>

        {searchFocused ? (
          <View style={[styles.suggestionPanel, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            {(suggestionData.parsed.colors.length > 0 || suggestionData.parsed.maxPrice !== undefined || suggestionData.parsed.minPrice !== undefined) ? (
              <View style={styles.smartBadgeRow}>
                <Sparkles size={12} color={tokens.accent} />
                {suggestionData.parsed.colors.map((c) => (
                  <View key={c} style={[styles.smartTag, { backgroundColor: tokens.secondary }]}>
                    <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.foreground }}>Color: {c}</Text>
                  </View>
                ))}
                {suggestionData.parsed.maxPrice !== undefined ? (
                  <View style={[styles.smartTag, { backgroundColor: tokens.secondary }]}>
                    <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.foreground }}>Under Rs. {suggestionData.parsed.maxPrice}</Text>
                  </View>
                ) : null}
                {suggestionData.parsed.minPrice !== undefined ? (
                  <View style={[styles.smartTag, { backgroundColor: tokens.secondary }]}>
                    <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.foreground }}>Min Rs. {suggestionData.parsed.minPrice}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground, letterSpacing: 0.6 }}>
              {query.trim() ? "POSSIBLE SEARCHES" : "POPULAR & POSSIBLE SEARCHES"}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {suggestionData.suggestions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => {
                    setQuery(s)
                    setSearchFocused(false)
                  }}
                  style={[styles.chip, { backgroundColor: tokens.secondary, borderColor: tokens.border }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.foreground }}>{s}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {query.trim()
              ? suggestionData.matchingProducts.slice(0, 3).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setSearchFocused(false)
                      onOpenProduct(item)
                    }}
                    style={[styles.suggestProductRow, { borderTopColor: tokens.border }]}
                  >
                    <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: tokens.foreground }} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                      Rs. {item.price.toLocaleString("en-IN")}
                    </Text>
                  </Pressable>
                ))
              : null}

            <Pressable onPress={() => setSearchFocused(false)} style={{ alignSelf: "flex-end", paddingTop: 2 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Done</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Filter & Quick Category Controls */}
        <View style={styles.filterToolbar}>
          <Pressable
            onPress={() => setFilterSheetOpen(true)}
            style={[
              styles.filterTriggerBtn,
              {
                backgroundColor: activeFilterCount > 0 ? tokens.sidebarAccent : tokens.card,
                borderColor: activeFilterCount > 0 ? tokens.accent : tokens.border,
              },
            ]}
          >
            <SlidersHorizontal
              size={14}
              color={activeFilterCount > 0 ? tokens.sidebarAccentForeground : tokens.foreground}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: activeFilterCount > 0 ? tokens.sidebarAccentForeground : tokens.foreground,
              }}
            >
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Text>
          </Pressable>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setSelectedCategories([])}
              style={[
                styles.chip,
                {
                  backgroundColor: selectedCategories.length === 0 ? tokens.primary : tokens.card,
                  borderColor: selectedCategories.length === 0 ? tokens.primary : tokens.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: selectedCategories.length === 0 ? tokens.primaryForeground : tokens.foreground,
                }}
              >
                All
              </Text>
            </Pressable>
            {facets.categories.map((cat) => {
              const active = selectedCategories.includes(cat)
              return (
                <Pressable
                  key={cat}
                  onPress={() => setSelectedCategories((prev) => toggleInList(prev, cat))}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? tokens.primary : tokens.card,
                      borderColor: active ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                    {cat}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollBody}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refreshStoreData()}
            tintColor={tokens.accent}
          />
        }
      >
        {loading ? (
          <ActivityIndicator color={tokens.accent} style={{ marginTop: 30 }} />
        ) : filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={{ textAlign: "center", color: tokens.mutedForeground, fontSize: 14 }}>
              No matching products found.
            </Text>
            {activeFilterCount > 0 ? (
              <Pressable
                onPress={clearAllFilters}
                style={[styles.resetPill, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Reset Filters</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.grid}>
            {filtered.map((item) => {
              const wished = isInWishlist(item.id)
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onOpenProduct(item)}
                  style={[
                    styles.card,
                    {
                      width: cardWidth,
                      backgroundColor: tokens.card,
                      borderColor: tokens.border,
                      borderRadius: tokens.radius + 2,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.imgBox,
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
                      style={[styles.heartBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
                    >
                      <Heart
                        size={14}
                        color={wished ? tokens.destructive : tokens.foreground}
                        fill={wished ? tokens.destructive : "none"}
                      />
                    </Pressable>
                  </View>

                  <View style={{ gap: 2 }}>
                    <Text style={{ fontSize: 10, color: tokens.mutedForeground, textTransform: "uppercase", fontWeight: "600" }} numberOfLines={1}>
                      {[item.category, item.clothType].filter(Boolean).join(" • ")}
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                      Rs. {item.price.toLocaleString("en-IN")}
                    </Text>
                  </View>

                  <Pressable
                    disabled={item.stock <= 0}
                    onPress={() => {
                      addToCart({ id: item.id, slug: item.slug, name: item.name, price: item.price, image: item.image })
                    }}
                    style={[
                      styles.addBagBtn,
                      {
                        backgroundColor: item.stock > 0 ? tokens.primary : tokens.secondary,
                        borderRadius: Math.max(8, tokens.radius - 2),
                      },
                    ]}
                  >
                    <ShoppingBag
                      size={13}
                      color={item.stock > 0 ? tokens.primaryForeground : tokens.mutedForeground}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: item.stock > 0 ? tokens.primaryForeground : tokens.mutedForeground,
                      }}
                    >
                      {item.stock > 0 ? "Add to Bag" : "Out of Stock"}
                    </Text>
                  </Pressable>
                </Pressable>
              )
            })}
          </View>
        )}
      </ScrollView>

      {/* Multi-Select Filter Swipeable Bottom Sheet (drag down or tap outside to close) */}
      <SwipeableBottomSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        header={
          <View style={styles.modalTop}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: tokens.foreground, flex: 1 }}>
              Filter &amp; Sort ({filtered.length})
            </Text>
            {activeFilterCount > 0 ? (
              <Pressable onPress={clearAllFilters} style={{ paddingHorizontal: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>Reset</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => setFilterSheetOpen(false)} style={{ padding: 4 }}>
              <X size={20} color={tokens.foreground} />
            </Pressable>
          </View>
        }
      >
        <View style={{ flexShrink: 1 }}>

            <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 12 }}>
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>SORT BY</Text>
                <View style={styles.wrapRow}>
                  {[
                    { key: "newest" as const, label: "Newest" },
                    { key: "price_asc" as const, label: "Price: Low to High" },
                    { key: "price_desc" as const, label: "Price: High to Low" },
                  ].map((opt) => (
                    <Pressable
                      key={opt.key}
                      onPress={() => setSortBy(opt.key)}
                      style={[
                        styles.optPill,
                        {
                          backgroundColor: sortBy === opt.key ? tokens.primary : tokens.secondary,
                          borderColor: sortBy === opt.key ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "600",
                          color: sortBy === opt.key ? tokens.primaryForeground : tokens.foreground,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {facets.categories.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>CATEGORIES</Text>
                  <View style={styles.wrapRow}>
                    {facets.categories.map((cat) => {
                      const active = selectedCategories.includes(cat)
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setSelectedCategories((prev) => toggleInList(prev, cat))}
                          style={[
                            styles.optPill,
                            {
                              backgroundColor: active ? tokens.primary : tokens.secondary,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {cat}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              ) : null}

              {facets.clothTypes.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>CLOTH TYPE</Text>
                  <View style={styles.wrapRow}>
                    {facets.clothTypes.map((cloth) => {
                      const active = selectedClothTypes.includes(cloth)
                      return (
                        <Pressable
                          key={cloth}
                          onPress={() => setSelectedClothTypes((prev) => toggleInList(prev, cloth))}
                          style={[
                            styles.optPill,
                            {
                              backgroundColor: active ? tokens.primary : tokens.secondary,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {cloth}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              ) : null}

              {facets.colors.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>COLOR</Text>
                  <View style={styles.wrapRow}>
                    {facets.colors.map((color) => {
                      const active = selectedColors.includes(color)
                      return (
                        <Pressable
                          key={color}
                          onPress={() => setSelectedColors((prev) => toggleInList(prev, color))}
                          style={[
                            styles.optPill,
                            {
                              backgroundColor: active ? tokens.primary : tokens.secondary,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {color}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              ) : null}

              {facets.sizes.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>SIZE</Text>
                  <View style={styles.wrapRow}>
                    {facets.sizes.map((size) => {
                      const active = selectedSizes.includes(size)
                      return (
                        <Pressable
                          key={size}
                          onPress={() => setSelectedSizes((prev) => toggleInList(prev, size))}
                          style={[
                            styles.optPill,
                            {
                              backgroundColor: active ? tokens.primary : tokens.secondary,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: "600", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {size}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <UnderlineInput
                    label="Min Price (Rs.)"
                    value={minPrice}
                    onChangeText={setMinPrice}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <UnderlineInput
                    label="Max Price (Rs.)"
                    value={maxPrice}
                    onChangeText={setMaxPrice}
                    keyboardType="numeric"
                    placeholder="10000"
                  />
                </View>
              </View>
            </ScrollView>

            <AnimatedPressable
              onPress={() => setFilterSheetOpen(false)}
              style={[styles.modalAddBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                Show {filtered.length} Products
              </Text>
            </AnimatedPressable>
        </View>
      </SwipeableBottomSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  searchLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  suggestionPanel: {
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  smartBadgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  smartTag: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  suggestProductRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 7,
  },
  filterToolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterTriggerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipRow: {
    gap: 7,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 118,
  },
  emptyBox: {
    alignItems: "center",
    gap: 12,
    marginTop: 40,
  },
  resetPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  card: {
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  imgBox: {
    height: 192,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  heartBtn: {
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
  addBagBtn: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  modalSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    padding: 18,
    maxHeight: "84%",
    gap: 14,
  },
  modalTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalImgBox: {
    height: 230,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  wrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  optPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  wishBtn: {
    width: 48,
    height: 46,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modalAddBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
})
