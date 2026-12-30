"use client"

import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import {
  CalendarClock,
  Check,
  ChevronLeft,
  Layers,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Ruler,
  Scissors,
  Trash2,
  Upload,
  User,
  UserPlus,
} from "lucide-react"
import { openWhatsAppUrl, type WhatsAppLinkItem } from "@/lib/client-whatsapp"
import type { ClothType } from "@prisma/client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DatePicker } from "@/components/ui/date-picker"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { uploadFile, isValidImageFile } from "@/lib/file-upload"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { AddCustomerSheet, type CreatedCustomerResult } from "@/components/admin/add-customer-sheet"
import { CompactServiceSelector } from "@/components/admin/compact-service-selector"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDate } from "@/lib/date-format"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type OrderType = "STITCHING_ONLY" | "FABRIC_AND_STITCHING" | "FABRIC_ONLY"

type Customer = {
  id: string
  name: string
  email: string
  phone?: string | null
}

type MeasurementField = {
  key: string
  label: string
  unit?: string
  required?: boolean
  image?: string | null
}

type MeasurementOption = {
  id: string
  name: string
  isVerified?: boolean
  measurementType?: string | null
}

type ServiceOption = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  measurementType?: string
  measurementFields?: MeasurementField[]
  image?: string | null
  fabricStitchingImage?: string | null
  fabricOnlyImage?: string | null
  fabricMetersPerUnit?: number
  measurementGuideImage?: string | null
}

type FabricOption = {
  id: string
  name: string
  clothType: ClothType
  buyRatePerMeter: number
  sellRatePerMeter: number
  stockMeters: number
  image?: string | null
  description?: string | null
}

type SpecialRequirementChoice = {
  id: string
  name: string
  category?: string | null
  extraPrice: number
}

type TailorChoice = {
  id: string
  name: string
  email: string
  role?: string
  roles?: string[]
  specializations?: string
  isActive?: boolean
}

type CustomerAddressOption = {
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

type OrderItemDraft = {
  clientId: string
  serviceKey: string
  orderType: OrderType
  quantityText: string
  clothType: string
  fabricId: string
  metersText: string
  metersManuallyEdited: boolean
  customFabricPriceText: string
  fabricPriceManuallyEdited: boolean
  fabricImage: string
  specialRequirements: Array<{ id?: string; name: string; extraPrice?: number }>
  notes: string
}

type ItemMeasurementChoice = {
  mode: "EXISTING" | "NEW"
  existingMeasurementId: string
  profileName: string
  notes: string
  values: Record<string, string>
}

const ORDER_TYPE_META: Array<{
  id: OrderType
  title: string
  subtitle: string
}> = [
  {
    id: "STITCHING_ONLY",
    title: "Stitching Only",
    subtitle: "Customer fabric • Stitching charges only",
  },
  {
    id: "FABRIC_AND_STITCHING",
    title: "Fabric + Stitching",
    subtitle: "Shop fabric + tailored stitching",
  },
  {
    id: "FABRIC_ONLY",
    title: "Fabric Only",
    subtitle: "Purchase shop fabric only • No stitching",
  },
]

function makeClientId(prefix = "item") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function createOrderItemDraft(service: ServiceOption): OrderItemDraft {
  const defaultMeters =
    service.fabricMetersPerUnit && service.fabricMetersPerUnit > 0 ? service.fabricMetersPerUnit : 1.5
  return {
    clientId: makeClientId("ord"),
    serviceKey: service.key,
    orderType: "STITCHING_ONLY",
    quantityText: "1",
    clothType: "COTTON",
    fabricId: "",
    metersText: String(Number(defaultMeters.toFixed(2))),
    metersManuallyEdited: false,
    customFabricPriceText: "",
    fabricPriceManuallyEdited: false,
    fabricImage: "",
    specialRequirements: [],
    notes: "",
  }
}

function parsePositiveIntStrict(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return null
  const num = Number.parseInt(trimmed, 10)
  return Number.isInteger(num) && num >= 1 ? num : null
}

function parseNonNegativeFloat(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return 0
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const num = Number(trimmed)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function todayIsoDate() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function getOrderTypeImageUrl(
  service: ServiceOption | undefined,
  orderType: OrderType,
  fabric: FabricOption | undefined,
): string | null {
  if (orderType === "FABRIC_ONLY") {
    return fabric?.image || service?.fabricOnlyImage || service?.image || null
  }
  if (orderType === "FABRIC_AND_STITCHING") {
    return service?.fabricStitchingImage || fabric?.image || service?.image || service?.measurementGuideImage || null
  }
  return service?.image || service?.measurementGuideImage || null
}

function AdminCreateCustomOrderInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialCustomerId = searchParams?.get("customerId") || ""
  const initialMeasurementId = searchParams?.get("measurementId") || ""
  const { can, loading: permsLoading } = usePermissions()
  const canAdd = can("custom_orders", "add")
  const canAddCustomer = can("users", "add")

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [submitting, setSubmitting] = useState(false)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [metaError, setMetaError] = useState("")
  const [loadingMeasurements, setLoadingMeasurements] = useState(false)
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [formError, setFormError] = useState("")

  const [pendingCustomerWa, setPendingCustomerWa] = useState<{
    name: string
    phone?: string
    whatsappUrl?: string
    whatsappMobileUrl?: string
    defaultPassword?: string
  } | null>(null)
  const [createdOrderWaPrompt, setCreatedOrderWaPrompt] = useState<{
    count: number
    firstOrderId?: string
    whatsappLinks: WhatsAppLinkItem[]
  } | null>(null)

  // Dynamic Catalog Data
  const [customers, setCustomers] = useState<Customer[]>([])
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([])
  const [fabricOptions, setFabricOptions] = useState<FabricOption[]>([])
  const [tailorOptions, setTailorOptions] = useState<TailorChoice[]>([])
  const [specialRequirementOptions, setSpecialRequirementOptions] = useState<SpecialRequirementChoice[]>([])

  // Tab 1 State (Customer & Address — ONLY displayed in Tab 1)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialCustomerId)
  const [pendingMeasurementId, setPendingMeasurementId] = useState<string>(initialMeasurementId)
  const [measurementOptions, setMeasurementOptions] = useState<MeasurementOption[]>([])
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddressOption[]>([])
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [addressLine1, setAddressLine1] = useState("")
  const [addressCity, setAddressCity] = useState("")
  const [addressState, setAddressState] = useState("")
  const [addressPostalCode, setAddressPostalCode] = useState("")
  const [addressCountry, setAddressCountry] = useState("India")
  const [addressLatitude, setAddressLatitude] = useState<number | null>(null)
  const [addressLongitude, setAddressLongitude] = useState<number | null>(null)
  const [mapModalOpen, setMapModalOpen] = useState(false)

  // Tab 2 State (Dynamic Order Details)
  const [orderItems, setOrderItems] = useState<OrderItemDraft[]>([])
  const [deliveryDate, setDeliveryDate] = useState("")
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)
  const [srAddForItemId, setSrAddForItemId] = useState<string | null>(null)
  const [srQuickName, setSrQuickName] = useState("")
  const [srQuickPrice, setSrQuickPrice] = useState("0")
  const [savingQuickSr, setSavingQuickSr] = useState(false)
  const [tab2Submitted, setTab2Submitted] = useState(false)

  // Tab 3 State (Dynamic Measurements keyed by item clientId)
  const [measurementsByItem, setMeasurementsByItem] = useState<Record<string, ItemMeasurementChoice>>({})
  const [tab3Submitted, setTab3Submitted] = useState(false)

  // Tab 4 State (Financial Adjustments)
  const [discountText, setDiscountText] = useState("0")
  const [additionalChargesText, setAdditionalChargesText] = useState("0")
  const [advancePaymentText, setAdvancePaymentText] = useState("0")
  const [tab4Submitted, setTab4Submitted] = useState(false)

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true)
    setMetaError("")
    try {
      const [customersResponse, serviceResponse, fabricResponse, tailorsResponse, srResponse] = await Promise.all([
        fetch("/api/admin/users?role=CUSTOMER", { cache: "no-store" }),
        fetch("/api/stitching-services", { cache: "no-store" }),
        fetch("/api/cloth-options", { cache: "no-store" }),
        fetch("/api/admin/tailors?craftRole=ALL", { cache: "no-store" }),
        fetch("/api/special-requirements", { cache: "no-store" }),
      ])

      if (!serviceResponse.ok) {
        throw new Error("Failed to load tailoring services.")
      }

      const [customersData, serviceData, fabricData, tailorsData, srData] = await Promise.all([
        customersResponse.ok ? customersResponse.json() : [],
        serviceResponse.json(),
        fabricResponse.ok ? fabricResponse.json() : [],
        tailorsResponse.ok ? tailorsResponse.json() : [],
        srResponse.ok ? srResponse.json() : [],
      ])

      if (Array.isArray(customersData)) setCustomers(customersData)
      if (Array.isArray(serviceData)) setServiceOptions(serviceData)
      if (Array.isArray(fabricData)) setFabricOptions(fabricData)
      if (Array.isArray(tailorsData)) setTailorOptions(tailorsData)
      if (Array.isArray(srData)) setSpecialRequirementOptions(srData)
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : "Failed to load catalog data.")
    } finally {
      setLoadingMeta(false)
    }
  }, [])

  useEffect(() => {
    void loadMeta()
    if (typeof window !== "undefined") {
      try {
        const raw = window.sessionStorage.getItem("tailorhub:pending_customer_wa")
        if (raw) {
          setPendingCustomerWa(JSON.parse(raw))
          window.sessionStorage.removeItem("tailorhub:pending_customer_wa")
        }
      } catch {
        // ignore storage errors
      }
    }
  }, [loadMeta])

  const loadCustomerContext = useCallback(async (customerId: string) => {
    if (!customerId) {
      setMeasurementOptions([])
      setCustomerAddresses([])
      return
    }
    setLoadingMeasurements(true)
    try {
      const [measRes, detailRes] = await Promise.all([
        fetch(`/api/admin/users/${customerId}/measurements`, { cache: "no-store" }),
        fetch(`/api/admin/users/${customerId}`, { cache: "no-store" }),
      ])
      if (measRes.ok) {
        const data = (await measRes.json()) as MeasurementOption[]
        setMeasurementOptions(Array.isArray(data) ? data : [])
      } else {
        setMeasurementOptions([])
      }
      if (detailRes.ok) {
        const detail = (await detailRes.json()) as {
          id?: string
          name?: string
          email?: string
          phone?: string | null
          customerAddresses?: CustomerAddressOption[]
        }
        if (detail.id && detail.name && detail.email) {
          setCustomers((prev) =>
            prev.some((c) => c.id === detail.id)
              ? prev
              : [{ id: detail.id!, name: detail.name!, email: detail.email!, phone: detail.phone || null }, ...prev],
          )
        }
        setContactName(detail.name || "")
        setContactPhone(detail.phone || "")
        const addrList = Array.isArray(detail.customerAddresses) ? detail.customerAddresses : []
        setCustomerAddresses(addrList)
        const defaultAddr = addrList.find((a) => a.isDefault) || addrList[0]
        if (defaultAddr) {
          setAddressLine1(defaultAddr.street || "")
          setAddressCity(defaultAddr.city || "")
          setAddressState(defaultAddr.state || "")
          setAddressPostalCode(defaultAddr.postalCode || "")
          setAddressCountry(defaultAddr.country || "India")
          setAddressLatitude(defaultAddr.latitude ?? null)
          setAddressLongitude(defaultAddr.longitude ?? null)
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
      setMeasurementOptions([])
    } finally {
      setLoadingMeasurements(false)
    }
  }, [])

  useEffect(() => {
    if (!selectedCustomerId) {
      setMeasurementOptions([])
      setCustomerAddresses([])
      return
    }
    void loadCustomerContext(selectedCustomerId)
  }, [loadCustomerContext, selectedCustomerId])

  const matchDefaultMeasurementForService = useCallback(
    (svc: ServiceOption | undefined): string => {
      if (pendingMeasurementId && measurementOptions.some((m) => m.id === pendingMeasurementId)) {
        return pendingMeasurementId
      }
      if (!svc || measurementOptions.length === 0) return ""
      const tokens = `${svc.name} ${svc.key}`
        .toLowerCase()
        .split(/[\s/-]+/)
        .filter((t) => t.length >= 3)
      const matched =
        measurementOptions.find((m) => tokens.some((tok) => m.name.toLowerCase().includes(tok))) ||
        measurementOptions.find((m) => m.isVerified !== false) ||
        measurementOptions[0]
      return matched?.id || ""
    },
    [measurementOptions, pendingMeasurementId],
  )

  // Keep Tab 3 measurement state synchronized with Tab 2 selections & customer profiles without losing typed entries
  useEffect(() => {
    setMeasurementsByItem((prev) => {
      const next: Record<string, ItemMeasurementChoice> = {}
      let changed = false

      for (const item of orderItems) {
        const svc = serviceOptions.find((s) => s.key === item.serviceKey)
        const needsMeas =
          item.orderType !== "FABRIC_ONLY" &&
          Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
        if (!needsMeas || !svc) continue

        if (prev[item.clientId]) {
          const existing = prev[item.clientId]
          if (
            existing.mode === "EXISTING" &&
            existing.existingMeasurementId &&
            measurementOptions.length > 0 &&
            !measurementOptions.some((m) => m.id === existing.existingMeasurementId)
          ) {
            const fallbackId = matchDefaultMeasurementForService(svc)
            next[item.clientId] = {
              ...existing,
              mode: fallbackId ? "EXISTING" : "NEW",
              existingMeasurementId: fallbackId,
            }
            changed = true
          } else {
            next[item.clientId] = existing
          }
        } else {
          const defaultExistingId = matchDefaultMeasurementForService(svc)
          next[item.clientId] = {
            mode: defaultExistingId ? "EXISTING" : "NEW",
            existingMeasurementId: defaultExistingId,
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
  }, [orderItems, serviceOptions, measurementOptions, matchDefaultMeasurementForService])

  const customerSelectOptions = useMemo(
    () =>
      customers.map((customer) => ({
        value: customer.id,
        label: `${customer.name}${customer.email ? ` (${customer.email})` : ""}${customer.phone ? ` - ${customer.phone}` : ""}`,
        searchText: `${customer.name} ${customer.email || ""} ${customer.phone || ""}`,
      })),
    [customers],
  )

  const tailorSelectOptions = useMemo(
    () =>
      tailorOptions
        .filter((t) => {
          if (t.isActive === false) return false
          const r = Array.isArray(t.roles) && t.roles.length > 0 ? t.roles : [t.role || "TAILOR"]
          return r.includes("TAILOR")
        })
        .map((t) => ({
          value: t.id,
          label: `${t.name}${t.specializations ? ` • ${t.specializations}` : ""}`,
          searchText: `${t.name} ${t.email} ${t.specializations || ""}`,
        })),
    [tailorOptions],
  )

  const cutterSelectOptions = useMemo(
    () =>
      tailorOptions
        .filter((t) => {
          if (t.isActive === false) return false
          const r = Array.isArray(t.roles) && t.roles.length > 0 ? t.roles : [t.role || ""]
          return r.includes("CUTTER")
        })
        .map((t) => ({
          value: t.id,
          label: `${t.name}${t.specializations ? ` • ${t.specializations}` : ""}`,
          searchText: `${t.name} ${t.email} ${t.specializations || ""}`,
        })),
    [tailorOptions],
  )

  const handleCustomerCreated = (result: CreatedCustomerResult) => {
    const newCustomer: Customer = {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      phone: result.user.phone || null,
    }
    setCustomers((prev) => [newCustomer, ...prev.filter((c) => c.id !== newCustomer.id)])
    if (result.createdMeasurementId) {
      setPendingMeasurementId(result.createdMeasurementId)
    }
    setSelectedCustomerId(newCustomer.id)
    setContactName(newCustomer.name)
    setContactPhone(newCustomer.phone || "")
    if (result.address) {
      setAddressLine1(result.address.street || "")
      setAddressCity(result.address.city || "")
      setAddressState(result.address.state || "")
      setAddressPostalCode(result.address.postalCode || "")
      setAddressCountry(result.address.country || "India")
    }
    if (result.whatsappUrl || result.whatsappMobileUrl) {
      setPendingCustomerWa({
        name: newCustomer.name,
        phone: newCustomer.phone || "",
        whatsappUrl: result.whatsappUrl,
        whatsappMobileUrl: result.whatsappMobileUrl,
        defaultPassword: result.defaultPassword,
      })
    }
  }

  // Order item mutators
  const addServiceToOrder = (svc: ServiceOption) => {
    setOrderItems((prev) => [...prev, createOrderItemDraft(svc)])
  }

  const toggleCatalogService = (svc: ServiceOption) => {
    const exists = orderItems.some((it) => it.serviceKey === svc.key)
    if (!exists) {
      addServiceToOrder(svc)
    } else {
      setOrderItems((prev) => prev.filter((it) => it.serviceKey !== svc.key))
    }
  }

  const updateOrderItem = (clientId: string, updater: (prev: OrderItemDraft) => OrderItemDraft) => {
    setOrderItems((prev) => prev.map((it) => (it.clientId === clientId ? updater(it) : it)))
  }

  const updateItemQuantityText = (item: OrderItemDraft, nextText: string) => {
    const svc = serviceOptions.find((s) => s.key === item.serviceKey)
    const defaultPerUnit =
      svc?.fabricMetersPerUnit && svc.fabricMetersPerUnit > 0 ? svc.fabricMetersPerUnit : 1.5
    const parsedQty = parsePositiveIntStrict(nextText)
    updateOrderItem(item.clientId, (row) => {
      const nextRow: OrderItemDraft = { ...row, quantityText: nextText }
      if (parsedQty !== null && !row.metersManuallyEdited) {
        nextRow.metersText = String(Number((defaultPerUnit * parsedQty).toFixed(2)))
      }
      return nextRow
    })
  }

  const stepItemQuantity = (item: OrderItemDraft, delta: number) => {
    const cur = parsePositiveIntStrict(item.quantityText) ?? 1
    updateItemQuantityText(item, String(Math.max(1, cur + delta)))
  }

  const updateItemOrderType = (item: OrderItemDraft, nextType: OrderType) => {
    const svc = serviceOptions.find((s) => s.key === item.serviceKey)
    const defaultPerUnit =
      svc?.fabricMetersPerUnit && svc.fabricMetersPerUnit > 0 ? svc.fabricMetersPerUnit : 1.5
    const parsedQty = parsePositiveIntStrict(item.quantityText) ?? 1
    updateOrderItem(item.clientId, (row) => ({
      ...row,
      orderType: nextType,
      specialRequirements: nextType === "FABRIC_ONLY" ? [] : row.specialRequirements,
      metersText:
        nextType !== "STITCHING_ONLY" && !row.metersManuallyEdited
          ? String(Number((defaultPerUnit * parsedQty).toFixed(2)))
          : row.metersText,
    }))
  }

  const toggleItemSpecialReq = (
    clientId: string,
    reqOpt: { id?: string; name: string; extraPrice?: number },
  ) => {
    updateOrderItem(clientId, (row) => {
      const exists = row.specialRequirements.some((r) =>
        reqOpt.id ? r.id === reqOpt.id : r.name.toLowerCase() === reqOpt.name.toLowerCase(),
      )
      return {
        ...row,
        specialRequirements: exists
          ? row.specialRequirements.filter((r) =>
              reqOpt.id ? r.id !== reqOpt.id : r.name.toLowerCase() !== reqOpt.name.toLowerCase(),
            )
          : [...row.specialRequirements, { id: reqOpt.id, name: reqOpt.name, extraPrice: reqOpt.extraPrice || 0 }],
      }
    })
  }

  const createQuickSpecialReq = async (targetItemId: string) => {
    if (!srQuickName.trim()) {
      toast.error("Enter a special requirement name.")
      return
    }
    setSavingQuickSr(true)
    try {
      const res = await fetch("/api/admin/special-requirements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: srQuickName.trim(),
          extraPrice: Number(srQuickPrice) || 0,
          isActive: true,
        }),
      })
      const created = (await res.json().catch(() => null)) as SpecialRequirementChoice | null
      if (!res.ok || !created?.id) {
        toast.error("Could not save requirement.")
        return
      }
      setSpecialRequirementOptions((prev) => [...prev, created])
      toggleItemSpecialReq(targetItemId, created)
      setSrAddForItemId(null)
      setSrQuickName("")
      setSrQuickPrice("0")
      toast.success(`Added "${created.name}".`)
    } finally {
      setSavingQuickSr(false)
    }
  }

  const itemsRequiringMeasurements = useMemo(
    () =>
      orderItems.filter((item) => {
        if (item.orderType === "FABRIC_ONLY") return false
        const svc = serviceOptions.find((s) => s.key === item.serviceKey)
        return Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
      }),
    [orderItems, serviceOptions],
  )

  const hasAnyTailoringItems = useMemo(
    () => orderItems.some((it) => it.orderType !== "FABRIC_ONLY"),
    [orderItems],
  )

  // Validation
  const getTab1Error = () => {
    if (!selectedCustomerId) {
      return "Please select an existing customer or create a new customer first."
    }
    const hasAnyAddr = [addressLine1, addressCity, addressState, addressPostalCode].some(
      (v) => v.trim().length > 0,
    )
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

  const getTab2Error = () => {
    if (orderItems.length === 0) {
      return "Select at least one tailoring service in Order Details."
    }
    for (let i = 0; i < orderItems.length; i += 1) {
      const item = orderItems[i]
      const svc = serviceOptions.find((s) => s.key === item.serviceKey)
      const label = svc?.name || `Item #${i + 1}`
      if (parsePositiveIntStrict(item.quantityText) === null) {
        return `Enter a valid positive whole number quantity (minimum 1) for ${label}.`
      }
      if (item.orderType === "FABRIC_AND_STITCHING" || item.orderType === "FABRIC_ONLY") {
        const fab = fabricOptions.find((f) => f.id === item.fabricId)
        if (!fab) {
          return `Select a shop fabric for ${label}.`
        }
        const m = Number(item.metersText)
        if (!Number.isFinite(m) || m <= 0) {
          return `Enter valid fabric meters (> 0) for ${label}.`
        }
        if (m > fab.stockMeters) {
          return `Requested ${m.toFixed(2)}m exceeds available stock (${fab.stockMeters.toFixed(2)}m) for ${fab.name}.`
        }
        if (item.fabricPriceManuallyEdited && item.customFabricPriceText.trim()) {
          const cp = Number(item.customFabricPriceText)
          if (!Number.isFinite(cp) || cp < 0) {
            return `Enter a valid custom fabric price (0 or positive) for ${label}.`
          }
        }
      }
    }
    if (!deliveryDate.trim()) {
      return "Select an expected delivery date."
    }
    if (deliveryDate < todayIsoDate()) {
      return "Expected delivery date cannot be in the past."
    }
    return ""
  }

  const getTab3Error = () => {
    for (const item of itemsRequiringMeasurements) {
      const svc = serviceOptions.find((s) => s.key === item.serviceKey)
      const state = measurementsByItem[item.clientId]
      const label = svc?.name || "Service"
      if (!state) return `Configure measurements for ${label}.`
      if (state.mode === "EXISTING") {
        if (!state.existingMeasurementId) {
          return `Select a saved measurement profile (or enter a new one) for ${label}.`
        }
      } else {
        if (!state.profileName.trim()) {
          return `Enter a measurement profile name for ${label}.`
        }
        for (const field of svc?.measurementFields || []) {
          const raw = state.values[field.key]?.trim() || ""
          if (field.required && !raw) {
            return `Measurement "${field.label}" is required for ${label}.`
          }
          if (raw) {
            const num = Number(raw)
            if (!Number.isFinite(num) || num <= 0) {
              return `Enter a valid positive number for "${field.label}" in ${label}.`
            }
          }
        }
      }
    }
    return ""
  }

  // Calculation & Breakdown (Tab 4)
  const itemBreakdowns = useMemo(() => {
    return orderItems.map((item) => {
      const svc = serviceOptions.find((s) => s.key === item.serviceKey)
      const fabric = fabricOptions.find((f) => f.id === item.fabricId)
      const qty = parsePositiveIntStrict(item.quantityText) ?? 1
      const meters = Number.isFinite(Number(item.metersText)) && Number(item.metersText) > 0 ? Number(item.metersText) : 0
      const includeStitching = item.orderType !== "FABRIC_ONLY"
      const includeFabric = item.orderType !== "STITCHING_ONLY"

      const stitchingUnit = includeStitching ? svc?.customerPrice || 0 : 0
      const specialReqUnit = includeStitching
        ? item.specialRequirements.reduce((s, r) => s + (r.extraPrice || 0), 0)
        : 0
      const stitchingTotal = Math.round(stitchingUnit * qty * 100) / 100
      const specialReqTotal = Math.round(specialReqUnit * qty * 100) / 100
      const catalogFabricTotal =
        includeFabric && fabric ? Math.round(fabric.sellRatePerMeter * meters * 100) / 100 : 0
      const parsedCustomFabric =
        item.fabricPriceManuallyEdited && item.customFabricPriceText.trim() !== ""
          ? Number(item.customFabricPriceText)
          : NaN
      const fabricTotal =
        includeFabric && fabric
          ? Number.isFinite(parsedCustomFabric) && parsedCustomFabric >= 0
            ? Math.round(parsedCustomFabric * 100) / 100
            : catalogFabricTotal
          : 0
      const fabricAdjustment = Math.round((fabricTotal - catalogFabricTotal) * 100) / 100
      const itemTotal = Math.round((stitchingTotal + specialReqTotal + fabricTotal) * 100) / 100

      return {
        item,
        service: svc,
        fabric,
        qty,
        meters,
        previewImage: getOrderTypeImageUrl(svc, item.orderType, fabric),
        stitchingUnit,
        stitchingTotal,
        specialReqTotal,
        catalogFabricTotal,
        fabricAdjustment,
        fabricTotal,
        itemTotal,
      }
    })
  }, [orderItems, serviceOptions, fabricOptions])

  const financialSummary = useMemo(() => {
    const subtotal = Math.round(itemBreakdowns.reduce((sum, b) => sum + b.itemTotal, 0) * 100) / 100
    const discountParsed = parseNonNegativeFloat(discountText)
    const addParsed = parseNonNegativeFloat(additionalChargesText)
    const advParsed = parseNonNegativeFloat(advancePaymentText)

    const discount = discountParsed ?? 0
    const additionalCharges = addParsed ?? 0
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
      discountInvalid: discountParsed === null || discount > subtotal + additionalCharges,
      additionalInvalid: addParsed === null,
      advanceInvalid: advParsed === null || advance > grandTotal,
    }
  }, [itemBreakdowns, discountText, additionalChargesText, advancePaymentText])

  const getTab4Error = () => {
    if (financialSummary.additionalInvalid) return "Additional charges must be zero or positive."
    if (financialSummary.discountInvalid) return "Discount cannot be negative or exceed Subtotal + Additional Charges."
    if (financialSummary.advanceInvalid) return "Advance payment cannot be negative or exceed Grand Total."
    return ""
  }

  const navigateToStep = (targetStep: 1 | 2 | 3 | 4) => {
    setFormError("")
    if (targetStep <= step) {
      setStep(targetStep)
      return
    }
    if (targetStep >= 2) {
      const e1 = getTab1Error()
      if (e1) {
        setFormError(e1)
        toast.error(e1)
        setStep(1)
        return
      }
    }
    if (targetStep >= 3) {
      setTab2Submitted(true)
      const e2 = getTab2Error()
      if (e2) {
        setFormError(e2)
        toast.error(e2)
        setStep(2)
        return
      }
    }
    if (targetStep >= 4) {
      setTab3Submitted(true)
      const e3 = getTab3Error()
      if (e3) {
        setFormError(e3)
        toast.error(e3)
        setStep(3)
        return
      }
    }
    setStep(targetStep)
  }

  const handleSubmitOrder = async () => {
    setTab2Submitted(true)
    setTab3Submitted(true)
    setTab4Submitted(true)
    setFormError("")

    const e1 = getTab1Error()
    if (e1) {
      setFormError(e1)
      toast.error(e1)
      setStep(1)
      return
    }
    const e2 = getTab2Error()
    if (e2) {
      setFormError(e2)
      toast.error(e2)
      setStep(2)
      return
    }
    const e3 = getTab3Error()
    if (e3) {
      setFormError(e3)
      toast.error(e3)
      setStep(3)
      return
    }
    const e4 = getTab4Error()
    if (e4) {
      setFormError(e4)
      toast.error(e4)
      setStep(4)
      return
    }

    setSubmitting(true)
    try {
      // Persist any NEW inline measurements created in Tab 3 for this customer
      const resolvedMeasIds = new Map<string, string>()
      for (const item of itemsRequiringMeasurements) {
        const state = measurementsByItem[item.clientId]
        if (!state) continue
        if (state.mode === "EXISTING" && state.existingMeasurementId) {
          resolvedMeasIds.set(item.clientId, state.existingMeasurementId)
          continue
        }
        const svc = serviceOptions.find((s) => s.key === item.serviceKey)
        const measurementData = Object.entries(state.values || {}).reduce<Record<string, number | string | null>>(
          (acc, [k, rawVal]) => {
            if (!rawVal?.trim()) return acc
            const num = Number(rawVal)
            acc[k] = Number.isFinite(num) ? num : rawVal.trim()
            return acc
          },
          {},
        )
        const mRes = await fetch(`/api/admin/users/${selectedCustomerId}/measurements`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceKey: item.serviceKey,
            name: state.profileName.trim(),
            notes: state.notes.trim() || undefined,
            measurementType: svc?.measurementType || undefined,
            measurementData,
          }),
        })
        const mData = (await mRes.json().catch(() => ({}))) as { id?: string; error?: string }
        if (!mRes.ok || !mData.id) {
          const msg = mData.error || `Failed to save measurement for ${svc?.name || "item"}.`
          setFormError(msg)
          toast.error(msg)
          return
        }
        resolvedMeasIds.set(item.clientId, mData.id)
      }

      const response = await fetch("/api/admin/custom-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomerId,
          cutterId: hasAnyTailoringItems && selectedCutterId ? selectedCutterId : undefined,
          tailorId: hasAnyTailoringItems && selectedTailorId ? selectedTailorId : undefined,
          deliveryDate,
          discount: financialSummary.discount,
          additionalCharges: financialSummary.additionalCharges,
          advanceAmount: financialSummary.advance,
          contactName: contactName.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          addressLine1: addressLine1.trim() || undefined,
          addressCity: addressCity.trim() || undefined,
          addressState: addressState.trim() || undefined,
          addressPostalCode: addressPostalCode.trim() || undefined,
          addressCountry: addressCountry.trim() || undefined,
          addressLatitude,
          addressLongitude,
          items: orderItems.map((item) => {
            const qty = parsePositiveIntStrict(item.quantityText) ?? 1
            const svc = serviceOptions.find((s) => s.key === item.serviceKey)
            const chosenFab = fabricOptions.find((f) => f.id === item.fabricId)
            const isFab = item.orderType === "FABRIC_AND_STITCHING" || item.orderType === "FABRIC_ONLY"
            return {
              serviceKey: item.serviceKey,
              orderType: item.orderType,
              measurementId:
                item.orderType === "FABRIC_ONLY" ? null : resolvedMeasIds.get(item.clientId) || null,
              quantity: qty,
              fabricMode:
                item.orderType === "STITCHING_ONLY"
                  ? item.fabricImage
                    ? "WITH_OWN_FABRIC"
                    : "WITHOUT_FABRIC"
                  : "WITH_SHOP_FABRIC",
              clothType: isFab ? chosenFab?.clothType : item.clothType,
              fabricOptionId: isFab ? item.fabricId : undefined,
              fabricMeters: isFab ? Number(item.metersText) || 0 : undefined,
              fabricConsumptionMode: isFab ? "TOTAL" : undefined,
              customFabricPrice:
                isFab && item.fabricPriceManuallyEdited && item.customFabricPriceText.trim() !== ""
                  ? Number(item.customFabricPriceText)
                  : undefined,
              fabricImage:
                item.fabricImage ||
                (isFab
                  ? getOrderTypeImageUrl(svc, item.orderType, chosenFab)
                  : svc?.image || null),
              specialRequirements:
                item.orderType !== "FABRIC_ONLY" && item.specialRequirements.length > 0
                  ? item.specialRequirements
                  : undefined,
              notes: item.notes.trim() || undefined,
            }
          }),
        }),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string }
        const msg = data.error || "Failed to create custom order."
        setFormError(msg)
        toast.error(msg)
        return
      }

      const data = (await response.json().catch(() => ({}))) as {
        count?: number
        orders?: Array<{ id: string }>
        whatsappLinks?: WhatsAppLinkItem[]
      }
      const links = Array.isArray(data.whatsappLinks) ? data.whatsappLinks : []
      toast.success("Custom order created successfully.")
      if (links.length > 0) {
        setCreatedOrderWaPrompt({
          count: data.count || orderItems.length,
          firstOrderId: data.orders?.[0]?.id,
          whatsappLinks: links,
        })
      } else if (data.orders?.[0]?.id) {
        router.push(`/admin/custom-orders/${data.orders[0].id}`)
        router.refresh()
      } else {
        router.push("/admin/custom-orders")
        router.refresh()
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingMeta) {
    return (
      <div className="p-4 md:p-8 max-w-5xl space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!permsLoading && !canAdd) {
    return (
      <div className="p-4 md:p-8">
        <Card className="p-6 space-y-4 max-w-lg">
          <h1 className="text-xl font-bold">Access Restricted</h1>
          <p className="text-sm text-muted-foreground">
            You do not have permission to create custom orders.
          </p>
          <Button type="button" variant="outline" asChild>
            <Link href="/admin/custom-orders">Back to Custom Orders</Link>
          </Button>
        </Card>
      </div>
    )
  }

  const TAB_ITEMS: Array<{ id: 1 | 2 | 3 | 4; label: string }> = [
    { id: 1, label: "1. Select Customer" },
    { id: 2, label: "2. Order Details" },
    { id: 3, label: "3. Measurements" },
    { id: 4, label: "4. Calculation & Summary" },
  ]

  return (
    <div className="p-4 md:p-8">
      <div className="max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" asChild>
            <Link href="/admin/custom-orders">
              <ChevronLeft className="mr-2 h-4 w-4" />
              Back to Custom Orders
            </Link>
          </Button>
        </div>

        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Book Custom Order</h1>
          <p className="text-sm text-muted-foreground">
            Step {step} of 4 —{" "}
            {step === 1
              ? "Select Customer & Address"
              : step === 2
                ? "Order Details"
                : step === 3
                  ? "Measurements"
                  : "Calculation & Summary"}
          </p>
        </div>

        {/* 4-Tab Navigation Bar */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TAB_ITEMS.map((tab) => {
            const active = step === tab.id
            const done = step > tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateToStep(tab.id)}
                className={`rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : done
                      ? "border-accent/50 bg-accent/15 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="line-clamp-1">{tab.label}</span>
              </button>
            )
          })}
        </div>

        {pendingCustomerWa && (pendingCustomerWa.whatsappUrl || pendingCustomerWa.whatsappMobileUrl) ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
            <div>
              <p className="font-semibold text-foreground">
                Send login details to {pendingCustomerWa.name} on WhatsApp
              </p>
              <p className="text-xs text-muted-foreground">
                {pendingCustomerWa.defaultPassword ? `Default Password: ${pendingCustomerWa.defaultPassword} • ` : ""}
                No WhatsApp API key needed — opens WhatsApp pre-filled.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                className="bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                onClick={() =>
                  openWhatsAppUrl(pendingCustomerWa.whatsappUrl, pendingCustomerWa.whatsappMobileUrl)
                }
              >
                <MessageCircle className="mr-1.5 h-4 w-4" />
                Send on WhatsApp
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setPendingCustomerWa(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        {formError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </div>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 1 — SELECT CUSTOMER & ADDRESS (ONLY SHOWN HERE)              */}
        {/* ================================================================ */}
        {step === 1 ? (
          <div className="space-y-5">
            <Card className="p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Customer Selection
                </h2>
                {canAddCustomer ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setAddCustomerOpen(true)}>
                    <UserPlus className="mr-1.5 h-4 w-4" />
                    New Customer
                  </Button>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Select Customer <span className="text-destructive">*</span>
                </label>
                <SearchableSelect
                  id="book-order-select-customer"
                  value={selectedCustomerId}
                  onValueChange={(cid) => setSelectedCustomerId(cid)}
                  options={customerSelectOptions}
                  placeholder="Choose an existing customer"
                  searchPlaceholder="Search customer by name, phone, email..."
                  emptyLabel="No matching customers found."
                />
              </div>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">Contact &amp; Pickup / Delivery Address</h2>
                  <p className="text-xs text-muted-foreground">
                    Auto-filled from selected customer or customize using saved addresses / Map Picker.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setMapModalOpen(true)}>
                  <MapPin className="mr-1.5 h-4 w-4" />
                  Pick on Map
                </Button>
              </div>

              {customerAddresses.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Saved Customer Addresses</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {customerAddresses.map((addr) => {
                      const active = addressLine1.trim() === addr.street && addressPostalCode.trim() === addr.postalCode
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setAddressLine1(addr.street)
                            setAddressCity(addr.city)
                            setAddressState(addr.state)
                            setAddressPostalCode(addr.postalCode)
                            setAddressCountry(addr.country || "India")
                            setAddressLatitude(addr.latitude ?? null)
                            setAddressLongitude(addr.longitude ?? null)
                          }}
                          className={`rounded-md border p-2.5 text-left text-xs transition-colors ${
                            active ? "border-primary bg-primary/5" : "border-border bg-card hover:border-accent"
                          }`}
                        >
                          <p className="font-semibold">
                            {addr.label || "Saved Address"} {addr.isDefault ? "(Default)" : ""}
                          </p>
                          <p className="mt-0.5 text-muted-foreground">
                            {addr.street}, {addr.city}, {addr.state} - {addr.postalCode}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Contact Name</label>
                  <Input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Contact person name"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Contact Phone</label>
                  <PhoneInputWithContact
                    value={contactPhone}
                    onChange={setContactPhone}
                    placeholder="10-digit mobile"
                    onContactPicked={({ name }) => {
                      if (!contactName.trim() && name) setContactName(name)
                    }}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium">Street Address</label>
                  <Input
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder="House no, street, locality (optional)"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">City</label>
                  <Input value={addressCity} onChange={(e) => setAddressCity(e.target.value)} placeholder="City" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">State</label>
                  <Input value={addressState} onChange={(e) => setAddressState(e.target.value)} placeholder="State" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">PIN Code</label>
                  <Input
                    value={addressPostalCode}
                    maxLength={6}
                    inputMode="numeric"
                    onChange={(e) => setAddressPostalCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="6-digit PIN"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Country</label>
                  <Input value={addressCountry} onChange={(e) => setAddressCountry(e.target.value)} placeholder="India" />
                </div>
              </div>
            </Card>
          </div>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 2 — ORDER DETAILS (NO CUSTOMER PII)                          */}
        {/* ================================================================ */}
        {step === 2 ? (
          <div className="space-y-5">
            <Card className="p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">Select Tailoring Services</h2>
                  <p className="text-xs text-muted-foreground">
                    Loaded dynamically from backend catalog. Select one or multiple services.
                  </p>
                </div>
                {metaError ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => void loadMeta()}>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    Retry
                  </Button>
                ) : null}
              </div>

              {metaError ? (
                <p className="text-xs text-destructive">{metaError}</p>
              ) : serviceOptions.length === 0 ? (
                <p className="text-xs text-muted-foreground">No active tailoring services available.</p>
              ) : (
                <CompactServiceSelector
                  services={serviceOptions}
                  selectedKeys={orderItems.map((it) => it.serviceKey)}
                  onAddService={(svc) => addServiceToOrder(svc as ServiceOption)}
                  onToggleService={(svc) => toggleCatalogService(svc as ServiceOption)}
                  emptyLabel="No active tailoring services available."
                />
              )}
            </Card>

            {orderItems.map((item, idx) => {
              const svc = serviceOptions.find((s) => s.key === item.serviceKey)
              const selectedFabric = fabricOptions.find((f) => f.id === item.fabricId)
              const previewUrl = getOrderTypeImageUrl(svc, item.orderType, selectedFabric)
              const qtyParsed = parsePositiveIntStrict(item.quantityText)
              const qtyValid = qtyParsed !== null
              const defaultPerUnit =
                svc?.fabricMetersPerUnit && svc.fabricMetersPerUnit > 0 ? svc.fabricMetersPerUnit : 1.5
              const suggestedTotalMeters = Number((defaultPerUnit * (qtyParsed ?? 1)).toFixed(2))
              const metersVal = Number(item.metersText)
              const showFabricPicker =
                item.orderType === "FABRIC_AND_STITCHING" || item.orderType === "FABRIC_ONLY"

              return (
                <Card key={item.clientId} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Item #{idx + 1}
                        </span>
                        <span className="text-base font-semibold">{svc?.name || item.serviceKey}</span>
                        {svc?.category ? <Badge variant="outline">{svc.category}</Badge> : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {item.orderType === "FABRIC_ONLY"
                          ? "Fabric purchase only — no stitching charge"
                          : `Stitching rate: Rs. ${(svc?.customerPrice || 0).toLocaleString("en-IN")} / unit`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() =>
                        setOrderItems((prev) => prev.filter((row) => row.clientId !== item.clientId))
                      }
                    >
                      <Trash2 className="mr-1 h-4 w-4" />
                      Remove
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
                    <div className="relative h-36 w-full overflow-hidden rounded-md border bg-muted/30">
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={`${svc?.name || "Item"} preview`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted-foreground">
                          {item.orderType === "FABRIC_ONLY" ? (
                            <Layers className="h-6 w-6" />
                          ) : (
                            <Scissors className="h-6 w-6" />
                          )}
                          <span className="text-[11px]">No Image</span>
                        </div>
                      )}
                      <span className="absolute bottom-1 left-1 right-1 rounded bg-background/90 px-1.5 py-0.5 text-center text-[10px] font-semibold">
                        {item.orderType === "STITCHING_ONLY"
                          ? "Stitching Preview"
                          : item.orderType === "FABRIC_AND_STITCHING"
                            ? "Fabric + Stitching"
                            : "Fabric Only"}
                      </span>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Order Type *</label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {ORDER_TYPE_META.map((opt) => {
                            const active = item.orderType === opt.id
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => updateItemOrderType(item, opt.id)}
                                className={`rounded-md border p-2.5 text-left transition-colors ${
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background hover:border-accent"
                                }`}
                              >
                                <p className="text-xs font-semibold">{opt.title}</p>
                                <p
                                  className={`mt-0.5 text-[10px] leading-tight ${
                                    active ? "text-primary-foreground/85" : "text-muted-foreground"
                                  }`}
                                >
                                  {opt.subtitle}
                                </p>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor={`create-qty-${item.clientId}`} className="text-xs font-medium">
                          Quantity *
                        </label>
                        <div className="flex items-center gap-2 max-w-[220px]">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-9 w-9 shrink-0"
                            onClick={() => stepItemQuantity(item, -1)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <Input
                            id={`create-qty-${item.clientId}`}
                            type="text"
                            inputMode="numeric"
                            value={item.quantityText}
                            aria-invalid={!qtyValid && (tab2Submitted || item.quantityText !== "")}
                            onChange={(e) => {
                              const raw = e.target.value
                              if (/^[0-9]*$/.test(raw)) {
                                updateItemQuantityText(item, raw)
                              }
                            }}
                            placeholder="1"
                            className="text-center font-semibold"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-9 w-9 shrink-0"
                            onClick={() => stepItemQuantity(item, 1)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        {!qtyValid ? (
                          <p className="text-[11px] text-destructive">
                            Enter a valid positive whole number (minimum 1).
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {showFabricPicker ? (
                    <div className="space-y-3 rounded-md border bg-muted/20 p-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div className="space-y-1 sm:col-span-2">
                          <label className="text-xs font-medium">Select Fabric (Shop Catalog) *</label>
                          <SearchableSelect
                            value={item.fabricId}
                            onValueChange={(val) =>
                              updateOrderItem(item.clientId, (row) => {
                                const pickedFab = fabricOptions.find((f) => f.id === val)
                                const m = Number(row.metersText)
                                const catTotal =
                                  pickedFab && Number.isFinite(m) && m > 0
                                    ? Math.round(pickedFab.sellRatePerMeter * m * 100) / 100
                                    : 0
                                return {
                                  ...row,
                                  fabricId: val,
                                  fabricPriceManuallyEdited: false,
                                  customFabricPriceText: catTotal > 0 ? String(catTotal) : "",
                                }
                              })
                            }
                            options={fabricOptions
                              .filter((f) => f.stockMeters > 0)
                              .map((f) => ({
                                value: f.id,
                                label: `${f.name} (${f.clothType}) — Rs. ${f.sellRatePerMeter}/m • ${f.stockMeters.toFixed(1)}m`,
                                searchText: `${f.name} ${f.clothType}`,
                              }))}
                            placeholder="Choose fabric from backend catalog"
                            searchPlaceholder="Search fabric..."
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Total Fabric Meters *</label>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={item.metersText}
                            onChange={(e) =>
                              updateOrderItem(item.clientId, (row) => {
                                const nextMText = e.target.value
                                const nextM = Number(nextMText)
                                const fab = fabricOptions.find((f) => f.id === row.fabricId)
                                const catTotal =
                                  fab && Number.isFinite(nextM) && nextM > 0
                                    ? Math.round(fab.sellRatePerMeter * nextM * 100) / 100
                                    : 0
                                return {
                                  ...row,
                                  metersText: nextMText,
                                  metersManuallyEdited: true,
                                  customFabricPriceText: !row.fabricPriceManuallyEdited && catTotal > 0
                                    ? String(catTotal)
                                    : row.customFabricPriceText,
                                }
                              })
                            }
                            placeholder={String(suggestedTotalMeters)}
                          />
                          <p className="text-[10px] text-muted-foreground">
                            Rule: {defaultPerUnit}m/pc × {qtyParsed ?? 1} = {suggestedTotalMeters}m
                          </p>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <label className="text-xs font-medium">Fabric Price (Rs.)</label>
                            {item.fabricPriceManuallyEdited ? (
                              <button
                                type="button"
                                className="text-[10px] font-semibold text-accent hover:underline"
                                onClick={() =>
                                  updateOrderItem(item.clientId, (row) => ({
                                    ...row,
                                    fabricPriceManuallyEdited: false,
                                    customFabricPriceText:
                                      selectedFabric && Number.isFinite(metersVal) && metersVal > 0
                                        ? String(Math.round(selectedFabric.sellRatePerMeter * metersVal * 100) / 100)
                                        : "",
                                  }))
                                }
                              >
                                Reset
                              </button>
                            ) : null}
                          </div>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={
                              item.fabricPriceManuallyEdited
                                ? item.customFabricPriceText
                                : selectedFabric && Number.isFinite(metersVal) && metersVal > 0
                                  ? String(Math.round(selectedFabric.sellRatePerMeter * metersVal * 100) / 100)
                                  : ""
                            }
                            onChange={(e) => {
                              const raw = e.target.value
                              if (raw === "" || /^\d*(\.\d*)?$/.test(raw)) {
                                updateOrderItem(item.clientId, (row) => ({
                                  ...row,
                                  customFabricPriceText: raw,
                                  fabricPriceManuallyEdited: true,
                                }))
                              }
                            }}
                            placeholder={
                              selectedFabric && Number.isFinite(metersVal) && metersVal > 0
                                ? String(Math.round(selectedFabric.sellRatePerMeter * metersVal * 100) / 100)
                                : "0"
                            }
                          />
                          <p className="text-[10px] text-muted-foreground">
                            {(() => {
                              if (!selectedFabric || !Number.isFinite(metersVal) || metersVal <= 0) return "Select fabric & meters"
                              const cat = Math.round(selectedFabric.sellRatePerMeter * metersVal * 100) / 100
                              const actual = item.fabricPriceManuallyEdited && item.customFabricPriceText !== "" ? Number(item.customFabricPriceText) : cat
                              const diff = Number.isFinite(actual) ? Math.round((actual - cat) * 100) / 100 : 0
                              if (diff === 0) return `Catalog: Rs. ${cat.toLocaleString("en-IN")}`
                              return `Catalog Rs. ${cat.toLocaleString("en-IN")} (${diff > 0 ? `+Rs. ${diff}` : `-Rs. ${Math.abs(diff)}`})`
                            })()}
                          </p>
                        </div>
                      </div>

                      {selectedFabric ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background px-2.5 py-2 text-xs">
                          <div className="flex items-center gap-2">
                            {selectedFabric.image ? (
                              <img
                                src={selectedFabric.image}
                                alt={selectedFabric.name}
                                className="h-9 w-9 rounded border object-cover"
                              />
                            ) : null}
                            <div>
                              <p className="font-semibold">{selectedFabric.name}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {selectedFabric.clothType} • Rs. {selectedFabric.sellRatePerMeter}/m • Stock:{" "}
                                {selectedFabric.stockMeters.toFixed(1)}m
                              </p>
                            </div>
                          </div>
                          <p className="font-semibold">
                            Billed Fabric Cost: Rs.{" "}
                            {(() => {
                              const cat = Number.isFinite(metersVal) && metersVal > 0 ? Math.round(selectedFabric.sellRatePerMeter * metersVal * 100) / 100 : 0
                              const actual = item.fabricPriceManuallyEdited && item.customFabricPriceText !== "" ? Number(item.customFabricPriceText) : cat
                              return (Number.isFinite(actual) ? actual : cat).toLocaleString("en-IN")
                            })()}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-md border bg-muted/15 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                          Customer brings own fabric — stitching charges only.
                        </span>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted">
                          {uploadingItemId === item.clientId ? (
                            <Spinner className="h-3.5 w-3.5" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {item.fabricImage ? "Change Own Cloth Photo" : "Upload Own Cloth Photo (Optional)"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0]
                              e.target.value = ""
                              if (!f || !isValidImageFile(f)) return
                              setUploadingItemId(item.clientId)
                              try {
                                const up = await uploadFile(f, "/tailorhub/custom-orders/fabric")
                                updateOrderItem(item.clientId, (row) => ({ ...row, fabricImage: up.url }))
                              } finally {
                                setUploadingItemId(null)
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {item.orderType !== "FABRIC_ONLY" ? (
                    <div className="space-y-2 rounded-md border bg-background p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium">
                          Special Requirements ({item.specialRequirements.length} selected)
                        </span>
                        <button
                          type="button"
                          className="text-xs font-semibold text-accent hover:underline"
                          onClick={() =>
                            setSrAddForItemId((prev) => (prev === item.clientId ? null : item.clientId))
                          }
                        >
                          {srAddForItemId === item.clientId ? "Close" : "+ Add Requirement"}
                        </button>
                      </div>
                      {specialRequirementOptions.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {specialRequirementOptions.map((sr) => {
                            const picked = item.specialRequirements.some((r) => r.id === sr.id)
                            return (
                              <button
                                key={sr.id}
                                type="button"
                                onClick={() => toggleItemSpecialReq(item.clientId, sr)}
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                  picked
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-muted/30 hover:border-accent"
                                }`}
                              >
                                {sr.name}
                                {sr.extraPrice > 0 ? ` (+Rs. ${sr.extraPrice})` : ""}
                              </button>
                            )
                          })}
                        </div>
                      ) : null}
                      {srAddForItemId === item.clientId ? (
                        <div className="flex flex-wrap items-end gap-2 border-t pt-2">
                          <Input
                            value={srQuickName}
                            onChange={(e) => setSrQuickName(e.target.value)}
                            placeholder="Requirement name"
                            className="h-8 flex-1 min-w-[140px] text-xs"
                          />
                          <Input
                            type="number"
                            min="0"
                            value={srQuickPrice}
                            onChange={(e) => setSrQuickPrice(e.target.value)}
                            placeholder="Extra Rs."
                            className="h-8 w-24 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingQuickSr}
                            onClick={() => void createQuickSpecialReq(item.clientId)}
                          >
                            {savingQuickSr ? <Spinner className="h-3.5 w-3.5" /> : "Save & Pick"}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <Input
                    value={item.notes}
                    onChange={(e) =>
                      updateOrderItem(item.clientId, (row) => ({ ...row, notes: e.target.value }))
                    }
                    placeholder="Item notes / tailoring instructions (optional)"
                  />
                </Card>
              )
            })}

            <Card className="p-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    Expected Delivery Date <span className="text-destructive">*</span>
                  </label>
                  <DatePicker
                    value={deliveryDate}
                    onChange={setDeliveryDate}
                    placeholder="Select expected delivery date"
                  />
                </div>
              </div>

              {hasAnyTailoringItems ? (
                <div className="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Assign Cutter (Optional)</label>
                    <SearchableSelect
                      value={selectedCutterId}
                      onValueChange={setSelectedCutterId}
                      options={cutterSelectOptions}
                      placeholder="Assign later (optional)"
                      searchPlaceholder="Search cutters..."
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Assign Tailor (Optional)</label>
                    <SearchableSelect
                      value={selectedTailorId}
                      onValueChange={setSelectedTailorId}
                      options={tailorSelectOptions}
                      placeholder="Assign later (optional)"
                      searchPlaceholder="Search tailors..."
                    />
                  </div>
                </div>
              ) : null}
            </Card>
          </div>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 3 — MEASUREMENTS (BACKEND-DRIVEN, NO CUSTOMER PII)           */}
        {/* ================================================================ */}
        {step === 3 ? (
          <div className="space-y-4">
            {loadingMeasurements ? (
              <Card className="p-5">
                <Skeleton className="h-24 w-full" />
              </Card>
            ) : itemsRequiringMeasurements.length === 0 ? (
              <Card className="p-6 text-center space-y-2">
                <Package className="mx-auto h-7 w-7 text-muted-foreground" />
                <p className="text-sm font-semibold">No Measurements Required</p>
                <p className="text-xs text-muted-foreground">
                  Selected items are Fabric Only or do not require measurements. Proceed to Calculation &amp; Summary.
                </p>
              </Card>
            ) : (
              itemsRequiringMeasurements.map((item, idx) => {
                const svc = serviceOptions.find((s) => s.key === item.serviceKey)
                const fields = svc?.measurementFields || []
                const state = measurementsByItem[item.clientId] || {
                  mode: measurementOptions.length > 0 ? "EXISTING" : "NEW",
                  existingMeasurementId: measurementOptions[0]?.id || "",
                  profileName: `${svc?.name || "Garment"} Fit`,
                  notes: "",
                  values: {},
                }
                const qty = parsePositiveIntStrict(item.quantityText) ?? 1

                return (
                  <Card key={item.clientId} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                      <div className="flex items-center gap-2">
                        <Ruler className="h-4 w-4 text-accent" />
                        <h3 className="text-base font-semibold">
                          #{idx + 1} {svc?.name || item.serviceKey}
                        </h3>
                        <Badge variant="outline">Qty: {qty}</Badge>
                        <Badge variant="secondary">
                          {item.orderType === "STITCHING_ONLY" ? "Stitching Only" : "Fabric + Stitching"}
                        </Badge>
                      </div>
                      <div className="flex gap-1.5">
                        {measurementOptions.length > 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant={state.mode === "EXISTING" ? "default" : "outline"}
                            onClick={() =>
                              setMeasurementsByItem((prev) => ({
                                ...prev,
                                [item.clientId]: {
                                  ...state,
                                  mode: "EXISTING",
                                  existingMeasurementId:
                                    state.existingMeasurementId || matchDefaultMeasurementForService(svc),
                                },
                              }))
                            }
                          >
                            Saved Profile ({measurementOptions.length})
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant={state.mode === "NEW" ? "default" : "outline"}
                          onClick={() =>
                            setMeasurementsByItem((prev) => ({
                              ...prev,
                              [item.clientId]: { ...state, mode: "NEW" },
                            }))
                          }
                        >
                          Enter New Measurement
                        </Button>
                      </div>
                    </div>

                    {state.mode === "EXISTING" && measurementOptions.length > 0 ? (
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium">Select Saved Measurement Profile *</label>
                        <SearchableSelect
                          value={state.existingMeasurementId}
                          onValueChange={(val) =>
                            setMeasurementsByItem((prev) => ({
                              ...prev,
                              [item.clientId]: { ...state, mode: "EXISTING", existingMeasurementId: val },
                            }))
                          }
                          options={measurementOptions.map((m) => ({
                            value: m.id,
                            label: `${m.name} ${m.isVerified ? "- Verified" : "- Suggested"}`,
                            searchText: m.name,
                          }))}
                          placeholder="Choose saved measurement"
                          searchPlaceholder="Search saved profiles..."
                        />
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-xs font-medium">New Measurement Profile Name *</label>
                          <Input
                            value={state.profileName}
                            aria-invalid={tab3Submitted && !state.profileName.trim()}
                            onChange={(e) =>
                              setMeasurementsByItem((prev) => ({
                                ...prev,
                                [item.clientId]: { ...state, mode: "NEW", profileName: e.target.value },
                              }))
                            }
                            placeholder={`e.g. ${svc?.name || "Garment"} Fit`}
                          />
                        </div>

                        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {fields.map((field) => {
                              const rawVal = state.values[field.key] || ""
                              const parsed = Number(rawVal)
                              const invalid =
                                (Boolean(field.required) && tab3Submitted && !rawVal.trim()) ||
                                (Boolean(rawVal.trim()) && (!Number.isFinite(parsed) || parsed <= 0))
                              return (
                                <div key={field.key} className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground">
                                    {field.label}
                                    {field.unit ? ` (${field.unit})` : ""}
                                    {field.required ? <span className="text-destructive"> *</span> : null}
                                  </label>
                                  <Input
                                    type="number"
                                    inputMode="decimal"
                                    min="0.1"
                                    step="0.1"
                                    aria-invalid={invalid}
                                    placeholder={`Enter ${field.label}`}
                                    value={rawVal}
                                    onChange={(e) =>
                                      setMeasurementsByItem((prev) => ({
                                        ...prev,
                                        [item.clientId]: {
                                          ...state,
                                          mode: "NEW",
                                          values: { ...state.values, [field.key]: e.target.value },
                                        },
                                      }))
                                    }
                                  />
                                </div>
                              )
                            })}
                          </div>
                          <MeasurementGuidePanel
                            measurementType={svc?.measurementType}
                            imageSrc={svc?.measurementGuideImage}
                            fields={fields}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-medium">Measurement Notes</label>
                          <Input
                            placeholder="Fit notes (optional)"
                            value={state.notes}
                            onChange={(e) =>
                              setMeasurementsByItem((prev) => ({
                                ...prev,
                                [item.clientId]: { ...state, mode: "NEW", notes: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    )}
                  </Card>
                )
              })
            )}
          </div>
        ) : null}

        {/* ================================================================ */}
        {/* TAB 4 — CALCULATION & SUMMARY (NO CUSTOMER PII)                  */}
        {/* ================================================================ */}
        {step === 4 ? (
          <div className="space-y-5">
            <Card className="p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Order Items Breakdown ({itemBreakdowns.length})</h2>
                {deliveryDate ? (
                  <Badge variant="outline" className="gap-1">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Delivery: {formatDisplayDate(`${deliveryDate}T00:00:00`)}
                  </Badge>
                ) : null}
              </div>

              <div className="space-y-3">
                {itemBreakdowns.map((b, idx) => {
                  const showFabric = b.item.orderType !== "STITCHING_ONLY"
                  const showStitching = b.item.orderType !== "FABRIC_ONLY"

                  return (
                    <div key={b.item.clientId} className="rounded-lg border p-3.5 space-y-2">
                      <div className="flex items-start gap-3">
                        {b.previewImage ? (
                          <img
                            src={b.previewImage}
                            alt={b.service?.name || "Item"}
                            className="h-14 w-14 shrink-0 rounded-md border object-cover"
                          />
                        ) : (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border bg-muted/40">
                            <Scissors className="h-5 w-5 text-muted-foreground" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold">
                              #{idx + 1} {b.service?.name || b.item.serviceKey}
                            </p>
                            <p className="text-sm font-bold">Rs. {b.itemTotal.toLocaleString("en-IN")}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <Badge variant="secondary">
                              {b.item.orderType === "STITCHING_ONLY"
                                ? "Stitching Only"
                                : b.item.orderType === "FABRIC_AND_STITCHING"
                                  ? "Fabric + Stitching"
                                  : "Fabric Only"}
                            </Badge>
                            <Badge variant="outline">Qty: {b.qty}</Badge>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 border-t pt-2 text-xs sm:grid-cols-2">
                        {showStitching ? (
                          <p className="text-muted-foreground">
                            Stitching Charges:{" "}
                            <span className="font-medium text-foreground">
                              Rs. {b.stitchingUnit.toLocaleString("en-IN")} × {b.qty} = Rs.{" "}
                              {b.stitchingTotal.toLocaleString("en-IN")}
                            </span>
                          </p>
                        ) : null}

                        {showFabric && b.fabric ? (
                          <p className="text-muted-foreground">
                            Fabric ({b.fabric.name}, {b.meters}m):{" "}
                            <span className="font-medium text-foreground">
                              Rs. {b.fabricTotal.toLocaleString("en-IN")}
                            </span>
                            {b.fabricAdjustment !== 0 ? (
                              <span className="ml-1 text-[11px] text-amber-600 dark:text-amber-400">
                                (Catalog Rs. {b.catalogFabricTotal.toLocaleString("en-IN")},{" "}
                                {b.fabricAdjustment > 0 ? "+" : "-"}Rs. {Math.abs(b.fabricAdjustment).toLocaleString("en-IN")})
                              </span>
                            ) : null}
                          </p>
                        ) : null}

                        {showStitching && b.specialReqTotal > 0 ? (
                          <p className="text-muted-foreground">
                            Additional Item Charges (Extras):{" "}
                            <span className="font-medium text-foreground">
                              Rs. {b.specialReqTotal.toLocaleString("en-IN")}
                            </span>
                          </p>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
              <h2 className="text-lg font-semibold">Order Summary &amp; Payment</h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor="create-order-discount" className="text-xs font-medium">
                    Discount (Rs.)
                  </label>
                  <Input
                    id="create-order-discount"
                    type="text"
                    inputMode="decimal"
                    value={discountText}
                    aria-invalid={tab4Submitted && financialSummary.discountInvalid}
                    onChange={(e) => setDiscountText(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="create-order-extra" className="text-xs font-medium">
                    Additional Charges (Rs.)
                  </label>
                  <Input
                    id="create-order-extra"
                    type="text"
                    inputMode="decimal"
                    value={additionalChargesText}
                    aria-invalid={tab4Submitted && financialSummary.additionalInvalid}
                    onChange={(e) => setAdditionalChargesText(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="create-order-advance" className="text-xs font-medium">
                    Advance Payment (Rs.)
                  </label>
                  <Input
                    id="create-order-advance"
                    type="text"
                    inputMode="decimal"
                    value={advancePaymentText}
                    aria-invalid={tab4Submitted && financialSummary.advanceInvalid}
                    onChange={(e) => setAdvancePaymentText(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="space-y-1.5 border-t pt-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">Rs. {financialSummary.subtotal.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Additional Charges</span>
                  <span className="font-medium">
                    + Rs. {financialSummary.additionalCharges.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span className="font-medium">- Rs. {financialSummary.discount.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between border-t pt-2 text-base font-bold">
                  <span>Grand Total</span>
                  <span>Rs. {financialSummary.grandTotal.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Advance Payment</span>
                  <span>Rs. {financialSummary.advance.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-primary">
                  <span>Remaining Balance</span>
                  <span>Rs. {financialSummary.remainingBalance.toLocaleString("en-IN")}</span>
                </div>
              </div>
            </Card>
          </div>
        ) : null}

        {/* Persistent Bottom Navigation Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              step > 1 ? navigateToStep((step - 1) as 1 | 2 | 3 | 4) : router.push("/admin/custom-orders")
            }
            disabled={submitting}
          >
            {step > 1 ? "Back" : "Cancel"}
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {step < 4 ? (
              <Button type="button" onClick={() => navigateToStep((step + 1) as 1 | 2 | 3 | 4)}>
                {step === 1
                  ? "Next: Order Details"
                  : step === 2
                    ? "Next: Measurements"
                    : "Next: Calculation & Summary"}
              </Button>
            ) : (
              <Button type="button" size="lg" disabled={submitting} onClick={() => void handleSubmitOrder()}>
                {submitting ? (
                  <>
                    <Spinner className="mr-2 h-4 w-4" />
                    Creating Order...
                  </>
                ) : (
                  <>
                    <Scissors className="mr-2 h-4 w-4" />
                    Create &amp; Book Order
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>

      <AddCustomerSheet
        open={addCustomerOpen}
        onOpenChange={setAddCustomerOpen}
        navigateOnBook={false}
        onCreated={handleCustomerCreated}
      />

      <Dialog
        open={Boolean(createdOrderWaPrompt)}
        onOpenChange={(open) => {
          if (!open) {
            const targetId = createdOrderWaPrompt?.firstOrderId
            setCreatedOrderWaPrompt(null)
            router.push(targetId ? `/admin/custom-orders/${targetId}` : "/admin/custom-orders")
            router.refresh()
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Custom Order Booked ({createdOrderWaPrompt?.count || 1})</DialogTitle>
            <DialogDescription>
              Send the order summary and tracking link directly on WhatsApp.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const targetId = createdOrderWaPrompt?.firstOrderId
                setCreatedOrderWaPrompt(null)
                router.push(targetId ? `/admin/custom-orders/${targetId}` : "/admin/custom-orders")
                router.refresh()
              }}
            >
              View Order
            </Button>
            {(createdOrderWaPrompt?.whatsappLinks || []).map((link, idx) => (
              <Button
                key={`${link.userId || idx}-${link.role || ""}`}
                type="button"
                className="bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                onClick={() => {
                  openWhatsAppUrl(link.whatsappUrl, link.whatsappMobileUrl)
                }}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                WhatsApp {link.role === "TAILOR" ? link.name || "Tailor" : link.role === "CUTTER" ? link.name || "Cutter" : "Customer"}
              </Button>
            ))}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddressMapPickerModal
        open={mapModalOpen}
        onClose={() => setMapModalOpen(false)}
        initialLat={addressLatitude ?? 12.9716}
        initialLng={addressLongitude ?? 77.5946}
        onSelectAddress={(picked) => {
          setAddressLine1(picked.street)
          if (picked.city) setAddressCity(picked.city)
          if (picked.state) setAddressState(picked.state)
          if (picked.postalCode) setAddressPostalCode(picked.postalCode.replace(/\D+/g, "").slice(0, 6))
          if (picked.country) setAddressCountry(picked.country)
          setAddressLatitude(picked.lat)
          setAddressLongitude(picked.lng)
        }}
      />
    </div>
  )
}

export default function AdminCreateCustomOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 md:p-8">
          <Card className="p-6 text-muted-foreground">Loading order form...</Card>
        </div>
      }
    >
      <AdminCreateCustomOrderInner />
    </Suspense>
  )
}
