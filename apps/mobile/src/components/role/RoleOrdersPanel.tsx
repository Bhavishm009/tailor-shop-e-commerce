import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native"
import { Check, ChevronRight, Copy, MapPin, MessageSquare, Minus, Plus, QrCode, Ruler, Scissors, ShoppingBag, Trash2, UserCheck, UserPlus } from "lucide-react-native"
import { ProductImage } from "../ProductImage"
import { useMobileTheme } from "../../context/ThemeContext"
import { type MobileWhatsAppLink, promptWhatsAppShare } from "../../utils/whatsapp"
import { AddressMapPickerModal } from "../AddressMapPickerModal"
import { MobileImageUploader } from "../MobileImageUploader"
import { MobileSearchableSelect } from "../MobileSearchableSelect"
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
  fabricImage?: string | null
  completedImage?: string | null
  cutterId?: string | null
  cutterName?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  staffRole?: "TAILOR" | "CUTTER"
  payoutRate?: number
  payoutAmount?: number
  payoutStatus?: string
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
  role?: string
  roles?: string[]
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
  image?: string | null
}

type MeasurementChoice = {
  id: string
  name: string
  isVerified?: boolean
}

type AdminTailorChoice = {
  id: string
  name: string
  email: string
  role?: string
  roles?: string[]
  specializations?: string
  isActive?: boolean
}

type CustomerAddressChoice = {
  id: string
  label?: string | null
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  latitude?: number | null
  longitude?: number | null
  isDefault: boolean
}

type MobileOrderItemForm = {
  clientId: string
  serviceKey: string
  measurementId: string
  quantity: number
  quantityText: string
  fabricMode: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
  clothType: (typeof CLOTH_TYPES)[number] | ""
  fabricOptionId: string
  fabricMeters: string
  fabricImageUrl: string
  notes: string
}

const makeOrderItemId = () => `ord_item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

const createMobileOrderItem = (serviceKey = "", measurementId = ""): MobileOrderItemForm => ({
  clientId: makeOrderItemId(),
  serviceKey,
  measurementId,
  quantity: 1,
  quantityText: "1",
  fabricMode: "WITHOUT_FABRIC",
  clothType: "COTTON",
  fabricOptionId: "",
  fabricMeters: "2.5",
  fabricImageUrl: "",
  notes: "",
})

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
  const [cutters, setCutters] = useState<EligibleTailor[]>([])
  const [acting, setActing] = useState(false)

  // Book Custom Order state
  const [loadingCreateRefs, setLoadingCreateRefs] = useState(false)
  const [orderCustomers, setOrderCustomers] = useState<CustomerChoice[]>([])
  const [tailorOptions, setTailorOptions] = useState<AdminTailorChoice[]>([])
  const [serviceOptions, setServiceOptions] = useState<ServiceChoice[]>([])
  const [fabricOptions, setFabricOptions] = useState<FabricChoice[]>([])
  const [measurements, setMeasurements] = useState<MeasurementChoice[]>([])
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddressChoice[]>([])
  const [loadingMeasurements, setLoadingMeasurements] = useState(false)

  const [orderCustomerId, setOrderCustomerId] = useState("")
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const [orderItems, setOrderItems] = useState<MobileOrderItemForm[]>(() => [createMobileOrderItem()])
  const [addingMeasForItemId, setAddingMeasForItemId] = useState<string | null>(null)

  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [addressLine1, setAddressLine1] = useState("")
  const [addressCity, setAddressCity] = useState("")
  const [addressState, setAddressState] = useState("")
  const [addressPostalCode, setAddressPostalCode] = useState("")
  const [addressCountry, setAddressCountry] = useState("India")
  const [addressLatitude, setAddressLatitude] = useState<number | null>(null)
  const [addressLongitude, setAddressLongitude] = useState<number | null>(null)
  const [mapModalVisible, setMapModalVisible] = useState(false)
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
        return
      }
      setLoadingMeasurements(true)
      try {
        const res = await ctx.authFetch(`/api/admin/users/${customerId}/measurements`)
        if (!res.ok) {
          setMeasurements([])
          return
        }
        const data = (await res.json()) as MeasurementChoice[]
        const list = Array.isArray(data) ? data : []
        setMeasurements(list)
        const targetId =
          preferredMeasurementId && list.some((m) => m.id === preferredMeasurementId)
            ? preferredMeasurementId
            : (list.find((m) => m.isVerified !== false) || list[0])?.id || ""
        if (targetId) {
          setOrderItems((prev) =>
            prev.map((it, idx) => (idx === 0 && !it.measurementId ? { ...it, measurementId: targetId } : it)),
          )
        }
      } catch {
        setMeasurements([])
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
      setCustomerAddresses([])
      try {
        const detailRes = await ctx.authFetch(`/api/admin/users/${customer.id}`)
        if (detailRes.ok) {
          const detail = (await detailRes.json()) as {
            name?: string
            phone?: string | null
            customerAddresses?: CustomerAddressChoice[]
          }
          if (detail.name) setContactName(detail.name)
          if (detail.phone) setContactPhone(detail.phone)
          const addrList = Array.isArray(detail.customerAddresses) ? detail.customerAddresses : []
          setCustomerAddresses(addrList)
          const defAddr = addrList.find((a) => a.isDefault) || addrList[0]
          if (defAddr) {
            setAddressLine1(defAddr.street || "")
            setAddressCity(defAddr.city || "")
            setAddressState(defAddr.state || "")
            setAddressPostalCode(defAddr.postalCode || "")
            setAddressCountry(defAddr.country || "India")
            setAddressLatitude(defAddr.latitude ?? null)
            setAddressLongitude(defAddr.longitude ?? null)
          } else {
            setAddressLine1("")
            setAddressCity("")
            setAddressState("")
            setAddressPostalCode("")
            setAddressCountry("India")
            setAddressLatitude(null)
            setAddressLongitude(null)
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
        const [custRes, srvRes, fabRes, tailRes] = await Promise.all([
          ctx.authFetch("/api/admin/users?role=CUSTOMER"),
          ctx.authFetch("/api/stitching-services"),
          ctx.authFetch("/api/cloth-options"),
          ctx.authFetch("/api/admin/tailors?craftRole=ALL"),
        ])
        const [custData, srvData, fabData, tailData] = await Promise.all([
          custRes.ok ? custRes.json() : [],
          srvRes.ok ? srvRes.json() : [],
          fabRes.ok ? fabRes.json() : [],
          tailRes.ok ? tailRes.json() : [],
        ])
        const customersList = Array.isArray(custData) ? (custData as CustomerChoice[]) : []
        const servicesList = Array.isArray(srvData) ? (srvData as ServiceChoice[]) : []
        const fabricsList = Array.isArray(fabData) ? (fabData as FabricChoice[]) : []
        const tailorsList = Array.isArray(tailData) ? (tailData as AdminTailorChoice[]) : []

        if (prefill && !customersList.some((c) => c.id === prefill.id)) {
          customersList.unshift({ id: prefill.id, name: prefill.name, email: prefill.email || "", phone: prefill.phone })
        }

        setOrderCustomers(customersList)
        setServiceOptions(servicesList)
        setFabricOptions(fabricsList)
        setTailorOptions(tailorsList)

        setOrderItems((prev) =>
          prev.map((it, idx) =>
            idx === 0
              ? {
                  ...it,
                  serviceKey: it.serviceKey || servicesList[0]?.key || "",
                }
              : it,
          ),
        )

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
    [ctx, orderCustomerId, selectCustomerForOrder],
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
    setCutters([])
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
      if (isCustom && canEditOrder && !isTailor && row.status !== "DELIVERED" && row.status !== "CANCELLED") {
        const [tRes, cRes] = await Promise.all([
          ctx.authFetch(`/api/admin/custom-orders/${row.id}/tailors?craftRole=TAILOR`),
          ctx.authFetch(`/api/admin/custom-orders/${row.id}/tailors?craftRole=CUTTER`),
        ])
        if (tRes.ok) {
          const list = (await tRes.json()) as EligibleTailor[]
          setTailors(Array.isArray(list) ? list : [])
        }
        if (cRes.ok) {
          const cList = (await cRes.json()) as EligibleTailor[]
          setCutters(Array.isArray(cList) ? cList : [])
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

  const handleAssignTailor = async (
    orderId: string,
    opts?: { tailorId?: string; cutterId?: string; assignMode?: string },
  ) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/admin/custom-orders/${orderId}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opts || {}),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        whatsappLinks?: MobileWhatsAppLink[]
      }
      if (!res.ok) {
        const msg = data.error || "Could not assign order."
        ctx.showToast?.(msg, "error")
        Alert.alert("Assign Failed", msg)
        return
      }
      ctx.showToast?.("Workshop assignment updated.", "success")
      const craftWa =
        data.whatsappLinks?.find((l) => l.role === "TAILOR" || l.role === "CUTTER") || data.whatsappLinks?.[0]
      if (craftWa) {
        promptWhatsAppShare({
          title: "Craftsman Assigned — Share on WhatsApp",
          message: `Send assignment details to ${craftWa.name || craftWa.role || "Tailor"} via WhatsApp?`,
          whatsappMobileUrl: craftWa.whatsappMobileUrl,
          whatsappUrl: craftWa.whatsappUrl,
          primaryLabel: "Send on WhatsApp",
          secondaryLabel: "Done",
        })
      }
      const dRes = await ctx.authFetch(`/api/admin/custom-orders/${orderId}`)
      if (dRes.ok) {
        setSelected((await dRes.json()) as OrderRecord)
      }
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const handleTailorProgress = async (orderId: string, nextStatus: "CUTTING_COMPLETED" | "STITCHING" | "COMPLETED") => {
    if (!canEditTailorQueue) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/tailor/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; receivedBackAt?: string }
      if (!res.ok) {
        const msg = data.error || "Failed to update progress."
        ctx.showToast?.(msg, "error")
        Alert.alert("Update Failed", msg)
        return
      }
      if (nextStatus === "CUTTING_COMPLETED") {
        ctx.showToast?.("Cutting marked done & payout approved!", "success")
        setSelected((prev) =>
          prev
            ? {
                ...prev,
                receivedBackAt: data.receivedBackAt || new Date().toISOString(),
                payoutStatus: "APPROVED",
              }
            : null,
        )
      } else {
        ctx.showToast?.(`Stitching marked ${nextStatus}.`, "success")
        setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      }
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
      const targetItemId = addingMeasForItemId
      setShowQuickMeasurement(false)
      setAddingMeasForItemId(null)
      setQmServiceKey("")
      setQmName("")
      setQmNotes("")
      setQmValues({})
      ctx.showToast?.("Verified measurement added.", "success")
      await loadMeasurementsForCustomer(orderCustomerId, data.id)
      setOrderItems((prev) =>
        prev.map((it) => {
          if (targetItemId && it.clientId === targetItemId) return { ...it, measurementId: data.id! }
          if (!targetItemId && !it.measurementId) return { ...it, measurementId: data.id! }
          return it
        }),
      )
    } finally {
      setQmSaving(false)
    }
  }

  const updateOrderItem = (clientId: string, patch: Partial<MobileOrderItemForm>) => {
    setOrderItems((prev) =>
      prev.map((item) => {
        if (item.clientId !== clientId) return item
        const merged = { ...item, ...patch }
        if (patch.serviceKey && !merged.measurementId && measurements.length > 0) {
          const svc = serviceOptions.find((s) => s.key === patch.serviceKey)
          const svcTokens = (svc?.name || patch.serviceKey).toLowerCase().split(/[\s/-]+/).filter(Boolean)
          const match =
            measurements.find((m) => svcTokens.some((t) => m.name.toLowerCase().includes(t))) ||
            measurements.find((m) => m.isVerified !== false) ||
            measurements[0]
          if (match) merged.measurementId = match.id
        }
        if (patch.fabricMode === "WITHOUT_FABRIC") {
          merged.fabricOptionId = ""
          merged.fabricImageUrl = ""
        } else if (patch.fabricMode === "WITH_OWN_FABRIC") {
          merged.fabricOptionId = ""
        } else if (patch.fabricMode === "WITH_SHOP_FABRIC") {
          merged.fabricImageUrl = ""
        }
        if (patch.fabricOptionId) {
          const fab = fabricOptions.find((f) => f.id === patch.fabricOptionId)
          if (fab) merged.clothType = fab.clothType
        }
        return merged
      }),
    )
  }

  const addOrderItemRow = () => {
    const firstMeas = measurements.find((m) => m.isVerified !== false)?.id || measurements[0]?.id || ""
    setOrderItems((prev) => [...prev, createMobileOrderItem(serviceOptions[0]?.key || "", firstMeas)])
  }

  const duplicateOrderItemRow = (clientId: string) => {
    setOrderItems((prev) => {
      const idx = prev.findIndex((i) => i.clientId === clientId)
      if (idx < 0) return prev
      const copy: MobileOrderItemForm = { ...prev[idx], clientId: makeOrderItemId() }
      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]
    })
  }

  const removeOrderItemRow = (clientId: string) => {
    setOrderItems((prev) => (prev.length > 1 ? prev.filter((i) => i.clientId !== clientId) : prev))
  }

  const handleSubmitCreateOrder = async () => {
    if (!orderCustomerId) {
      ctx.showToast?.("Select a customer first.", "error")
      return
    }
    if (orderItems.length === 0) {
      ctx.showToast?.("Add at least one garment item.", "error")
      return
    }
    for (let idx = 0; idx < orderItems.length; idx += 1) {
      const it = orderItems[idx]
      if (!it.serviceKey || !it.measurementId) {
        ctx.showToast?.(`Select stitching service and measurement for Item #${idx + 1}.`, "error")
        return
      }
      if (it.fabricMode !== "WITH_SHOP_FABRIC" && !it.clothType) {
        ctx.showToast?.(`Select cloth type for Item #${idx + 1}.`, "error")
        return
      }
      if (it.fabricMode === "WITH_OWN_FABRIC" && !it.fabricImageUrl.trim()) {
        ctx.showToast?.(`Upload customer cloth photo for Item #${idx + 1}.`, "error")
        return
      }
      if (it.fabricMode === "WITH_SHOP_FABRIC") {
        const meters = Number(it.fabricMeters)
        if (!it.fabricOptionId || !Number.isFinite(meters) || meters <= 0) {
          ctx.showToast?.(`Select atelier fabric & valid meters for Item #${idx + 1}.`, "error")
          return
        }
        const fab = fabricOptions.find((f) => f.id === it.fabricOptionId)
        const needed = meters * Math.max(1, it.quantity || 1)
        if (fab && needed > fab.stockMeters) {
          ctx.showToast?.(`Not enough stock for ${fab.name}. Required ${needed.toFixed(1)}m.`, "error")
          return
        }
        if (!fab?.image && !it.fabricImageUrl.trim()) {
          ctx.showToast?.(`Upload bundle fabric photo for Item #${idx + 1}.`, "error")
          return
        }
      }
    }

    setSubmittingOrder(true)
    try {
      const res = await ctx.authFetch("/api/admin/custom-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: orderCustomerId,
          cutterId: selectedCutterId || undefined,
          tailorId: selectedTailorId || undefined,
          contactName: contactName.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          addressLine1: addressLine1.trim() || undefined,
          addressCity: addressCity.trim() || undefined,
          addressState: addressState.trim() || undefined,
          addressPostalCode: addressPostalCode.trim() || undefined,
          addressCountry: addressCountry.trim() || undefined,
          addressLatitude,
          addressLongitude,
          items: orderItems.map((it) => {
            const fab = fabricOptions.find((f) => f.id === it.fabricOptionId)
            return {
              serviceKey: it.serviceKey,
              measurementId: it.measurementId,
              quantity: Math.max(1, Math.min(50, it.quantity || 1)),
              fabricMode: it.fabricMode,
              clothType: it.fabricMode === "WITH_SHOP_FABRIC" ? undefined : it.clothType || "CUSTOM",
              fabricOptionId: it.fabricMode === "WITH_SHOP_FABRIC" ? it.fabricOptionId : undefined,
              fabricMeters: it.fabricMode === "WITH_SHOP_FABRIC" ? Number(it.fabricMeters) : undefined,
              fabricImage:
                it.fabricMode === "WITH_OWN_FABRIC"
                  ? it.fabricImageUrl || null
                  : it.fabricMode === "WITH_SHOP_FABRIC"
                    ? it.fabricImageUrl || fab?.image || null
                    : null,
              notes: it.notes.trim() || undefined,
            }
          }),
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
      ctx.showToast?.(`Booked ${data.count ?? orderItems.length} custom order item(s).`, "success")
      const custWa = data.whatsappLinks?.[0]
      if (custWa) {
        promptWhatsAppShare({
          title: "Custom Order Booked",
          message: `Booked ${data.count ?? orderItems.length} custom item(s). Send order confirmation to ${custWa.recipientName || "Customer"} on WhatsApp?`,
          whatsappMobileUrl: custWa.whatsappMobileUrl,
          whatsappUrl: custWa.whatsappUrl,
          primaryLabel: "Send on WhatsApp",
          secondaryLabel: "Done",
        })
      }
      setSubView("list")
      setOrderItems([createMobileOrderItem(serviceOptions[0]?.key || "", "")])
      setSelectedCutterId("")
      setSelectedTailorId("")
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
          {!isTailor ? (
            <DetailField
              label="Amount"
              value={`Rs. ${Number(selected.totalAmount ?? selected.price ?? 0).toLocaleString("en-IN")}`}
            />
          ) : (
            <DetailField
              label="Your Craft Payout"
              value={`Rs. ${Number(selected.payoutAmount ?? selected.assignment?.payoutAmount ?? 0).toLocaleString("en-IN")} (${selected.payoutStatus || selected.assignment?.payoutStatus || "PENDING"})`}
            />
          )}
          {isTailor && selected.staffRole ? (
            <DetailField label="Workshop Role" value={selected.staffRole === "CUTTER" ? "Master Cutter" : "Master Tailor"} />
          ) : null}
          {selected.clothSource || selected.clothType ? (
            <DetailField
              label="Cloth & Fabric"
              value={[selected.clothSource, selected.clothType, selected.clothName].filter(Boolean).join(" • ")}
            />
          ) : null}
          {selected.notes ? <DetailField label="Notes" value={selected.notes} /> : null}
        </View>

        {selected.fabricImage || selected.completedImage ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={styles.subLabel(tokens)}>GARMENT &amp; FABRIC PHOTOS</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {selected.fabricImage ? (
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ height: 140, borderRadius: tokens.radius - 2, overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                    <ProductImage image={selected.fabricImage} iconSize={24} />
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground }}>Fabric / Cloth Reference</Text>
                </View>
              ) : null}
              {selected.completedImage ? (
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ height: 140, borderRadius: tokens.radius - 2, overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                    <ProductImage image={selected.completedImage} iconSize={24} />
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground }}>Completed Garment</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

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

        {selected.assignment?.tailor || selected.cutterName ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            {selected.cutterName ? (
              <DetailField
                label="Assigned Cutter"
                value={`${selected.cutterName} (${selected.receivedBackAt ? "Cutting Completed" : "Pending Cutting"})`}
              />
            ) : null}
            {selected.assignment?.tailor ? (
              <DetailField label="Assigned Tailor" value={selected.assignment.tailor.name} />
            ) : null}
            {typeof selected.assignment?.payoutAmount === "number" ? (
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

        {isCustom && !isTailor && canEditOrder && selected.status !== "DELIVERED" && selected.status !== "CANCELLED" ? (
          <View style={{ gap: 10 }}>
            <View style={{ gap: 8 }}>
              <Text style={styles.subLabel(tokens)}>1. MASTER CUTTER STAGE</Text>
              {cutters.length === 0 ? (
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>No active cutters configured.</Text>
              ) : (
                cutters.map((c) => {
                  const isAssignedCutter = selected.cutterId === c.id
                  return (
                    <Pressable
                      key={c.id}
                      disabled={acting}
                      onPress={() => void handleAssignTailor(selected.id, { cutterId: c.id })}
                      style={[
                        styles.lineRow,
                        {
                          borderColor: isAssignedCutter ? tokens.accent : tokens.border,
                          backgroundColor: tokens.card,
                          borderRadius: tokens.radius - 2,
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                          {c.name} {isAssignedCutter ? "• Current" : ""}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          Active cuts: {c.activeOrders} {c.specializations ? `• ${c.specializations}` : ""}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                        {isAssignedCutter ? "Assigned" : "Assign Cutter"}
                      </Text>
                    </Pressable>
                  )
                })
              )}
            </View>

            <View style={{ gap: 8 }}>
              <Text style={styles.subLabel(tokens)}>2. MASTER TAILOR STAGE</Text>
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleAssignTailor(selected.id, { assignMode: "AUTO" })}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <UserCheck size={15} color={tokens.primaryForeground} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  Auto-Assign Best Tailor
                </Text>
              </AnimatedPressable>
              {tailors.map((t) => {
                const isAssignedTailor = selected.assignment?.tailorId === t.id
                return (
                  <Pressable
                    key={t.id}
                    disabled={acting}
                    onPress={() => void handleAssignTailor(selected.id, { tailorId: t.id })}
                    style={[
                      styles.lineRow,
                      {
                        borderColor: isAssignedTailor ? tokens.accent : tokens.border,
                        backgroundColor: tokens.card,
                        borderRadius: tokens.radius - 2,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                        {t.name} {t.specializationMatch ? "• Match" : ""} {isAssignedTailor ? "• Current" : ""}
                      </Text>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        Active: {t.activeOrders} {t.specializations ? `• ${t.specializations}` : ""}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                      {isAssignedTailor ? "Assigned" : "Assign Tailor"}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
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
            {selected.staffRole === "CUTTER" &&
            !selected.receivedBackAt &&
            (selected.status === "ASSIGNED" || selected.status === "STITCHING") ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "CUTTING_COMPLETED")}
                style={[styles.fullBtn, { backgroundColor: "#16A34A", borderRadius: tokens.radius }]}
              >
                <Scissors size={15} color="#FFFFFF" />
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  Mark Cutting Done (Ready for Tailor)
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.staffRole !== "CUTTER" && selected.status === "ASSIGNED" ? (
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
            {selected.staffRole !== "CUTTER" && selected.status === "STITCHING" ? (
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
    const customerSelectOptions = orderCustomers.map((c) => ({
      value: c.id,
      label: c.name,
      subtitle: [c.phone, c.email].filter(Boolean).join(" • "),
      searchText: `${c.name} ${c.email} ${c.phone || ""}`,
    }))
    const tailorSelectOptions = tailorOptions
      .filter((t) => {
        if (t.isActive === false) return false
        const rList = t.roles && t.roles.length > 0 ? t.roles : [t.role || "TAILOR"]
        return rList.includes("TAILOR")
      })
      .map((t) => ({
        value: t.id,
        label: t.name,
        subtitle: [t.specializations, t.email].filter(Boolean).join(" • "),
        searchText: `${t.name} ${t.email} ${t.specializations || ""}`,
      }))
    const cutterSelectOptions = tailorOptions
      .filter((t) => {
        if (t.isActive === false) return false
        const rList = t.roles && t.roles.length > 0 ? t.roles : [t.role || ""]
        return rList.includes("CUTTER")
      })
      .map((t) => ({
        value: t.id,
        label: t.name,
        subtitle: [t.specializations, t.email].filter(Boolean).join(" • "),
        searchText: `${t.name} ${t.email} ${t.specializations || ""}`,
      }))
    const serviceSelectOptions = serviceOptions.map((s) => ({
      value: s.key,
      label: `${s.name} — Rs. ${s.customerPrice}`,
      subtitle: s.category,
      searchText: `${s.name} ${s.category} ${s.key}`,
    }))
    const measurementSelectOptions = measurements.map((m) => ({
      value: m.id,
      label: m.name,
      badge: m.isVerified ? "Verified" : "Suggested",
      searchText: `${m.name} ${m.isVerified ? "verified" : "suggested"}`,
    }))

    const qmService = serviceOptions.find((s) => s.key === qmServiceKey)
    const qmFields = qmService?.measurementFields || [
      { key: "chest", label: "Chest", unit: "in" },
      { key: "waist", label: "Waist", unit: "in" },
      { key: "shoulder", label: "Shoulder", unit: "in" },
      { key: "garmentLength", label: "Length", unit: "in" },
    ]

    const lineSummaries = orderItems.map((it) => {
      const svc = serviceOptions.find((s) => s.key === it.serviceKey)
      const fab = it.fabricMode === "WITH_SHOP_FABRIC" ? fabricOptions.find((f) => f.id === it.fabricOptionId) : null
      const meters = Number(it.fabricMeters)
      const safeMeters = Number.isFinite(meters) && meters > 0 ? meters : 0
      const qty = Math.max(1, it.quantity || 1)
      const unitStitch = svc?.customerPrice ?? 0
      const unitFab = fab ? fab.sellRatePerMeter * safeMeters : 0
      return {
        clientId: it.clientId,
        serviceName: svc?.name || "-",
        quantity: qty,
        lineTotal: (unitStitch + unitFab) * qty,
      }
    })
    const totalPieces = lineSummaries.reduce((sum, l) => sum + l.quantity, 0)
    const estTotal = lineSummaries.reduce((sum, l) => sum + l.lineTotal, 0)

    return (
      <View style={{ gap: 14 }}>
        <AddressMapPickerModal
          visible={mapModalVisible}
          onClose={() => setMapModalVisible(false)}
          initialLat={addressLatitude ?? 12.9716}
          initialLng={addressLongitude ?? 77.5946}
          onConfirm={(picked) => {
            setAddressLine1(picked.street)
            if (picked.city) setAddressCity(picked.city)
            if (picked.state) setAddressState(picked.state)
            if (picked.postalCode) setAddressPostalCode(picked.postalCode.replace(/\D/g, "").slice(0, 6))
            if (picked.country) setAddressCountry(picked.country)
            setAddressLatitude(picked.lat)
            setAddressLongitude(picked.lng)
          }}
        />

        <RoleSubPageHeader
          title="Book Custom Order"
          subtitle="Customer, tailor, multi-garment basket & location"
          onBack={() => setSubView("list")}
        />

        {loadingCreateRefs ? <ActivityIndicator color={tokens.accent} /> : null}

        {/* Customer & Optional Tailor */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.subLabel(tokens)}>1. CUSTOMER &amp; TAILOR</Text>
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
              <UnderlineInput label="Full Name *" value={qcName} onChangeText={setQcName} placeholder="Customer name" />
              <UnderlineInput label="Email *" value={qcEmail} onChangeText={setQcEmail} placeholder="customer@example.com" keyboardType="email-address" autoCapitalize="none" />
              <UnderlineInput label="Phone *" value={qcPhone} onChangeText={setQcPhone} placeholder="10-digit mobile" keyboardType="phone-pad" />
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
            <MobileSearchableSelect
              label="Select Customer"
              required
              value={orderCustomerId}
              options={customerSelectOptions}
              placeholder="Choose customer (latest 5 shown)"
              modalTitle="Select Customer"
              searchPlaceholder="Search by name, phone or email..."
              onValueChange={(cid) => {
                const chosen = orderCustomers.find((c) => c.id === cid)
                if (chosen) void selectCustomerForOrder(chosen)
              }}
            />
          )}

          <MobileSearchableSelect
            label="Assign Cutter (Optional)"
            value={selectedCutterId}
            options={cutterSelectOptions}
            placeholder="Assign cutter (optional)"
            modalTitle="Assign Cutter"
            searchPlaceholder="Search active cutters..."
            allowClear
            clearLabel="Assign Cutter Later"
            onValueChange={setSelectedCutterId}
          />

          <MobileSearchableSelect
            label="Assign Tailor (Optional)"
            value={selectedTailorId}
            options={tailorSelectOptions}
            placeholder="Assign tailor (optional)"
            modalTitle="Assign Tailor"
            searchPlaceholder="Search active tailors..."
            allowClear
            clearLabel="Assign Tailor Later"
            onValueChange={setSelectedTailorId}
          />
        </View>

        {/* Inline Measurement Drawer / Box when adding a verified measurement */}
        {orderCustomerId && showQuickMeasurement ? (
          <View style={[styles.detailBox, { borderColor: tokens.accent, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={styles.subLabel(tokens)}>ADD VERIFIED MEASUREMENT</Text>
              <Pressable onPress={() => { setShowQuickMeasurement(false); setAddingMeasForItemId(null) }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>Close</Text>
              </Pressable>
            </View>
            <MobileSearchableSelect
              label="Service Preset (Optional)"
              value={qmServiceKey}
              options={serviceSelectOptions}
              placeholder="Choose stitching preset"
              modalTitle="Select Preset Service"
              searchPlaceholder="Search service..."
              allowClear
              clearLabel="No preset"
              onValueChange={(v) => {
                const svc = serviceOptions.find((s) => s.key === v)
                setQmServiceKey(v)
                setQmValues({})
                if (svc && !qmName.trim()) setQmName(`${svc.name} - Verified`)
              }}
            />
            <UnderlineInput label="Profile Name *" value={qmName} onChangeText={setQmName} placeholder="e.g. Tailored Shirt Fit" />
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
        ) : null}

        {/* Multi-Garment Items */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <View>
              <Text style={styles.subLabel(tokens)}>
                2. GARMENT ITEMS ({orderItems.length} line{orderItems.length > 1 ? "s" : ""} • {totalPieces} pc)
              </Text>
            </View>
            <Pressable
              onPress={addOrderItemRow}
              style={[styles.actionChip, { backgroundColor: tokens.secondary, borderColor: tokens.border, flexDirection: "row", alignItems: "center", gap: 4 }]}
            >
              <Plus size={12} color={tokens.foreground} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>Add Item</Text>
            </Pressable>
          </View>

          {orderItems.map((item, idx) => {
            const filteredFabrics = fabricOptions.filter(
              (f) => f.stockMeters > 0 && (!item.clothType || f.clothType === item.clothType),
            )
            const fabricSelectOptions = filteredFabrics.map((f) => ({
              value: f.id,
              label: `${f.name} (${f.clothType})`,
              subtitle: `Rs. ${f.sellRatePerMeter}/m • Stock ${f.stockMeters.toFixed(1)}m`,
              searchText: `${f.name} ${f.clothType}`,
            }))
            const lineInfo = lineSummaries[idx]

            return (
              <View
                key={item.clientId}
                style={{
                  borderWidth: 1,
                  borderColor: tokens.border,
                  backgroundColor: tokens.background,
                  borderRadius: tokens.radius,
                  padding: 12,
                  gap: 10,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                      Item #{idx + 1} • {lineInfo?.serviceName || "-"} × {lineInfo?.quantity || 1} (Rs. {Number(lineInfo?.lineTotal || 0).toLocaleString("en-IN")})
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Pressable onPress={() => duplicateOrderItemRow(item.clientId)} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                      <Copy size={13} color={tokens.accent} />
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Duplicate</Text>
                    </Pressable>
                    {orderItems.length > 1 ? (
                      <Pressable onPress={() => removeOrderItemRow(item.clientId)}>
                        <Trash2 size={15} color={tokens.destructive} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                <MobileSearchableSelect
                  label="Stitching Service"
                  required
                  value={item.serviceKey}
                  options={serviceSelectOptions}
                  placeholder="Select stitching service"
                  modalTitle={`Item #${idx + 1} • Stitching Service`}
                  searchPlaceholder="Search shirts, kurtas, suits..."
                  onValueChange={(v) => updateOrderItem(item.clientId, { serviceKey: v })}
                />

                <View style={{ gap: 4 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                      VERIFIED MEASUREMENT *
                    </Text>
                    {orderCustomerId ? (
                      <Pressable
                        onPress={() => {
                          setAddingMeasForItemId(item.clientId)
                          setShowQuickMeasurement(true)
                          const svc = serviceOptions.find((s) => s.key === item.serviceKey)
                          if (item.serviceKey) {
                            setQmServiceKey(item.serviceKey)
                            if (!qmName.trim() && svc) setQmName(`${svc.name} - Verified`)
                          }
                        }}
                        style={{ flexDirection: "row", alignItems: "center", gap: 3 }}
                      >
                        <Ruler size={12} color={tokens.accent} />
                        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>+ Add New</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {loadingMeasurements ? (
                    <ActivityIndicator color={tokens.accent} />
                  ) : (
                    <MobileSearchableSelect
                      value={item.measurementId}
                      options={measurementSelectOptions}
                      disabled={!orderCustomerId}
                      placeholder={orderCustomerId ? "Select saved measurement" : "Select customer first"}
                      modalTitle={`Item #${idx + 1} • Measurement`}
                      searchPlaceholder="Search measurement profiles..."
                      emptyLabel="No measurements found — tap + Add New above."
                      onValueChange={(v) => updateOrderItem(item.clientId, { measurementId: v })}
                    />
                  )}
                </View>

                {/* Quantity Stepper + Direct Input */}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>QUANTITY *</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Pressable
                      disabled={item.quantity <= 1}
                      onPress={() => {
                        const n = Math.max(1, (item.quantity || 1) - 1)
                        updateOrderItem(item.clientId, { quantity: n, quantityText: String(n) })
                      }}
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: tokens.card,
                          borderColor: tokens.border,
                          opacity: item.quantity <= 1 ? 0.45 : 1,
                        },
                      ]}
                    >
                      <Minus size={14} color={tokens.foreground} />
                    </Pressable>
                    <TextInput
                      value={item.quantityText}
                      keyboardType="number-pad"
                      onChangeText={(txt) => {
                        const digits = txt.replace(/\D/g, "")
                        const parsed = digits ? Number.parseInt(digits, 10) : 1
                        updateOrderItem(item.clientId, {
                          quantityText: digits,
                          quantity: Number.isFinite(parsed) && parsed > 0 ? Math.min(50, parsed) : 1,
                        })
                      }}
                      onBlur={() => {
                        const parsed = item.quantityText ? Number.parseInt(item.quantityText, 10) : 1
                        const norm = Number.isFinite(parsed) && parsed > 0 ? Math.min(50, parsed) : 1
                        updateOrderItem(item.clientId, { quantity: norm, quantityText: String(norm) })
                      }}
                      style={{
                        minWidth: 44,
                        textAlign: "center",
                        borderWidth: 1,
                        borderColor: tokens.border,
                        borderRadius: 8,
                        paddingVertical: 5,
                        paddingHorizontal: 8,
                        color: tokens.foreground,
                        fontWeight: "700",
                        fontSize: 13,
                      }}
                    />
                    <Pressable
                      onPress={() => {
                        const n = Math.min(50, (item.quantity || 1) + 1)
                        updateOrderItem(item.clientId, { quantity: n, quantityText: String(n) })
                      }}
                      style={[styles.actionChip, { backgroundColor: tokens.card, borderColor: tokens.border }]}
                    >
                      <Plus size={14} color={tokens.foreground} />
                    </Pressable>
                  </View>
                </View>

                <Text style={styles.subLabel(tokens)}>FABRIC OPTION</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {FABRIC_MODES.map((fm) => {
                    const active = item.fabricMode === fm.key
                    return (
                      <Pressable
                        key={fm.key}
                        onPress={() => updateOrderItem(item.clientId, { fabricMode: fm.key })}
                        style={[
                          styles.actionChip,
                          {
                            backgroundColor: active ? tokens.primary : tokens.card,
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

                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {CLOTH_TYPES.map((ct) => {
                    const active = item.clothType === ct
                    return (
                      <Pressable
                        key={ct}
                        onPress={() =>
                          updateOrderItem(item.clientId, {
                            clothType: item.fabricMode === "WITH_SHOP_FABRIC" && active ? "" : ct,
                            fabricOptionId: "",
                          })
                        }
                        style={[
                          styles.actionChip,
                          {
                            backgroundColor: active ? tokens.primary : tokens.card,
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

                {item.fabricMode === "WITH_SHOP_FABRIC" ? (
                  <View style={{ gap: 8 }}>
                    <MobileSearchableSelect
                      label="Atelier Fabric"
                      required
                      value={item.fabricOptionId}
                      options={fabricSelectOptions}
                      placeholder="Select fabric"
                      modalTitle="Select Atelier Fabric"
                      searchPlaceholder="Search cotton, silk, linen..."
                      onValueChange={(v) => updateOrderItem(item.clientId, { fabricOptionId: v })}
                    />
                    <UnderlineInput
                      label="Meters Required"
                      value={item.fabricMeters}
                      onChangeText={(v) => updateOrderItem(item.clientId, { fabricMeters: v })}
                      keyboardType="decimal-pad"
                      placeholder="2.5"
                    />
                    <MobileImageUploader
                      label={
                        fabricOptions.find((f) => f.id === item.fabricOptionId)?.image
                          ? "Bundle / Fabric Photo (Optional Override)"
                          : "Bundle / Fabric Photo *"
                      }
                      value={item.fabricImageUrl}
                      onChange={(url) => updateOrderItem(item.clientId, { fabricImageUrl: url })}
                      folder="/tailorhub/custom-orders/fabric"
                      authFetch={ctx.authFetch}
                    />
                  </View>
                ) : null}

                {item.fabricMode === "WITH_OWN_FABRIC" ? (
                  <MobileImageUploader
                    label="Own Cloth Photo *"
                    value={item.fabricImageUrl}
                    onChange={(url) => updateOrderItem(item.clientId, { fabricImageUrl: url })}
                    folder="/tailorhub/custom-orders/fabric"
                    authFetch={ctx.authFetch}
                  />
                ) : null}

                <UnderlineInput
                  label="Tailoring Notes (Optional)"
                  value={item.notes}
                  onChangeText={(txt) => updateOrderItem(item.clientId, { notes: txt })}
                  placeholder="Collar, cuff, fit instructions..."
                />
              </View>
            )
          })}
        </View>

        {/* Contact & Real Location Picker */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.subLabel(tokens)}>3. CONTACT &amp; REAL LOCATION</Text>
            <Pressable
              onPress={() => setMapModalVisible(true)}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <MapPin size={13} color={tokens.accent} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Pick on Map</Text>
            </Pressable>
          </View>

          {customerAddresses.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                Customer Saved Addresses ({customerAddresses.length}):
              </Text>
              {customerAddresses.map((addr) => {
                const active = addressLine1.trim() === addr.street && addressPostalCode.trim() === addr.postalCode
                return (
                  <Pressable
                    key={addr.id}
                    onPress={() => {
                      setAddressLine1(addr.street)
                      setAddressCity(addr.city)
                      setAddressState(addr.state)
                      setAddressPostalCode(addr.postalCode)
                      setAddressCountry(addr.country || "India")
                      setAddressLatitude(addr.latitude ?? null)
                      setAddressLongitude(addr.longitude ?? null)
                    }}
                    style={[
                      styles.lineRow,
                      {
                        borderColor: active ? tokens.accent : tokens.border,
                        backgroundColor: active ? tokens.sidebarAccent : tokens.background,
                        borderRadius: tokens.radius - 2,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                        {addr.label || "Saved Address"} {addr.isDefault ? "(Default)" : ""}
                      </Text>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={2}>
                        {addr.street}, {addr.city}, {addr.state} - {addr.postalCode}
                      </Text>
                    </View>
                    {active ? <Check size={15} color={tokens.accent} /> : null}
                  </Pressable>
                )
              })}
            </View>
          ) : null}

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
              <UnderlineInput label="Postal Code" value={addressPostalCode} onChangeText={(v) => setAddressPostalCode(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="PIN" />
            </View>
            <View style={{ flex: 1 }}>
              <UnderlineInput label="Country" value={addressCountry} onChangeText={setAddressCountry} placeholder="India" />
            </View>
          </View>
          {addressLatitude !== null && addressLongitude !== null ? (
            <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
              GPS pin attached: {addressLatitude.toFixed(5)}, {addressLongitude.toFixed(5)}
            </Text>
          ) : null}
        </View>

        {/* Summary & Book */}
        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <Text style={styles.subLabel(tokens)}>BILL SUMMARY ({totalPieces} PIECE{totalPieces > 1 ? "S" : ""})</Text>
          {lineSummaries.map((l, i) => (
            <View key={l.clientId} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                {i + 1}. {l.serviceName} × {l.quantity}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                Rs. {l.lineTotal.toLocaleString("en-IN")}
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>Estimated Total</Text>
            <Text style={{ fontSize: 18, fontWeight: "700", color: tokens.accent }}>
              Rs. {estTotal.toLocaleString("en-IN")}
            </Text>
          </View>
          <AnimatedPressable
            disabled={submittingOrder || !orderCustomerId || orderItems.some((it) => !it.serviceKey || !it.measurementId)}
            onPress={() => void handleSubmitCreateOrder()}
            style={[
              styles.fullBtn,
              {
                backgroundColor: tokens.primary,
                borderRadius: tokens.radius,
                opacity: submittingOrder || !orderCustomerId || orderItems.some((it) => !it.serviceKey || !it.measurementId) ? 0.65 : 1,
              },
            ]}
          >
            {submittingOrder ? (
              <ActivityIndicator size="small" color={tokens.primaryForeground} />
            ) : (
              <ShoppingBag size={15} color={tokens.primaryForeground} />
            )}
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
              {submittingOrder ? "Booking Custom Order..." : `Confirm & Book (${totalPieces} item${totalPieces > 1 ? "s" : ""})`}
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
                  {isTailor ? (
                    <>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                        Rs. {Number(row.payoutAmount ?? row.assignment?.payoutAmount ?? 0).toLocaleString("en-IN")}
                      </Text>
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>
                        {row.payoutStatus || row.assignment?.payoutStatus || "PENDING"}
                      </Text>
                    </>
                  ) : (
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                      Rs. {Number(amount).toLocaleString("en-IN")}
                    </Text>
                  )}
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
