import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native"
import { Check, ChevronRight, MessageSquare, QrCode, Ruler, ShoppingBag, UserCheck, UserPlus } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { type MobileWhatsAppLink, promptWhatsAppShare } from "../../utils/whatsapp"
import { AnimatedPressable } from "../Motion"
import { UnderlineInput } from "../UnderlineInput"
import {
  DetailField,
  type PendingOrderCustomer,
  RoleEmptyOrLoading,
  type RolePanelContext,
  RoleSectionToolbar,
  RoleSubPageHeader,
  StatusPill,
} from "./roleShared"

type OrderRecord = {
  id: string
  orderNumber?: string
  orderCode?: string
  status?: string
  totalAmount?: number
  price?: number
  stitchingPrice?: number
  clothPrice?: number
  stitchingService?: string
  clothType?: string
  clothSource?: string
  clothName?: string
  contactName?: string
  contactPhone?: string
  addressLine1?: string
  addressCity?: string
  addressState?: string
  addressPostalCode?: string
  notes?: string
  createdAt?: string
  customer?: { id?: string; name?: string; email?: string; phone?: string }
  address?: {
    street?: string
    city?: string
    state?: string
    postalCode?: string
    country?: string
  }
  measurement?: {
    measurementType?: string
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    shirtLength?: number | null
    neck?: number | null
    inseam?: number | null
    outseam?: number | null
    notes?: string | null
    customData?: Record<string, unknown> | null
  } | null
  assignment?: {
    id?: string
    tailorId?: string
    payoutAmount?: number
    payoutStatus?: string
    tailor?: { id?: string; name?: string; email?: string; phone?: string }
  } | null
  items?: Array<{
    id?: string
    quantity: number
    price: number
    size?: string | null
    color?: string | null
    product?: { id: string; name: string; category?: string }
  }>
}

type EligibleTailor = {
  id: string
  name: string
  email: string
  specializations?: string
  activeOrders: number
  specializationMatch: boolean
}

const READY_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]
const CUSTOM_STATUSES = ["PENDING", "ASSIGNED", "STITCHING", "COMPLETED", "DELIVERED"]
const CLOTH_TYPES = ["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"] as const
const FABRIC_MODES = [
  { key: "WITHOUT_FABRIC", label: "Stitching Only" },
  { key: "WITH_OWN_FABRIC", label: "Own Fabric" },
  { key: "WITH_SHOP_FABRIC", label: "Atelier Fabric" },
] as const

type CustomerChoice = {
  id: string
  name: string
  email: string
  phone?: string | null
}

type ServiceChoice = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  measurementType?: string
  measurementFields?: Array<{ key: string; label: string; unit?: string }>
}

type FabricChoice = {
  id: string
  name: string
  clothType: (typeof CLOTH_TYPES)[number]
  sellRatePerMeter: number
  stockMeters: number
}

type MeasurementChoice = {
  id: string
  name: string
  isVerified?: boolean
}

export function RoleOrdersPanel({
  mode,
  ctx,
}: {
  mode: "orders" | "custom_orders"
  ctx: RolePanelContext
}) {
  const { tokens } = useMobileTheme()
  const isCustom = mode === "custom_orders"
  const userRoles = useMemo(
    () => (ctx.roles && ctx.roles.length > 0 ? ctx.roles : [ctx.role]),
    [ctx.role, ctx.roles],
  )
  const isAdminOrManager = userRoles.includes("ADMIN") || userRoles.includes("MANAGER")
  const isTailor = !isAdminOrManager && (userRoles.includes("TAILOR") || userRoles.includes("CUTTER"))
  const isCustomerCare = !isAdminOrManager && userRoles.includes("CUSTOMER_CARE")
  const isCustomerOnly = !isAdminOrManager && !isTailor && !isCustomerCare && userRoles.includes("CUSTOMER")

  const canEditOrder = isCustom ? ctx.can("custom_orders", "edit") : ctx.can("ready_made_orders", "edit")
  const canCreateCustomOrder = isCustom && ctx.can("custom_orders", "add")
  const canEditTailorQueue =
    isTailor && (ctx.can("tailor_assignments", "edit") || userRoles.includes("TAILOR") || userRoles.includes("CUTTER"))

  const [rows, setRows] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [scanCode, setScanCode] = useState("")
  const [scanning, setScanning] = useState(false)

  const [subView, setSubView] = useState<"list" | "create">("list")
  const [selected, setSelected] = useState<OrderRecord | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [tailors, setTailors] = useState<EligibleTailor[]>([])
  const [acting, setActing] = useState(false)

  // Book Custom Order state
  const [loadingCreateRefs, setLoadingCreateRefs] = useState(false)
  const [orderCustomers, setOrderCustomers] = useState<CustomerChoice[]>([])
  const [serviceOptions, setServiceOptions] = useState<ServiceChoice[]>([])
  const [fabricOptions, setFabricOptions] = useState<FabricChoice[]>([])
  const [measurements, setMeasurements] = useState<MeasurementChoice[]>([])
  const [loadingMeasurements, setLoadingMeasurements] = useState(false)

  const [customerSearch, setCustomerSearch] = useState("")
  const [orderCustomerId, setOrderCustomerId] = useState("")
  const [selectedMeasurementId, setSelectedMeasurementId] = useState("")
  const [selectedServiceKey, setSelectedServiceKey] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [fabricMode, setFabricMode] = useState<"WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC">("WITHOUT_FABRIC")
  const [clothType, setClothType] = useState<(typeof CLOTH_TYPES)[number]>("COTTON")
  const [fabricOptionId, setFabricOptionId] = useState("")
  const [fabricMeters, setFabricMeters] = useState("2.5")
  const [itemNotes, setItemNotes] = useState("")

  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [addressLine1, setAddressLine1] = useState("")
  const [addressCity, setAddressCity] = useState("")
  const [addressState, setAddressState] = useState("")
  const [addressPostalCode, setAddressPostalCode] = useState("")
  const [addressCountry, setAddressCountry] = useState("India")
  const [submittingOrder, setSubmittingOrder] = useState(false)

  // Inline Quick Add Customer inside Create Order
  const [showQuickCustomer, setShowQuickCustomer] = useState(false)
  const [qcName, setQcName] = useState("")
  const [qcEmail, setQcEmail] = useState("")
  const [qcPhone, setQcPhone] = useState("")
  const [qcSaving, setQcSaving] = useState(false)

  // Inline Add Verified Measurement inside Create Order
  const [showQuickMeasurement, setShowQuickMeasurement] = useState(false)
  const [qmServiceKey, setQmServiceKey] = useState("")
  const [qmName, setQmName] = useState("")
  const [qmNotes, setQmNotes] = useState("")
  const [qmValues, setQmValues] = useState<Record<string, string>>({})
  const [qmSaving, setQmSaving] = useState(false)

  useEffect(() => {
    ctx.registerBackHandler?.(() => {
      if (selected) {
        setSelected(null)
        return true
      }
      if (subView === "create") {
        setSubView("list")
        return true
      }
      return false
    })
    return () => {
      ctx.registerBackHandler?.(null)
    }
  }, [ctx, selected, subView])

  const loadList = useCallback(async (force = true) => {
    const cacheKey = `orders:${mode}:${ctx.role}`
    if (!force) {
      const cached = ctx.getCache<OrderRecord[]>(cacheKey)
      if (cached) {
        setRows(cached)
        setLoading(false)
        return
      }
    }
    setLoading(true)
    try {
      const endpoint = isCustom
        ? isTailor
          ? "/api/tailor/orders"
          : isCustomerOnly
            ? "/api/stitching-orders"
            : "/api/admin/custom-orders"
        : isCustomerCare
          ? "/api/customer-care/orders"
          : isCustomerOnly
            ? "/api/orders"
            : "/api/admin/ready-made-orders"

      const res = await ctx.authFetch(endpoint)
      if (!res.ok) {
        setRows([])
        return
      }
      const data = (await res.json()) as OrderRecord[] | { orders?: OrderRecord[]; items?: OrderRecord[] }
      const list = Array.isArray(data) ? data : data.orders || data.items || []
      ctx.setCache(cacheKey, list)
      setRows(list)
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [ctx, isCustom, isCustomerCare, isCustomerOnly, isTailor, mode])

  useEffect(() => {
    setSelected(null)
    setSubView("list")
    void loadList(false)
  }, [loadList, mode])

  const loadMeasurementsForCustomer = useCallback(
    async (customerId: string, preferredMeasurementId?: string) => {
      if (!customerId) {
        setMeasurements([])
        setSelectedMeasurementId("")
        return
      }
      setLoadingMeasurements(true)
      try {
        const res = await ctx.authFetch(`/api/admin/users/${customerId}/measurements`)
        if (!res.ok) {
          setMeasurements([])
          setSelectedMeasurementId("")
          return
        }
        const data = (await res.json()) as MeasurementChoice[]
        const list = Array.isArray(data) ? data : []
        setMeasurements(list)
        if (preferredMeasurementId && list.some((m) => m.id === preferredMeasurementId)) {
          setSelectedMeasurementId(preferredMeasurementId)
        } else {
          const verifiedFirst = list.find((m) => m.isVerified !== false) || list[0]
          setSelectedMeasurementId(verifiedFirst?.id || "")
        }
      } catch {
        setMeasurements([])
        setSelectedMeasurementId("")
      } finally {
        setLoadingMeasurements(false)
      }
    },
    [ctx],
  )

  const selectCustomerForOrder = useCallback(
    async (customer: CustomerChoice, prefill?: PendingOrderCustomer | null) => {
      setOrderCustomerId(customer.id)
      setContactName(prefill?.name || customer.name)
      setContactPhone(prefill?.phone || customer.phone || "")
      try {
        const detailRes = await ctx.authFetch(`/api/admin/users/${customer.id}`)
        if (detailRes.ok) {
          const detail = (await detailRes.json()) as {
            name?: string
            phone?: string | null
            customerAddresses?: Array<{
              street?: string
              city?: string
              state?: string
              postalCode?: string
              country?: string
              isDefault?: boolean
            }>
          }
          const defAddr = detail.customerAddresses?.find((a) => a.isDefault) || detail.customerAddresses?.[0]
          if (detail.name) setContactName(detail.name)
          if (detail.phone) setContactPhone(detail.phone)
          if (defAddr) {
            setAddressLine1(defAddr.street || "")
            setAddressCity(defAddr.city || "")
            setAddressState(defAddr.state || "")
            setAddressPostalCode(defAddr.postalCode || "")
            setAddressCountry(defAddr.country || "India")
          }
        }
      } catch {
        // keep basic customer contact
      }
      await loadMeasurementsForCustomer(customer.id, prefill?.measurementId)
    },
    [ctx, loadMeasurementsForCustomer],
  )

  const openCreateOrderView = useCallback(
    async (prefill?: PendingOrderCustomer | null) => {
      setSelected(null)
      setSubView("create")
      setLoadingCreateRefs(true)
      try {
        const [custRes, srvRes, fabRes] = await Promise.all([
          ctx.authFetch("/api/admin/users?role=CUSTOMER"),
          ctx.authFetch("/api/stitching-services"),
          ctx.authFetch("/api/cloth-options"),
        ])
        const [custData, srvData, fabData] = await Promise.all([
          custRes.ok ? custRes.json() : [],
          srvRes.ok ? srvRes.json() : [],
          fabRes.ok ? fabRes.json() : [],
        ])
        const customersList = Array.isArray(custData) ? (custData as CustomerChoice[]) : []
        const servicesList = Array.isArray(srvData) ? (srvData as ServiceChoice[]) : []
        const fabricsList = Array.isArray(fabData) ? (fabData as FabricChoice[]) : []

        if (prefill && !customersList.some((c) => c.id === prefill.id)) {
          customersList.unshift({ id: prefill.id, name: prefill.name, email: prefill.email || "", phone: prefill.phone })
        }

        setOrderCustomers(customersList)
        setServiceOptions(servicesList)
        setFabricOptions(fabricsList)
        if (servicesList.length > 0 && !selectedServiceKey) {
          setSelectedServiceKey(servicesList[0].key)
        }
        if (fabricsList.length > 0 && !fabricOptionId) {
          setFabricOptionId(fabricsList[0].id)
          setClothType(fabricsList[0].clothType)
        }

        if (prefill) {
          await selectCustomerForOrder(
            { id: prefill.id, name: prefill.name, email: prefill.email || "", phone: prefill.phone },
            prefill,
          )
        } else if (!orderCustomerId && customersList.length > 0) {
          await selectCustomerForOrder(customersList[0])
        }
      } catch {
        ctx.showToast?.("Failed to load order options.", "error")
      } finally {
        setLoadingCreateRefs(false)
      }
    },
    [ctx, fabricOptionId, orderCustomerId, selectCustomerForOrder, selectedServiceKey],
  )

  useEffect(() => {
    if (!isCustom || !canCreateCustomOrder) return
    if (ctx.pendingOrderCustomer) {
      const target = ctx.pendingOrderCustomer
      ctx.onClearPendingOrderCustomer?.()
      ctx.clearPendingAction?.()
      void openCreateOrderView(target)
      return
    }
    if (ctx.pendingAction === "create_order") {
      ctx.clearPendingAction?.()
      void openCreateOrderView()
    }
  }, [canCreateCustomOrder, ctx, isCustom, openCreateOrderView])

  const openOrderDetail = async (row: OrderRecord) => {
    setSelected(row)
    setTailors([])
    setDetailLoading(true)
    try {
      const detailUrl = isCustom
        ? isTailor
          ? `/api/tailor/orders/${row.id}`
          : `/api/admin/custom-orders/${row.id}`
        : `/api/admin/ready-made-orders/${row.id}`
      const res = await ctx.authFetch(detailUrl)
      if (res.ok) {
        const detailed = (await res.json()) as OrderRecord
        setSelected(detailed)
      }
      if (isCustom && canEditOrder && !isTailor && row.status === "PENDING") {
        const tRes = await ctx.authFetch(`/api/admin/custom-orders/${row.id}/tailors`)
        if (tRes.ok) {
          const list = (await tRes.json()) as EligibleTailor[]
          setTailors(Array.isArray(list) ? list : [])
        }
      }
    } catch {
      // keep shallow row
    } finally {
      setDetailLoading(false)
    }
  }

  const handleScanLookup = async () => {
    const clean = scanCode.trim()
    if (!clean) return
    setScanning(true)
    try {
      const url = isTailor
        ? `/api/tailor/orders/scan/${encodeURIComponent(clean)}`
        : `/api/admin/custom-orders/scan/${encodeURIComponent(clean)}`
      const res = await ctx.authFetch(url)
      const data = (await res.json()) as OrderRecord & { error?: string }
      if (!res.ok) {
        Alert.alert("Lookup Failed", data.error || "Order code not found.")
        return
      }
      setScanCode("")
      await openOrderDetail(data)
    } finally {
      setScanning(false)
    }
  }

  const handleClaimByScan = async (orderId: string) => {
    const code = `ST-${orderId.slice(-6).toUpperCase()}`
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/tailor/orders/scan/${encodeURIComponent(code)}`, { method: "POST" })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        const msg = data.error || "Could not claim this order."
        ctx.showToast?.(msg, "error")
        Alert.alert("Claim Failed", msg)
        return
      }
      ctx.showToast?.(`${code} assigned to your queue.`, "success")
      await loadList()
      setSelected(null)
    } finally {
      setActing(false)
    }
  }

  const handleReadyStatusChange = async (orderId: string, nextStatus: string) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        const msg = data.error || "Failed to update order status."
        ctx.showToast?.(msg, "error")
        Alert.alert("Update Failed", msg)
        return
      }
      ctx.showToast?.(`Order updated to ${nextStatus}.`, "success")
      setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const handleAdminCustomStatusChange = async (orderId: string, nextStatus: string) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "CUSTOM", status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        const msg = data.error || "Failed to update custom order status."
        ctx.showToast?.(msg, "error")
        Alert.alert("Update Failed", msg)
        return
      }
      ctx.showToast?.(`Custom order updated to ${nextStatus}.`, "success")
      setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const handleAssignTailor = async (orderId: string, tailorId?: string) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/admin/custom-orders/${orderId}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tailorId ? { tailorId } : {}),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        whatsappLinks?: MobileWhatsAppLink[]
      }
      if (!res.ok) {
        const msg = data.error || "Could not assign tailor."
        ctx.showToast?.(msg, "error")
        Alert.alert("Assign Failed", msg)
        return
      }
      ctx.showToast?.("Custom order assigned to tailor.", "success")
      const craftWa =
        data.whatsappLinks?.find((l) => l.role === "TAILOR" || l.role === "CUTTER") || data.whatsappLinks?.[0]
      if (craftWa) {
        promptWhatsAppShare({
          title: "Tailor Assigned — Share on WhatsApp",
          message: `Send assignment details to ${craftWa.name || craftWa.role || "Tailor"} via WhatsApp?`,
          whatsappMobileUrl: craftWa.whatsappMobileUrl,
          whatsappUrl: craftWa.whatsappUrl,
          primaryLabel: "Send on WhatsApp",
          secondaryLabel: "Done",
        })
      }
      await loadList()
      setSelected(null)
    } finally {
      setActing(false)
    }
  }

  const handleTailorProgress = async (orderId: string, nextStatus: "STITCHING" | "COMPLETED") => {
    if (!canEditTailorQueue) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/tailor/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        const msg = data.error || "Failed to update stitching status."
        ctx.showToast?.(msg, "error")
        Alert.alert("Update Failed", msg)
        return
      }
      ctx.showToast?.(`Stitching marked ${nextStatus}.`, "success")
      setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const handleQuickAddCustomer = async () => {
    if (!qcName.trim() || !qcEmail.trim() || !qcPhone.trim()) {
      ctx.showToast?.("Name, email and phone are required.", "error")
      return
    }
    setQcSaving(true)
    try {
      const res = await ctx.authFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: qcName.trim(),
          email: qcEmail.trim().toLowerCase(),
          phone: qcPhone.trim(),
          role: "CUSTOMER",
          roles: ["CUSTOMER"],
        }),
      })
      const data = (await res.json().catch(() => ({}))) as CustomerChoice & {
        defaultPassword?: string
        whatsappUrl?: string
        whatsappMobileUrl?: string
        error?: string
      }
      if (!res.ok || !data.id) {
        ctx.showToast?.(data.error || "Failed to add customer.", "error")
        return
      }
      const created: CustomerChoice = { id: data.id, name: data.name, email: data.email, phone: data.phone }
      setOrderCustomers((prev) => [created, ...prev.filter((c) => c.id !== created.id)])
      setShowQuickCustomer(false)
      setQcName("")
      setQcEmail("")
      setQcPhone("")
      ctx.showToast?.(`${created.name} added & selected.`, "success")
      promptWhatsAppShare({
        title: "Customer Created",
        message: `${created.name} added.${data.defaultPassword ? `\nDefault Password: ${data.defaultPassword}` : ""}\nSend login credentials via WhatsApp?`,
        whatsappMobileUrl: data.whatsappMobileUrl,
        whatsappUrl: data.whatsappUrl,
        primaryLabel: "Send on WhatsApp",
        secondaryLabel: "Continue Booking",
      })
      await selectCustomerForOrder(created)
    } finally {
      setQcSaving(false)
    }
  }

  const handleQuickAddMeasurement = async () => {
    if (!orderCustomerId || !qmName.trim()) {
      ctx.showToast?.("Customer and profile name are required.", "error")
      return
    }
    setQmSaving(true)
    try {
      const srv = serviceOptions.find((s) => s.key === qmServiceKey)
      const measurementData = Object.entries(qmValues).reduce<Record<string, number | string | null>>((acc, [k, v]) => {
        if (!v?.trim()) return acc
        const n = Number(v)
        acc[k] = Number.isFinite(n) ? n : v.trim()
        return acc
      }, {})
      const res = await ctx.authFetch(`/api/admin/users/${orderCustomerId}/measurements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceKey: qmServiceKey || undefined,
          name: qmName.trim(),
          notes: qmNotes.trim() || undefined,
          measurementType: srv?.measurementType || undefined,
          measurementData,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!res.ok || !data.id) {
        ctx.showToast?.(data.error || "Failed to save measurement.", "error")
        return
      }
      setShowQuickMeasurement(false)
      setQmServiceKey("")
      setQmName("")
      setQmNotes("")
      setQmValues({})
      ctx.showToast?.("Verified measurement added.", "success")
      await loadMeasurementsForCustomer(orderCustomerId, data.id)
    } finally {
      setQmSaving(false)
    }
  }

  const handleSubmitCreateOrder = async () => {
    if (!orderCustomerId || !selectedServiceKey || !selectedMeasurementId) {
      ctx.showToast?.("Select customer, garment service, and verified measurement.", "error")
      return
    }
    const qty = Math.max(1, Math.min(20, Math.round(Number(quantity) || 1)))
    const meters = Number(fabricMeters) || 0
    if (fabricMode === "WITH_SHOP_FABRIC" && (!fabricOptionId || meters <= 0)) {
      ctx.showToast?.("Select an atelier fabric and valid meters.", "error")
      return
    }
    setSubmittingOrder(true)
    try {
      const res = await ctx.authFetch("/api/admin/custom-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: orderCustomerId,
          contactName: contactName.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          addressLine1: addressLine1.trim() || undefined,
          addressCity: addressCity.trim() || undefined,
          addressState: addressState.trim() || undefined,
          addressPostalCode: addressPostalCode.trim() || undefined,
          addressCountry: addressCountry.trim() || undefined,
          items: [
            {
              serviceKey: selectedServiceKey,
              measurementId: selectedMeasurementId,
              quantity: qty,
              fabricMode,
              clothType,
              fabricOptionId: fabricMode === "WITH_SHOP_FABRIC" ? fabricOptionId : undefined,
              fabricMeters: fabricMode === "WITH_SHOP_FABRIC" ? meters : undefined,
              notes: itemNotes.trim() || undefined,
            },
          ],
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        count?: number
        whatsappLinks?: MobileWhatsAppLink[]
        error?: string
      }
      if (!res.ok) {
        ctx.showToast?.(data.error || "Failed to book custom order.", "error")
        return
      }
      ctx.showToast?.(`Booked ${data.count ?? qty} custom order item(s).`, "success")
      const custWa = data.whatsappLinks?.[0]
      if (custWa) {
        promptWhatsAppShare({
          title: "Custom Order Booked",
          message: `Booked ${data.count ?? qty} custom item(s). Send order confirmation to ${custWa.recipientName || "Customer"} on WhatsApp?`,
          whatsappMobileUrl: custWa.whatsappMobileUrl,
          whatsappUrl: custWa.whatsappUrl,
          primaryLabel: "Send on WhatsApp",
          secondaryLabel: "Done",
        })
      }
      setSubView("list")
      setItemNotes("")
      setQuantity("1")
      await loadList(true)
    } finally {
      setSubmittingOrder(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (statusFilter !== "ALL" && (r.status || "").toUpperCase() !== statusFilter) return false
      if (!q) return true
      const hay = [
        r.id,
        r.orderNumber,
        r.orderCode,
        r.stitchingService,
        r.customer?.name,
        r.customer?.email,
        r.contactName,
        r.assignment?.tailor?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rows, search, statusFilter])

  const filterList = ["ALL", ...(isCustom ? CUSTOM_STATUSES : READY_STATUSES)]

  // Separate Order Detail Sub-Page
  if (selected) {
    const code =
      selected.orderCode ||
      selected.orderNumber ||
      (isCustom ? `ST-${selected.id.slice(-6).toUpperCase()}` : `Order #${selected.id.slice(-6).toUpperCase()}`)

    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={code}
          subtitle={selected.stitchingService || selected.customer?.name || "Order Details"}
          onBack={() => setSelected(null)}
          rightAction={<StatusPill status={selected.status} />}
        />

        {detailLoading ? <ActivityIndicator color={tokens.accent} /> : null}

        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <DetailField label="Service / Type" value={selected.stitchingService || "Ready-Made Order"} />
          <DetailField label="Customer" value={selected.customer?.name || selected.contactName} />
          <DetailField
            label="Phone / Email"
            value={[selected.contactPhone || selected.customer?.phone, selected.customer?.email].filter(Boolean).join(" • ")}
          />
          <DetailField
            label="Address"
            value={
              selected.addressLine1
                ? [selected.addressLine1, selected.addressCity, selected.addressState, selected.addressPostalCode]
                    .filter(Boolean)
                    .join(", ")
                : selected.address
                  ? [selected.address.street, selected.address.city, selected.address.state, selected.address.postalCode]
                      .filter(Boolean)
                      .join(", ")
                  : undefined
            }
          />
          <DetailField
            label="Amount"
            value={`Rs. ${Number(selected.totalAmount ?? selected.price ?? 0).toLocaleString("en-IN")}`}
          />
          {selected.clothSource || selected.clothType ? (
            <DetailField
              label="Cloth & Fabric"
              value={[selected.clothSource, selected.clothType, selected.clothName].filter(Boolean).join(" • ")}
            />
          ) : null}
          {selected.notes ? <DetailField label="Notes" value={selected.notes} /> : null}
        </View>

        {selected.items && selected.items.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>ORDER ITEMS ({selected.items.length})</Text>
            {selected.items.map((item, idx) => (
              <View
                key={item.id || idx}
                style={[styles.lineRow, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius - 2 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    {item.product?.name || "Product"}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    {[item.size ? `Size ${item.size}` : null, item.color, `Qty: ${item.quantity}`].filter(Boolean).join(" • ")}
                  </Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                  Rs. {item.price.toLocaleString("en-IN")}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {selected.measurement ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={styles.subLabel(tokens)}>
              MEASUREMENTS ({selected.measurement.measurementType || "CUSTOM"})
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {[
                ["Chest", selected.measurement.chest],
                ["Waist", selected.measurement.waist],
                ["Hip", selected.measurement.hip],
                ["Shoulder", selected.measurement.shoulder],
                ["Sleeve", selected.measurement.sleeveLength],
                ["Length", selected.measurement.shirtLength],
                ["Neck", selected.measurement.neck],
                ["Inseam", selected.measurement.inseam],
                ["Outseam", selected.measurement.outseam],
              ]
                .filter(([, val]) => typeof val === "number")
                .map(([k, val]) => (
                  <View key={String(k)} style={[styles.measChip, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
                    <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{k}</Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{val}&quot;</Text>
                  </View>
                ))}
              {selected.measurement.customData
                ? Object.entries(selected.measurement.customData).map(([k, v]) => (
                    <View key={k} style={[styles.measChip, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{k}</Text>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{String(v)}</Text>
                    </View>
                  ))
                : null}
            </View>
          </View>
        ) : null}

        {selected.assignment?.tailor ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <DetailField label="Assigned Tailor" value={selected.assignment.tailor.name} />
            {typeof selected.assignment.payoutAmount === "number" ? (
              <DetailField
                label="Tailor Payout"
                value={`Rs. ${selected.assignment.payoutAmount.toLocaleString("en-IN")} (${selected.assignment.payoutStatus || "PENDING"})`}
              />
            ) : null}
          </View>
        ) : null}

        {!isCustom && canEditOrder ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>UPDATE STATUS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {READY_STATUSES.map((st) => {
                const active = selected.status === st
                return (
                  <Pressable
                    key={st}
                    disabled={acting || active}
                    onPress={() => void handleReadyStatusChange(selected.id, st)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {st}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {isCustom && !isTailor && canEditOrder && selected.status === "PENDING" ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>ASSIGN TAILOR</Text>
            <AnimatedPressable
              disabled={acting}
              onPress={() => void handleAssignTailor(selected.id)}
              style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <UserCheck size={15} color={tokens.primaryForeground} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                Auto-Assign Best Tailor
              </Text>
            </AnimatedPressable>
            {tailors.map((t) => (
              <Pressable
                key={t.id}
                disabled={acting}
                onPress={() => void handleAssignTailor(selected.id, t.id)}
                style={[styles.lineRow, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius - 2 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    {t.name} {t.specializationMatch ? "• Match" : ""}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    Active: {t.activeOrders} {t.specializations ? `• ${t.specializations}` : ""}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Assign</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {isCustom && isAdminOrManager && selected.status !== "PENDING" ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>UPDATE CUSTOM ORDER STATUS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {["STITCHING", "QC", "COMPLETED", "DELIVERED", "CANCELLED"].map((st) => {
                const active = selected.status === st
                return (
                  <Pressable
                    key={st}
                    disabled={acting || active}
                    onPress={() => void handleAdminCustomStatusChange(selected.id, st)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {st}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {isCustom && canEditTailorQueue ? (
          <View style={{ gap: 8 }}>
            {selected.status === "PENDING" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleClaimByScan(selected.id)}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  Claim Order to My Queue
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.status === "ASSIGNED" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "STITCHING")}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  Start Stitching
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.status === "STITCHING" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "COMPLETED")}
                style={[styles.fullBtn, { backgroundColor: "#16A34A", borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  Mark Stitching Completed
                </Text>
              </AnimatedPressable>
            ) : null}
          </View>
        ) : null}

        {isCustom && ctx.onOpenChatOrder && ctx.can("chats", "view") ? (
          <AnimatedPressable
            onPress={() => {
              const id = selected.id
              setSelected(null)
              ctx.onOpenChatOrder?.(id)
            }}
            style={[styles.fullBtn, { backgroundColor: tokens.secondary, borderColor: tokens.border, borderWidth: 1, borderRadius: tokens.radius }]}
          >
            <MessageSquare size={15} color={tokens.foreground} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>Open Order Chat</Text>
          </AnimatedPressable>
        ) : null}
      </View>
    )
  }

  // Book Custom Order Sub-Page
  if (isCustom && subView === "create" && canCreateCustomOrder) {
    const filteredCustomerChoices = orderCustomers.filter((c) => {
      const q = customerSearch.trim().toLowerCase()
      if (!q) return true
      return [c.name, c.email, c.phone].filter(Boolean).join(" ").toLowerCase().includes(q)
    })
    const activeService = serviceOptions.find((s) => s.key === selectedServiceKey)
    const activeFabric = fabricOptions.find((f) => f.id === fabricOptionId)
    const qmService = serviceOptions.find((s) => s.key === qmServiceKey)
    const qmFields = qmService?.measurementFields || [
      { key: "chest", label: "Chest", unit: "in" },
      { key: "waist", label: "Waist", unit: "in" },
      { key: "shoulder", label: "Shoulder", unit: "in" },
      { key: "garmentLength", label: "Length", unit: "in" },
    ]
    const qtyNum = Math.max(1, Math.min(20, Math.round(Number(quantity) || 1)))
    const metersNum = fabricMode === "WITH_SHOP_FABRIC" ? Math.max(0, Number(fabricMeters) || 0) : 0
    const estTotal =
      qtyNum * ((activeService?.customerPrice ?? 0) + (fabricMode === "WITH_SHOP_FABRIC" ? (activeFabric?.sellRatePerMeter ?? 0) * metersNum : 0))

    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title="Book Custom Order"
          subtitle="Select customer, verified measurement & stitching service"
          onBack={() => setSubView("list")}
        />

        {loadingCreateRefs ? <ActivityIndicator color={tokens.accent} /> : null}

        {/* Customer Selection */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.subLabel(tokens)}>1. CUSTOMER</Text>
            <Pressable
              onPress={() => setShowQuickCustomer((prev) => !prev)}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <UserPlus size={13} color={tokens.accent} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                {showQuickCustomer ? "Close New" : "+ New Customer"}
              </Text>
            </Pressable>
          </View>

          {showQuickCustomer ? (
            <View style={{ gap: 8, paddingTop: 4 }}>
              <UnderlineInput label="Full Name" value={qcName} onChangeText={setQcName} placeholder="Customer name" />
              <UnderlineInput label="Email" value={qcEmail} onChangeText={setQcEmail} placeholder="customer@example.com" keyboardType="email-address" autoCapitalize="none" />
              <UnderlineInput label="Phone" value={qcPhone} onChangeText={setQcPhone} placeholder="10-digit mobile" keyboardType="phone-pad" />
              <AnimatedPressable
                disabled={qcSaving}
                onPress={() => void handleQuickAddCustomer()}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius - 2 }]}
              >
                {qcSaving ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : <UserPlus size={14} color={tokens.primaryForeground} />}
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
                  {qcSaving ? "Saving..." : "Save & Select Customer"}
                </Text>
              </AnimatedPressable>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <UnderlineInput
                value={customerSearch}
                onChangeText={setCustomerSearch}
                placeholder="Search customers by name, email or phone..."
              />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {filteredCustomerChoices.slice(0, 12).map((c) => {
                  const active = orderCustomerId === c.id
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => void selectCustomerForOrder(c)}
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.background,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {c.name} {c.phone ? `(${c.phone})` : ""}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          )}
        </View>

        {/* Measurement Selection */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.subLabel(tokens)}>2. VERIFIED MEASUREMENT</Text>
            {orderCustomerId ? (
              <Pressable
                onPress={() => setShowQuickMeasurement((prev) => !prev)}
                style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
              >
                <Ruler size={13} color={tokens.accent} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                  {showQuickMeasurement ? "Close Form" : "+ Add Measurement"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {showQuickMeasurement ? (
            <View style={{ gap: 8 }}>
              <UnderlineInput label="Profile Name" value={qmName} onChangeText={setQmName} placeholder="e.g. Tailored Shirt Fit" />
              <Text style={styles.subLabel(tokens)}>SERVICE PRESET (OPTIONAL)</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {serviceOptions.slice(0, 8).map((s) => {
                  const active = qmServiceKey === s.key
                  return (
                    <Pressable
                      key={s.key}
                      onPress={() => setQmServiceKey(active ? "" : s.key)}
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.background,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 10, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {s.name}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {qmFields.slice(0, 6).map((f) => (
                  <View key={f.key} style={{ width: "47%" }}>
                    <UnderlineInput
                      label={`${f.label}${f.unit ? ` (${f.unit})` : ""}`}
                      value={qmValues[f.key] || ""}
                      onChangeText={(txt) => setQmValues((prev) => ({ ...prev, [f.key]: txt }))}
                      keyboardType="decimal-pad"
                      placeholder="0.0"
                    />
                  </View>
                ))}
              </View>
              <UnderlineInput label="Notes" value={qmNotes} onChangeText={setQmNotes} placeholder="Fit preferences..." />
              <AnimatedPressable
                disabled={qmSaving}
                onPress={() => void handleQuickAddMeasurement()}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius - 2 }]}
              >
                {qmSaving ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : <Check size={14} color={tokens.primaryForeground} />}
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
                  {qmSaving ? "Saving..." : "Save Verified Measurement"}
                </Text>
              </AnimatedPressable>
            </View>
          ) : loadingMeasurements ? (
            <ActivityIndicator color={tokens.accent} />
          ) : measurements.length === 0 ? (
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
              No measurements found for this customer. Tap "+ Add Measurement" above to record & verify one.
            </Text>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {measurements.map((m) => {
                const active = selectedMeasurementId === m.id
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setSelectedMeasurementId(m.id)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.background,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {m.name} {m.isVerified ? "✓" : ""}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          )}
        </View>

        {/* Garment Service & Fabric */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <Text style={styles.subLabel(tokens)}>3. STITCHING SERVICE & FABRIC</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {serviceOptions.map((s) => {
              const active = selectedServiceKey === s.key
              return (
                <Pressable
                  key={s.key}
                  onPress={() => setSelectedServiceKey(s.key)}
                  style={[
                    styles.actionChip,
                    {
                      backgroundColor: active ? tokens.primary : tokens.background,
                      borderColor: active ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                    {s.name} • Rs. {s.customerPrice}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          <UnderlineInput label="Quantity" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" placeholder="1" />

          <Text style={styles.subLabel(tokens)}>FABRIC OPTION</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {FABRIC_MODES.map((fm) => {
              const active = fabricMode === fm.key
              return (
                <Pressable
                  key={fm.key}
                  onPress={() => setFabricMode(fm.key)}
                  style={[
                    styles.actionChip,
                    {
                      backgroundColor: active ? tokens.primary : tokens.background,
                      borderColor: active ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                    {fm.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          {fabricMode === "WITH_SHOP_FABRIC" ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {fabricOptions.map((fab) => {
                  const active = fabricOptionId === fab.id
                  return (
                    <Pressable
                      key={fab.id}
                      onPress={() => {
                        setFabricOptionId(fab.id)
                        setClothType(fab.clothType)
                      }}
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.background,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {fab.name} (Rs. {fab.sellRatePerMeter}/m • {fab.stockMeters}m)
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
              <UnderlineInput label="Meters Required" value={fabricMeters} onChangeText={setFabricMeters} keyboardType="decimal-pad" placeholder="2.5" />
            </View>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {CLOTH_TYPES.map((ct) => {
                const active = clothType === ct
                return (
                  <Pressable
                    key={ct}
                    onPress={() => setClothType(ct)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.background,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 10, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {ct}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          )}

          <UnderlineInput label="Tailoring Notes (Optional)" value={itemNotes} onChangeText={setItemNotes} placeholder="Collar, cuff, fit instructions..." />
        </View>

        {/* Contact & Delivery */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <Text style={styles.subLabel(tokens)}>4. CONTACT & DELIVERY ADDRESS</Text>
          <UnderlineInput label="Contact Name" value={contactName} onChangeText={setContactName} placeholder="Customer name" />
          <UnderlineInput label="Contact Phone" value={contactPhone} onChangeText={setContactPhone} keyboardType="phone-pad" placeholder="Mobile number" />
          <UnderlineInput label="Street Address" value={addressLine1} onChangeText={setAddressLine1} placeholder="House no, street, locality" />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <UnderlineInput label="City" value={addressCity} onChangeText={setAddressCity} placeholder="City" />
            </View>
            <View style={{ flex: 1 }}>
              <UnderlineInput label="State" value={addressState} onChangeText={setAddressState} placeholder="State" />
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <UnderlineInput label="Postal Code" value={addressPostalCode} onChangeText={setAddressPostalCode} keyboardType="number-pad" placeholder="PIN" />
            </View>
            <View style={{ flex: 1 }}>
              <UnderlineInput label="Country" value={addressCountry} onChangeText={setAddressCountry} placeholder="India" />
            </View>
          </View>
        </View>

        {/* Summary & Book */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>Estimated Total ({qtyNum} item{qtyNum > 1 ? "s" : ""})</Text>
            <Text style={{ fontSize: 18, fontWeight: "700", color: tokens.foreground }}>
              Rs. {estTotal.toLocaleString("en-IN")}
            </Text>
          </View>
          <AnimatedPressable
            disabled={submittingOrder || !orderCustomerId || !selectedServiceKey || !selectedMeasurementId}
            onPress={() => void handleSubmitCreateOrder()}
            style={[
              styles.fullBtn,
              {
                backgroundColor: tokens.primary,
                borderRadius: tokens.radius,
                opacity: submittingOrder || !orderCustomerId || !selectedServiceKey || !selectedMeasurementId ? 0.65 : 1,
              },
            ]}
          >
            {submittingOrder ? (
              <ActivityIndicator size="small" color={tokens.primaryForeground} />
            ) : (
              <ShoppingBag size={15} color={tokens.primaryForeground} />
            )}
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
              {submittingOrder ? "Booking Custom Order..." : "Confirm & Book Custom Order"}
            </Text>
          </AnimatedPressable>
        </View>
      </View>
    )
  }

  return (
    <View style={{ gap: 12 }}>
      <RoleSectionToolbar
        title={isCustom ? (isTailor ? "Assigned Orders" : "Custom Orders") : "Ready-Made Orders"}
        count={filtered.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by code, customer, tailor, service..."
        filters={filterList}
        activeFilter={statusFilter}
        onSelectFilter={setStatusFilter}
        canAdd={canCreateCustomOrder}
        addLabel="Book Order"
        onAdd={canCreateCustomOrder ? () => void openCreateOrderView() : undefined}
      />

      {isCustom ? (
        <View style={[styles.scanBar, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          <QrCode size={16} color={tokens.accent} />
          <View style={{ flex: 1 }}>
            <UnderlineInput
              value={scanCode}
              onChangeText={setScanCode}
              placeholder="Scan / Enter Order Code (e.g. ST-A1B2C3)"
              autoCapitalize="characters"
            />
          </View>
          <AnimatedPressable
            disabled={scanning}
            onPress={() => void handleScanLookup()}
            style={[styles.scanBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius - 2 }]}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
              {scanning ? "..." : "Lookup"}
            </Text>
          </AnimatedPressable>
        </View>
      ) : null}

      {loading || filtered.length === 0 ? (
        <RoleEmptyOrLoading loading={loading} emptyText="No matching orders found." />
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((row) => {
            const code = row.orderCode || row.orderNumber || (isCustom ? `ST-${row.id.slice(-6).toUpperCase()}` : `#${row.id.slice(-6).toUpperCase()}`)
            const amount = row.totalAmount ?? row.price ?? 0
            return (
              <AnimatedPressable
                key={row.id}
                scaleTo={0.98}
                onPress={() => void openOrderDetail(row)}
                style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>{code}</Text>
                    <StatusPill status={row.status} />
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                    {row.stitchingService || row.customer?.name || row.contactName || "Ready-Made Order"}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
                    {[row.customer?.name || row.contactName, row.assignment?.tailor?.name ? `Tailor: ${row.assignment.tailor.name}` : null]
                      .filter(Boolean)
                      .join(" • ")}
                  </Text>
                </View>

                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    Rs. {Number(amount).toLocaleString("en-IN")}
                  </Text>
                  <ChevronRight size={15} color={tokens.mutedForeground} />
                </View>
              </AnimatedPressable>
            )
          })}
        </View>
      )}
    </View>
  )
}

const styles = {
  ...StyleSheet.create({
    scanBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    scanBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    rowCard: {
      borderWidth: 1,
      padding: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    detailBox: {
      borderWidth: 1,
      padding: 14,
      gap: 10,
    },
    lineRow: {
      borderWidth: 1,
      padding: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    measChip: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      minWidth: 74,
    },
    actionChip: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    fullBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
  }),
  subLabel: (tokens: { mutedForeground: string }) => ({
    fontSize: 11,
    fontWeight: "700" as const,
    color: tokens.mutedForeground,
    letterSpacing: 0.6,
  }),
}
