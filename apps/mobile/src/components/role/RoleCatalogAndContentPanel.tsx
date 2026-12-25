import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native"
import { ArrowDown, ArrowUp, Check, CheckSquare, ChevronRight, Pencil, Plus, Sparkles, Square, Trash2, X } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"
import { MobileImageUploader } from "../MobileImageUploader"
import { ProductImage } from "../ProductImage"
import { UnderlineInput } from "../UnderlineInput"
import {
  FilterChipGroup,
  FilterDatePresetSection,
  getPresetDateBounds,
  MobileFilterSheet,
  MobileFilterTriggerButton,
} from "../MobileFilterSheet"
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

type ServiceMeasurementFieldDraft = {
  clientId: string
  key: string
  label: string
  unit: string
  image: string
}

const makeFieldClientId = () => `mf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
const createBlankField = (index: number): ServiceMeasurementFieldDraft => ({
  clientId: makeFieldClientId(),
  key: `measurement_${index + 1}`,
  label: "",
  unit: "in",
  image: "",
})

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
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [categoryFilter, setCategoryFilter] = useState("ALL")
  const [sortBy, setSortBy] = useState("newest")
  const [datePreset, setDatePreset] = useState("ALL")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)

  const [subView, setSubView] = useState<SubView>("list")
  const [actingId, setActingId] = useState<string | null>(null)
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
  const [fGuideImage, setFGuideImage] = useState("")
  const [fMeasurementFields, setFMeasurementFields] = useState<ServiceMeasurementFieldDraft[]>([createBlankField(0)])
  const [serviceTab, setServiceTab] = useState<"services" | "special_requirements">("services")
  const [specialReqs, setSpecialReqs] = useState<GenericItem[]>([])
  const [srName, setSrName] = useState("")
  const [srCategory, setSrCategory] = useState("")
  const [srExtraPrice, setSrExtraPrice] = useState("0")
  const [srDesc, setSrDesc] = useState("")
  const [srActive, setSrActive] = useState(true)
  const [srEditingId, setSrEditingId] = useState<string | null>(null)
  const [srFormOpen, setSrFormOpen] = useState(false)
  const [srSaving, setSrSaving] = useState(false)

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
      if (section === "stitching_services") {
        const srRes = await ctx.authFetch("/api/admin/special-requirements")
        if (srRes.ok) {
          const srJson = (await srRes.json().catch(() => [])) as GenericItem[]
          if (Array.isArray(srJson)) setSpecialReqs(srJson)
        }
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
    setStatusFilter("ALL")
    setCategoryFilter("ALL")
    setSortBy("newest")
    setDatePreset("ALL")
    setCustomFrom("")
    setCustomTo("")
    setSelected(null)
    setSelectedIds([])
    setEditingId(null)
    setSubView("list")
    setServiceTab("services")
    setSrFormOpen(false)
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
    setFGuideImage("")
    setFMeasurementFields([
      { clientId: makeFieldClientId(), key: "length", label: "Length", unit: "in", image: "" },
      { clientId: makeFieldClientId(), key: "chest", label: "Chest", unit: "in", image: "" },
    ])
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
    setFGuideImage(String(item.measurementGuideImage ?? ""))
    const existingFields = Array.isArray(item.measurementFields)
      ? (item.measurementFields as Array<{ key?: string; label?: string; unit?: string; image?: string | null }>)
          .map((mf, i) => ({
            clientId: makeFieldClientId(),
            key: String(mf.key || `measurement_${i + 1}`),
            label: String(mf.label || ""),
            unit: String(mf.unit || "in"),
            image: String(mf.image || ""),
          }))
          .filter((mf) => mf.label.trim().length > 0)
      : []
    setFMeasurementFields(existingFields.length > 0 ? existingFields : [createBlankField(0)])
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
        const normalizedFields = fMeasurementFields
          .map((mf) => {
            const label = mf.label.trim()
            if (!label) return null
            const key = label
              .toLowerCase()
              .replace(/[^a-z0-9\s-]/g, "")
              .replace(/\s+/g, "_")
              .replace(/_+/g, "_")
            if (!key) return null
            return {
              key,
              label,
              unit: mf.unit.trim() || "in",
              image: mf.image.trim() || null,
            }
          })
          .filter(Boolean)
        body = {
          name: fTitle.trim(),
          category: fCategory.trim() || "Men",
          measurementType: MEAS_TYPES.includes(fSubType as (typeof MEAS_TYPES)[number]) ? fSubType : "SHIRT",
          image: fImage.trim() || null,
          measurementGuideImage: fGuideImage.trim() || null,
          measurementFields: normalizedFields,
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
            setActingId(item.id)
            try {
              const res = await ctx.authFetch(endpoint, { method: "DELETE" })
              if (!res.ok) {
                Alert.alert("Delete Failed", "Could not delete record.")
                return
              }
              setSelected(null)
              setSubView("list")
              await load()
            } finally {
              setActingId(null)
            }
          })()
        },
      },
    ])
  }

  const handleApproveReview = async (item: GenericItem, nextApproved: boolean) => {
    if (!canEdit) return
    setActingId(item.id)
    try {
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
    } finally {
      setActingId(null)
    }
  }

  const filterChips = useMemo(() => {
    if (section === "product_masters") return ["ALL", ...MASTER_TYPES]
    if (section === "reviews") return ["ALL", "PENDING", "APPROVED"]
    return []
  }, [section])

  const dynamicCategories = useMemo(() => {
    const cats = rows
      .map((item) => String(item.category || item.clothType || "").trim())
      .filter(Boolean)
    return ["ALL", ...Array.from(new Set(cats)).sort()]
  }, [rows])

  const activeCatalogFilterCount = useMemo(() => {
    let count = 0
    if (statusFilter !== "ALL") count += 1
    if (categoryFilter !== "ALL") count += 1
    if (sortBy !== "newest") count += 1
    if (datePreset !== "ALL") count += 1
    return count
  }, [categoryFilter, datePreset, sortBy, statusFilter])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const { from, to } = getPresetDateBounds(datePreset, customFrom, customTo)
    const list = rows.filter((item) => {
      if (section === "product_masters" && subFilter !== "ALL" && item.type !== subFilter) return false
      if (section === "reviews" && subFilter !== "ALL") {
        if (subFilter === "APPROVED" && !item.isApproved) return false
        if (subFilter === "PENDING" && item.isApproved) return false
      }
      if (categoryFilter !== "ALL") {
        const c = String(item.category || item.clothType || "").trim()
        if (c !== categoryFilter) return false
      }
      if (statusFilter !== "ALL") {
        const isActive =
          section === "blogs"
            ? Boolean(item.isPublished)
            : section === "reviews"
              ? Boolean(item.isApproved)
              : item.isActive !== false
        if (statusFilter === "ACTIVE" && !isActive) return false
        if (statusFilter === "INACTIVE" && isActive) return false
      }
      if (from || to) {
        const dt = item.createdAt ? new Date(String(item.createdAt)) : null
        if (!dt || Number.isNaN(dt.getTime())) return false
        if (from && dt < from) return false
        if (to && dt > to) return false
      }
      if (!q) return true
      return JSON.stringify(item).toLowerCase().includes(q)
    })

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(String(a.createdAt || 0)).getTime() - new Date(String(b.createdAt || 0)).getTime()
      }
      if (sortBy === "price_asc") {
        return Number(a.price ?? a.customerPrice ?? a.sellRatePerMeter ?? 0) - Number(b.price ?? b.customerPrice ?? b.sellRatePerMeter ?? 0)
      }
      if (sortBy === "price_desc") {
        return Number(b.price ?? b.customerPrice ?? b.sellRatePerMeter ?? 0) - Number(a.price ?? a.customerPrice ?? a.sellRatePerMeter ?? 0)
      }
      if (sortBy === "stock_desc") {
        return Number(b.stock ?? b.stockMeters ?? 0) - Number(a.stock ?? a.stockMeters ?? 0)
      }
      return new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime()
    })
    return sorted
  }, [categoryFilter, customFrom, customTo, datePreset, rows, search, section, sortBy, statusFilter, subFilter])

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

          {section === "stitching_services" ? (
            <View style={{ gap: 10, borderWidth: 1, borderColor: tokens.border, borderRadius: tokens.radius, padding: 12, backgroundColor: tokens.background }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                  Measurement Inputs ({fMeasurementFields.length})
                </Text>
                <Pressable
                  onPress={() =>
                    setFMeasurementFields((prev) => [...prev, createBlankField(prev.length)])
                  }
                  style={[styles.chip, { borderColor: tokens.accent, backgroundColor: tokens.sidebarAccent, flexDirection: "row", alignItems: "center", gap: 4 }]}
                >
                  <Plus size={12} color={tokens.sidebarAccentForeground} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.sidebarAccentForeground }}>Add Input</Text>
                </Pressable>
              </View>

              {fMeasurementFields.map((field, fIdx) => (
                <View
                  key={field.clientId}
                  style={{ borderWidth: 1, borderColor: tokens.border, borderRadius: Math.max(8, tokens.radius - 2), backgroundColor: tokens.card, padding: 10, gap: 8 }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                      Input #{fIdx + 1}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable
                        disabled={fIdx === 0}
                        onPress={() =>
                          setFMeasurementFields((prev) => {
                            if (fIdx === 0) return prev
                            const next = [...prev]
                            const [it] = next.splice(fIdx, 1)
                            next.splice(fIdx - 1, 0, it)
                            return next
                          })
                        }
                        style={{ padding: 4, opacity: fIdx === 0 ? 0.35 : 1 }}
                      >
                        <ArrowUp size={15} color={tokens.foreground} />
                      </Pressable>
                      <Pressable
                        disabled={fIdx === fMeasurementFields.length - 1}
                        onPress={() =>
                          setFMeasurementFields((prev) => {
                            if (fIdx >= prev.length - 1) return prev
                            const next = [...prev]
                            const [it] = next.splice(fIdx, 1)
                            next.splice(fIdx + 1, 0, it)
                            return next
                          })
                        }
                        style={{ padding: 4, opacity: fIdx === fMeasurementFields.length - 1 ? 0.35 : 1 }}
                      >
                        <ArrowDown size={15} color={tokens.foreground} />
                      </Pressable>
                      <Pressable
                        disabled={fMeasurementFields.length <= 1}
                        onPress={() =>
                          setFMeasurementFields((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== fIdx)))
                        }
                        style={{ padding: 4, opacity: fMeasurementFields.length <= 1 ? 0.35 : 1 }}
                      >
                        <X size={15} color={tokens.destructive} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ flex: 2 }}>
                      <UnderlineInput
                        label="Input Label *"
                        value={field.label}
                        onChangeText={(txt) =>
                          setFMeasurementFields((prev) =>
                            prev.map((m, i) => (i === fIdx ? { ...m, label: txt } : m)),
                          )
                        }
                        placeholder="e.g. Chest, Shoulder, Length"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <UnderlineInput
                        label="Unit"
                        value={field.unit}
                        onChangeText={(txt) =>
                          setFMeasurementFields((prev) =>
                            prev.map((m, i) => (i === fIdx ? { ...m, unit: txt } : m)),
                          )
                        }
                        placeholder="in"
                      />
                    </View>
                  </View>

                  <MobileImageUploader
                    label="Field Diagram Image (Optional)"
                    value={field.image}
                    onChange={(url) =>
                      setFMeasurementFields((prev) =>
                        prev.map((m, i) => (i === fIdx ? { ...m, image: url } : m)),
                      )
                    }
                    folder="/tailorhub/measurement-guides"
                    authFetch={ctx.authFetch}
                  />
                </View>
              ))}

              <MobileImageUploader
                label="Main Measurement Guide Image (Optional)"
                value={fGuideImage}
                onChange={setFGuideImage}
                folder="/tailorhub/measurement-guides"
                authFetch={ctx.authFetch}
              />
            </View>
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
              {saving ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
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
                  disabled={actingId === selected.id}
                  onPress={() => void handleApproveReview(selected, !selected.isApproved)}
                  style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: actingId === selected.id ? 0.7 : 1 }]}
                >
                  {actingId === selected.id ? (
                    <ActivityIndicator size="small" color={tokens.primaryForeground} />
                  ) : (
                    <Check size={15} color={tokens.primaryForeground} />
                  )}
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                    {actingId === selected.id ? "Updating..." : selected.isApproved ? "Hide Review" : "Approve Review"}
                  </Text>
                </AnimatedPressable>
              ) : null}
              {canDelete ? (
                <AnimatedPressable
                  disabled={actingId === selected.id}
                  onPress={() => handleDelete(selected)}
                  style={[styles.btnIcon, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                >
                  {actingId === selected.id ? <ActivityIndicator size="small" color={tokens.destructive} /> : <Trash2 size={16} color={tokens.destructive} />}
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
                  disabled={actingId === selected.id}
                  onPress={() => handleDelete(selected)}
                  style={[styles.btnIcon, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                >
                  {actingId === selected.id ? <ActivityIndicator size="small" color={tokens.destructive} /> : <Trash2 size={16} color={tokens.destructive} />}
                </AnimatedPressable>
              ) : null}
            </>
          )}
        </View>
      </View>
    )
  }

  const saveSpecialRequirement = async () => {
    if (!srName.trim()) {
      Alert.alert("Required", "Special requirement name is required.")
      return
    }
    setSrSaving(true)
    try {
      const res = await ctx.authFetch(
        srEditingId ? `/api/admin/special-requirements/${srEditingId}` : "/api/admin/special-requirements",
        {
          method: srEditingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: srName.trim(),
            category: srCategory.trim() || null,
            extraPrice: Number(srExtraPrice) || 0,
            description: srDesc.trim() || null,
            isActive: srActive,
          }),
        },
      )
      if (!res.ok) {
        Alert.alert("Save Failed", "Could not save special requirement.")
        return
      }
      ctx.showToast?.(srEditingId ? "Requirement updated." : "Requirement added.", "success")
      setSrEditingId(null)
      setSrName("")
      setSrCategory("")
      setSrExtraPrice("0")
      setSrDesc("")
      setSrActive(true)
      setSrFormOpen(false)
      await load(true)
    } finally {
      setSrSaving(false)
    }
  }

  const deleteSpecialRequirement = (id: string) => {
    Alert.alert("Delete Requirement", "Remove this special requirement?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setActingId(id)
            try {
              const res = await ctx.authFetch(`/api/admin/special-requirements/${id}`, { method: "DELETE" })
              if (res.ok) await load(true)
            } finally {
              setActingId(null)
            }
          })()
        },
      },
    ])
  }

  return (
    <View style={{ gap: 12 }}>
      <RoleSectionToolbar
        title={section === "stitching_services" && serviceTab === "special_requirements" ? "Special Requirements" : titleMap[section]}
        count={section === "stitching_services" && serviceTab === "special_requirements" ? specialReqs.length : filtered.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={
          section === "stitching_services" && serviceTab === "special_requirements"
            ? "Search special requirements..."
            : `Search ${titleMap[section].toLowerCase()}...`
        }
        rightActions={
          section === "stitching_services" && serviceTab === "special_requirements" ? undefined : (
            <MobileFilterTriggerButton
              activeCount={activeCatalogFilterCount}
              onPress={() => setFilterSheetOpen(true)}
            />
          )
        }
        canAdd={canAdd}
        addLabel="New"
        onAdd={() => {
          if (section === "stitching_services" && serviceTab === "special_requirements") {
            setSrEditingId(null)
            setSrName("")
            setSrCategory("")
            setSrExtraPrice("0")
            setSrDesc("")
            setSrActive(true)
            setSrFormOpen(true)
          } else {
            openCreatePage()
          }
        }}
        filters={section === "stitching_services" && serviceTab === "special_requirements" ? [] : filterChips}
        activeFilter={subFilter}
        onSelectFilter={setSubFilter}
      />

      <MobileFilterSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title={`Filter ${titleMap[section]}`}
        onReset={() => {
          setStatusFilter("ALL")
          setCategoryFilter("ALL")
          setSortBy("newest")
          setDatePreset("ALL")
          setCustomFrom("")
          setCustomTo("")
        }}
      >
        <FilterChipGroup
          label={section === "blogs" ? "Publish Status" : section === "reviews" ? "Approval Status" : "Active Status"}
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "ALL", label: "All" },
            { value: "ACTIVE", label: section === "blogs" ? "Published" : section === "reviews" ? "Approved" : "Active" },
            { value: "INACTIVE", label: section === "blogs" ? "Draft" : section === "reviews" ? "Pending" : "Inactive" },
          ]}
        />
        {dynamicCategories.length > 2 ? (
          <FilterChipGroup
            label={section === "fabrics" ? "Cloth Type" : "Category"}
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={dynamicCategories.map((c) => ({ value: c, label: c === "ALL" ? "All Categories" : c }))}
          />
        ) : null}
        <FilterChipGroup
          label="Sort By"
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            ...(section === "products" || section === "fabrics" || section === "stitching_services"
              ? [
                  { value: "price_asc", label: "Price Low-High" },
                  { value: "price_desc", label: "Price High-Low" },
                ]
              : []),
            ...(section === "products" || section === "fabrics"
              ? [{ value: "stock_desc", label: "Stock High-Low" }]
              : []),
          ]}
        />
        <FilterDatePresetSection
          datePreset={datePreset}
          onDatePresetChange={setDatePreset}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFromChange={setCustomFrom}
          onCustomToChange={setCustomTo}
        />
      </MobileFilterSheet>

      {section === "stitching_services" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => { setServiceTab("services"); setSrFormOpen(false) }}
            style={[
              styles.chip,
              {
                backgroundColor: serviceTab === "services" ? tokens.primary : tokens.card,
                borderColor: serviceTab === "services" ? tokens.primary : tokens.border,
              },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: serviceTab === "services" ? tokens.primaryForeground : tokens.foreground }}>
              Services ({rows.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setServiceTab("special_requirements")}
            style={[
              styles.chip,
              {
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: serviceTab === "special_requirements" ? tokens.primary : tokens.card,
                borderColor: serviceTab === "special_requirements" ? tokens.primary : tokens.border,
              },
            ]}
          >
            <Sparkles size={13} color={serviceTab === "special_requirements" ? tokens.primaryForeground : tokens.accent} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: serviceTab === "special_requirements" ? tokens.primaryForeground : tokens.foreground }}>
              Special Requirements ({specialReqs.length})
            </Text>
          </Pressable>
        </View>
      ) : null}

      {section === "stitching_services" && serviceTab === "special_requirements" ? (
        <View style={{ gap: 10 }}>
          {srFormOpen ? (
            <View style={[styles.formCard, { backgroundColor: tokens.card, borderColor: tokens.accent, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                {srEditingId ? "Edit Special Requirement" : "Add Special Requirement"}
              </Text>
              <UnderlineInput label="Requirement Name *" value={srName} onChangeText={setSrName} placeholder="e.g. Collar Piping, Pocket Zip, Express" />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Category (Optional)" value={srCategory} onChangeText={setSrCategory} placeholder="All / Men / Shirt" />
                </View>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Extra Charge (Rs.)" value={srExtraPrice} onChangeText={setSrExtraPrice} keyboardType="numeric" placeholder="0" />
                </View>
              </View>
              <UnderlineInput label="Description (Optional)" value={srDesc} onChangeText={setSrDesc} placeholder="Instructions for tailor & customer..." />
              <Pressable
                onPress={() => setSrActive((p) => !p)}
                style={[styles.toggleRow, { borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Active for Booking</Text>
                <StatusPill status={srActive ? "ACTIVE" : "INACTIVE"} />
              </Pressable>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <AnimatedPressable
                  onPress={() => setSrFormOpen(false)}
                  style={[styles.btnOutline, { borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Cancel</Text>
                </AnimatedPressable>
                <AnimatedPressable
                  disabled={srSaving}
                  onPress={() => void saveSpecialRequirement()}
                  style={[styles.btnFlex, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: srSaving ? 0.65 : 1 }]}
                >
                  {srSaving ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                    {srSaving ? "Saving..." : srEditingId ? "Update" : "Add Requirement"}
                  </Text>
                </AnimatedPressable>
              </View>
            </View>
          ) : null}

          {specialReqs.filter((sr) => !search.trim() || JSON.stringify(sr).toLowerCase().includes(search.trim().toLowerCase())).length === 0 ? (
            <RoleEmptyOrLoading loading={loading} emptyText="No special requirements added yet. Tap + New to add reusable stitching options." />
          ) : (
            specialReqs
              .filter((sr) => !search.trim() || JSON.stringify(sr).toLowerCase().includes(search.trim().toLowerCase()))
              .map((sr) => (
                <View
                  key={sr.id}
                  style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{String(sr.name)}</Text>
                      <StatusPill status={sr.isActive ? "ACTIVE" : "INACTIVE"} />
                    </View>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                      {Number(sr.extraPrice || 0) > 0 ? `+Rs. ${Number(sr.extraPrice).toLocaleString("en-IN")}` : "Included"}
                      {sr.category ? ` • ${String(sr.category)}` : ""}
                      {sr.description ? ` • ${String(sr.description)}` : ""}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {canEdit ? (
                      <Pressable
                        onPress={() => {
                          setSrEditingId(sr.id)
                          setSrName(String(sr.name || ""))
                          setSrCategory(String(sr.category || ""))
                          setSrExtraPrice(String(sr.extraPrice ?? 0))
                          setSrDesc(String(sr.description || ""))
                          setSrActive(Boolean(sr.isActive))
                          setSrFormOpen(true)
                        }}
                        style={{ padding: 6 }}
                      >
                        <Pencil size={15} color={tokens.accent} />
                      </Pressable>
                    ) : null}
                    {canDelete ? (
                      <Pressable
                        disabled={actingId === sr.id}
                        onPress={() => deleteSpecialRequirement(sr.id)}
                        style={{ padding: 6 }}
                      >
                        {actingId === sr.id ? (
                          <ActivityIndicator size="small" color={tokens.destructive} />
                        ) : (
                          <Trash2 size={15} color={tokens.destructive} />
                        )}
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
          )}
        </View>
      ) : null}

      {!(section === "stitching_services" && serviceTab === "special_requirements") ? (
        <>

      {selectedIds.length > 0 ? (
        <View style={[styles.multiBar, { backgroundColor: tokens.card, borderColor: tokens.accent, borderRadius: tokens.radius }]}>
          <View style={styles.multiTop}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {bulkBusy ? <ActivityIndicator size="small" color={tokens.accent} /> : null}
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                {bulkBusy ? "Updating..." : `${selectedIds.length} selected`}
              </Text>
            </View>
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
        </>
      ) : null}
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
