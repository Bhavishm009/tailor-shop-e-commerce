import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Alert, Pressable, StyleSheet, Text, View } from "react-native"
import { Check, CheckSquare, ChevronRight, Pencil, Square, Trash2 } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"
import { MobileImageUploader } from "../MobileImageUploader"
import { ProductImage } from "../ProductImage"
import { UnderlineInput } from "../UnderlineInput"
import {
  DetailField,
  RoleEmptyOrLoading,
  type RolePanelContext,
  RoleSectionToolbar,
  RoleSubPageHeader,
  StatusPill,
} from "./roleShared"

type CatalogSection = "products" | "product_masters" | "fabrics" | "stitching_services" | "blogs" | "reviews"
type SubView = "list" | "detail" | "form"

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

  const [subView, setSubView] = useState<SubView>("list")
  const [selected, setSelected] = useState<GenericItem | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    ctx.registerBackHandler?.(() => {
      if (subView === "form") {
        setSubView(selected ? "detail" : "list")
        return true
      }
      if (subView === "detail" || selected) {
        setSelected(null)
        setSubView("list")
        return true
      }
      if (selectedIds.length > 0) {
        setSelectedIds([])
        return true
      }
      return false
    })
    return () => {
      ctx.registerBackHandler?.(null)
    }
  }, [ctx, selected, selectedIds.length, subView])

  // Form fields across catalog/content types
  const [fTitle, setFTitle] = useState("")
  const [fCategory, setFCategory] = useState("")
  const [fSubType, setFSubType] = useState("CATEGORY")
  const [fMaterial, setFMaterial] = useState("")
  const [fSize, setFSize] = useState("S, M, L, XL")
  const [fColor, setFColor] = useState("")
  const [fImage, setFImage] = useState("")
  const [fPrice, setFPrice] = useState("")
  const [fStock, setFStock] = useState("")
  const [fSecondaryPrice, setFSecondaryPrice] = useState("")
  const [fThirdPrice, setFThirdPrice] = useState("")
  const [fDesc, setFDesc] = useState("")
  const [fActive, setFActive] = useState(true)

  const permKey = section === "product_masters" ? "products" : section
  const canAdd = section !== "reviews" && ctx.can(permKey, "add")
  const canEdit = ctx.can(permKey, "edit")
  const canDelete = ctx.can(permKey, "delete")

  const titleMap: Record<CatalogSection, string> = {
    products: "Products",
    product_masters: "Product Masters",
    fabrics: "Fabrics",
    stitching_services: "Stitching Services",
    blogs: "Blogs",
    reviews: "Reviews",
  }

  const singularMap: Record<CatalogSection, string> = {
    products: "Product",
    product_masters: "Product Master",
    fabrics: "Fabric",
    stitching_services: "Stitching Service",
    blogs: "Blog Post",
    reviews: "Review",
  }

  const load = useCallback(async (force = true) => {
    const cacheKey = `catalog:${section}`
    if (!force) {
      const cached = ctx.getCache<GenericItem[]>(cacheKey)
      if (cached) {
        setRows(cached)
        setLoading(false)
        return
      }
    }
    setLoading(true)
    try {
      const endpoint =
        section === "products"
          ? "/api/products?pageSize=100"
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
      let list: GenericItem[] = []
      if (Array.isArray(data)) {
        list = data
      } else {
        const extracted =
          (data.items as GenericItem[] | undefined) ||
          (data.blogs as GenericItem[] | undefined) ||
          (data.posts as GenericItem[] | undefined) ||
          (data.reviews as GenericItem[] | undefined) ||
          (data.services as GenericItem[] | undefined) ||
          (data.fabrics as GenericItem[] | undefined) ||
          (data.masters as GenericItem[] | undefined) ||
          []
        list = Array.isArray(extracted) ? extracted : []
      }
      ctx.setCache(cacheKey, list)
      setRows(list)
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
    setSelectedIds([])
    setEditingId(null)
    setSubView("list")
    void load(false)
  }, [load, section])

  const openCreatePage = () => {
    if (!canAdd) return
    setEditingId(null)
    setFTitle("")
    setFCategory(section === "blogs" ? "Style" : section === "stitching_services" ? "Men" : "Shirts")
    setFSubType(section === "fabrics" ? "COTTON" : section === "stitching_services" ? "SHIRT" : "CATEGORY")
    setFMaterial("")
    setFSize("S, M, L, XL")
    setFColor("")
    setFImage("")
    setFPrice("")
    setFStock("")
    setFSecondaryPrice("")
    setFThirdPrice("")
    setFDesc("")
    setFActive(true)
    setSubView("form")
  }

  const openEditPage = (item: GenericItem) => {
    if (!canEdit) return
    setSelected(item)
    setEditingId(item.id)
    setFTitle(String(item.name ?? item.title ?? ""))
    setFCategory(String(item.category ?? ""))
    setFSubType(String(item.type ?? item.clothType ?? item.measurementType ?? "CATEGORY"))
    setFMaterial(String(item.material ?? ""))
    setFSize(String(item.size ?? "S, M, L, XL"))
    setFColor(String(item.color ?? ""))
    setFImage(String(item.image ?? item.coverImage ?? ""))
    setFPrice(String(item.price ?? item.customerPrice ?? item.sellRatePerMeter ?? ""))
    setFStock(String(item.stock ?? item.stockMeters ?? ""))
    setFSecondaryPrice(String(item.buyRatePerMeter ?? item.tailorRate ?? ""))
    setFThirdPrice(String(item.cutterRate ?? ""))
    setFDesc(String(item.description ?? item.excerpt ?? item.contentHtml ?? ""))
    setFActive(
      typeof item.isActive === "boolean"
        ? item.isActive
        : typeof item.isPublished === "boolean"
          ? item.isPublished
          : true,
    )
    setSubView("form")
  }

  const handleSave = async () => {
    if (!fTitle.trim()) {
      Alert.alert("Required", "Name / Title is required.")
      return
    }
    setSaving(true)
    try {
      let url = ""
      const method: "POST" | "PATCH" = editingId ? "PATCH" : "POST"
      let body: Record<string, unknown> = {}

      if (section === "products") {
        url = editingId ? `/api/products/${editingId}` : "/api/products"
        body = {
          name: fTitle.trim(),
          category: fCategory.trim() || "Shirts",
          clothType: fSubType && fSubType !== "CATEGORY" ? fSubType : undefined,
          material: fMaterial.trim() || undefined,
          size: fSize.trim() || "S, M, L, XL",
          color: fColor.trim() || undefined,
          image: fImage.trim() || undefined,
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
          image: fImage.trim() || null,
          description: fDesc.trim() || null,
          isActive: fActive,
        }
      } else if (section === "stitching_services") {
        url = editingId ? `/api/admin/stitching-services/${editingId}` : "/api/admin/stitching-services"
        body = {
          name: fTitle.trim(),
          category: fCategory.trim() || "Men",
          measurementType: MEAS_TYPES.includes(fSubType as (typeof MEAS_TYPES)[number]) ? fSubType : "SHIRT",
          image: fImage.trim() || null,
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
          coverImage: fImage.trim() || undefined,
          excerpt: fDesc.trim().slice(0, 140),
          contentHtml: fDesc.trim().startsWith("<") ? fDesc.trim() : `<p>${fDesc.trim() || fTitle.trim()}</p>`,
          isPublished: fActive,
        }
      }

      const res = await ctx.authFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        Alert.alert("Save Failed", json.error || "Unable to save item.")
        return
      }
      setEditingId(null)
      setSelected(null)
      setSubView("list")
      await load()
    } finally {
      setSaving(false)
    }
  }

  const getEndpointForId = (id: string) =>
    section === "products"
      ? `/api/products/${id}`
      : section === "product_masters"
        ? `/api/admin/product-masters/${id}`
        : section === "fabrics"
          ? `/api/admin/fabrics/${id}`
          : section === "stitching_services"
            ? `/api/admin/stitching-services/${id}`
            : section === "blogs"
              ? `/api/blogs/${id}`
              : `/api/admin/reviews/${id}`

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleBulkStatus = async (nextActive: boolean) => {
    if (!canEdit || selectedIds.length === 0) return
    setBulkBusy(true)
    try {
      const payload =
        section === "reviews"
          ? { isApproved: nextActive }
          : section === "blogs"
            ? { isPublished: nextActive }
            : { isActive: nextActive }
      await Promise.all(
        selectedIds.map((id) =>
          ctx.authFetch(getEndpointForId(id), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }),
        ),
      )
      setSelectedIds([])
      await load()
    } finally {
      setBulkBusy(false)
    }
  }

  const handleBulkDelete = () => {
    if (!canDelete || selectedIds.length === 0) return
    Alert.alert(
      "Confirm Delete",
      `Delete ${selectedIds.length} selected item${selectedIds.length > 1 ? "s" : ""} permanently?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setBulkBusy(true)
              try {
                await Promise.all(selectedIds.map((id) => ctx.authFetch(getEndpointForId(id), { method: "DELETE" })))
                setSelectedIds([])
                await load()
              } finally {
                setBulkBusy(false)
              }
            })()
          },
        },
      ],
    )
  }

  const handleDelete = (item: GenericItem) => {
    if (!canDelete) return
    const endpoint = getEndpointForId(item.id)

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
            setSubView("list")
            await load()
          })()
        },
      },
    ])
  }

  const handleApproveReview = async (item: GenericItem, nextApproved: boolean) => {
    if (!canEdit) return
    const res = await ctx.authFetch(`/api/admin/reviews/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isApproved: nextApproved }),
    })
    if (res.ok) {
      setSelected(null)
      setSubView("list")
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

  // Separate Create / Edit Sub-Page
  if (subView === "form") {
    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={editingId ? `Edit ${singularMap[section]}` : `New ${singularMap[section]}`}
          subtitle={titleMap[section]}
          onBack={() => setSubView(selected && editingId ? "detail" : "list")}
        />

        <View style={[styles.formCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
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

          {section === "products" ? (
            <>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Cloth Type" value={fSubType === "CATEGORY" ? "" : fSubType} onChangeText={setFSubType} placeholder="COTTON / LINEN" />
                </View>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Material" value={fMaterial} onChangeText={setFMaterial} placeholder="100% Linen" />
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Sizes" value={fSize} onChangeText={setFSize} placeholder="S, M, L, XL" />
                </View>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Color" value={fColor} onChangeText={setFColor} placeholder="Navy / Cream" />
                </View>
              </View>
            </>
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
            <MobileImageUploader
              label={section === "blogs" ? "Cover Image" : "Studio Image"}
              value={fImage}
              onChange={setFImage}
              folder={
                section === "products"
                  ? "/tailorhub/products"
                  : section === "stitching_services"
                    ? "/tailorhub/stitching-services"
                    : section === "fabrics"
                      ? "/tailorhub/fabrics"
                      : "/tailorhub/blog"
              }
              authFetch={ctx.authFetch}
            />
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

          <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
            <AnimatedPressable
              onPress={() => setSubView(selected && editingId ? "detail" : "list")}
              style={[styles.btnOutline, { borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Cancel</Text>
            </AnimatedPressable>
            <AnimatedPressable
              disabled={saving}
              onPress={() => void handleSave()}
              style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: saving ? 0.65 : 1 }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                {saving ? "Saving..." : editingId ? "Save Changes" : `Create ${singularMap[section]}`}
              </Text>
            </AnimatedPressable>
          </View>
        </View>
      </View>
    )
  }

  // Separate Detail Inspection Sub-Page
  if (subView === "detail" && selected) {
    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={String(selected.name ?? selected.title ?? "Details")}
          subtitle={titleMap[section]}
          onBack={() => {
            setSelected(null)
            setSubView("list")
          }}
          rightAction={
            canDelete ? (
              <AnimatedPressable
                onPress={() => handleDelete(selected)}
                style={[styles.btnIconSm, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                accessibilityLabel="Delete record"
              >
                <Trash2 size={16} color={tokens.destructive} />
              </AnimatedPressable>
            ) : undefined
          }
        />

        {section === "products" || section === "stitching_services" || section === "fabrics" ? (
          <View style={[styles.detailImg, { backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}>
            <ProductImage
              image={(selected.image ?? selected.coverImage) as string | null}
              images={selected.images}
              resizeMode="contain"
            />
          </View>
        ) : null}

        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <DetailField label="Category / Type" value={String(selected.category ?? selected.type ?? selected.clothType ?? "")} />
          <DetailField
            label="Price / Rate"
            value={
              selected.price ?? selected.customerPrice ?? selected.sellRatePerMeter
                ? `Rs. ${selected.price ?? selected.customerPrice ?? selected.sellRatePerMeter}`
                : undefined
            }
          />
          <DetailField
            label="Stock / Meters"
            value={selected.stock !== undefined || selected.stockMeters !== undefined ? String(selected.stock ?? selected.stockMeters) : undefined}
          />
          <DetailField
            label="Tailor / Cutter Rate"
            value={selected.tailorRate ? `Tailor Rs. ${selected.tailorRate} • Cutter Rs. ${selected.cutterRate ?? 0}` : undefined}
          />
          <DetailField label="Sizes / Colors" value={[selected.size, selected.color].filter(Boolean).join(" • ")} />
          <DetailField label="Description / Content" value={String(selected.description ?? selected.excerpt ?? selected.comment ?? "")} />
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          {section === "reviews" ? (
            <>
              {canEdit ? (
                <AnimatedPressable
                  onPress={() => void handleApproveReview(selected, !selected.isApproved)}
                  style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                >
                  <Check size={15} color={tokens.primaryForeground} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                    {selected.isApproved ? "Hide Review" : "Approve Review"}
                  </Text>
                </AnimatedPressable>
              ) : null}
              {canDelete ? (
                <AnimatedPressable
                  onPress={() => handleDelete(selected)}
                  style={[styles.btnIcon, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                >
                  <Trash2 size={16} color={tokens.destructive} />
                </AnimatedPressable>
              ) : null}
            </>
          ) : (
            <>
              {canEdit ? (
                <AnimatedPressable
                  onPress={() => openEditPage(selected)}
                  style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                >
                  <Pencil size={14} color={tokens.primaryForeground} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Edit Details</Text>
                </AnimatedPressable>
              ) : null}
              {canDelete ? (
                <AnimatedPressable
                  onPress={() => handleDelete(selected)}
                  style={[styles.btnIcon, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                >
                  <Trash2 size={16} color={tokens.destructive} />
                </AnimatedPressable>
              ) : null}
            </>
          )}
        </View>
      </View>
    )
  }

  return (
    <View style={{ gap: 12 }}>
      <RoleSectionToolbar
        title={titleMap[section]}
        count={filtered.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={`Search ${titleMap[section].toLowerCase()}...`}
        canAdd={canAdd}
        addLabel="New"
        onAdd={openCreatePage}
        filters={filterChips}
        activeFilter={subFilter}
        onSelectFilter={setSubFilter}
      />

      {selectedIds.length > 0 ? (
        <View style={[styles.multiBar, { backgroundColor: tokens.card, borderColor: tokens.accent, borderRadius: tokens.radius }]}>
          <View style={styles.multiTop}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
              {selectedIds.length} selected
            </Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable
                onPress={() =>
                  setSelectedIds(
                    selectedIds.length === filtered.length ? [] : filtered.map((r) => r.id),
                  )
                }
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                  {selectedIds.length === filtered.length ? "Deselect All" : "Select All"}
                </Text>
              </Pressable>
              <Pressable onPress={() => setSelectedIds([])}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Cancel</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {canEdit ? (
              <>
                <Pressable
                  disabled={bulkBusy}
                  onPress={() => void handleBulkStatus(true)}
                  style={[styles.bulkBtn, { backgroundColor: "rgba(22,163,74,0.14)", borderColor: "#16A34A" }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#16A34A" }}>
                    {section === "reviews" ? "Approve" : section === "blogs" ? "Publish" : "Active"}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={bulkBusy}
                  onPress={() => void handleBulkStatus(false)}
                  style={[styles.bulkBtn, { backgroundColor: tokens.secondary, borderColor: tokens.border }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>
                    {section === "reviews" ? "Hide" : section === "blogs" ? "Draft" : "Inactive"}
                  </Text>
                </Pressable>
                {selectedIds.length === 1 && section !== "reviews" ? (
                  <Pressable
                    disabled={bulkBusy}
                    onPress={() => {
                      const one = rows.find((r) => r.id === selectedIds[0])
                      setSelectedIds([])
                      if (one) openEditPage(one)
                    }}
                    style={[styles.bulkBtn, { backgroundColor: tokens.primary, borderColor: tokens.primary }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primaryForeground }}>Edit</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
            {canDelete ? (
              <Pressable
                disabled={bulkBusy}
                onPress={handleBulkDelete}
                style={[styles.bulkBtn, { backgroundColor: "rgba(200,40,40,0.12)", borderColor: tokens.destructive }]}
              >
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.destructive }}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
          Tap any item for details • Press &amp; hold for multi-select actions
        </Text>
      )}

      {loading || filtered.length === 0 ? (
        <RoleEmptyOrLoading loading={loading} emptyText={`No ${titleMap[section].toLowerCase()} found.`} />
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((item) => {
            const isChecked = selectedIds.includes(item.id)
            const inSelectMode = selectedIds.length > 0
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
                onPress={() => {
                  if (inSelectMode) {
                    toggleSelectId(item.id)
                  } else {
                    setSelected(item)
                    setSubView("detail")
                  }
                }}
                onLongPress={() => toggleSelectId(item.id)}
                style={[
                  styles.rowCard,
                  {
                    backgroundColor: isChecked ? tokens.sidebarAccent : tokens.card,
                    borderColor: isChecked ? tokens.accent : tokens.border,
                    borderRadius: tokens.radius,
                  },
                ]}
              >
                {inSelectMode ? (
                  isChecked ? (
                    <CheckSquare size={18} color={tokens.accent} />
                  ) : (
                    <Square size={18} color={tokens.mutedForeground} />
                  )
                ) : null}

                {section === "products" || section === "stitching_services" || section === "fabrics" ? (
                  <View style={[styles.thumbBox, { backgroundColor: tokens.secondary }]}>
                    <ProductImage image={(item.image ?? item.coverImage) as string | null} images={item.images} iconSize={16} />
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
                  {!inSelectMode ? <ChevronRight size={15} color={tokens.mutedForeground} /> : null}
                </View>
              </AnimatedPressable>
            )
          })}
        </View>
      )}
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
  formCard: {
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  detailImg: {
    width: "100%",
    height: 220,
    overflow: "hidden",
  },
  detailBox: {
    borderWidth: 1,
    padding: 14,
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
  btnOutline: {
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  btnIcon: {
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  btnIconSm: {
    borderWidth: 1,
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  multiBar: {
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  multiTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bulkBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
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
