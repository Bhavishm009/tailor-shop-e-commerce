import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native"
import { Check, ChevronRight, MapPin, MessageSquare, Minus, Plus, QrCode, Ruler, Scissors, ShoppingBag, Trash2, UserCheck, UserPlus } from "lucide-react-native"
import { ProductImage } from "../ProductImage"
import { useMobileTheme } from "../../context/ThemeContext"
import { type MobileWhatsAppLink, promptWhatsAppShare } from "../../utils/whatsapp"
import { AddressMapPickerModal } from "../AddressMapPickerModal"
import { MobileImageUploader } from "../MobileImageUploader"
import { MobileSearchableSelect } from "../MobileSearchableSelect"
import { MobileServiceSelector } from "../MobileServiceSelector"
import {
  FilterChipGroup,
  FilterDatePresetSection,
  getPresetDateBounds,
  MobileFilterSheet,
  MobileFilterTriggerButton,
} from "../MobileFilterSheet"
import { ContactPickerButton } from "../ContactPickerButton"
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
  SummaryCalcRow,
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
  catalogFabricPrice?: number
  fabricPriceAdjustment?: number
  discount?: number
  additionalCharges?: number
  orderType?: "STITCHING_ONLY" | "FABRIC_AND_STITCHING" | "FABRIC_ONLY"
  advancePaid?: number
  payment?: { amount: number; status: string } | null
  stitchingService?: string
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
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
type OrderTypeChoice = "STITCHING_ONLY" | "FABRIC_AND_STITCHING" | "FABRIC_ONLY"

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
  measurementFields?: Array<{ key: string; label: string; unit?: string; required?: boolean }>
  image?: string | null
  fabricStitchingImage?: string | null
  fabricOnlyImage?: string | null
  fabricMetersPerUnit?: number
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
  orderType: OrderTypeChoice
  quantityText: string
  clothType: (typeof CLOTH_TYPES)[number] | ""
  fabricOptionId: string
  metersText: string
  metersManuallyEdited: boolean
  customFabricPriceText: string
  fabricPriceManuallyEdited: boolean
  fabricImageUrl: string
  specialRequirements: Array<{ id?: string; name: string; extraPrice?: number }>
  notes: string
}

type MobileItemMeasState = {
  mode: "EXISTING" | "NEW"
  existingMeasurementId: string
  profileName: string
  notes: string
  values: Record<string, string>
}

type SpecialRequirementChoice = {
  id: string
  name: string
  category?: string | null
  extraPrice: number
}

const makeOrderItemId = () => `ord_item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

const createMobileOrderItem = (service?: ServiceChoice): MobileOrderItemForm => {
  const defaultM = service?.fabricMetersPerUnit && service.fabricMetersPerUnit > 0 ? service.fabricMetersPerUnit : 1.5
  return {
    clientId: makeOrderItemId(),
    serviceKey: service?.key || "",
    orderType: "STITCHING_ONLY",
    quantityText: "1",
    clothType: "COTTON",
    fabricOptionId: "",
    metersText: String(Number(defaultM.toFixed(2))),
    metersManuallyEdited: false,
    customFabricPriceText: "",
    fabricPriceManuallyEdited: false,
    fabricImageUrl: "",
    specialRequirements: [],
    notes: "",
  }
}

function parseOrderPosInt(raw: string): number | null {
  const t = raw.trim()
  if (!/^[1-9]\d*$/.test(t)) return null
  const n = Number.parseInt(t, 10)
  return Number.isInteger(n) && n >= 1 ? n : null
}

function parseOrderNonNeg(raw: string): number | null {
  const t = raw.trim()
  if (!t) return 0
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function getOrderTodayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function addOrderDaysIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function resolveOrderPreviewUrl(
  svc: ServiceChoice | undefined,
  orderType: OrderTypeChoice,
  fab: { image?: string | null } | undefined,
): string | null {
  if (orderType === "FABRIC_ONLY") {
    return fab?.image || svc?.fabricOnlyImage || svc?.image || null
  }
  if (orderType === "FABRIC_AND_STITCHING") {
    return svc?.fabricStitchingImage || fab?.image || svc?.image || null
  }
  return svc?.image || null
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
  const [orderTypeFilter, setOrderTypeFilter] = useState("ALL")
  const [sortBy, setSortBy] = useState("newest")
  const [datePreset, setDatePreset] = useState("ALL")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const [scanCode, setScanCode] = useState("")
  const [scanning, setScanning] = useState(false)

  const [subView, setSubView] = useState<"list" | "create">("list")
  const [selected, setSelected] = useState<OrderRecord | null>(null)
  const [orderDetailTab, setOrderDetailTab] = useState<"overview" | "assign">("overview")
  const [collectingPayment, setCollectingPayment] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [tailors, setTailors] = useState<EligibleTailor[]>([])
  const [cutters, setCutters] = useState<EligibleTailor[]>([])
  const [actingKey, setActingKey] = useState<string | null>(null)
  const acting = actingKey !== null

  // Book Custom Order state
  const [loadingCreateRefs, setLoadingCreateRefs] = useState(false)
  const [orderCustomers, setOrderCustomers] = useState<CustomerChoice[]>([])
  const [tailorOptions, setTailorOptions] = useState<AdminTailorChoice[]>([])
  const [serviceOptions, setServiceOptions] = useState<ServiceChoice[]>([])
  const [fabricOptions, setFabricOptions] = useState<FabricChoice[]>([])
  const [specialReqOptions, setSpecialReqOptions] = useState<SpecialRequirementChoice[]>([])
  const [srQuickForItemId, setSrQuickForItemId] = useState<string | null>(null)
  const [srQuickName, setSrQuickName] = useState("")
  const [srQuickPrice, setSrQuickPrice] = useState("0")
  const [savingQuickSr, setSavingQuickSr] = useState(false)
  const [measurements, setMeasurements] = useState<MeasurementChoice[]>([])
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddressChoice[]>([])
  const [loadingMeasurements, setLoadingMeasurements] = useState(false)

  const [orderWizardStep, setOrderWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [orderCustomerId, setOrderCustomerId] = useState("")
  const [pendingMeasId, setPendingMeasId] = useState("")
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const [orderItems, setOrderItems] = useState<MobileOrderItemForm[]>([])
  const [deliveryDate, setDeliveryDate] = useState("")
  const [measByItem, setMeasByItem] = useState<Record<string, MobileItemMeasState>>({})
  const [discountText, setDiscountText] = useState("0")
  const [additionalChargesText, setAdditionalChargesText] = useState("0")
  const [advancePaymentText, setAdvancePaymentText] = useState("0")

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

  // Inline Quick Add Customer inside Create Order Tab 1
  const [showQuickCustomer, setShowQuickCustomer] = useState(false)
  const [qcName, setQcName] = useState("")
  const [qcEmail, setQcEmail] = useState("")
  const [qcPhone, setQcPhone] = useState("")
  const [qcSaving, setQcSaving] = useState(false)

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
        if (preferredMeasurementId) setPendingMeasId(preferredMeasurementId)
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
      setOrderWizardStep(1)
      setOrderItems([])
      setDeliveryDate("")
      setMeasByItem({})
      setDiscountText("0")
      setAdditionalChargesText("0")
      setAdvancePaymentText("0")
      setSelectedCutterId("")
      setSelectedTailorId("")
      setSubView("create")
      setLoadingCreateRefs(true)
      try {
        const [custRes, srvRes, fabRes, tailRes, srRes] = await Promise.all([
          ctx.authFetch("/api/admin/users?role=CUSTOMER"),
          ctx.authFetch("/api/stitching-services"),
          ctx.authFetch("/api/cloth-options"),
          ctx.authFetch("/api/admin/tailors?craftRole=ALL"),
          ctx.authFetch("/api/special-requirements"),
        ])
        const [custData, srvData, fabData, tailData, srData] = await Promise.all([
          custRes.ok ? custRes.json() : [],
          srvRes.ok ? srvRes.json() : [],
          fabRes.ok ? fabRes.json() : [],
          tailRes.ok ? tailRes.json() : [],
          srRes.ok ? srRes.json() : [],
        ])
        const customersList = Array.isArray(custData) ? (custData as CustomerChoice[]) : []
        const servicesList = Array.isArray(srvData) ? (srvData as ServiceChoice[]) : []
        const fabricsList = Array.isArray(fabData) ? (fabData as FabricChoice[]) : []
        const tailorsList = Array.isArray(tailData) ? (tailData as AdminTailorChoice[]) : []
        const srList = Array.isArray(srData) ? (srData as SpecialRequirementChoice[]) : []
        setSpecialReqOptions(srList)

        if (prefill && !customersList.some((c) => c.id === prefill.id)) {
          customersList.unshift({ id: prefill.id, name: prefill.name, email: prefill.email || "", phone: prefill.phone })
        }

        setOrderCustomers(customersList)
        setServiceOptions(servicesList)
        setFabricOptions(fabricsList)
        setTailorOptions(tailorsList)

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
    setOrderDetailTab("overview")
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
      let latestOrder: OrderRecord = row
      if (res.ok) {
        const detailed = (await res.json()) as OrderRecord
        latestOrder = detailed
        setSelected(detailed)
      }
      if (
        isCustom &&
        canEditOrder &&
        !isTailor &&
        latestOrder.orderType !== "FABRIC_ONLY" &&
        row.status !== "DELIVERED" &&
        row.status !== "CANCELLED"
      ) {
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
    setActingKey("tailor:claim")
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
      setActingKey(null)
    }
  }

  const handleReadyStatusChange = async (orderId: string, nextStatus: string) => {
    if (!canEditOrder) return
    setActingKey(`ready:${nextStatus}`)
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
      setActingKey(null)
    }
  }

  const handleAdminCustomStatusChange = async (orderId: string, nextStatus: string) => {
    if (!canEditOrder) return
    setActingKey(`custom:${nextStatus}`)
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
      setActingKey(null)
    }
  }

  const handleAssignTailor = async (
    orderId: string,
    opts?: { tailorId?: string; cutterId?: string; assignMode?: "TAILOR" | "CUTTER" },
  ) => {
    if (!canEditOrder) return
    if (!opts?.cutterId && !opts?.tailorId) {
      Alert.alert("Select Staff", "Please choose a cutter or tailor first.")
      return
    }
    const key = opts?.cutterId ? `cutter:${opts.cutterId}` : `tailor:${opts.tailorId}`
    setActingKey(key)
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
      setActingKey(null)
    }
  }

  const handleCollectOrderPayment = async (orderId: string, amount: number) => {
    if (!canEditOrder || amount <= 0) return
    setCollectingPayment(true)
    try {
      const res = await ctx.authFetch(`/api/admin/custom-orders/${orderId}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; autoCompleted?: boolean }
      if (!res.ok) {
        const msg = json.error || "Failed to record payment."
        ctx.showToast?.(msg, "error")
        Alert.alert("Payment Failed", msg)
        return
      }
      ctx.showToast?.(
        json.autoCompleted ? "Paid! Fabric-Only order marked COMPLETED." : "Balance payment recorded.",
        "success",
      )
      const dRes = await ctx.authFetch(`/api/admin/custom-orders/${orderId}`)
      if (dRes.ok) {
        setSelected((await dRes.json()) as OrderRecord)
      }
      await loadList()
    } finally {
      setCollectingPayment(false)
    }
  }

  const handleTailorProgress = async (orderId: string, nextStatus: "CUTTING_COMPLETED" | "STITCHING" | "COMPLETED") => {
    if (!canEditTailorQueue) return
    setActingKey(`progress:${nextStatus}`)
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
      setActingKey(null)
    }
  }

  const handleQuickAddCustomer = async () => {
    if (!qcName.trim() || !qcPhone.trim()) {
      ctx.showToast?.("Name and 10-digit mobile number are required.", "error")
      return
    }
    setQcSaving(true)
    try {
      const res = await ctx.authFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: qcName.trim(),
          ...(qcEmail.trim() ? { email: qcEmail.trim().toLowerCase() } : {}),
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

  const matchOrderDefaultMeasForSvc = useCallback(
    (svc: ServiceChoice | undefined): string => {
      if (pendingMeasId && measurements.some((m) => m.id === pendingMeasId)) {
        return pendingMeasId
      }
      if (!svc || measurements.length === 0) return ""
      const tokensList = `${svc.name} ${svc.key}`
        .toLowerCase()
        .split(/[\s/-]+/)
        .filter((t) => t.length >= 3)
      const matched =
        measurements.find((m) => tokensList.some((tok) => m.name.toLowerCase().includes(tok))) ||
        measurements.find((m) => m.isVerified !== false) ||
        measurements[0]
      return matched?.id || ""
    },
    [measurements, pendingMeasId],
  )

  useEffect(() => {
    setMeasByItem((prev) => {
      const next: Record<string, MobileItemMeasState> = {}
      let changed = false
      for (const it of orderItems) {
        const svc = serviceOptions.find((s) => s.key === it.serviceKey)
        const needsMeas =
          it.orderType !== "FABRIC_ONLY" &&
          Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
        if (!needsMeas || !svc) continue
        if (prev[it.clientId]) {
          const cur = prev[it.clientId]
          if (
            cur.mode === "EXISTING" &&
            cur.existingMeasurementId &&
            measurements.length > 0 &&
            !measurements.some((m) => m.id === cur.existingMeasurementId)
          ) {
            const fbId = matchOrderDefaultMeasForSvc(svc)
            next[it.clientId] = {
              ...cur,
              mode: fbId ? "EXISTING" : "NEW",
              existingMeasurementId: fbId,
            }
            changed = true
          } else {
            next[it.clientId] = cur
          }
        } else {
          const defId = matchOrderDefaultMeasForSvc(svc)
          next[it.clientId] = {
            mode: defId ? "EXISTING" : "NEW",
            existingMeasurementId: defId,
            profileName: `${svc.name} Fit`,
            notes: "",
            values: {},
          }
          changed = true
        }
      }
      if (!changed && Object.keys(next).length === Object.keys(prev).length) return prev
      return next
    })
  }, [orderItems, serviceOptions, measurements, matchOrderDefaultMeasForSvc])

  const itemsNeedingOrderMeas = useMemo(
    () =>
      orderItems.filter((it) => {
        if (it.orderType === "FABRIC_ONLY") return false
        const svc = serviceOptions.find((s) => s.key === it.serviceKey)
        return Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
      }),
    [orderItems, serviceOptions],
  )

  const orderBreakdowns = useMemo(
    () =>
      orderItems.map((it) => {
        const svc = serviceOptions.find((s) => s.key === it.serviceKey)
        const fab = fabricOptions.find((f) => f.id === it.fabricOptionId)
        const qty = parseOrderPosInt(it.quantityText) ?? 1
        const meters = Number.isFinite(Number(it.metersText)) && Number(it.metersText) > 0 ? Number(it.metersText) : 0
        const includeStitching = it.orderType !== "FABRIC_ONLY"
        const includeFabric = it.orderType !== "STITCHING_ONLY"
        const stitchUnit = includeStitching ? svc?.customerPrice ?? 0 : 0
        const srUnit = includeStitching ? it.specialRequirements.reduce((s, r) => s + (r.extraPrice || 0), 0) : 0
        const stitchTotal = Math.round(stitchUnit * qty * 100) / 100
        const srTotal = Math.round(srUnit * qty * 100) / 100
        const catalogFabricTotal = includeFabric && fab ? Math.round(fab.sellRatePerMeter * meters * 100) / 100 : 0
        const customParsed =
          it.fabricPriceManuallyEdited && it.customFabricPriceText.trim() !== ""
            ? Number(it.customFabricPriceText)
            : NaN
        const fabricTotal =
          includeFabric && fab
            ? Number.isFinite(customParsed) && customParsed >= 0
              ? Math.round(customParsed * 100) / 100
              : catalogFabricTotal
            : 0
        const fabricAdjustment = Math.round((fabricTotal - catalogFabricTotal) * 100) / 100
        const itemTotal = Math.round((stitchTotal + srTotal + fabricTotal) * 100) / 100
        return {
          item: it,
          service: svc,
          fabric: fab,
          qty,
          meters,
          previewUrl: resolveOrderPreviewUrl(svc, it.orderType, fab),
          stitchUnit,
          stitchTotal,
          srTotal,
          catalogFabricTotal,
          fabricAdjustment,
          fabricTotal,
          itemTotal,
        }
      }),
    [orderItems, serviceOptions, fabricOptions],
  )

  const orderFinancials = useMemo(() => {
    const subtotal = Math.round(orderBreakdowns.reduce((s, b) => s + b.itemTotal, 0) * 100) / 100
    const dParsed = parseOrderNonNeg(discountText)
    const aParsed = parseOrderNonNeg(additionalChargesText)
    const advParsed = parseOrderNonNeg(advancePaymentText)
    const discount = dParsed ?? 0
    const additionalCharges = aParsed ?? 0
    const grandTotal = Math.max(0, Math.round((subtotal + additionalCharges - discount) * 100) / 100)
    const advance = advParsed ?? 0
    const remainingBalance = Math.max(0, Math.round((grandTotal - advance) * 100) / 100)
    return {
      subtotal,
      discount,
      additionalCharges,
      grandTotal,
      advance,
      remainingBalance,
      discountInvalid: dParsed === null || discount > subtotal + additionalCharges,
      additionalInvalid: aParsed === null,
      advanceInvalid: advParsed === null || advance > grandTotal,
    }
  }, [orderBreakdowns, discountText, additionalChargesText, advancePaymentText])

  const getOrderTab1Err = () => {
    if (!orderCustomerId) return "Please select an existing customer or add a new one."
    const hasAnyAddr = [addressLine1, addressCity, addressState, addressPostalCode].some((v) => v.trim().length > 0)
    if (
      hasAnyAddr &&
      (!addressLine1.trim() ||
        !addressCity.trim() ||
        !addressState.trim() ||
        !addressPostalCode.trim() ||
        !addressCountry.trim())
    ) {
      return "Complete all address fields or leave all blank."
    }
    return ""
  }

  const getOrderTab2Err = () => {
    if (orderItems.length === 0) return "Select at least one tailoring service."
    for (let i = 0; i < orderItems.length; i += 1) {
      const it = orderItems[i]
      const svc = serviceOptions.find((s) => s.key === it.serviceKey)
      const label = svc?.name || `Item #${i + 1}`
      if (parseOrderPosInt(it.quantityText) === null) {
        return `Enter a valid whole number quantity (min 1) for ${label}.`
      }
      if (it.orderType === "FABRIC_AND_STITCHING" || it.orderType === "FABRIC_ONLY") {
        const fab = fabricOptions.find((f) => f.id === it.fabricOptionId)
        if (!fab) return `Select a shop fabric for ${label}.`
        const m = Number(it.metersText)
        if (!Number.isFinite(m) || m <= 0) return `Enter valid fabric meters (> 0) for ${label}.`
        if (m > fab.stockMeters) return `Requested ${m.toFixed(2)}m exceeds stock (${fab.stockMeters.toFixed(2)}m) for ${fab.name}.`
        if (it.fabricPriceManuallyEdited && it.customFabricPriceText.trim() !== "") {
          const cp = Number(it.customFabricPriceText)
          if (!Number.isFinite(cp) || cp < 0) return `Enter a valid fabric price (0 or positive) for ${label}.`
        }
      }
    }
    if (!deliveryDate.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate.trim())) {
      return "Enter expected delivery date (YYYY-MM-DD)."
    }
    if (deliveryDate.trim() < getOrderTodayIso()) {
      return "Delivery date cannot be in the past."
    }
    return ""
  }

  const getOrderTab3Err = () => {
    for (const it of itemsNeedingOrderMeas) {
      const svc = serviceOptions.find((s) => s.key === it.serviceKey)
      const st = measByItem[it.clientId]
      const label = svc?.name || "Service"
      if (!st) return `Configure measurements for ${label}.`
      if (st.mode === "EXISTING") {
        if (!st.existingMeasurementId) return `Select a saved measurement profile (or enter a new one) for ${label}.`
      } else {
        if (!st.profileName.trim()) return `Enter measurement profile name for ${label}.`
        for (const f of svc?.measurementFields || []) {
          const raw = st.values[f.key]?.trim() || ""
          if (f.required && !raw) return `Measurement "${f.label}" is required for ${label}.`
          if (raw) {
            const n = Number(raw)
            if (!Number.isFinite(n) || n <= 0) return `Enter a valid positive number for "${f.label}" in ${label}.`
          }
        }
      }
    }
    return ""
  }

  const getOrderTab4Err = () => {
    if (orderFinancials.additionalInvalid) return "Additional charges must be zero or positive."
    if (orderFinancials.discountInvalid) return "Discount cannot exceed Subtotal + Additional Charges."
    if (orderFinancials.advanceInvalid) return "Advance payment cannot exceed Grand Total."
    return ""
  }

  const navigateOrderStep = (target: 1 | 2 | 3 | 4) => {
    if (target <= orderWizardStep) {
      setOrderWizardStep(target)
      return
    }
    if (target >= 2) {
      const e1 = getOrderTab1Err()
      if (e1) {
        Alert.alert("Select Customer", e1)
        setOrderWizardStep(1)
        return
      }
    }
    if (target >= 3) {
      const e2 = getOrderTab2Err()
      if (e2) {
        Alert.alert("Order Details", e2)
        setOrderWizardStep(2)
        return
      }
    }
    if (target >= 4) {
      const e3 = getOrderTab3Err()
      if (e3) {
        Alert.alert("Measurements", e3)
        setOrderWizardStep(3)
        return
      }
    }
    setOrderWizardStep(target)
  }

  const handleSubmitCreateOrder = async () => {
    const e1 = getOrderTab1Err()
    if (e1) {
      Alert.alert("Select Customer", e1)
      setOrderWizardStep(1)
      return
    }
    const e2 = getOrderTab2Err()
    if (e2) {
      Alert.alert("Order Details", e2)
      setOrderWizardStep(2)
      return
    }
    const e3 = getOrderTab3Err()
    if (e3) {
      Alert.alert("Measurements", e3)
      setOrderWizardStep(3)
      return
    }
    const e4 = getOrderTab4Err()
    if (e4) {
      Alert.alert("Calculation & Summary", e4)
      setOrderWizardStep(4)
      return
    }

    setSubmittingOrder(true)
    try {
      const resolvedMeasIds = new Map<string, string>()
      for (const it of itemsNeedingOrderMeas) {
        const st = measByItem[it.clientId]
        if (!st) continue
        if (st.mode === "EXISTING" && st.existingMeasurementId) {
          resolvedMeasIds.set(it.clientId, st.existingMeasurementId)
          continue
        }
        const svc = serviceOptions.find((s) => s.key === it.serviceKey)
        const measurementData = Object.entries(st.values || {}).reduce<Record<string, number | string | null>>((acc, [k, v]) => {
          if (!v?.trim()) return acc
          const n = Number(v)
          acc[k] = Number.isFinite(n) ? n : v.trim()
          return acc
        }, {})
        const mRes = await ctx.authFetch(`/api/admin/users/${orderCustomerId}/measurements`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceKey: it.serviceKey,
            name: st.profileName.trim(),
            notes: st.notes.trim() || undefined,
            measurementType: svc?.measurementType || undefined,
            measurementData,
          }),
        })
        const mData = (await mRes.json().catch(() => ({}))) as { id?: string; error?: string }
        if (!mRes.ok || !mData.id) {
          ctx.showToast?.(mData.error || `Failed to save measurement for ${svc?.name || "item"}.`, "error")
          return
        }
        resolvedMeasIds.set(it.clientId, mData.id)
      }

      const hasTailoring = orderItems.some((it) => it.orderType !== "FABRIC_ONLY")
      const res = await ctx.authFetch("/api/admin/custom-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: orderCustomerId,
          cutterId: hasTailoring && selectedCutterId ? selectedCutterId : undefined,
          tailorId: hasTailoring && selectedTailorId ? selectedTailorId : undefined,
          deliveryDate: deliveryDate.trim(),
          discount: orderFinancials.discount,
          additionalCharges: orderFinancials.additionalCharges,
          advanceAmount: orderFinancials.advance,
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
            const svc = serviceOptions.find((s) => s.key === it.serviceKey)
            const fab = fabricOptions.find((f) => f.id === it.fabricOptionId)
            const qty = parseOrderPosInt(it.quantityText) ?? 1
            const isFab = it.orderType === "FABRIC_AND_STITCHING" || it.orderType === "FABRIC_ONLY"
            return {
              serviceKey: it.serviceKey,
              orderType: it.orderType,
              measurementId: it.orderType === "FABRIC_ONLY" ? null : resolvedMeasIds.get(it.clientId) || null,
              quantity: qty,
              fabricMode:
                it.orderType === "STITCHING_ONLY"
                  ? it.fabricImageUrl
                    ? "WITH_OWN_FABRIC"
                    : "WITHOUT_FABRIC"
                  : "WITH_SHOP_FABRIC",
              clothType: isFab ? fab?.clothType : it.clothType || "CUSTOM",
              fabricOptionId: isFab ? it.fabricOptionId : undefined,
              fabricMeters: isFab ? Number(it.metersText) || 0 : undefined,
              fabricConsumptionMode: isFab ? "TOTAL" : undefined,
              customFabricPrice:
                isFab && it.fabricPriceManuallyEdited && it.customFabricPriceText.trim() !== ""
                  ? Number(it.customFabricPriceText)
                  : undefined,
              fabricImage: it.fabricImageUrl || resolveOrderPreviewUrl(svc, it.orderType, fab),
              specialRequirements:
                it.orderType !== "FABRIC_ONLY" && it.specialRequirements.length > 0 ? it.specialRequirements : undefined,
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
      setOrderItems([])
      setSelectedCutterId("")
      setSelectedTailorId("")
      await loadList(true)
    } finally {
      setSubmittingOrder(false)
    }
  }

  const activeOrderFilterCount = useMemo(() => {
    let count = 0
    if (orderTypeFilter !== "ALL") count += 1
    if (sortBy !== "newest") count += 1
    if (datePreset !== "ALL") count += 1
    return count
  }, [datePreset, orderTypeFilter, sortBy])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const { from, to } = getPresetDateBounds(datePreset, customFrom, customTo)
    const list = rows.filter((r) => {
      if (statusFilter !== "ALL" && (r.status || "").toUpperCase() !== statusFilter) return false
      if (isCustom && orderTypeFilter !== "ALL" && (r.orderType || "STITCHING_ONLY") !== orderTypeFilter) {
        return false
      }
      if (from || to) {
        const dt = r.createdAt ? new Date(r.createdAt) : null
        if (!dt || Number.isNaN(dt.getTime())) return false
        if (from && dt < from) return false
        if (to && dt > to) return false
      }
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

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      }
      if (sortBy === "amount_desc") {
        return Number(b.totalAmount ?? b.price ?? 0) - Number(a.totalAmount ?? a.price ?? 0)
      }
      if (sortBy === "amount_asc") {
        return Number(a.totalAmount ?? a.price ?? 0) - Number(b.totalAmount ?? b.price ?? 0)
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })
    return sorted
  }, [customFrom, customTo, datePreset, isCustom, orderTypeFilter, rows, search, sortBy, statusFilter])

  const filterList = ["ALL", ...(isCustom ? CUSTOM_STATUSES : READY_STATUSES)]

  // Separate Order Detail Sub-Page
  if (selected) {
    const code =
      selected.orderCode ||
      selected.orderNumber ||
      (isCustom ? `ST-${selected.id.slice(-6).toUpperCase()}` : `Order #${selected.id.slice(-6).toUpperCase()}`)
    const isFabricOnlyOrder = isCustom && selected.orderType === "FABRIC_ONLY"
    const showWorkshopAssignTab =
      isCustom &&
      !isTailor &&
      canEditOrder &&
      !isFabricOnlyOrder &&
      selected.status !== "DELIVERED" &&
      selected.status !== "CANCELLED"
    const activeDetailTab = showWorkshopAssignTab ? orderDetailTab : "overview"
    const totalAmt = Number(selected.totalAmount ?? selected.price ?? 0)
    const paidAmt = selected.payment?.status === "COMPLETED" ? Number(selected.payment.amount || 0) : Number(selected.advancePaid || 0)
    const balanceDue = Math.max(0, Math.round((totalAmt - paidAmt) * 100) / 100)

    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={code}
          subtitle={selected.stitchingService || selected.customer?.name || "Order Details"}
          onBack={() => setSelected(null)}
          rightAction={<StatusPill status={selected.status} />}
        />

        {detailLoading ? <ActivityIndicator color={tokens.accent} /> : null}

        {isFabricOnlyOrder ? (
          <View
            style={{
              borderWidth: 1,
              borderColor: "#16A34A",
              backgroundColor: "rgba(22,163,74,0.08)",
              borderRadius: tokens.radius,
              padding: 12,
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#15803D" }}>
              Fabric-Only Sale — No Cutter or Tailor Needed
            </Text>
            <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
              Workshop assignment is disabled for fabric-only orders. Full payment marks the order Completed automatically.
            </Text>
            {canEditOrder && balanceDue > 0 && selected.status !== "CANCELLED" ? (
              <AnimatedPressable
                disabled={collectingPayment}
                onPress={() => void handleCollectOrderPayment(selected.id, balanceDue)}
                style={[styles.fullBtn, { backgroundColor: "#16A34A", borderRadius: tokens.radius - 2 }]}
              >
                {collectingPayment ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                  {collectingPayment ? "Recording Payment..." : `Collect Balance (Rs. ${balanceDue.toLocaleString("en-IN")})`}
                </Text>
              </AnimatedPressable>
            ) : null}
          </View>
        ) : null}

        {showWorkshopAssignTab ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => setOrderDetailTab("overview")}
              style={[
                styles.actionChip,
                {
                  flex: 1,
                  alignItems: "center",
                  backgroundColor: activeDetailTab === "overview" ? tokens.primary : tokens.card,
                  borderColor: activeDetailTab === "overview" ? tokens.primary : tokens.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: activeDetailTab === "overview" ? tokens.primaryForeground : tokens.foreground }}>
                Overview &amp; Billing
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setOrderDetailTab("assign")}
              style={[
                styles.actionChip,
                {
                  flex: 1,
                  alignItems: "center",
                  backgroundColor: activeDetailTab === "assign" ? tokens.primary : tokens.card,
                  borderColor: activeDetailTab === "assign" ? tokens.primary : tokens.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: activeDetailTab === "assign" ? tokens.primaryForeground : tokens.foreground }}>
                Workshop Assign
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeDetailTab === "overview" ? (
          <>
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
            <View style={{ borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 8, gap: 6 }}>
              {typeof selected.stitchingPrice === "number" && selected.stitchingPrice > 0 ? (
                <SummaryCalcRow
                  label="Stitching Charge"
                  value={`Rs. ${selected.stitchingPrice.toLocaleString("en-IN")}`}
                />
              ) : null}
              {typeof selected.clothPrice === "number" && selected.clothPrice > 0 ? (
                <SummaryCalcRow
                  label="Fabric Charge"
                  note={
                    selected.fabricPriceAdjustment && selected.fabricPriceAdjustment !== 0
                      ? `Catalog Rs. ${Number(selected.catalogFabricPrice || 0).toLocaleString("en-IN")} (${selected.fabricPriceAdjustment > 0 ? "+" : "-"}Rs. ${Math.abs(selected.fabricPriceAdjustment).toLocaleString("en-IN")})`
                      : undefined
                  }
                  value={`Rs. ${selected.clothPrice.toLocaleString("en-IN")}`}
                />
              ) : null}
              {typeof selected.additionalCharges === "number" && selected.additionalCharges > 0 ? (
                <SummaryCalcRow
                  label="Additional Charges"
                  value={`+ Rs. ${selected.additionalCharges.toLocaleString("en-IN")}`}
                />
              ) : null}
              {typeof selected.discount === "number" && selected.discount > 0 ? (
                <SummaryCalcRow
                  label="Discount"
                  value={`- Rs. ${selected.discount.toLocaleString("en-IN")}`}
                />
              ) : null}
              <SummaryCalcRow
                label="Total Amount"
                value={`Rs. ${totalAmt.toLocaleString("en-IN")}`}
                bold
              />
              {paidAmt > 0 ? (
                <SummaryCalcRow
                  label="Paid Amount"
                  value={`Rs. ${paidAmt.toLocaleString("en-IN")}`}
                />
              ) : null}
              {balanceDue > 0 ? (
                <SummaryCalcRow
                  label="Balance Due"
                  value={`Rs. ${balanceDue.toLocaleString("en-IN")}`}
                  bold
                  accent
                />
              ) : null}
            </View>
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
          {Array.isArray(selected.specialRequirements) && selected.specialRequirements.length > 0 ? (
            <DetailField
              label="Special Requirements"
              value={selected.specialRequirements
                .map((r) => (r.extraPrice && r.extraPrice > 0 ? `${r.name} (+Rs. ${r.extraPrice})` : r.name))
                .join(", ")}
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
                const busyThis = actingKey === `ready:${st}`
                return (
                  <Pressable
                    key={st}
                    disabled={acting || active}
                    onPress={() => void handleReadyStatusChange(selected.id, st)}
                    style={[
                      styles.actionChip,
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                        opacity: acting && !busyThis ? 0.6 : 1,
                      },
                    ]}
                  >
                    {busyThis ? (
                      <ActivityIndicator size="small" color={active ? tokens.primaryForeground : tokens.accent} />
                    ) : null}
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {busyThis ? "Updating..." : st}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}
          </>
        ) : null}

        {activeDetailTab === "assign" && showWorkshopAssignTab ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                {selected.stitchingService || "Custom Garment"} • {code}
              </Text>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                Select cutter and/or tailor below. Assignment details &amp; fabric image are queued cleanly for WhatsApp.
              </Text>
            </View>

            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <Text style={styles.subLabel(tokens)}>1. MASTER CUTTER STAGE</Text>
              <DetailField
                label="Current Cutter"
                value={
                  selected.cutterName
                    ? `${selected.cutterName} (${selected.receivedBackAt ? "Cutting Completed" : "In Cutting"})`
                    : "Not assigned yet"
                }
              />
              {cutters.length === 0 ? (
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>No active cutters configured.</Text>
              ) : (
                <View style={{ gap: 6 }}>
                  {cutters.map((c) => {
                    const isAssignedCutter = selected.cutterId === c.id
                    const busyCutter = actingKey === `cutter:${c.id}`
                    return (
                      <Pressable
                        key={c.id}
                        disabled={acting}
                        onPress={() => void handleAssignTailor(selected.id, { cutterId: c.id, assignMode: "CUTTER" })}
                        style={[
                          styles.lineRow,
                          {
                            borderColor: isAssignedCutter ? tokens.accent : tokens.border,
                            backgroundColor: tokens.background,
                            borderRadius: tokens.radius - 2,
                            opacity: acting && !busyCutter ? 0.65 : 1,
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
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                          {busyCutter ? <ActivityIndicator size="small" color={tokens.accent} /> : null}
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                            {busyCutter ? "Assigning..." : isAssignedCutter ? "Assigned" : "Assign"}
                          </Text>
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
              )}
            </View>

            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <Text style={styles.subLabel(tokens)}>2. MASTER TAILOR STAGE</Text>
              <DetailField
                label="Current Tailor"
                value={selected.assignment?.tailor?.name || "Not assigned yet"}
              />
              {tailors.length === 0 ? (
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>No active tailors configured.</Text>
              ) : (
                <View style={{ gap: 6 }}>
                  {tailors.map((t) => {
                    const isAssignedTailor = selected.assignment?.tailorId === t.id
                    const busyTailor = actingKey === `tailor:${t.id}`
                    return (
                      <Pressable
                        key={t.id}
                        disabled={acting}
                        onPress={() => void handleAssignTailor(selected.id, { tailorId: t.id, assignMode: "TAILOR" })}
                        style={[
                          styles.lineRow,
                          {
                            borderColor: isAssignedTailor ? tokens.accent : tokens.border,
                            backgroundColor: tokens.background,
                            borderRadius: tokens.radius - 2,
                            opacity: acting && !busyTailor ? 0.65 : 1,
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
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                          {busyTailor ? <ActivityIndicator size="small" color={tokens.accent} /> : null}
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                            {busyTailor ? "Assigning..." : isAssignedTailor ? "Assigned" : "Assign"}
                          </Text>
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
              )}
            </View>
          </View>
        ) : null}

        {activeDetailTab === "overview" && isCustom && isAdminOrManager && (selected.status !== "PENDING" || isFabricOnlyOrder) ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>UPDATE CUSTOM ORDER STATUS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(isFabricOnlyOrder ? ["COMPLETED", "DELIVERED", "CANCELLED"] : ["STITCHING", "QC", "COMPLETED", "DELIVERED", "CANCELLED"]).map((st) => {
                const active = selected.status === st
                const busyCustom = actingKey === `custom:${st}`
                return (
                  <Pressable
                    key={st}
                    disabled={acting || active}
                    onPress={() => void handleAdminCustomStatusChange(selected.id, st)}
                    style={[
                      styles.actionChip,
                      {
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                        opacity: acting && !busyCustom ? 0.6 : 1,
                      },
                    ]}
                  >
                    {busyCustom ? (
                      <ActivityIndicator size="small" color={active ? tokens.primaryForeground : tokens.accent} />
                    ) : null}
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {busyCustom ? "Updating..." : st}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {activeDetailTab === "overview" && isCustom && canEditTailorQueue ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {selected.status === "PENDING" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleClaimByScan(selected.id)}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                {actingKey === "tailor:claim" ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  {actingKey === "tailor:claim" ? "Claiming Order..." : "Claim Order to My Queue"}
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
                {actingKey === "progress:CUTTING_COMPLETED" ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Scissors size={15} color="#FFFFFF" />
                )}
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  {actingKey === "progress:CUTTING_COMPLETED" ? "Updating Cutting..." : "Mark Cutting Done"}
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.staffRole !== "CUTTER" && selected.status === "ASSIGNED" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "STITCHING")}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                {actingKey === "progress:STITCHING" ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  {actingKey === "progress:STITCHING" ? "Starting..." : "Start Stitching"}
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.staffRole !== "CUTTER" && selected.status === "STITCHING" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "COMPLETED")}
                style={[styles.fullBtn, { backgroundColor: "#16A34A", borderRadius: tokens.radius }]}
              >
                {actingKey === "progress:COMPLETED" ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  {actingKey === "progress:COMPLETED" ? "Completing..." : "Mark Stitching Completed"}
                </Text>
              </AnimatedPressable>
            ) : null}
          </View>
        ) : null}

        {activeDetailTab === "overview" && isCustom && ctx.onOpenChatOrder && ctx.can("chats", "view") ? (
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
    const hasTailoringItems = orderItems.some((it) => it.orderType !== "FABRIC_ONLY")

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
          subtitle={`Step ${orderWizardStep} of 4 — ${
            orderWizardStep === 1
              ? "Select Customer"
              : orderWizardStep === 2
                ? "Order Details"
                : orderWizardStep === 3
                  ? "Measurements"
                  : "Calculation & Summary"
          }`}
          onBack={() => (orderWizardStep > 1 ? setOrderWizardStep((orderWizardStep - 1) as 1 | 2 | 3 | 4) : setSubView("list"))}
        />

        {/* 4-Tab Bar */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {[
            { step: 1 as const, label: "1. Customer" },
            { step: 2 as const, label: "2. Order" },
            { step: 3 as const, label: "3. Measure" },
            { step: 4 as const, label: "4. Summary" },
          ].map((t) => {
            const active = orderWizardStep === t.step
            const done = orderWizardStep > t.step
            return (
              <Pressable
                key={t.step}
                onPress={() => navigateOrderStep(t.step)}
                style={[
                  styles.actionChip,
                  {
                    flex: 1,
                    minWidth: "22%",
                    alignItems: "center",
                    backgroundColor: active ? tokens.primary : done ? tokens.secondary : tokens.card,
                    borderColor: active ? tokens.primary : done ? tokens.accent : tokens.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 10, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                  {t.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {loadingCreateRefs ? <ActivityIndicator color={tokens.accent} /> : null}

        {/* ================================================================ */}
        {/* TAB 1 — SELECT CUSTOMER & ADDRESS (ONLY SHOWN IN TAB 1)          */}
        {/* ================================================================ */}
        {orderWizardStep === 1 ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.subLabel(tokens)}>SELECT CUSTOMER *</Text>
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
                  <UnderlineInput
                    label="Email (Optional)"
                    value={qcEmail}
                    onChangeText={setQcEmail}
                    placeholder="customer@example.com (optional)"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <UnderlineInput
                    label="Phone *"
                    value={qcPhone}
                    onChangeText={setQcPhone}
                    placeholder="10-digit mobile"
                    keyboardType="phone-pad"
                    rightElement={
                      <ContactPickerButton
                        onSelectContact={(picked) => {
                          setQcPhone(picked.phone)
                          if (!qcName.trim() && picked.name) setQcName(picked.name)
                        }}
                      />
                    }
                  />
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
                  label="Existing Customer"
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
            </View>

            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.subLabel(tokens)}>CONTACT &amp; PICKUP / DELIVERY ADDRESS</Text>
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
                    Saved Addresses ({customerAddresses.length}):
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
              <UnderlineInput
                label="Contact Phone"
                value={contactPhone}
                onChangeText={setContactPhone}
                keyboardType="phone-pad"
                placeholder="Mobile number"
                rightElement={
                  <ContactPickerButton
                    onSelectContact={(picked) => {
                      setContactPhone(picked.phone)
                      if (!contactName.trim() && picked.name) setContactName(picked.name)
                    }}
                  />
                }
              />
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
                  <UnderlineInput
                    label="Postal Code"
                    value={addressPostalCode}
                    onChangeText={(v) => setAddressPostalCode(v.replace(/\D/g, "").slice(0, 6))}
                    keyboardType="number-pad"
                    placeholder="PIN"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <UnderlineInput label="Country" value={addressCountry} onChangeText={setAddressCountry} placeholder="India" />
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 2 — ORDER DETAILS (NO CUSTOMER PII)                          */}
        {/* ================================================================ */}
        {orderWizardStep === 2 ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <View style={{ gap: 4 }}>
              <Text style={styles.subLabel(tokens)}>SELECT TAILORING SERVICES</Text>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                Loaded dynamically from backend — select one or multiple services
              </Text>
            </View>

            <MobileServiceSelector
              services={serviceOptions}
              selectedKeys={orderItems.map((it) => it.serviceKey)}
              onAddService={(svc) => {
                const fullSvc = serviceOptions.find((s) => s.key === svc.key)
                if (fullSvc) setOrderItems((prev) => [...prev, createMobileOrderItem(fullSvc)])
              }}
            />

            {orderItems.map((it, idx) => {
              const svc = serviceOptions.find((s) => s.key === it.serviceKey)
              const selectedFab = fabricOptions.find((f) => f.id === it.fabricOptionId)
              const previewUrl = resolveOrderPreviewUrl(svc, it.orderType, selectedFab)
              const parsedQty = parseOrderPosInt(it.quantityText)
              const perUnitM = svc?.fabricMetersPerUnit && svc.fabricMetersPerUnit > 0 ? svc.fabricMetersPerUnit : 1.5
              const suggestedM = Number((perUnitM * (parsedQty ?? 1)).toFixed(2))
              const showFab = it.orderType === "FABRIC_AND_STITCHING" || it.orderType === "FABRIC_ONLY"
              const metersVal = Number(it.metersText)

              return (
                <View
                  key={it.clientId}
                  style={{
                    borderWidth: 1,
                    borderColor: tokens.border,
                    borderRadius: tokens.radius,
                    backgroundColor: tokens.background,
                    padding: 10,
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                      Item #{idx + 1}: {svc?.name || it.serviceKey}
                    </Text>
                    <Pressable onPress={() => setOrderItems((prev) => prev.filter((r) => r.clientId !== it.clientId))}>
                      <Trash2 size={14} color={tokens.destructive} />
                    </Pressable>
                  </View>

                  {previewUrl ? (
                    <Image
                      source={{ uri: previewUrl }}
                      style={{ width: "100%", height: 130, borderRadius: 8, backgroundColor: tokens.card }}
                      resizeMode="cover"
                    />
                  ) : null}

                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {(
                      [
                        { key: "STITCHING_ONLY", label: "Stitching Only" },
                        { key: "FABRIC_AND_STITCHING", label: "Fabric + Stitching" },
                        { key: "FABRIC_ONLY", label: "Fabric Only" },
                      ] as const
                    ).map((ot) => {
                      const active = it.orderType === ot.key
                      return (
                        <Pressable
                          key={ot.key}
                          onPress={() =>
                            setOrderItems((prev) =>
                              prev.map((r) => {
                                if (r.clientId !== it.clientId) return r
                                const q = parseOrderPosInt(r.quantityText) ?? 1
                                return {
                                  ...r,
                                  orderType: ot.key,
                                  specialRequirements: ot.key === "FABRIC_ONLY" ? [] : r.specialRequirements,
                                  metersText:
                                    ot.key !== "STITCHING_ONLY" && !r.metersManuallyEdited
                                      ? String(Number((perUnitM * q).toFixed(2)))
                                      : r.metersText,
                                }
                              }),
                            )
                          }
                          style={[
                            styles.actionChip,
                            {
                              backgroundColor: active ? tokens.primary : tokens.card,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {ot.label}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>

                  {/* Editable Quantity (clearable while typing) */}
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>QUANTITY *</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Pressable
                        onPress={() => {
                          const cur = parseOrderPosInt(it.quantityText) ?? 1
                          const nextQ = Math.max(1, cur - 1)
                          setOrderItems((prev) =>
                            prev.map((r) =>
                              r.clientId === it.clientId
                                ? {
                                    ...r,
                                    quantityText: String(nextQ),
                                    metersText: !r.metersManuallyEdited
                                      ? String(Number((perUnitM * nextQ).toFixed(2)))
                                      : r.metersText,
                                  }
                                : r,
                            ),
                          )
                        }}
                        style={[styles.actionChip, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                      >
                        <Minus size={14} color={tokens.foreground} />
                      </Pressable>
                      <View style={{ flex: 1 }}>
                        <UnderlineInput
                          label="Service Quantity"
                          value={it.quantityText}
                          onChangeText={(txt) => {
                            const cleaned = txt.replace(/[^0-9]/g, "")
                            const parsed = parseOrderPosInt(cleaned)
                            setOrderItems((prev) =>
                              prev.map((r) =>
                                r.clientId === it.clientId
                                  ? {
                                      ...r,
                                      quantityText: cleaned,
                                      metersText:
                                        parsed !== null && !r.metersManuallyEdited
                                          ? String(Number((perUnitM * parsed).toFixed(2)))
                                          : r.metersText,
                                    }
                                  : r,
                              ),
                            )
                          }}
                          keyboardType="number-pad"
                          placeholder="1"
                        />
                      </View>
                      <Pressable
                        onPress={() => {
                          const cur = parseOrderPosInt(it.quantityText) ?? 1
                          const nextQ = cur + 1
                          setOrderItems((prev) =>
                            prev.map((r) =>
                              r.clientId === it.clientId
                                ? {
                                    ...r,
                                    quantityText: String(nextQ),
                                    metersText: !r.metersManuallyEdited
                                      ? String(Number((perUnitM * nextQ).toFixed(2)))
                                      : r.metersText,
                                  }
                                : r,
                            ),
                          )
                        }}
                        style={[styles.actionChip, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                      >
                        <Plus size={14} color={tokens.foreground} />
                      </Pressable>
                    </View>
                    {parsedQty === null ? (
                      <Text style={{ fontSize: 10, color: tokens.destructive }}>
                        Enter a positive whole number (minimum 1).
                      </Text>
                    ) : null}
                  </View>

                  {showFab ? (
                    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 8 }}>
                      <MobileSearchableSelect
                        label="Select Shop Fabric"
                        required
                        value={it.fabricOptionId}
                        options={fabricOptions
                          .filter((f) => f.stockMeters > 0)
                          .map((f) => ({
                            value: f.id,
                            label: `${f.name} (${f.clothType})`,
                            subtitle: `Rs. ${f.sellRatePerMeter}/m • ${f.stockMeters.toFixed(1)}m in stock`,
                            searchText: `${f.name} ${f.clothType}`,
                          }))}
                        placeholder="Choose shop fabric"
                        modalTitle="Select Shop Fabric"
                        onValueChange={(v) =>
                          setOrderItems((prev) =>
                            prev.map((r) =>
                              r.clientId === it.clientId
                                ? { ...r, fabricOptionId: v, fabricPriceManuallyEdited: false, customFabricPriceText: "" }
                                : r,
                            ),
                          )
                        }
                      />
                      <UnderlineInput
                        label={`Total Fabric Meters (Rule: ${suggestedM}m) *`}
                        value={it.metersText}
                        onChangeText={(txt) =>
                          setOrderItems((prev) =>
                            prev.map((r) =>
                              r.clientId === it.clientId ? { ...r, metersText: txt, metersManuallyEdited: true } : r,
                            ),
                          )
                        }
                        keyboardType="decimal-pad"
                        placeholder={String(suggestedM)}
                      />
                      {selectedFab ? (
                        <View style={{ gap: 4 }}>
                          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                            <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground }}>
                              CUSTOM FABRIC PRICE (RS.)
                            </Text>
                            {it.fabricPriceManuallyEdited ? (
                              <Pressable
                                onPress={() =>
                                  setOrderItems((prev) =>
                                    prev.map((r) =>
                                      r.clientId === it.clientId
                                        ? { ...r, fabricPriceManuallyEdited: false, customFabricPriceText: "" }
                                        : r,
                                    ),
                                  )
                                }
                              >
                                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Reset Catalog Rate</Text>
                              </Pressable>
                            ) : null}
                          </View>
                          <UnderlineInput
                            value={
                              it.fabricPriceManuallyEdited
                                ? it.customFabricPriceText
                                : Number.isFinite(metersVal) && metersVal > 0
                                  ? String(Math.round(selectedFab.sellRatePerMeter * metersVal * 100) / 100)
                                  : ""
                            }
                            onChangeText={(txt) => {
                              if (txt === "" || /^\d*(\.\d*)?$/.test(txt)) {
                                setOrderItems((prev) =>
                                  prev.map((r) =>
                                    r.clientId === it.clientId
                                      ? { ...r, customFabricPriceText: txt, fabricPriceManuallyEdited: true }
                                      : r,
                                  ),
                                )
                              }
                            }}
                            keyboardType="decimal-pad"
                            placeholder="0"
                          />
                          {Number.isFinite(metersVal) && metersVal > 0 ? (() => {
                            const catCost = Math.round(selectedFab.sellRatePerMeter * metersVal * 100) / 100
                            const actualCost =
                              it.fabricPriceManuallyEdited && it.customFabricPriceText !== ""
                                ? Number(it.customFabricPriceText)
                                : catCost
                            const diff = Number.isFinite(actualCost) ? Math.round((actualCost - catCost) * 100) / 100 : 0
                            return (
                              <Text style={{ fontSize: 11, fontWeight: "700", color: diff !== 0 ? "#D97706" : tokens.accent }}>
                                {diff === 0
                                  ? `Catalog Fabric Total: Rs. ${catCost.toLocaleString("en-IN")}`
                                  : `Catalog Rs. ${catCost.toLocaleString("en-IN")} (${diff > 0 ? `+Rs. ${diff}` : `-Rs. ${Math.abs(diff)}`} adjusted)`}
                              </Text>
                            )
                          })() : null}
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <MobileImageUploader
                      label="Customer Own Cloth Photo (Optional)"
                      value={it.fabricImageUrl}
                      onChange={(url) =>
                        setOrderItems((prev) =>
                          prev.map((r) => (r.clientId === it.clientId ? { ...r, fabricImageUrl: url } : r)),
                        )
                      }
                      folder="/tailorhub/custom-orders/fabric"
                      authFetch={ctx.authFetch}
                    />
                  )}

                  {it.orderType !== "FABRIC_ONLY" ? (
                    <View style={{ gap: 6 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                          SPECIAL REQUIREMENTS ({it.specialRequirements.length})
                        </Text>
                        <Pressable onPress={() => setSrQuickForItemId((prev) => (prev === it.clientId ? null : it.clientId))}>
                          <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>
                            {srQuickForItemId === it.clientId ? "Close" : "+ Add New"}
                          </Text>
                        </Pressable>
                      </View>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                        {specialReqOptions.map((sr) => {
                          const picked = it.specialRequirements.some((r) => r.id === sr.id)
                          return (
                            <Pressable
                              key={sr.id}
                              onPress={() =>
                                setOrderItems((prev) =>
                                  prev.map((row) =>
                                    row.clientId === it.clientId
                                      ? {
                                          ...row,
                                          specialRequirements: picked
                                            ? row.specialRequirements.filter((x) => x.id !== sr.id)
                                            : [...row.specialRequirements, { id: sr.id, name: sr.name, extraPrice: sr.extraPrice || 0 }],
                                        }
                                      : row,
                                  ),
                                )
                              }
                              style={[
                                styles.actionChip,
                                {
                                  backgroundColor: picked ? tokens.primary : tokens.card,
                                  borderColor: picked ? tokens.primary : tokens.border,
                                },
                              ]}
                            >
                              <Text style={{ fontSize: 11, fontWeight: "600", color: picked ? tokens.primaryForeground : tokens.foreground }}>
                                {sr.name}{sr.extraPrice > 0 ? ` (+Rs.${sr.extraPrice})` : ""}
                              </Text>
                            </Pressable>
                          )
                        })}
                      </View>
                      {srQuickForItemId === it.clientId ? (
                        <View style={{ gap: 6, borderWidth: 1, borderColor: tokens.accent, borderRadius: 8, padding: 8 }}>
                          <UnderlineInput label="Requirement Name *" value={srQuickName} onChangeText={setSrQuickName} placeholder="e.g. Piping" />
                          <UnderlineInput label="Extra Charge (Rs.)" value={srQuickPrice} onChangeText={setSrQuickPrice} keyboardType="numeric" placeholder="0" />
                          <AnimatedPressable
                            disabled={savingQuickSr}
                            onPress={() =>
                              void (async () => {
                                if (!srQuickName.trim()) return
                                setSavingQuickSr(true)
                                try {
                                  const sRes = await ctx.authFetch("/api/admin/special-requirements", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ name: srQuickName.trim(), extraPrice: Number(srQuickPrice) || 0, isActive: true }),
                                  })
                                  const created = (await sRes.json().catch(() => null)) as SpecialRequirementChoice | null
                                  if (sRes.ok && created?.id) {
                                    setSpecialReqOptions((prev) => [...prev, created])
                                    setOrderItems((prev) =>
                                      prev.map((row) =>
                                        row.clientId === it.clientId
                                          ? {
                                              ...row,
                                              specialRequirements: [...row.specialRequirements, { id: created.id, name: created.name, extraPrice: created.extraPrice || 0 }],
                                            }
                                          : row,
                                      ),
                                    )
                                    setSrQuickForItemId(null)
                                    setSrQuickName("")
                                    setSrQuickPrice("0")
                                  }
                                } finally {
                                  setSavingQuickSr(false)
                                }
                              })()
                            }
                            style={[styles.actionChip, { alignSelf: "flex-start", backgroundColor: tokens.primary, borderColor: tokens.primary }]}
                          >
                            {savingQuickSr ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primaryForeground }}>
                              {savingQuickSr ? "Saving..." : "Save & Pick"}
                            </Text>
                          </AnimatedPressable>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <UnderlineInput
                    label="Item Notes (Optional)"
                    value={it.notes}
                    onChangeText={(txt) =>
                      setOrderItems((prev) =>
                        prev.map((r) => (r.clientId === it.clientId ? { ...r, notes: txt } : r)),
                      )
                    }
                    placeholder="Instructions..."
                  />
                </View>
              )
            })}

            <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 10 }}>
              <UnderlineInput
                label="Expected Delivery Date (YYYY-MM-DD) *"
                value={deliveryDate}
                onChangeText={setDeliveryDate}
                placeholder="YYYY-MM-DD"
              />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[3, 7, 14, 30].map((d) => {
                  const iso = addOrderDaysIso(d)
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setDeliveryDate(iso)}
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: deliveryDate === iso ? tokens.primary : tokens.card,
                          borderColor: deliveryDate === iso ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 10, fontWeight: "700", color: deliveryDate === iso ? tokens.primaryForeground : tokens.foreground }}>
                        +{d} Days ({iso})
                      </Text>
                    </Pressable>
                  )
                })}
              </View>

              {hasTailoringItems ? (
                <View style={{ gap: 8, marginTop: 4 }}>
                  <MobileSearchableSelect
                    label="Assign Cutter (Optional)"
                    value={selectedCutterId}
                    options={cutterSelectOptions}
                    placeholder="Assign cutter later"
                    modalTitle="Assign Cutter"
                    searchPlaceholder="Search active cutters..."
                    allowClear
                    clearLabel="Assign Later"
                    onValueChange={setSelectedCutterId}
                  />
                  <MobileSearchableSelect
                    label="Assign Tailor (Optional)"
                    value={selectedTailorId}
                    options={tailorSelectOptions}
                    placeholder="Assign tailor later"
                    modalTitle="Assign Tailor"
                    searchPlaceholder="Search active tailors..."
                    allowClear
                    clearLabel="Assign Later"
                    onValueChange={setSelectedTailorId}
                  />
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 3 — MEASUREMENTS (BACKEND-DRIVEN, NO CUSTOMER PII)           */}
        {/* ================================================================ */}
        {orderWizardStep === 3 ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            {loadingMeasurements ? (
              <ActivityIndicator color={tokens.accent} style={{ marginVertical: 14 }} />
            ) : itemsNeedingOrderMeas.length === 0 ? (
              <View style={{ padding: 12, alignItems: "center", gap: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                  No Measurements Required
                </Text>
                <Text style={{ fontSize: 11, color: tokens.mutedForeground, textAlign: "center" }}>
                  All selected items are Fabric Only. Tap Next to view Calculation &amp; Summary.
                </Text>
              </View>
            ) : (
              itemsNeedingOrderMeas.map((it, idx) => {
                const svc = serviceOptions.find((s) => s.key === it.serviceKey)
                const fields = svc?.measurementFields || []
                const st = measByItem[it.clientId] || {
                  mode: measurements.length > 0 ? "EXISTING" : "NEW",
                  existingMeasurementId: measurements[0]?.id || "",
                  profileName: `${svc?.name || "Garment"} Fit`,
                  notes: "",
                  values: {},
                }
                const qty = parseOrderPosInt(it.quantityText) ?? 1

                return (
                  <View
                    key={it.clientId}
                    style={{
                      borderWidth: 1,
                      borderColor: tokens.border,
                      backgroundColor: tokens.background,
                      borderRadius: tokens.radius,
                      padding: 10,
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Ruler size={14} color={tokens.accent} />
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                        #{idx + 1} {svc?.name || it.serviceKey} • Qty: {qty}
                      </Text>
                    </View>

                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {measurements.length > 0 ? (
                        <Pressable
                          onPress={() =>
                            setMeasByItem((prev) => ({
                              ...prev,
                              [it.clientId]: {
                                ...st,
                                mode: "EXISTING",
                                existingMeasurementId: st.existingMeasurementId || matchOrderDefaultMeasForSvc(svc),
                              },
                            }))
                          }
                          style={[
                            styles.actionChip,
                            {
                              backgroundColor: st.mode === "EXISTING" ? tokens.primary : tokens.card,
                              borderColor: st.mode === "EXISTING" ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: st.mode === "EXISTING" ? tokens.primaryForeground : tokens.foreground }}>
                            Saved Profile ({measurements.length})
                          </Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        onPress={() =>
                          setMeasByItem((prev) => ({
                            ...prev,
                            [it.clientId]: { ...st, mode: "NEW" },
                          }))
                        }
                        style={[
                          styles.actionChip,
                          {
                            backgroundColor: st.mode === "NEW" ? tokens.primary : tokens.card,
                            borderColor: st.mode === "NEW" ? tokens.primary : tokens.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: st.mode === "NEW" ? tokens.primaryForeground : tokens.foreground }}>
                          Enter New
                        </Text>
                      </Pressable>
                    </View>

                    {st.mode === "EXISTING" && measurements.length > 0 ? (
                      <MobileSearchableSelect
                        label="Saved Measurement Profile *"
                        value={st.existingMeasurementId}
                        options={measurementSelectOptions}
                        placeholder="Select saved measurement"
                        modalTitle="Pick Measurement Profile"
                        onValueChange={(val) =>
                          setMeasByItem((prev) => ({
                            ...prev,
                            [it.clientId]: { ...st, mode: "EXISTING", existingMeasurementId: val },
                          }))
                        }
                      />
                    ) : (
                      <View style={{ gap: 8 }}>
                        <UnderlineInput
                          label="Profile Name *"
                          value={st.profileName}
                          onChangeText={(txt) =>
                            setMeasByItem((prev) => ({
                              ...prev,
                              [it.clientId]: { ...st, mode: "NEW", profileName: txt },
                            }))
                          }
                          placeholder={`${svc?.name || "Garment"} Fit`}
                        />
                        {fields.map((field) => (
                          <UnderlineInput
                            key={field.key}
                            label={`${field.label}${field.unit ? ` (${field.unit})` : ""}${field.required ? " *" : ""}`}
                            value={st.values[field.key] || ""}
                            onChangeText={(val) =>
                              setMeasByItem((prev) => ({
                                ...prev,
                                [it.clientId]: {
                                  ...st,
                                  mode: "NEW",
                                  values: { ...st.values, [field.key]: val },
                                },
                              }))
                            }
                            keyboardType="decimal-pad"
                            placeholder={`Enter ${field.label}`}
                          />
                        ))}
                        <UnderlineInput
                          label="Measurement Notes (Optional)"
                          value={st.notes}
                          onChangeText={(txt) =>
                            setMeasByItem((prev) => ({
                              ...prev,
                              [it.clientId]: { ...st, mode: "NEW", notes: txt },
                            }))
                          }
                          placeholder="Optional fit notes"
                        />
                      </View>
                    )}
                  </View>
                )
              })
            )}
          </View>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 4 — CALCULATION & SUMMARY (NO CUSTOMER PII)                  */}
        {/* ================================================================ */}
        {orderWizardStep === 4 ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={styles.subLabel(tokens)}>ORDER ITEMS ({orderBreakdowns.length})</Text>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>
                  Delivery: {deliveryDate}
                </Text>
              </View>

              {orderBreakdowns.map((b, idx) => {
                const showStitch = b.item.orderType !== "FABRIC_ONLY"
                const showFab = b.item.orderType !== "STITCHING_ONLY"
                return (
                  <View
                    key={b.item.clientId}
                    style={{
                      borderWidth: 1,
                      borderColor: tokens.border,
                      backgroundColor: tokens.background,
                      borderRadius: tokens.radius,
                      padding: 10,
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      {b.previewUrl ? (
                        <Image
                          source={{ uri: b.previewUrl }}
                          style={{ width: 46, height: 46, borderRadius: 6, backgroundColor: tokens.card }}
                        />
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                          #{idx + 1} {b.service?.name || b.item.serviceKey}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          {b.item.orderType === "STITCHING_ONLY"
                            ? "Stitching Only"
                            : b.item.orderType === "FABRIC_AND_STITCHING"
                              ? "Fabric + Stitching"
                              : "Fabric Only"}{" "}
                          • Qty: {b.qty}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                        Rs. {b.itemTotal.toLocaleString("en-IN")}
                      </Text>
                    </View>
                    {showStitch ? (
                      <SummaryCalcRow
                        label={`Stitching (${b.qty} × Rs. ${b.stitchUnit.toLocaleString("en-IN")})`}
                        value={`Rs. ${b.stitchTotal.toLocaleString("en-IN")}`}
                      />
                    ) : null}
                    {showFab && b.fabric ? (
                      <SummaryCalcRow
                        label={`Fabric (${b.fabric.name}, ${b.meters}m)`}
                        note={
                          b.fabricAdjustment !== 0
                            ? `Catalog Rs. ${b.catalogFabricTotal.toLocaleString("en-IN")} (${b.fabricAdjustment > 0 ? "+" : "-"}Rs. ${Math.abs(b.fabricAdjustment).toLocaleString("en-IN")})`
                            : undefined
                        }
                        value={`Rs. ${b.fabricTotal.toLocaleString("en-IN")}`}
                      />
                    ) : null}
                    {showStitch && b.srTotal > 0 ? (
                      <SummaryCalcRow
                        label="Special Requirements"
                        value={`Rs. ${b.srTotal.toLocaleString("en-IN")}`}
                      />
                    ) : null}
                  </View>
                )
              })}
            </View>

            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <Text style={styles.subLabel(tokens)}>ORDER SUMMARY &amp; PAYMENT</Text>
              <UnderlineInput
                label="Discount (Rs.)"
                value={discountText}
                onChangeText={setDiscountText}
                keyboardType="decimal-pad"
                placeholder="0"
              />
              <UnderlineInput
                label="Additional Charges (Rs.)"
                value={additionalChargesText}
                onChangeText={setAdditionalChargesText}
                keyboardType="decimal-pad"
                placeholder="0"
              />
              <UnderlineInput
                label="Advance Payment (Rs.)"
                value={advancePaymentText}
                onChangeText={setAdvancePaymentText}
                keyboardType="decimal-pad"
                placeholder="0"
              />

              <View style={{ borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 10, gap: 6 }}>
                <SummaryCalcRow label="Subtotal" value={`Rs. ${orderFinancials.subtotal.toLocaleString("en-IN")}`} />
                <SummaryCalcRow
                  label="Additional Charges"
                  value={`+ Rs. ${orderFinancials.additionalCharges.toLocaleString("en-IN")}`}
                />
                <SummaryCalcRow
                  label="Discount"
                  value={`- Rs. ${orderFinancials.discount.toLocaleString("en-IN")}`}
                />
                <SummaryCalcRow
                  label="Grand Total"
                  value={`Rs. ${orderFinancials.grandTotal.toLocaleString("en-IN")}`}
                  bold
                />
                <SummaryCalcRow
                  label="Advance Payment"
                  value={`Rs. ${orderFinancials.advance.toLocaleString("en-IN")}`}
                />
                <SummaryCalcRow
                  label="Remaining Balance"
                  value={`Rs. ${orderFinancials.remainingBalance.toLocaleString("en-IN")}`}
                  bold
                  accent
                />
              </View>
            </View>
          </View>
        ) : null}

        {/* Bottom 4-Tab Navigation Bar */}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <AnimatedPressable
            disabled={submittingOrder}
            onPress={() =>
              orderWizardStep > 1
                ? navigateOrderStep((orderWizardStep - 1) as 1 | 2 | 3 | 4)
                : setSubView("list")
            }
            style={[styles.fullBtn, { flex: 1, backgroundColor: tokens.secondary, borderWidth: 1, borderColor: tokens.border, borderRadius: tokens.radius }]}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
              {orderWizardStep > 1 ? "Back" : "Cancel"}
            </Text>
          </AnimatedPressable>

          {orderWizardStep < 4 ? (
            <AnimatedPressable
              onPress={() => navigateOrderStep((orderWizardStep + 1) as 1 | 2 | 3 | 4)}
              style={[styles.fullBtn, { flex: 2, backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                {orderWizardStep === 1
                  ? "Next: Order Details"
                  : orderWizardStep === 2
                    ? "Next: Measurements"
                    : "Next: Calculation & Summary"}
              </Text>
            </AnimatedPressable>
          ) : (
            <AnimatedPressable
              disabled={submittingOrder}
              onPress={() => void handleSubmitCreateOrder()}
              style={[
                styles.fullBtn,
                {
                  flex: 2,
                  backgroundColor: tokens.primary,
                  borderRadius: tokens.radius,
                  opacity: submittingOrder ? 0.65 : 1,
                },
              ]}
            >
              {submittingOrder ? (
                <ActivityIndicator size="small" color={tokens.primaryForeground} />
              ) : (
                <ShoppingBag size={15} color={tokens.primaryForeground} />
              )}
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                {submittingOrder ? "Booking Order..." : "Confirm & Book Order"}
              </Text>
            </AnimatedPressable>
          )}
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
        rightActions={
          <MobileFilterTriggerButton
            activeCount={activeOrderFilterCount}
            onPress={() => setFilterSheetOpen(true)}
          />
        }
        filters={filterList}
        activeFilter={statusFilter}
        onSelectFilter={setStatusFilter}
        canAdd={canCreateCustomOrder}
        addLabel="Book Order"
        onAdd={canCreateCustomOrder ? () => void openCreateOrderView() : undefined}
      />

      <MobileFilterSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title={isCustom ? "Filter Custom Orders" : "Filter Ready-Made Orders"}
        onReset={() => {
          setStatusFilter("ALL")
          setOrderTypeFilter("ALL")
          setSortBy("newest")
          setDatePreset("ALL")
          setCustomFrom("")
          setCustomTo("")
        }}
      >
        {isCustom ? (
          <FilterChipGroup
            label="Order Type"
            value={orderTypeFilter}
            onChange={setOrderTypeFilter}
            options={[
              { value: "ALL", label: "All Types" },
              { value: "STITCHING_ONLY", label: "Stitching Only" },
              { value: "FABRIC_AND_STITCHING", label: "Fabric + Stitching" },
              { value: "FABRIC_ONLY", label: "Fabric Only" },
            ]}
          />
        ) : null}
        <FilterChipGroup
          label="Sort Orders"
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            { value: "amount_desc", label: "Amount High-Low" },
            { value: "amount_asc", label: "Amount Low-High" },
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
      alignSelf: "flex-start",
      minHeight: 42,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 18,
    },
  }),
  subLabel: (tokens: { mutedForeground: string }) => ({
    fontSize: 11,
    fontWeight: "700" as const,
    color: tokens.mutedForeground,
    letterSpacing: 0.6,
  }),
}
