import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Headphones,
  Ruler,
  Scissors,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from "lucide-react-native"
import type { StorefrontSection } from "../components/BrandHeader"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"

type ProductItem = {
  id: string
  name: string
  price: number
  category: string
  clothType?: string | null
  stock: number
  image?: string | null
}

type StitchingServiceItem = {
  id: string
  name: string
  category: string
  customerPrice: number
  description?: string | null
}

type BlogItem = {
  id: string
  title: string
  excerpt?: string | null
  category?: string | null
  createdAt?: string
}

const ATELIER_METRICS = [
  { value: "7 Days", label: "Bespoke Turnaround" },
  { value: "100%", label: "Fit Guarantee" },
  { value: "50+ Fabrics", label: "Curated Mills" },
  { value: "Live Chat", label: "Tailor & Care Desk" },
]

const PROCESS_STEPS = [
  {
    step: "01",
    title: "Select Garment & Fabric",
    desc: "Choose from our luxury fabric catalog or send your own cloth with instant transparent pricing.",
  },
  {
    step: "02",
    title: "Precision Measurements",
    desc: "Use guided measurement templates or saved profiles verified by our master pattern makers.",
  },
  {
    step: "03",
    title: "Master Tailor Craft",
    desc: "Assigned to specialist tailors with live progress tracking, direct chat, and quality inspection.",
  },
  {
    step: "04",
    title: "QC & Doorstep Delivery",
    desc: "Multi-point finishing check, doorstep delivery, and dedicated Customer Care fit support.",
  },
]

const CUSTOM_POINTS = [
  "Master tailors with 10+ years of craft",
  "Guided measurement profiles & studio check",
  "Direct tailor chat & milestone updates",
]

const READY_POINTS = [
  "Handpicked fabrics & timeless cuts",
  "Transparent stock & instant order tracking",
  "Seamless doorstep delivery & fit support",
]

export function StorefrontScreen({
  section,
  searchQuery,
  onNavigateSection,
  onSearchChange,
  onGoLogin,
  onGoWorkspace,
}: {
  section: StorefrontSection
  searchQuery: string
  onNavigateSection: (next: StorefrontSection) => void
  onSearchChange: (q: string) => void
  onGoLogin: () => void
  onGoWorkspace: () => void
}) {
  const { tokens, apiBaseUrl, refreshAppearance } = useMobileTheme()
  const { user } = useAuth()
  const [products, setProducts] = useState<ProductItem[]>([])
  const [services, setServices] = useState<StitchingServiceItem[]>([])
  const [blogs, setBlogs] = useState<BlogItem[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string>("All")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [apiError, setApiError] = useState("")

  const loadCatalog = useCallback(async () => {
    setApiError("")
    try {
      const [prodRes, svcRes, blogRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/products`),
        fetch(`${apiBaseUrl}/api/stitching-services`),
        fetch(`${apiBaseUrl}/api/blogs`).catch(() => null),
      ])

      if (prodRes.ok) {
        const prodData = (await prodRes.json()) as ProductItem[] | { items?: ProductItem[] }
        setProducts(Array.isArray(prodData) ? prodData : prodData.items || [])
      }
      if (svcRes.ok) {
        const svcData = (await svcRes.json()) as StitchingServiceItem[] | { services?: StitchingServiceItem[] }
        setServices(Array.isArray(svcData) ? svcData : svcData.services || [])
      }
      if (blogRes && blogRes.ok) {
        const blogData = (await blogRes.json()) as BlogItem[] | { posts?: BlogItem[]; blogs?: BlogItem[] }
        setBlogs(Array.isArray(blogData) ? blogData : blogData.posts || blogData.blogs || [])
      }
    } catch {
      setApiError(`Cannot reach API at ${apiBaseUrl}. Open Menu -> Sign In -> Server URL to verify connection.`)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [apiBaseUrl])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  const onRefresh = async () => {
    setRefreshing(true)
    await Promise.all([refreshAppearance(), loadCatalog()])
  }

  const categories = useMemo(() => {
    const set = new Set<string>(["All"])
    products.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return Array.from(set)
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return products.filter((p) => {
      if (selectedCategory !== "All" && p.category !== selectedCategory) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.clothType || "").toLowerCase().includes(q)
      )
    })
  }, [products, searchQuery, selectedCategory])

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return services
    return services.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q),
    )
  }, [services, searchQuery])

  const renderProductGrid = (items: ProductItem[]) => {
    if (loading) return <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
    if (items.length === 0) {
      return <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>No matching products found.</Text>
    }
    return (
      <View style={styles.productGrid}>
        {items.map((item) => (
          <View
            key={item.id}
            style={[
              styles.productCard,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.border,
                borderRadius: tokens.radius,
              },
            ]}
          >
            <View
              style={[
                styles.productImageBox,
                { backgroundColor: tokens.secondary, borderRadius: Math.max(4, tokens.radius - 4) },
              ]}
            >
              {item.image ? (
                <Image source={{ uri: item.image }} style={styles.productImg} resizeMode="contain" />
              ) : (
                <ShoppingBag size={24} color={tokens.mutedForeground} />
              )}
            </View>
            <Text style={[styles.productCat, { color: tokens.mutedForeground }]} numberOfLines={1}>
              {[item.category, item.clothType].filter(Boolean).join(" • ")}
            </Text>
            <Text style={[styles.productName, { color: tokens.foreground }]} numberOfLines={1}>
              {item.name}
            </Text>
            <View style={styles.productBottom}>
              <Text style={[styles.productPrice, { color: tokens.accent }]}>
                Rs. {item.price.toLocaleString("en-IN")}
              </Text>
              <Text style={{ fontSize: 10, color: item.stock > 0 ? tokens.mutedForeground : tokens.destructive }}>
                {item.stock > 0 ? "In stock" : "Out"}
              </Text>
            </View>
          </View>
        ))}
      </View>
    )
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.background }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={tokens.accent} />}
    >
      {apiError ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: tokens.card, borderColor: tokens.destructive, borderRadius: tokens.radius },
          ]}
        >
          <Text style={{ color: tokens.destructive, fontSize: 13 }}>{apiError}</Text>
        </View>
      ) : null}

      {/* PRODUCTS OR SEARCH VIEW */}
      {section === "products" || section === "search" ? (
        <View style={styles.section}>
          <Text style={[styles.pageTitle, { color: tokens.foreground }]}>
            {section === "search"
              ? searchQuery
                ? `Search Results for "${searchQuery}"`
                : "Search Products & Stitching"
              : "Clothing Store"}
          </Text>
          <Text style={[styles.pageSubtitle, { color: tokens.mutedForeground }]}>
            Find outfits by cloth type, category, and style.
          </Text>

          {/* Underline Search Input matching web style */}
          <View style={[styles.inlineSearch, { borderBottomColor: tokens.input }]}>
            <Search size={16} color={tokens.mutedForeground} />
            <TextInput
              value={searchQuery}
              onChangeText={onSearchChange}
              placeholder="Search shirts, blazers, custom stitching..."
              placeholderTextColor={tokens.mutedForeground}
              style={[styles.inlineSearchInput, { color: tokens.foreground }]}
            />
          </View>

          {section === "products" ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {categories.map((cat) => {
                const active = selectedCategory === cat
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "600",
                        color: active ? tokens.primaryForeground : tokens.foreground,
                      }}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                )
              })}
            </ScrollView>
          ) : null}

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Products</Text>
            <Text style={[styles.sectionCount, { color: tokens.mutedForeground }]}>{filteredProducts.length} items</Text>
          </View>
          {renderProductGrid(filteredProducts)}

          {section === "search" && filteredServices.length > 0 ? (
            <View style={{ marginTop: 14, gap: 10 }}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Stitching Services</Text>
                <Text style={[styles.sectionCount, { color: tokens.mutedForeground }]}>{filteredServices.length} items</Text>
              </View>
              {filteredServices.map((svc) => (
                <View
                  key={svc.id}
                  style={[
                    styles.serviceCard,
                    { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{svc.name}</Text>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{svc.category}</Text>
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                    Rs. {svc.customerPrice.toLocaleString("en-IN")}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* CUSTOM STITCHING VIEW */}
      {section === "custom-stitching" ? (
        <View style={styles.section}>
          <Text style={[styles.pageTitle, { color: tokens.foreground }]}>Custom Stitching</Text>
          <Text style={[styles.pageSubtitle, { color: tokens.mutedForeground }]}>
            Commission bespoke garments crafted to your exact measurements.
          </Text>

          {loading ? (
            <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
          ) : services.length === 0 ? (
            <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>No stitching services configured yet.</Text>
          ) : (
            <View style={styles.serviceList}>
              {services.map((svc) => (
                <View
                  key={svc.id}
                  style={[
                    styles.serviceCard,
                    { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>{svc.name}</Text>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{svc.category}</Text>
                    {svc.description ? (
                      <Text style={{ fontSize: 12, color: tokens.mutedForeground, marginTop: 2 }} numberOfLines={2}>
                        {svc.description}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                    Rs. {svc.customerPrice.toLocaleString("en-IN")}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <Pressable
            onPress={user ? onGoWorkspace : onGoLogin}
            style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 8 }]}
          >
            <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>
              {user ? "Open My Portal to Book" : "Sign In to Book Stitching"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* FEATURES VIEW */}
      {section === "features" ? (
        <View style={styles.section}>
          <Text style={[styles.pageTitle, { color: tokens.foreground }]}>Atelier Features</Text>
          <Text style={[styles.pageSubtitle, { color: tokens.mutedForeground }]}>
            Everything connecting customers, master tailors, support, and store operations.
          </Text>

          <View style={{ gap: 12 }}>
            {[
              {
                icon: Ruler,
                title: "Precision Measurement Profiles",
                desc: "Save chest, shoulder, sleeve, and waist templates reused across custom orders.",
              },
              {
                icon: ShieldCheck,
                title: "Expert Master Tailoring",
                desc: "Live milestone progress, QR garment tracking, and quality checkpoints.",
              },
              {
                icon: Headphones,
                title: "Dedicated Customer Care",
                desc: "Direct order chats, proactive alteration support, and rapid issue resolution.",
              },
              {
                icon: Truck,
                title: "Doorstep Delivery & Alerts",
                desc: "Real-time ready-made and custom stitching status updates across web and mobile.",
              },
            ].map((feat) => {
              const Icon = feat.icon
              return (
                <View
                  key={feat.title}
                  style={[
                    styles.cardBox,
                    { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 },
                  ]}
                >
                  <View style={[styles.iconTile, { backgroundColor: tokens.secondary }]}>
                    <Icon size={18} color={tokens.accent} />
                  </View>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground, marginTop: 8 }}>
                    {feat.title}
                  </Text>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: tokens.mutedForeground }}>{feat.desc}</Text>
                </View>
              )
            })}
          </View>
        </View>
      ) : null}

      {/* BLOG VIEW */}
      {section === "blog" ? (
        <View style={styles.section}>
          <Text style={[styles.pageTitle, { color: tokens.foreground }]}>Editorial & Journal</Text>
          <Text style={[styles.pageSubtitle, { color: tokens.mutedForeground }]}>
            Fabric guides, seasonal tailoring stories, and care tips.
          </Text>

          {loading ? (
            <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
          ) : blogs.length === 0 ? (
            <View
              style={[
                styles.cardBox,
                { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
              ]}
            >
              <BookOpen size={20} color={tokens.accent} />
              <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>No journal posts published yet.</Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {blogs.map((post) => (
                <View
                  key={post.id}
                  style={[
                    styles.cardBox,
                    { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 },
                  ]}
                >
                  {post.category ? (
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent, textTransform: "uppercase" }}>
                      {post.category}
                    </Text>
                  ) : null}
                  <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>{post.title}</Text>
                  {post.excerpt ? (
                    <Text style={{ fontSize: 13, lineHeight: 19, color: tokens.mutedForeground }} numberOfLines={3}>
                      {post.excerpt}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {/* HOME STOREFRONT VIEW MATCHING apps/web/app/page.tsx MOBILE VIEW */}
      {section === "home" ? (
        <>
          {/* Centered Split Editorial Hero matching mobile web */}
          <View style={styles.heroCenter}>
            <View
              style={[
                styles.badgePill,
                { backgroundColor: tokens.card, borderColor: tokens.border },
              ]}
            >
              <Sparkles size={13} color={tokens.accent} />
              <Text style={[styles.badgeText, { color: tokens.accent }]}>
                BESPOKE ATELIER & READY-MADE COMMERCE
              </Text>
            </View>

            <Text style={[styles.heroTitle, { color: tokens.foreground }]}>
              Crafting Bespoke Elegance
            </Text>
            <Text style={[styles.heroDesc, { color: tokens.mutedForeground }]}>
              Experience luxury bespoke tailoring and curated ready-made collections delivered to your doorstep.
            </Text>

            <View style={styles.heroCtaStack}>
              <Pressable
                onPress={() => onNavigateSection("custom-stitching")}
                style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>Start Custom Order</Text>
                <ArrowRight size={16} color={tokens.primaryForeground} />
              </Pressable>

              <Pressable
                onPress={() => onNavigateSection("products")}
                style={[
                  styles.outlineBtn,
                  { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                ]}
              >
                <ShoppingBag size={16} color={tokens.foreground} />
                <Text style={[styles.outlineBtnText, { color: tokens.foreground }]}>Browse Products</Text>
              </Pressable>
            </View>
          </View>

          {/* Atelier Standards Card matching web mobile view */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.border,
                borderRadius: tokens.radius + 4,
              },
            ]}
          >
            <View style={[styles.standardsHead, { borderBottomColor: tokens.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.4, color: tokens.accent }}>
                  ATELIER STANDARDS
                </Text>
                <Text style={{ fontSize: 19, fontWeight: "700", color: tokens.foreground, marginTop: 3 }}>
                  Made to Measure & Ready to Wear
                </Text>
              </View>
            </View>

            <View style={styles.metricsGrid}>
              {ATELIER_METRICS.map((m) => (
                <View
                  key={m.label}
                  style={[
                    styles.metricTile,
                    {
                      backgroundColor: tokens.secondary,
                      borderColor: tokens.border,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 20, fontWeight: "700", color: tokens.foreground }}>{m.value}</Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground, marginTop: 2 }}>{m.label}</Text>
                </View>
              ))}
            </View>

            <Pressable
              onPress={() => onNavigateSection("features")}
              style={[
                styles.standardsFooter,
                { backgroundColor: tokens.secondary, borderColor: tokens.border, borderRadius: tokens.radius },
              ]}
            >
              <Text style={{ fontSize: 12, color: tokens.mutedForeground, flex: 1 }}>
                QR garment tracking & saved measurement profiles
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Explore features</Text>
            </Pressable>
          </View>

          {/* Two Worlds, One Atelier */}
          <View style={styles.section}>
            <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.4, color: tokens.accent }}>
              TWO WORLDS, ONE ATELIER
            </Text>
            <Text style={[styles.sectionTitleLarge, { color: tokens.foreground }]}>Our Core Services</Text>

            <View
              style={[
                styles.cardBox,
                { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 2 },
              ]}
            >
              <View style={styles.dualHead}>
                <View style={[styles.iconBadge, { backgroundColor: tokens.primary }]}>
                  <Scissors size={18} color={tokens.primaryForeground} />
                </View>
                <View style={[styles.pillTag, { backgroundColor: tokens.secondary, borderColor: tokens.border }]}>
                  <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.foreground }}>Bespoke Fit</Text>
                </View>
              </View>
              <Text style={{ fontSize: 20, fontWeight: "700", color: tokens.foreground }}>Custom Tailoring</Text>
              <View style={{ gap: 8 }}>
                {CUSTOM_POINTS.map((pt) => (
                  <View key={pt} style={styles.bulletRow}>
                    <CheckCircle2 size={15} color={tokens.accent} />
                    <Text style={{ fontSize: 13, color: tokens.foreground, flex: 1 }}>{pt}</Text>
                  </View>
                ))}
              </View>
              <Pressable
                onPress={() => onNavigateSection("custom-stitching")}
                style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 6 }]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>Start Custom Order</Text>
                <ArrowRight size={15} color={tokens.primaryForeground} />
              </Pressable>
            </View>

            <View
              style={[
                styles.cardBox,
                { backgroundColor: tokens.secondary, borderColor: tokens.border, borderRadius: tokens.radius + 2 },
              ]}
            >
              <View style={styles.dualHead}>
                <View style={[styles.iconBadge, { backgroundColor: tokens.accent }]}>
                  <ShoppingBag size={18} color={tokens.primaryForeground} />
                </View>
                <View style={[styles.pillTag, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
                  <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.foreground }}>Curated Catalog</Text>
                </View>
              </View>
              <Text style={{ fontSize: 20, fontWeight: "700", color: tokens.foreground }}>Ready-Made Collection</Text>
              <View style={{ gap: 8 }}>
                {READY_POINTS.map((pt) => (
                  <View key={pt} style={styles.bulletRow}>
                    <CheckCircle2 size={15} color={tokens.accent} />
                    <Text style={{ fontSize: 13, color: tokens.foreground, flex: 1 }}>{pt}</Text>
                  </View>
                ))}
              </View>
              <Pressable
                onPress={() => onNavigateSection("products")}
                style={[
                  styles.outlineBtn,
                  { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, marginTop: 6 },
                ]}
              >
                <Text style={[styles.outlineBtnText, { color: tokens.foreground }]}>Browse Products</Text>
                <ArrowRight size={15} color={tokens.foreground} />
              </Pressable>
            </View>
          </View>

          {/* Featured Products Preview */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Ready-Made Preview</Text>
              <Pressable onPress={() => onNavigateSection("products")}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>View all</Text>
              </Pressable>
            </View>
            {renderProductGrid(products.slice(0, 4))}
          </View>

          {/* 4-Step Craft Process */}
          <View style={styles.section}>
            <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1.4, color: tokens.accent }}>
              HOW IT WORKS
            </Text>
            <Text style={[styles.sectionTitleLarge, { color: tokens.foreground }]}>
              From Measurement to Masterpiece
            </Text>
            <View style={{ gap: 10 }}>
              {PROCESS_STEPS.map((st) => (
                <View
                  key={st.step}
                  style={[
                    styles.cardBox,
                    { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                  ]}
                >
                  <View style={[styles.standardsHead, { borderBottomColor: tokens.border }]}>
                    <Text style={{ fontSize: 22, fontWeight: "700", color: tokens.accent }}>{st.step}</Text>
                  </View>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>{st.title}</Text>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: tokens.mutedForeground }}>{st.desc}</Text>
                </View>
              ))}
            </View>
          </View>
        </>
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 20,
    paddingBottom: 28,
  },
  heroCenter: {
    alignItems: "center",
    paddingVertical: 10,
    gap: 14,
  },
  badgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 37,
    letterSpacing: -0.6,
    textAlign: "center",
  },
  heroDesc: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    paddingHorizontal: 6,
  },
  heroCtaStack: {
    width: "100%",
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  outlineBtn: {
    height: 46,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  outlineBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  cardBox: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  standardsHead: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metricTile: {
    width: "48%",
    borderWidth: 1,
    padding: 12,
  },
  standardsFooter: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  errorBanner: {
    borderWidth: 1,
    padding: 12,
  },
  section: {
    gap: 12,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  inlineSearch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
    height: 42,
  },
  inlineSearchInput: {
    flex: 1,
    fontSize: 14,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  sectionTitleLarge: {
    fontSize: 23,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  sectionCount: {
    fontSize: 12,
  },
  dualHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  pillTag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  productGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  productCard: {
    width: "48%",
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  productImageBox: {
    height: 118,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  productImg: {
    width: "100%",
    height: "100%",
  },
  productCat: {
    fontSize: 10,
    textTransform: "uppercase",
    fontWeight: "600",
  },
  productName: {
    fontSize: 14,
    fontWeight: "700",
  },
  productBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  productPrice: {
    fontSize: 13,
    fontWeight: "700",
  },
  serviceList: {
    gap: 8,
  },
  serviceCard: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
})
