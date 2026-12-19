import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Check, ChevronRight, Trash2, X } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"
import { ProductImage } from "../ProductImage"
import { SwipeableBottomSheet } from "../SwipeableBottomSheet"
import { UnderlineInput } from "../UnderlineInput"
import { DetailField, RoleEmptyOrLoading, type RolePanelContext, RoleSectionToolbar, StatusPill } from "./roleShared"

type CatalogSection = "products" | "product_masters" | "fabrics" | "stitching_services" | "blogs" | "reviews"

type GenericItem = Record<string, unknown> & { id: string }

const MASTER_TYPES = ["CATEGORY", "SUBCATEGORY", "CLOTH_TYPE", "MATERIAL", "SIZE", "COLOR"] as const
const CLOTH_TYPES = ["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"] as const
const MEAS_TYPES = ["SHIRT", "PANT", "KURTA", "BLOUSE", "SALWAR", "CUSTOM"] as const

export function RoleCatalogAndContentPanel({
  section,
  ctx,
}: {
  section: CatalogSection
  ctx: RolePanelContext
}) {
  const { tokens } = useMobileTheme()
  const [rows, setRows] = useState<GenericItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [subFilter, setSubFilter] = useState("ALL")

  const [selected, setSelected] = useState<GenericItem | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Shared flexible form fields
  const [fTitle, setFTitle] = useState("")
  const [fCategory, setFCategory] = useState("")
  const [fSubType, setFSubType] = useState("CATEGORY")
  const [fPrice, setFPrice] = useState("")
  const [fStock, setFStock] = useState("")
  const [fSecondaryPrice, setFSecondaryPrice] = useState("")
  const [fThirdPrice, setFThirdPrice] = useState("")
  const [fDesc, setFDesc] = useState("")
  const [fActive, setFActive] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const endpoint =
        section === "products"
          ? "/api/products"
          : section === "product_masters"
            ? "/api/admin/product-masters?includeInactive=1"
            : section === "fabrics"
              ? "/api/admin/fabrics"
              : section === "stitching_services"
                ? "/api/admin/stitching-services"
                : section === "blogs"
                  ? "/api/blogs"
                  : "/api/admin/reviews"

      const res = await ctx.authFetch(endpoint)
      if (!res.ok) {
        setRows([])
        return
      }
      const data = (await res.json()) as GenericItem[] | Record<string, unknown>
      if (Array.isArray(data)) {
        setRows(data)
      } else {
        const list =
          (data.items as GenericItem[] | undefined) ||
          (data.blogs as GenericItem[] | undefined) ||
          (data.posts as GenericItem[] | undefined) ||
          (data.reviews as GenericItem[] | undefined) ||
          (data.services as GenericItem[] | undefined) ||
          (data.fabrics as GenericItem[] | undefined) ||
          (data.masters as GenericItem[] | undefined) ||
          []
        setRows(Array.isArray(list) ? list : [])
      }
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [ctx, section])

  useEffect(() => {
    setSearch("")
    setSubFilter("ALL")
    setSelected(null)
    setFormOpen(false)
    void load()
  }, [load, section])

  const openCreateForm = () => {
    setEditingId(null)
    setFTitle("")
    setFCategory(section === "blogs" ? "Style" : section === "stitching_services" ? "Men" : "Shirts")
    setFSubType(section === "fabrics" ? "COTTON" : section === "stitching_services" ? "SHIRT" : "CATEGORY")
    setFPrice("")
    setFStock("")
    setFSecondaryPrice("")
    setFThirdPrice("")
    setFDesc("")
    setFActive(true)
    setFormOpen(true)
  }

  const openEditForm = (item: GenericItem) => {
    setSelected(null)
    setEditingId(item.id)
    setFTitle(String(item.name ?? item.title ?? ""))
    setFCategory(String(item.category ?? ""))
    setFSubType(String(item.type ?? item.clothType ?? item.measurementType ?? "CATEGORY"))
    setFPrice(String(item.price ?? item.customerPrice ?? item.sellRatePerMeter ?? ""))
    setFStock(String(item.stock ?? item.stockMeters ?? ""))
    setFSecondaryPrice(String(item.buyRatePerMeter ?? item.tailorRate ?? ""))
    setFThirdPrice(String(item.cutterRate ?? ""))
    setFDesc(String(item.description ?? item.excerpt ?? item.contentHtml ?? ""))
    setFActive(typeof item.isActive === "boolean" ? item.isActive : typeof item.isPublished === "boolean" ? item.isPublished : true)
    setFormOpen(true)
  }

  const handleSave = async () => {
    if (!fTitle.trim()) {
      Alert.alert("Required", "Name / Title is required.")
      return
    }
    setSaving(true)
    try {
      let url = ""
      let method: "POST" | "PATCH" = editingId ? "PATCH" : "POST"
      let body: Record<string, unknown> = {}

      if (section === "products") {
        url = editingId ? `/api/products/${editingId}` : "/api/products"
        body = {
          name: fTitle.trim(),
          category: fCategory.trim() || "Shirts",
          price: Number(fPrice) || 999,
          stock: Number(fStock) || 10,
          description: fDesc.trim() || null,
          isActive: fActive,
        }
      } else if (section === "product_masters") {
        url = editingId ? `/api/admin/product-masters/${editingId}` : "/api/admin/product-masters"
        body = {
          name: fTitle.trim(),
          type: fSubType,
          isActive: fActive,
        }
      } else if (section === "fabrics") {
        url = editingId ? `/api/admin/fabrics/${editingId}` : "/api/admin/fabrics"
        body = {
          name: fTitle.trim(),
          clothType: CLOTH_TYPES.includes(fSubType as (typeof CLOTH_TYPES)[number]) ? fSubType : "COTTON",
          buyRatePerMeter: Number(fSecondaryPrice) || 250,
          sellRatePerMeter: Number(fPrice) || 450,
          stockMeters: Number(fStock) || 25,
          description: fDesc.trim() || null,
          isActive: fActive,
        }
      } else if (section === "stitching_services") {
        url = editingId ? `/api/admin/stitching-services/${editingId}` : "/api/admin/stitching-services"
        body = {
          name: fTitle.trim(),
          category: fCategory.trim() || "Men",
          measurementType: MEAS_TYPES.includes(fSubType as (typeof MEAS_TYPES)[number]) ? fSubType : "SHIRT",
          customerPrice: Number(fPrice) || 799,
          tailorRate: Number(fSecondaryPrice) || 320,
          cutterRate: Number(fThirdPrice) || 90,
          isActive: fActive,
        }
      } else if (section === "blogs") {
        url = editingId ? `/api/blogs/${editingId}` : "/api/blogs"
        body = {
          title: fTitle.trim(),
          category: fCategory.trim() || "Style",
          excerpt: fDesc.trim().slice(0, 140),
          contentHtml: `<p>${fDesc.trim() || fTitle.trim()}</p>`,
          isPublished: fActive,
        }
      }

      const res = await ctx.authFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) {
        Alert.alert("Save Failed", json.error || "Unable to save item.")
        return
      }
      setFormOpen(false)
      await load()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item: GenericItem) => {
    const endpoint =
      section === "products"
        ? `/api/products/${item.id}`
        : section === "product_masters"
          ? `/api/admin/product-masters/${item.id}`
          : section === "fabrics"
            ? `/api/admin/fabrics/${item.id}`
            : section === "stitching_services"
              ? `/api/admin/stitching-services/${item.id}`
              : section === "blogs"
                ? `/api/blogs/${item.id}`
                : `/api/admin/reviews/${item.id}`

    Alert.alert("Confirm Delete", "Remove this item permanently?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            const res = await ctx.authFetch(endpoint, { method: "DELETE" })
            if (!res.ok) {
              Alert.alert("Delete Failed", "Could not delete record.")
              return
            }
            setSelected(null)
            await load()
          })()
        },
      },
    ])
  }

  const handleApproveReview = async (item: GenericItem, nextApproved: boolean) => {
    const res = await ctx.authFetch(`/api/admin/reviews/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: nextApproved }),
    })
    if (res.ok) {
      setSelected(null)
      await load()
    }
  }

  const filterChips = useMemo(() => {
    if (section === "product_masters") return ["ALL", ...MASTER_TYPES]
    if (section === "reviews") return ["ALL", "PENDING", "APPROVED"]
    return []
  }, [section])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((item) => {
      if (section === "product_masters" && subFilter !== "ALL" && item.type !== subFilter) return false
      if (section === "reviews" && subFilter !== "ALL") {
        if (subFilter === "APPROVED" && !item.isApproved) return false
        if (subFilter === "PENDING" && item.isApproved) return false
      }
      if (!q) return true
      return JSON.stringify(item).toLowerCase().includes(q)
    })
  }, [rows, search, section, subFilter])

  const titleMap: Record<CatalogSection, string> = {
    products: "Products",
    product_masters: "Product Masters",
    fabrics: "Fabrics",
    stitching_services: "Stitching Services",
    blogs: "Blogs",
    reviews: "Reviews",
  }

  const canCreate = section !== "reviews" && (ctx.role === "ADMIN" || ctx.can(section === "product_masters" ? "products" : section, "add"))

  return (
    <View style={{ gap: 12 }}>
      <RoleSectionToolbar
        title={titleMap[section]}
        count={filtered.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={`Search ${titleMap[section].toLowerCase()}...`}
        canAdd={canCreate}
        addLabel="New"
        onAdd={openCreateForm}
        filters={filterChips}
        activeFilter={subFilter}
        onSelectFilter={setSubFilter}
      />

      {loading || filtered.length === 0 ? (
        <RoleEmptyOrLoading loading={loading} emptyText={`No ${titleMap[section].toLowerCase()} found.`} />
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((item) => {
            const title = String(item.name ?? item.title ?? item.comment ?? `Item #${item.id.slice(-5)}`)
            const statusText =
              section === "reviews"
                ? item.isApproved
                  ? "APPROVED"
                  : "PENDING"
                : section === "blogs"
                  ? item.isPublished
                    ? "PUBLISHED"
                    : "DRAFT"
                  : typeof item.isActive === "boolean"
                    ? item.isActive
                      ? "ACTIVE"
                      : "INACTIVE"
                    : String(item.type ?? "")
            const sub =
              section === "products"
                ? `${item.category || "Apparel"} • Stock ${item.stock ?? 0}`
                : section === "fabrics"
                  ? `${item.clothType || ""} • ${item.stockMeters ?? 0}m in stock`
                  : section === "stitching_services"
                    ? `${item.category || ""} • Tailor Rs. ${item.tailorRate ?? 0}`
                    : section === "reviews"
                      ? `Rating: ${item.rating ?? 5}/5`
                      : String(item.category ?? item.type ?? item.excerpt ?? "")
            const priceVal = item.price ?? item.customerPrice ?? item.sellRatePerMeter

            return (
              <AnimatedPressable
                key={item.id}
                scaleTo={0.98}
                onPress={() => setSelected(item)}
                style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                {section === "products" ? (
                  <View style={[styles.thumbBox, { backgroundColor: tokens.secondary }]}>
                    <ProductImage image={item.image as string | null} images={item.images} iconSize={16} />
                  </View>
                ) : null}

                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
                    {sub}
                  </Text>
                  {statusText ? <StatusPill status={statusText} /> : null}
                </View>

                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  {typeof priceVal === "number" ? (
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                      Rs. {priceVal.toLocaleString("en-IN")}
                    </Text>
                  ) : null}
                  <ChevronRight size={15} color={tokens.mutedForeground} />
                </View>
              </AnimatedPressable>
            )
          })}
        </View>
      )}

      {/* Detail Inspection Sheet */}
      <SwipeableBottomSheet
        visible={Boolean(selected)}
        onClose={() => setSelected(null)}
        header={
          selected ? (
            <View style={styles.sheetTop}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground, flex: 1 }} numberOfLines={2}>
                {String(selected.name ?? selected.title ?? "Details")}
              </Text>
              <Pressable onPress={() => setSelected(null)} style={{ padding: 4 }}>
                <X size={20} color={tokens.foreground} />
              </Pressable>
            </View>
          ) : undefined
        }
      >
        {selected ? (
          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
            {section === "products" ? (
              <View style={[styles.detailImg, { backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}>
                <ProductImage image={selected.image as string | null} images={selected.images} resizeMode="contain" />
              </View>
            ) : null}

            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}>
              <DetailField label="Category / Type" value={String(selected.category ?? selected.type ?? selected.clothType ?? "")} />
              <DetailField label="Price / Rate" value={selected.price ?? selected.customerPrice ?? selected.sellRatePerMeter ? `Rs. ${selected.price ?? selected.customerPrice ?? selected.sellRatePerMeter}` : undefined} />
              <DetailField label="Stock / Meters" value={selected.stock ?? selected.stockMeters ? String(selected.stock ?? selected.stockMeters) : undefined} />
              <DetailField label="Tailor / Cutter Rate" value={selected.tailorRate ? `Tailor Rs. ${selected.tailorRate} • Cutter Rs. ${selected.cutterRate ?? 0}` : undefined} />
              <DetailField label="Description / Content" value={String(selected.description ?? selected.excerpt ?? selected.comment ?? "")} />
            </View>

            <View style={{ flexDirection: "row", gap: 10 }}>
              {section === "reviews" ? (
                <>
                  <AnimatedPressable
                    onPress={() => void handleApproveReview(selected, !selected.isApproved)}
                    style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                  >
                    <Check size={15} color={tokens.primaryForeground} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                      {selected.isApproved ? "Hide Review" : "Approve Review"}
                    </Text>
                  </AnimatedPressable>
                  <AnimatedPressable
                    onPress={() => void handleDelete(selected)}
                    style={[styles.btnIcon, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                  >
                    <Trash2 size={16} color={tokens.destructive} />
                  </AnimatedPressable>
                </>
              ) : (
                <>
                  <AnimatedPressable
                    onPress={() => openEditForm(selected)}
                    style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Edit Details</Text>
                  </AnimatedPressable>
                  <AnimatedPressable
                    onPress={() => void handleDelete(selected)}
                    style={[styles.btnIcon, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                  >
                    <Trash2 size={16} color={tokens.destructive} />
                  </AnimatedPressable>
                </>
              )}
            </View>
          </ScrollView>
        ) : null}
      </SwipeableBottomSheet>

      {/* Create / Edit Sheet */}
      <SwipeableBottomSheet
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        header={
          <View style={styles.sheetTop}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground, flex: 1 }}>
              {editingId ? `Edit ${titleMap[section]}` : `New ${titleMap[section]}`}
            </Text>
            <Pressable onPress={() => setFormOpen(false)} style={{ padding: 4 }}>
              <X size={20} color={tokens.foreground} />
            </Pressable>
          </View>
        }
      >
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
          <UnderlineInput label={section === "blogs" ? "Title" : "Name"} value={fTitle} onChangeText={setFTitle} placeholder="Enter name..." />

          {section === "product_masters" || section === "fabrics" || section === "stitching_services" ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                {section === "product_masters" ? "MASTER TYPE" : section === "fabrics" ? "CLOTH TYPE" : "MEASUREMENT TYPE"}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(section === "product_masters" ? MASTER_TYPES : section === "fabrics" ? CLOTH_TYPES : MEAS_TYPES).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setFSubType(t)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: fSubType === t ? tokens.primary : tokens.secondary,
                        borderColor: fSubType === t ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "600", color: fSubType === t ? tokens.primaryForeground : tokens.foreground }}>
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {section !== "product_masters" && section !== "fabrics" ? (
            <UnderlineInput label="Category" value={fCategory} onChangeText={setFCategory} placeholder="e.g. Shirts, Men, Style" />
          ) : null}

          {section === "products" || section === "fabrics" || section === "stitching_services" ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <UnderlineInput
                  label={section === "fabrics" ? "Sell Rate/m (Rs.)" : "Price (Rs.)"}
                  value={fPrice}
                  onChangeText={setFPrice}
                  keyboardType="numeric"
                  placeholder="999"
                />
              </View>
              <View style={{ flex: 1 }}>
                <UnderlineInput
                  label={section === "stitching_services" ? "Tailor Rate (Rs.)" : section === "fabrics" ? "Stock (m)" : "Stock"}
                  value={section === "stitching_services" ? fSecondaryPrice : fStock}
                  onChangeText={section === "stitching_services" ? setFSecondaryPrice : setFStock}
                  keyboardType="numeric"
                  placeholder="10"
                />
              </View>
            </View>
          ) : null}

          {section === "fabrics" ? (
            <UnderlineInput label="Buy Rate/m (Rs.)" value={fSecondaryPrice} onChangeText={setFSecondaryPrice} keyboardType="numeric" placeholder="250" />
          ) : null}

          {section === "stitching_services" ? (
            <UnderlineInput label="Cutter Rate (Rs.)" value={fThirdPrice} onChangeText={setFThirdPrice} keyboardType="numeric" placeholder="90" />
          ) : null}

          {section !== "product_masters" ? (
            <UnderlineInput
              label={section === "blogs" ? "Content" : "Description"}
              value={fDesc}
              onChangeText={setFDesc}
              placeholder="Write details..."
              multiline
            />
          ) : null}

          <Pressable
            onPress={() => setFActive((p) => !p)}
            style={[styles.toggleRow, { borderColor: tokens.border, borderRadius: tokens.radius }]}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
              {section === "blogs" ? "Published" : "Active Status"}
            </Text>
            <StatusPill status={fActive ? "ACTIVE" : "INACTIVE"} />
          </Pressable>

          <AnimatedPressable
            disabled={saving}
            onPress={() => void handleSave()}
            style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: saving ? 0.65 : 1 }]}
          >
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
              {saving ? "Saving..." : editingId ? "Update Record" : "Create Record"}
            </Text>
          </AnimatedPressable>
        </ScrollView>
      </SwipeableBottomSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  rowCard: {
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  thumbBox: {
    width: 44,
    height: 58,
    borderRadius: 8,
    overflow: "hidden",
  },
  sheetTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  detailImg: {
    width: "100%",
    height: 200,
    overflow: "hidden",
  },
  detailBox: {
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  btnFlex: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  btnIcon: {
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  toggleRow: {
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
})
