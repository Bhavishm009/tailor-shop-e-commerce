"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CalendarClock,
  Check,
  Copy,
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
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { CompactServiceSelector } from "@/components/admin/compact-service-selector"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { pickWhatsAppTargetUrl } from "@/lib/client-whatsapp"
import { isValidImageFile, uploadFile } from "@/lib/file-upload"
import { validateEmail, validateIndianMobile } from "@/lib/validation"
import { formatDisplayDate } from "@/lib/date-format"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type OrderType = "STITCHING_ONLY" | "FABRIC_AND_STITCHING" | "FABRIC_ONLY"

type MeasurementField = {
  key: string
  label: string
  unit?: string
  required?: boolean
  image?: string | null
}

type StitchingServiceOption = {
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

type FabricCatalogOption = {
  id: string
  name: string
  clothType: string
  sellRatePerMeter: number
  stockMeters: number
  image?: string | null
  description?: string | null
}

type SpecialRequirementOption = {
  id: string
  name: string
  description?: string | null
  category?: string | null
  extraPrice: number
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

type ItemMeasurementState = {
  profileName: string
  notes: string
  values: Record<string, string>
}

function makeUid(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function createOrderItemDraft(service: StitchingServiceOption): OrderItemDraft {
  const defaultMeters =
    service.fabricMetersPerUnit && service.fabricMetersPerUnit > 0 ? service.fabricMetersPerUnit : 1.5
  return {
    clientId: makeUid("ord"),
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
  service: StitchingServiceOption | undefined,
  orderType: OrderType,
  fabric: FabricCatalogOption | undefined,
): string | null {
  if (orderType === "FABRIC_ONLY") {
    return fabric?.image || service?.fabricOnlyImage || service?.image || null
  }
  if (orderType === "FABRIC_AND_STITCHING") {
    return service?.fabricStitchingImage || fabric?.image || service?.image || service?.measurementGuideImage || null
  }
  return service?.image || service?.measurementGuideImage || null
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

export type CreatedCustomerResult = {
  user: {
    id: string
    name: string
    email: string
    phone?: string | null
    role: AppRole
    roles: AppRole[]
  }
  createdMeasurementId?: string | null
  createdMeasurementIds?: string[]
  createdOrderIds?: string[]
  whatsappUrl?: string
  whatsappMobileUrl?: string
  defaultPassword?: string
  address?: {
    label?: string
    street?: string
    city?: string
    state?: string
    postalCode?: string
    country?: string
    latitude?: number | null
    longitude?: number | null
  } | null
  addresses?: Array<{
    label?: string
    street: string
    city: string
    state: string
    postalCode: string
    country: string
    latitude?: number | null
    longitude?: number | null
    isDefault?: boolean
  }>
  action: "save" | "book"
}

type CreatedCredentials = {
  userId: string
  name: string
  email: string
  phone: string
  defaultPassword: string
  loginUrl: string
  embeddedLoginUrl: string
  emailSent: boolean
  whatsappUrl: string
  whatsappSent: boolean
  whatsappSender: string
  createdMeasurementId?: string | null
}

type AddressDraft = {
  draftId: string
  label: string
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  latitude: number | null
  longitude: number | null
  isDefault: boolean
  autoLocating: boolean
}

const makeAddrDraft = (isDefault = false): AddressDraft => ({
  draftId: makeUid("addr"),
  label: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  latitude: null,
  longitude: null,
  isDefault,
  autoLocating: false,
})

const createInitialCustomerForm = () => ({
  name: "",
  email: "",
  phone: "",
  roles: ["CUSTOMER"] as AppRole[],
  dateOfBirth: "",
  addresses: [] as AddressDraft[],
})

export function AddCustomerSheet({
  open,
  onOpenChange,
  allowRoleSelection = true,
  navigateOnBook = true,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  allowRoleSelection?: boolean
  navigateOnBook?: boolean
  onCreated?: (result: CreatedCustomerResult) => void
}) {
  const router = useRouter()

  // Tab 1 state (Customer Information - preserved completely)
  const [form, setForm] = useState(createInitialCustomerForm)
  const [submittedTab1, setSubmittedTab1] = useState(false)
  const [showAdvancedProfile, setShowAdvancedProfile] = useState(false)
  const [mapDraftId, setMapDraftId] = useState<string | null>(null)

  // Multi-tab state
  const [sheetStep, setSheetStep] = useState<1 | 2 | 3 | 4>(1)
  const [formError, setFormError] = useState("")
  const [savingAction, setSavingAction] = useState<null | "save" | "book">(null)

  // Dynamic Backend Catalog State
  const [services, setServices] = useState<StitchingServiceOption[]>([])
  const [fabrics, setFabrics] = useState<FabricCatalogOption[]>([])
  const [specialRequirements, setSpecialRequirements] = useState<SpecialRequirementOption[]>([])
  const [craftStaff, setCraftStaff] = useState<
    Array<{ id: string; name: string; role?: string; roles?: AppRole[]; specializations?: string; isActive?: boolean }>
  >([])
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [metaError, setMetaError] = useState("")

  // Tab 2 state (Order Details)
  const [orderItems, setOrderItems] = useState<OrderItemDraft[]>([])
  const [deliveryDate, setDeliveryDate] = useState("")
  const [inlineCutterId, setInlineCutterId] = useState("")
  const [inlineTailorId, setInlineTailorId] = useState("")
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)
  const [quickSrTargetId, setQuickSrTargetId] = useState<string | null>(null)
  const [quickSrName, setQuickSrName] = useState("")
  const [quickSrPrice, setQuickSrPrice] = useState("0")
  const [savingQuickSr, setSavingQuickSr] = useState(false)
  const [tab2Submitted, setTab2Submitted] = useState(false)

  // Tab 3 state (Dynamic Measurements keyed by item clientId so edits survive tab switching)
  const [measurementsByItem, setMeasurementsByItem] = useState<Record<string, ItemMeasurementState>>({})
  const [tab3Submitted, setTab3Submitted] = useState(false)

  // Tab 4 state (Calculation & Payment)
  const [discountText, setDiscountText] = useState("0")
  const [additionalChargesText, setAdditionalChargesText] = useState("0")
  const [advancePaymentText, setAdvancePaymentText] = useState("0")
  const [tab4Submitted, setTab4Submitted] = useState(false)

  // Credentials modal after standalone Save Customer Only
  const [credentials, setCredentials] = useState<CreatedCredentials | null>(null)
  const [copiedCreds, setCopiedCreds] = useState(false)

  const loadBackendCatalog = useCallback(async () => {
    setLoadingMeta(true)
    setMetaError("")
    try {
      const [srvRes, fabRes, staffRes, srRes] = await Promise.all([
        fetch("/api/stitching-services", { cache: "no-store" }),
        fetch("/api/cloth-options", { cache: "no-store" }),
        fetch("/api/admin/tailors?craftRole=ALL", { cache: "no-store" }),
        fetch("/api/special-requirements", { cache: "no-store" }),
      ])
      if (!srvRes.ok) {
        throw new Error("Unable to load tailoring services from server.")
      }
      const [srvData, fabData, staffData, srData] = await Promise.all([
        srvRes.json(),
        fabRes.ok ? fabRes.json() : [],
        staffRes.ok ? staffRes.json() : [],
        srRes.ok ? srRes.json() : [],
      ])
      if (Array.isArray(srvData)) setServices(srvData)
      if (Array.isArray(fabData)) setFabrics(fabData)
      if (Array.isArray(staffData)) setCraftStaff(staffData)
      if (Array.isArray(srData)) setSpecialRequirements(srData)
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : "Failed to load catalog data.")
    } finally {
      setLoadingMeta(false)
    }
  }, [])

  useEffect(() => {
    if (open && services.length === 0 && !loadingMeta) {
      void loadBackendCatalog()
    }
  }, [open, services.length, loadingMeta, loadBackendCatalog])

  const resetAllState = () => {
    setForm(createInitialCustomerForm())
    setSubmittedTab1(false)
    setShowAdvancedProfile(false)
    setMapDraftId(null)
    setSheetStep(1)
    setFormError("")
    setOrderItems([])
    setDeliveryDate("")
    setInlineCutterId("")
    setInlineTailorId("")
    setQuickSrTargetId(null)
    setQuickSrName("")
    setQuickSrPrice("0")
    setTab2Submitted(false)
    setMeasurementsByItem({})
    setTab3Submitted(false)
    setDiscountText("0")
    setAdditionalChargesText("0")
    setAdvancePaymentText("0")
    setTab4Submitted(false)
  }

  // Keep Tab 3 measurement state initialized cleanly for active non-FABRIC_ONLY items without dropping existing entries
  useEffect(() => {
    setMeasurementsByItem((prev) => {
      const next: Record<string, ItemMeasurementState> = {}
      let changed = false
      for (const item of orderItems) {
        const svc = services.find((s) => s.key === item.serviceKey)
        const needsMeas =
          item.orderType !== "FABRIC_ONLY" &&
          Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
        if (!needsMeas || !svc) continue
        if (prev[item.clientId]) {
          next[item.clientId] = prev[item.clientId]
        } else {
          next[item.clientId] = {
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
  }, [orderItems, services])

  const cutterSelectOptions = useMemo(
    () =>
      craftStaff
        .filter((s) => s.isActive !== false && (Array.isArray(s.roles) ? s.roles.includes("CUTTER") : s.role === "CUTTER"))
        .map((s) => ({
          value: s.id,
          label: `${s.name}${s.specializations ? ` • ${s.specializations}` : ""}`,
          searchText: `${s.name} ${s.specializations || ""}`,
        })),
    [craftStaff],
  )

  const tailorSelectOptions = useMemo(
    () =>
      craftStaff
        .filter((s) => s.isActive !== false && (Array.isArray(s.roles) ? s.roles.includes("TAILOR") : s.role === "TAILOR"))
        .map((s) => ({
          value: s.id,
          label: `${s.name}${s.specializations ? ` • ${s.specializations}` : ""}`,
          searchText: `${s.name} ${s.specializations || ""}`,
        })),
    [craftStaff],
  )

  // Tab 1 Validations (unchanged behavior)
  const isNameValid = form.name.trim().length >= 2
  const isEmailValid = !form.email.trim() || validateEmail(form.email.trim())
  const isPhoneValid = validateIndianMobile(form.phone)
  const isDobValid = !form.dateOfBirth || !Number.isNaN(new Date(form.dateOfBirth).getTime())
  const isAddressValid = form.addresses.every(
    (addr) =>
      addr.street.trim().length > 0 &&
      addr.city.trim().length > 0 &&
      addr.state.trim().length > 0 &&
      addr.country.trim().length > 0 &&
      /^\d{6}$/.test(addr.postalCode),
  )
  const isTab1Valid =
    isNameValid && isEmailValid && isPhoneValid && isDobValid && isAddressValid && form.roles.length > 0

  const getTab1Error = () => {
    const reasons: string[] = []
    if (!isNameValid) reasons.push("Full name (min 2 chars)")
    if (!isEmailValid) reasons.push("Valid email (or leave blank)")
    if (!isPhoneValid) reasons.push("Valid 10-digit Indian mobile number")
    if (form.roles.length === 0) reasons.push("At least one role")
    if (!isAddressValid) reasons.push("Complete 6-digit PIN & address details")
    return reasons.length > 0 ? `Tab 1 — Please check: ${reasons.join(", ")}.` : ""
  }

  // Tab 1 Address & Role Helpers (unchanged behavior)
  const addAddressDraft = () =>
    setForm((prev) => ({
      ...prev,
      addresses: [...prev.addresses, makeAddrDraft(prev.addresses.length === 0)],
    }))

  const removeAddressDraft = (draftId: string) =>
    setForm((prev) => {
      const remaining = prev.addresses.filter((a) => a.draftId !== draftId)
      if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true }
      }
      return { ...prev, addresses: remaining }
    })

  const updateAddressDraft = (draftId: string, patch: Partial<AddressDraft>) =>
    setForm((prev) => ({
      ...prev,
      addresses: prev.addresses.map((a) => (a.draftId === draftId ? { ...a, ...patch } : a)),
    }))

  const setDefaultAddressDraft = (draftId: string) =>
    setForm((prev) => ({
      ...prev,
      addresses: prev.addresses.map((a) => ({ ...a, isDefault: a.draftId === draftId })),
    }))

  const toggleRole = (role: AppRole) => {
    setForm((prev) => {
      const exists = prev.roles.includes(role)
      if (exists && prev.roles.length === 1) {
        toast.error("Select at least one role.")
        return prev
      }
      return {
        ...prev,
        roles: exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role],
      }
    })
  }

  const updateAddressFromPostalCode = async (draftId: string, postalCode: string) => {
    if (!/^\d{6}$/.test(postalCode)) return
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${postalCode}`)
      if (!response.ok) return
      const payload = (await response.json()) as Array<{
        Status?: string
        PostOffice?: Array<{ District?: string; State?: string; Country?: string }>
      }>
      const office = payload[0]?.PostOffice?.[0]
      if (payload[0]?.Status !== "Success" || !office) return
      setForm((prev) => ({
        ...prev,
        addresses: prev.addresses.map((a) =>
          a.draftId === draftId
            ? {
                ...a,
                city: a.city.trim() ? a.city : office.District || a.city,
                state: a.state.trim() ? a.state : office.State || a.state,
                country: a.country.trim() ? a.country : office.Country || a.country || "India",
              }
            : a,
        ),
      }))
    } catch {
      // ignore postal lookup failures
    }
  }

  const autofillFromLocation = async (draftId: string) => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported in this browser.")
      return
    }
    updateAddressDraft(draftId, { autoLocating: true })
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
        })
      })
      const { latitude, longitude } = position.coords
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1`,
      )
      if (!response.ok) throw new Error("Failed to resolve address.")
      const data = (await response.json()) as {
        address?: {
          road?: string
          suburb?: string
          city?: string
          town?: string
          village?: string
          state?: string
          postcode?: string
          country?: string
        }
      }
      const addr = data.address || {}
      const normalizedPin = (addr.postcode || "").replace(/\D/g, "").slice(0, 6)
      setForm((prev) => ({
        ...prev,
        addresses: prev.addresses.map((a) =>
          a.draftId === draftId
            ? {
                ...a,
                street: a.street || [addr.road, addr.suburb].filter(Boolean).join(", "),
                city: a.city || addr.city || addr.town || addr.village || "",
                state: a.state || addr.state || "",
                postalCode: a.postalCode || normalizedPin,
                country: a.country || addr.country || "India",
                latitude,
                longitude,
              }
            : a,
        ),
      }))
      toast.success("Address filled from current location.")
    } catch {
      toast.error("Unable to auto-detect address. Try Select on Map or enter manually.")
    } finally {
      updateAddressDraft(draftId, { autoLocating: false })
    }
  }

  // Tab 2 Order Item Mutators
  const addServiceToOrder = (service: StitchingServiceOption) => {
    setOrderItems((prev) => [...prev, createOrderItemDraft(service)])
  }

  const toggleCatalogService = (service: StitchingServiceOption) => {
    const existingCount = orderItems.filter((it) => it.serviceKey === service.key).length
    if (existingCount === 0) {
      addServiceToOrder(service)
    } else {
      setOrderItems((prev) => prev.filter((it) => it.serviceKey !== service.key))
    }
  }

  const updateOrderItem = (clientId: string, updater: (prev: OrderItemDraft) => OrderItemDraft) => {
    setOrderItems((prev) => prev.map((it) => (it.clientId === clientId ? updater(it) : it)))
  }

  const updateItemQuantityText = (item: OrderItemDraft, nextText: string) => {
    const svc = services.find((s) => s.key === item.serviceKey)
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
    const current = parsePositiveIntStrict(item.quantityText) ?? 1
    const nextQty = Math.max(1, current + delta)
    updateItemQuantityText(item, String(nextQty))
  }

  const updateItemOrderType = (item: OrderItemDraft, nextType: OrderType) => {
    const svc = services.find((s) => s.key === item.serviceKey)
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
    if (!quickSrName.trim()) {
      toast.error("Enter a special requirement name.")
      return
    }
    setSavingQuickSr(true)
    try {
      const res = await fetch("/api/admin/special-requirements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickSrName.trim(),
          extraPrice: Number(quickSrPrice) || 0,
          isActive: true,
        }),
      })
      const created = (await res.json().catch(() => null)) as SpecialRequirementOption | null
      if (!res.ok || !created?.id) {
        toast.error("Could not save requirement.")
        return
      }
      setSpecialRequirements((prev) => [...prev, created])
      toggleItemSpecialReq(targetItemId, created)
      setQuickSrTargetId(null)
      setQuickSrName("")
      setQuickSrPrice("0")
      toast.success(`Added "${created.name}" and selected for item.`)
    } finally {
      setSavingQuickSr(false)
    }
  }

  // Items that require backend measurements (Tab 3)
  const itemsRequiringMeasurements = useMemo(
    () =>
      orderItems.filter((item) => {
        if (item.orderType === "FABRIC_ONLY") return false
        const svc = services.find((s) => s.key === item.serviceKey)
        return Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
      }),
    [orderItems, services],
  )

  const hasAnyTailoringItems = useMemo(
    () => orderItems.some((it) => it.orderType !== "FABRIC_ONLY"),
    [orderItems],
  )

  // Validation helpers for Tabs 2, 3, 4
  const getTab2Error = () => {
    if (orderItems.length === 0) {
      return "Select at least one tailoring service in Order Details."
    }
    for (let i = 0; i < orderItems.length; i += 1) {
      const item = orderItems[i]
      const svc = services.find((s) => s.key === item.serviceKey)
      const label = svc?.name || `Item #${i + 1}`
      const qty = parsePositiveIntStrict(item.quantityText)
      if (qty === null) {
        return `Enter a valid whole number quantity (minimum 1) for ${label}.`
      }
      if (item.orderType === "FABRIC_AND_STITCHING" || item.orderType === "FABRIC_ONLY") {
        const fabric = fabrics.find((f) => f.id === item.fabricId)
        if (!fabric) {
          return `Select a fabric for ${label} (${item.orderType === "FABRIC_ONLY" ? "Fabric Only" : "Fabric + Stitching"}).`
        }
        const meters = Number(item.metersText)
        if (!Number.isFinite(meters) || meters <= 0) {
          return `Enter valid fabric meters (> 0) for ${label}.`
        }
        if (meters > fabric.stockMeters) {
          return `Requested ${meters.toFixed(2)}m exceeds available stock (${fabric.stockMeters.toFixed(2)}m) for ${fabric.name}.`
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
      const svc = services.find((s) => s.key === item.serviceKey)
      const state = measurementsByItem[item.clientId]
      const label = svc?.name || "Service"
      if (!state?.profileName?.trim()) {
        return `Enter a measurement profile name for ${label}.`
      }
      const fields = svc?.measurementFields || []
      for (const field of fields) {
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
    return ""
  }

  // Live Itemized & Order Financial Calculations (Tab 4)
  const itemBreakdowns = useMemo(() => {
    return orderItems.map((item) => {
      const svc = services.find((s) => s.key === item.serviceKey)
      const fabric = fabrics.find((f) => f.id === item.fabricId)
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
  }, [orderItems, services, fabrics])

  const financialSummary = useMemo(() => {
    const subtotal = Math.round(itemBreakdowns.reduce((sum, b) => sum + b.itemTotal, 0) * 100) / 100
    const discountParsed = parseNonNegativeFloat(discountText)
    const addParsed = parseNonNegativeFloat(additionalChargesText)
    const advanceParsed = parseNonNegativeFloat(advancePaymentText)

    const discount = discountParsed ?? 0
    const additionalCharges = addParsed ?? 0
    const grandTotal = Math.max(0, Math.round((subtotal + additionalCharges - discount) * 100) / 100)
    const advance = advanceParsed ?? 0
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
      advanceInvalid: advanceParsed === null || advance > grandTotal,
    }
  }, [itemBreakdowns, discountText, additionalChargesText, advancePaymentText])

  const getTab4Error = () => {
    if (financialSummary.additionalInvalid) return "Additional charges must be zero or positive."
    if (financialSummary.discountInvalid) return "Discount cannot be negative or exceed total amount."
    if (financialSummary.advanceInvalid) return "Advance payment cannot be negative or exceed Grand Total."
    return ""
  }

  const navigateToStep = (targetStep: 1 | 2 | 3 | 4) => {
    setFormError("")
    if (targetStep <= sheetStep) {
      setSheetStep(targetStep)
      return
    }
    if (targetStep >= 2) {
      setSubmittedTab1(true)
      const err1 = getTab1Error()
      if (err1) {
        setFormError(err1)
        toast.error(err1)
        setSheetStep(1)
        return
      }
    }
    if (targetStep >= 3) {
      setTab2Submitted(true)
      const err2 = getTab2Error()
      if (err2) {
        setFormError(err2)
        toast.error(err2)
        setSheetStep(2)
        return
      }
    }
    if (targetStep >= 4) {
      setTab3Submitted(true)
      const err3 = getTab3Error()
      if (err3) {
        setFormError(err3)
        toast.error(err3)
        setSheetStep(3)
        return
      }
    }
    setSheetStep(targetStep)
  }

  const buildAddressesPayload = () =>
    form.addresses.map((addr) => ({
      label: addr.label.trim() || undefined,
      street: addr.street.trim(),
      city: addr.city.trim(),
      state: addr.state.trim(),
      postalCode: addr.postalCode.trim(),
      country: addr.country.trim(),
      latitude: addr.latitude,
      longitude: addr.longitude,
      isDefault: addr.isDefault,
    }))

  // Quick Save Customer Only from Tab 1 (preserves original Customer Info capability)
  const submitCustomerOnly = async () => {
    setSubmittedTab1(true)
    setFormError("")
    const err1 = getTab1Error()
    if (err1) {
      setFormError(err1)
      toast.error(err1)
      return
    }

    setSavingAction("save")
    const waWindow = typeof window !== "undefined" ? window.open("about:blank", "_blank") : null

    try {
      const primaryRole: AppRole = form.roles.includes("CUSTOMER") ? "CUSTOMER" : form.roles[0]
      const addressesPayload = buildAddressesPayload()
      const addressPayload = addressesPayload.find((a) => a.isDefault) || addressesPayload[0] || undefined

      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          ...(form.email.trim() ? { email: form.email.trim() } : {}),
          phone: form.phone.trim(),
          role: primaryRole,
          roles: form.roles,
          dateOfBirth: form.dateOfBirth || undefined,
          addresses: addressesPayload.length > 0 ? addressesPayload : undefined,
        }),
      })

      const data = (await response.json().catch(() => ({}))) as {
        id?: string
        name?: string
        email?: string
        phone?: string
        role?: AppRole
        roles?: AppRole[]
        defaultPassword?: string
        loginUrl?: string
        embeddedLoginUrl?: string
        emailSent?: boolean
        whatsappUrl?: string
        whatsappMobileUrl?: string
        whatsappSent?: boolean
        whatsappSender?: string
        error?: string
      }

      if (!response.ok || !data.id) {
        waWindow?.close()
        const msg = data.error || "Failed to create customer."
        setFormError(msg)
        toast.error(msg)
        return
      }

      const targetWhatsappUrl = pickWhatsAppTargetUrl(data.whatsappUrl, data.whatsappMobileUrl)
      if (targetWhatsappUrl && !data.whatsappSent && waWindow && !waWindow.closed) {
        waWindow.location.href = targetWhatsappUrl
        waWindow.focus()
      } else if (waWindow && !waWindow.closed) {
        waWindow.close()
      }

      if (data.defaultPassword) {
        setCredentials({
          userId: data.id,
          name: data.name || form.name.trim(),
          email: data.email || form.email.trim(),
          phone: data.phone || form.phone.trim(),
          defaultPassword: data.defaultPassword,
          loginUrl: data.loginUrl || `${window.location.origin}/login`,
          embeddedLoginUrl:
            data.embeddedLoginUrl ||
            `${window.location.origin}/login?email=${encodeURIComponent(data.email || form.email.trim())}`,
          emailSent: Boolean(data.emailSent),
          whatsappUrl: targetWhatsappUrl,
          whatsappSent: Boolean(data.whatsappSent),
          whatsappSender: data.whatsappSender || "9970538195",
          createdMeasurementId: null,
        })
        setCopiedCreds(false)
      }

      toast.success("Customer created successfully.", {
        duration: 8000,
        action: targetWhatsappUrl
          ? {
              label: "Send on WhatsApp",
              onClick: () => window.open(targetWhatsappUrl, "_blank", "noopener,noreferrer"),
            }
          : undefined,
      })

      resetAllState()
      onOpenChange(false)
      onCreated?.({
        user: {
          id: data.id,
          name: data.name || form.name.trim(),
          email: data.email || form.email.trim(),
          phone: data.phone || form.phone.trim(),
          role: data.role || primaryRole,
          roles: data.roles || form.roles,
        },
        whatsappUrl: data.whatsappUrl,
        whatsappMobileUrl: data.whatsappMobileUrl,
        defaultPassword: data.defaultPassword,
        address: addressPayload ?? null,
        addresses: addressesPayload,
        action: "save",
      })
    } catch {
      waWindow?.close()
      setFormError("Network error while creating customer.")
      toast.error("Network error while creating customer.")
    } finally {
      if (waWindow && waWindow.location.href === "about:blank") {
        waWindow.close()
      }
      setSavingAction(null)
    }
  }

  // Final Complete Order Submission across Tabs 1 -> 2 -> 3 -> 4
  const submitCompleteWorkflow = async () => {
    setSubmittedTab1(true)
    setTab2Submitted(true)
    setTab3Submitted(true)
    setTab4Submitted(true)
    setFormError("")

    const err1 = getTab1Error()
    if (err1) {
      setFormError(err1)
      toast.error(err1)
      setSheetStep(1)
      return
    }
    const err2 = getTab2Error()
    if (err2) {
      setFormError(err2)
      toast.error(err2)
      setSheetStep(2)
      return
    }
    const err3 = getTab3Error()
    if (err3) {
      setFormError(err3)
      toast.error(err3)
      setSheetStep(3)
      return
    }
    const err4 = getTab4Error()
    if (err4) {
      setFormError(err4)
      toast.error(err4)
      setSheetStep(4)
      return
    }

    setSavingAction("book")
    try {
      const primaryRole: AppRole = form.roles.includes("CUSTOMER") ? "CUSTOMER" : form.roles[0]
      const addressesPayload = buildAddressesPayload()
      const addressPayload = addressesPayload.find((a) => a.isDefault) || addressesPayload[0] || undefined

      // Prepare measurements strictly for items needing them
      const measurementsPayload = itemsRequiringMeasurements.map((item) => {
        const svc = services.find((s) => s.key === item.serviceKey)
        const state = measurementsByItem[item.clientId]
        const measurementData = Object.entries(state?.values || {}).reduce<Record<string, number | string | null>>(
          (acc, [key, rawValue]) => {
            if (!rawValue?.trim()) return acc
            const numeric = Number(rawValue)
            acc[key] = Number.isFinite(numeric) ? numeric : rawValue
            return acc
          },
          {},
        )
        return {
          _itemClientId: item.clientId,
          name: (state?.profileName || `${svc?.name || "Garment"} Fit`).trim(),
          notes: (state?.notes || "").trim(),
          serviceKey: item.serviceKey,
          measurementType: svc?.measurementType || undefined,
          measurementData,
        }
      })

      const userRes = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          ...(form.email.trim() ? { email: form.email.trim() } : {}),
          phone: form.phone.trim(),
          role: primaryRole,
          roles: form.roles,
          dateOfBirth: form.dateOfBirth || undefined,
          addresses: addressesPayload.length > 0 ? addressesPayload : undefined,
          measurements:
            measurementsPayload.length > 0
              ? measurementsPayload.map(({ _itemClientId: _unused, ...rest }) => rest)
              : undefined,
        }),
      })

      const userData = (await userRes.json().catch(() => ({}))) as {
        id?: string
        name?: string
        email?: string
        phone?: string
        role?: AppRole
        roles?: AppRole[]
        createdMeasurementId?: string | null
        createdMeasurementIds?: string[]
        defaultPassword?: string
        whatsappUrl?: string
        whatsappMobileUrl?: string
        error?: string
      }

      if (!userRes.ok || !userData.id) {
        const msg = userData.error || "Failed to create customer."
        setFormError(msg)
        toast.error(msg)
        return
      }

      const itemToMeasurementId = new Map<string, string>()
      const createdIds = userData.createdMeasurementIds || []
      measurementsPayload.forEach((entry, idx) => {
        if (createdIds[idx]) itemToMeasurementId.set(entry._itemClientId, createdIds[idx])
      })

      const orderRes = await fetch("/api/admin/custom-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: userData.id,
          cutterId: hasAnyTailoringItems && inlineCutterId ? inlineCutterId : undefined,
          tailorId: hasAnyTailoringItems && inlineTailorId ? inlineTailorId : undefined,
          deliveryDate,
          discount: financialSummary.discount,
          additionalCharges: financialSummary.additionalCharges,
          advanceAmount: financialSummary.advance,
          contactName: form.name.trim(),
          contactPhone: form.phone.trim(),
          ...(addressPayload
            ? {
                addressLine1: addressPayload.street,
                addressCity: addressPayload.city,
                addressState: addressPayload.state,
                addressPostalCode: addressPayload.postalCode,
                addressCountry: addressPayload.country,
                addressLatitude: addressPayload.latitude,
                addressLongitude: addressPayload.longitude,
              }
            : {}),
          items: orderItems.map((it) => {
            const qty = parsePositiveIntStrict(it.quantityText) ?? 1
            const svc = services.find((s) => s.key === it.serviceKey)
            const chosenFab = fabrics.find((f) => f.id === it.fabricId)
            const isFabricOrder = it.orderType === "FABRIC_AND_STITCHING" || it.orderType === "FABRIC_ONLY"
            const measId =
              it.orderType === "FABRIC_ONLY" ? null : itemToMeasurementId.get(it.clientId) || null

            return {
              serviceKey: it.serviceKey,
              orderType: it.orderType,
              measurementId: measId,
              quantity: qty,
              fabricMode:
                it.orderType === "STITCHING_ONLY"
                  ? it.fabricImage
                    ? "WITH_OWN_FABRIC"
                    : "WITHOUT_FABRIC"
                  : "WITH_SHOP_FABRIC",
              clothType: isFabricOrder ? chosenFab?.clothType : it.clothType,
              fabricOptionId: isFabricOrder ? it.fabricId : undefined,
              fabricMeters: isFabricOrder ? Number(it.metersText) || 0 : undefined,
              fabricConsumptionMode: isFabricOrder ? "TOTAL" : undefined,
              customFabricPrice:
                isFabricOrder && it.fabricPriceManuallyEdited && it.customFabricPriceText.trim() !== ""
                  ? Number(it.customFabricPriceText)
                  : undefined,
              fabricImage:
                it.fabricImage ||
                (isFabricOrder
                  ? getOrderTypeImageUrl(svc, it.orderType, chosenFab)
                  : svc?.image || null),
              specialRequirements:
                it.orderType !== "FABRIC_ONLY" && it.specialRequirements.length > 0
                  ? it.specialRequirements
                  : undefined,
              notes: it.notes.trim() || undefined,
            }
          }),
        }),
      })

      const orderPayload = (await orderRes.json().catch(() => ({}))) as {
        orders?: Array<{ id: string }>
        orderIds?: string[]
        count?: number
        error?: string
      }

      if (!orderRes.ok) {
        const msg = orderPayload.error || "Customer was saved, but order booking failed."
        setFormError(msg)
        toast.error(msg)
        return
      }

      toast.success(
        `Customer created & ${orderPayload.count || orderItems.length} order item(s) saved!`,
        { duration: 8000 },
      )

      const createdResult: CreatedCustomerResult = {
        user: {
          id: userData.id,
          name: userData.name || form.name.trim(),
          email: userData.email || form.email.trim(),
          phone: userData.phone || form.phone.trim(),
          role: userData.role || primaryRole,
          roles: userData.roles || form.roles,
        },
        createdMeasurementId: userData.createdMeasurementId ?? null,
        createdMeasurementIds: userData.createdMeasurementIds ?? [],
        createdOrderIds: orderPayload.orderIds || [],
        whatsappUrl: userData.whatsappUrl,
        whatsappMobileUrl: userData.whatsappMobileUrl,
        defaultPassword: userData.defaultPassword,
        address: addressPayload ?? null,
        addresses: addressesPayload,
        action: "book",
      }

      resetAllState()
      onOpenChange(false)
      onCreated?.(createdResult)

      if (navigateOnBook && orderPayload.orders?.[0]?.id) {
        router.push(`/admin/custom-orders/${orderPayload.orders[0].id}`)
      }
    } catch {
      setFormError("Network error while saving customer and order.")
      toast.error("Network error while saving customer and order.")
    } finally {
      setSavingAction(null)
    }
  }

  const TAB_ITEMS: Array<{ id: 1 | 2 | 3 | 4; label: string }> = [
    { id: 1, label: "1. Customer Information" },
    { id: 2, label: "2. Order Details" },
    { id: 3, label: "3. Measurements" },
    { id: 4, label: "4. Calculation & Summary" },
  ]

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          onOpenChange(nextOpen)
          if (!nextOpen) {
            resetAllState()
          }
        }}
      >
        <SheetContent
          side="right"
          className="inset-x-0 left-0 right-0 w-full max-w-[100vw] overflow-y-auto overflow-x-hidden p-0 sm:left-auto sm:right-0 sm:max-w-3xl"
        >
          <SheetHeader className="min-w-0 border-b px-4 py-4 pr-10">
            <SheetTitle>Add Customer &amp; Order Workflow</SheetTitle>
            <SheetDescription>
              Step {sheetStep} of 4 —{" "}
              {sheetStep === 1
                ? "Customer Information"
                : sheetStep === 2
                  ? "Order Details"
                  : sheetStep === 3
                    ? "Measurements"
                    : "Calculation & Summary"}
            </SheetDescription>
            <div className="grid grid-cols-2 gap-1.5 pt-2 sm:grid-cols-4">
              {TAB_ITEMS.map((tab) => {
                const active = sheetStep === tab.id
                const done = sheetStep > tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => navigateToStep(tab.id)}
                    className={`rounded-md border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : done
                          ? "border-accent/50 bg-accent/15 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span className="line-clamp-1">{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </SheetHeader>

          <div className="grid min-w-0 grid-cols-1 gap-4 px-4 py-4">
            {formError ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </p>
            ) : null}

            {/* ============================================================== */}
            {/* TAB 1 — CUSTOMER INFORMATION (PRESERVED UNCHANGED)             */}
            {/* ============================================================== */}
            {sheetStep === 1 ? (
              <>
                <div className="space-y-1">
                  <label htmlFor="quick-add-customer-name" className="text-sm font-medium">
                    Full Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="quick-add-customer-name"
                    placeholder="Full name"
                    aria-invalid={!isNameValid && (Boolean(form.name) || submittedTab1)}
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  />
                  {!isNameValid && (form.name || submittedTab1) ? (
                    <p className="text-xs text-destructive">Name is required (min 2 characters)</p>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="quick-add-customer-email" className="text-sm font-medium">
                      Email <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                    </label>
                    <Input
                      id="quick-add-customer-email"
                      type="email"
                      placeholder="customer@example.com (optional)"
                      aria-invalid={!isEmailValid && (Boolean(form.email) || submittedTab1)}
                      value={form.email}
                      onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                    />
                    {!isEmailValid && (form.email || submittedTab1) ? (
                      <p className="text-xs text-destructive">Enter a valid email or leave blank</p>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="quick-add-customer-phone" className="text-sm font-medium">
                      Phone <span className="text-destructive">*</span>
                    </label>
                    <PhoneInputWithContact
                      id="quick-add-customer-phone"
                      value={form.phone}
                      placeholder="10-digit mobile"
                      onChange={(phone) => setForm((prev) => ({ ...prev, phone }))}
                      onContactPicked={({ name }) => {
                        if (!name) return
                        setForm((prev) => (prev.name.trim() ? prev : { ...prev, name }))
                      }}
                    />
                    {!isPhoneValid && (form.phone || submittedTab1) ? (
                      <p className="text-xs text-destructive">Valid 10-digit Indian mobile is required</p>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-md border p-2.5 space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedProfile((p) => !p)}
                    className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span>
                      Optional: Roles ({form.roles.map((r) => ROLE_LABELS[r]).join(", ")}) &amp; Date of Birth
                    </span>
                    <span className="text-accent">{showAdvancedProfile ? "Hide" : "Customize"}</span>
                  </button>
                  {showAdvancedProfile ? (
                    <div className="space-y-3 border-t pt-2.5">
                      {allowRoleSelection ? (
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">
                            Assigned Roles (Multi-select) <span className="text-destructive">*</span>
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {ALL_ROLES.map((role) => {
                              const checked = form.roles.includes(role)
                              return (
                                <button
                                  key={role}
                                  type="button"
                                  onClick={() => toggleRole(role)}
                                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                    checked
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  {ROLE_LABELS[role]}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}

                      <div className="space-y-1">
                        <label className="text-xs font-medium">Date Of Birth (Optional)</label>
                        <DatePicker
                          value={form.dateOfBirth}
                          onChange={(value) => setForm((prev) => ({ ...prev, dateOfBirth: value }))}
                          placeholder="Date of birth"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-3 rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Addresses ({form.addresses.length})</p>
                      <p className="text-xs text-muted-foreground">
                        Add home, office, or pickup locations using interactive map &amp; GPS.
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={addAddressDraft}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      {form.addresses.length === 0 ? "Add Address" : "Add Another"}
                    </Button>
                  </div>

                  {form.addresses.map((addr, aIdx) => (
                    <div key={addr.draftId} className="space-y-3 rounded-md border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Address #{aIdx + 1}
                          </p>
                          <button
                            type="button"
                            onClick={() => setDefaultAddressDraft(addr.draftId)}
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                              addr.isDefault
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {addr.isDefault ? "Default" : "Set Default"}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setMapDraftId(addr.draftId)}
                          >
                            <MapPin className="mr-1.5 h-3.5 w-3.5" />
                            Pick on Map
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void autofillFromLocation(addr.draftId)}
                            disabled={addr.autoLocating}
                          >
                            {addr.autoLocating ? (
                              <>
                                <Spinner className="mr-1.5 h-3.5 w-3.5" />
                                GPS...
                              </>
                            ) : (
                              "Current GPS"
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                            onClick={() => removeAddressDraft(addr.draftId)}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" />
                            Remove
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Label (Optional)</label>
                          <Input
                            placeholder="Home / Office / Boutique"
                            value={addr.label}
                            onChange={(e) => updateAddressDraft(addr.draftId, { label: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Street / House No. *</label>
                          <Input
                            placeholder="Flat, house no, street, area"
                            value={addr.street}
                            onChange={(e) => updateAddressDraft(addr.draftId, { street: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">City *</label>
                          <Input
                            placeholder="City"
                            value={addr.city}
                            onChange={(e) => updateAddressDraft(addr.draftId, { city: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">State *</label>
                          <Input
                            placeholder="State"
                            value={addr.state}
                            onChange={(e) => updateAddressDraft(addr.draftId, { state: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">PIN Code *</label>
                          <Input
                            placeholder="6-digit PIN"
                            inputMode="numeric"
                            maxLength={6}
                            value={addr.postalCode}
                            onChange={(e) => {
                              const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 6)
                              updateAddressDraft(addr.draftId, { postalCode: digitsOnly })
                              if (digitsOnly.length === 6) {
                                void updateAddressFromPostalCode(addr.draftId, digitsOnly)
                              }
                            }}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Country *</label>
                          <Input
                            placeholder="Country"
                            value={addr.country}
                            onChange={(e) => updateAddressDraft(addr.draftId, { country: e.target.value })}
                          />
                        </div>
                      </div>
                      {addr.latitude !== null && addr.longitude !== null ? (
                        <p className="text-[11px] text-muted-foreground">
                          Pinned coordinates: {addr.latitude.toFixed(5)}, {addr.longitude.toFixed(5)}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            {/* ============================================================== */}
            {/* TAB 2 — ORDER DETAILS (NO CUSTOMER PII DISPLAYED)              */}
            {/* ============================================================== */}
            {sheetStep === 2 ? (
              <div className="space-y-5">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">Select Tailoring Services</h3>
                      <p className="text-xs text-muted-foreground">
                        Loaded dynamically from your service catalog. Select one or multiple services.
                      </p>
                    </div>
                    {metaError ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => void loadBackendCatalog()}>
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Retry
                      </Button>
                    ) : null}
                  </div>

                  {loadingMeta ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-20 w-full rounded-lg" />
                      ))}
                    </div>
                  ) : metaError ? (
                    <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                      {metaError}
                    </div>
                  ) : services.length === 0 ? (
                    <div className="rounded-md border p-4 text-center text-xs text-muted-foreground">
                      No active tailoring services configured in backend.
                    </div>
                  ) : (
                    <CompactServiceSelector
                      services={services}
                      selectedKeys={orderItems.map((it) => it.serviceKey)}
                      onAddService={(svc) => addServiceToOrder(svc as StitchingServiceOption)}
                      onToggleService={(svc) => toggleCatalogService(svc as StitchingServiceOption)}
                      emptyLabel="No active tailoring services configured in backend."
                    />
                  )}
                </div>

                {/* Selected Items Configuration */}
                {orderItems.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Selected Order Items ({orderItems.length})</h3>
                    </div>

                    {orderItems.map((item, idx) => {
                      const svc = services.find((s) => s.key === item.serviceKey)
                      const selectedFabric = fabrics.find((f) => f.id === item.fabricId)
                      const dynamicPreviewUrl = getOrderTypeImageUrl(svc, item.orderType, selectedFabric)
                      const qtyParsed = parsePositiveIntStrict(item.quantityText)
                      const qtyValid = qtyParsed !== null
                      const defaultPerUnit =
                        svc?.fabricMetersPerUnit && svc.fabricMetersPerUnit > 0
                          ? svc.fabricMetersPerUnit
                          : 1.5
                      const suggestedTotalMeters = Number((defaultPerUnit * (qtyParsed ?? 1)).toFixed(2))
                      const metersVal = Number(item.metersText)
                      const showFabricPicker =
                        item.orderType === "FABRIC_AND_STITCHING" || item.orderType === "FABRIC_ONLY"

                      return (
                        <div key={item.clientId} className="space-y-3.5 rounded-lg border bg-card p-3.5">
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2.5">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  Item #{idx + 1}
                                </span>
                                <span className="text-sm font-semibold">{svc?.name || item.serviceKey}</span>
                                {svc?.category ? <Badge variant="outline">{svc.category}</Badge> : null}
                              </div>
                              {item.orderType !== "FABRIC_ONLY" && svc ? (
                                <p className="text-xs text-muted-foreground">
                                  Stitching rate: Rs. {svc.customerPrice.toLocaleString("en-IN")} / unit
                                </p>
                              ) : (
                                <p className="text-xs text-muted-foreground">
                                  Fabric purchase only — no stitching charge
                                </p>
                              )}
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                              onClick={() =>
                                setOrderItems((prev) => prev.filter((row) => row.clientId !== item.clientId))
                              }
                            >
                              <Trash2 className="mr-1 h-3.5 w-3.5" />
                              Remove
                            </Button>
                          </div>

                          {/* Visual Preview + Quantity Row */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[136px_minmax(0,1fr)]">
                            <div className="space-y-1">
                              <div className="relative h-32 w-full overflow-hidden rounded-md border bg-muted/30">
                                {dynamicPreviewUrl ? (
                                  <img
                                    src={dynamicPreviewUrl}
                                    alt={`${svc?.name || "Order item"} - ${item.orderType}`}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted-foreground">
                                    {item.orderType === "FABRIC_ONLY" ? (
                                      <Layers className="h-6 w-6" />
                                    ) : (
                                      <Scissors className="h-6 w-6" />
                                    )}
                                    <span className="text-[10px]">No Image</span>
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
                            </div>

                            <div className="space-y-3">
                              {/* Order Type Selection */}
                              <div className="space-y-1.5">
                                <label className="text-xs font-medium">Order Type *</label>
                                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                                  {ORDER_TYPE_META.map((opt) => {
                                    const active = item.orderType === opt.id
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => updateItemOrderType(item, opt.id)}
                                        className={`rounded-md border p-2 text-left transition-colors ${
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

                              {/* Editable Quantity Control (allows clearing "1" cleanly) */}
                              <div className="space-y-1">
                                <label htmlFor={`qty-input-${item.clientId}`} className="text-xs font-medium">
                                  Quantity *
                                </label>
                                <div className="flex items-center gap-2 max-w-[220px]">
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="outline"
                                    className="h-9 w-9 shrink-0"
                                    aria-label="Decrease quantity"
                                    onClick={() => stepItemQuantity(item, -1)}
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </Button>
                                  <Input
                                    id={`qty-input-${item.clientId}`}
                                    type="text"
                                    inputMode="numeric"
                                    value={item.quantityText}
                                    aria-invalid={!qtyValid && (tab2Submitted || item.quantityText !== "")}
                                    onChange={(e) => {
                                      // Allow full clearing or digit entry without clamping back to "1" while typing
                                      const raw = e.target.value
                                      if (/^[0-9]*$/.test(raw)) {
                                        updateItemQuantityText(item, raw)
                                      } else {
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
                                    aria-label="Increase quantity"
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

                          {/* Dynamic Fabric Selection ONLY for Fabric + Stitching and Fabric Only */}
                          {showFabricPicker ? (
                            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                <div className="space-y-1 sm:col-span-2">
                                  <label className="text-xs font-medium">Select Fabric (Shop Catalog) *</label>
                                  <SearchableSelect
                                    value={item.fabricId}
                                    onValueChange={(val) =>
                                      updateOrderItem(item.clientId, (row) => {
                                        const pickedFab = fabrics.find((f) => f.id === val)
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
                                    options={fabrics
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
                                        const fab = fabrics.find((f) => f.id === row.fabricId)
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
                                        {selectedFabric.clothType} • Rs. {selectedFabric.sellRatePerMeter}/m • In stock:{" "}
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
                            /* Stitching Only — customer brings own fabric; optional reference photo/cloth tag */
                            <div className="space-y-2 rounded-md border bg-muted/15 p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground">
                                  Customer brings own fabric — no shop fabric charges applied.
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

                          {/* Special Requirements for Stitching Items */}
                          {item.orderType !== "FABRIC_ONLY" ? (
                            <div className="space-y-2 rounded-md border bg-background p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-medium">
                                  Special Requirements ({item.specialRequirements.length} selected)
                                </span>
                                <button
                                  type="button"
                                  className="text-xs font-semibold text-accent hover:underline"
                                  onClick={() =>
                                    setQuickSrTargetId((prev) => (prev === item.clientId ? null : item.clientId))
                                  }
                                >
                                  {quickSrTargetId === item.clientId ? "Close" : "+ Add Requirement"}
                                </button>
                              </div>
                              {specialRequirements.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {specialRequirements.map((sr) => {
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
                              {quickSrTargetId === item.clientId ? (
                                <div className="flex flex-wrap items-end gap-2 border-t pt-2">
                                  <Input
                                    value={quickSrName}
                                    onChange={(e) => setQuickSrName(e.target.value)}
                                    placeholder="Requirement name"
                                    className="h-8 flex-1 min-w-[140px] text-xs"
                                  />
                                  <Input
                                    type="number"
                                    min="0"
                                    value={quickSrPrice}
                                    onChange={(e) => setQuickSrPrice(e.target.value)}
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
                            placeholder="Item notes / instructions (optional)"
                          />
                        </div>
                      )
                    })}
                  </div>
                ) : null}

                {/* Expected Delivery Date & Optional Workshop Staff */}
                <div className="space-y-3 rounded-lg border p-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                    <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium">Assign Cutter (Optional)</label>
                        <SearchableSelect
                          value={inlineCutterId}
                          onValueChange={setInlineCutterId}
                          options={cutterSelectOptions}
                          placeholder="Assign later (optional)"
                          searchPlaceholder="Search cutters..."
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium">Assign Tailor (Optional)</label>
                        <SearchableSelect
                          value={inlineTailorId}
                          onValueChange={setInlineTailorId}
                          options={tailorSelectOptions}
                          placeholder="Assign later (optional)"
                          searchPlaceholder="Search tailors..."
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* ============================================================== */}
            {/* TAB 3 — MEASUREMENTS (BACKEND-DRIVEN, NO CUSTOMER PII)         */}
            {/* ============================================================== */}
            {sheetStep === 3 ? (
              <div className="space-y-4">
                {itemsRequiringMeasurements.length === 0 ? (
                  <div className="rounded-lg border bg-muted/20 p-6 text-center space-y-2">
                    <Package className="mx-auto h-7 w-7 text-muted-foreground" />
                    <p className="text-sm font-semibold">No Measurements Required</p>
                    <p className="text-xs text-muted-foreground">
                      Your selected order items are Fabric Only or do not require measurements. Proceed to Calculation &amp; Summary.
                    </p>
                  </div>
                ) : (
                  itemsRequiringMeasurements.map((item, idx) => {
                    const svc = services.find((s) => s.key === item.serviceKey)
                    const fields = svc?.measurementFields || []
                    const measState = measurementsByItem[item.clientId] || {
                      profileName: `${svc?.name || "Garment"} Fit`,
                      notes: "",
                      values: {},
                    }
                    const qty = parsePositiveIntStrict(item.quantityText) ?? 1

                    return (
                      <div key={item.clientId} className="space-y-3 rounded-lg border bg-card p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                          <div className="flex items-center gap-2">
                            <Ruler className="h-4 w-4 text-accent" />
                            <h3 className="text-sm font-semibold">
                              #{idx + 1} {svc?.name || item.serviceKey}
                            </h3>
                            <Badge variant="outline">Qty: {qty}</Badge>
                            <Badge variant="secondary">
                              {item.orderType === "STITCHING_ONLY" ? "Stitching Only" : "Fabric + Stitching"}
                            </Badge>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-medium">Measurement Profile Name *</label>
                          <Input
                            value={measState.profileName}
                            aria-invalid={tab3Submitted && !measState.profileName.trim()}
                            onChange={(e) =>
                              setMeasurementsByItem((prev) => ({
                                ...prev,
                                [item.clientId]: { ...measState, profileName: e.target.value },
                              }))
                            }
                            placeholder={`e.g. ${svc?.name || "Garment"} Fit`}
                          />
                        </div>

                        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {fields.map((field) => {
                              const rawVal = measState.values[field.key] || ""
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
                                          ...measState,
                                          values: { ...measState.values, [field.key]: e.target.value },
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
                            value={measState.notes}
                            onChange={(e) =>
                              setMeasurementsByItem((prev) => ({
                                ...prev,
                                [item.clientId]: { ...measState, notes: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            ) : null}

            {/* ============================================================== */}
            {/* TAB 4 — CALCULATION & SUMMARY (NO CUSTOMER PII DISPLAYED)      */}
            {/* ============================================================== */}
            {sheetStep === 4 ? (
              <div className="space-y-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Order Items Breakdown ({itemBreakdowns.length})</h3>
                    {deliveryDate ? (
                      <Badge variant="outline" className="gap-1">
                        <CalendarClock className="h-3 w-3" />
                        Delivery: {formatDisplayDate(`${deliveryDate}T00:00:00`)}
                      </Badge>
                    ) : null}
                  </div>

                  {itemBreakdowns.map((b, idx) => {
                    const showFabric = b.item.orderType !== "STITCHING_ONLY"
                    const showStitching = b.item.orderType !== "FABRIC_ONLY"

                    return (
                      <div key={b.item.clientId} className="rounded-lg border bg-card p-3.5 space-y-2.5">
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
                              <p className="text-sm font-bold">
                                Rs. {b.itemTotal.toLocaleString("en-IN")}
                              </p>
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

                {/* Order Financial Summary */}
                <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                  <h3 className="text-sm font-semibold">Order Summary &amp; Payment</h3>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label htmlFor="order-discount-input" className="text-xs font-medium">
                        Discount (Rs.)
                      </label>
                      <Input
                        id="order-discount-input"
                        type="text"
                        inputMode="decimal"
                        value={discountText}
                        aria-invalid={tab4Submitted && financialSummary.discountInvalid}
                        onChange={(e) => setDiscountText(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="order-extra-charges-input" className="text-xs font-medium">
                        Additional Charges (Rs.)
                      </label>
                      <Input
                        id="order-extra-charges-input"
                        type="text"
                        inputMode="decimal"
                        value={additionalChargesText}
                        aria-invalid={tab4Submitted && financialSummary.additionalInvalid}
                        onChange={(e) => setAdditionalChargesText(e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="order-advance-payment-input" className="text-xs font-medium">
                        Advance Payment (Rs.)
                      </label>
                      <Input
                        id="order-advance-payment-input"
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
                      <span className="font-medium">
                        - Rs. {financialSummary.discount.toLocaleString("en-IN")}
                      </span>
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
                </div>
              </div>
            ) : null}
          </div>

          <SheetFooter className="border-t px-4 py-4">
            <div className="w-full space-y-2.5">
              {formError ? (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {formError}
                </p>
              ) : null}
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    sheetStep > 1
                      ? navigateToStep((sheetStep - 1) as 1 | 2 | 3 | 4)
                      : onOpenChange(false)
                  }
                  disabled={savingAction !== null}
                >
                  {sheetStep > 1 ? "Back" : "Cancel"}
                </Button>

                <div className="flex flex-wrap items-center gap-2">
                  {sheetStep === 1 ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void submitCustomerOnly()}
                        disabled={savingAction !== null}
                      >
                        {savingAction === "save" ? (
                          <>
                            <Spinner className="mr-2 h-4 w-4" />
                            Saving...
                          </>
                        ) : (
                          "Save Customer Only"
                        )}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => navigateToStep(2)}
                        disabled={savingAction !== null}
                      >
                        Next: Order Details
                      </Button>
                    </>
                  ) : null}

                  {sheetStep === 2 ? (
                    <Button
                      type="button"
                      onClick={() => navigateToStep(3)}
                      disabled={savingAction !== null}
                    >
                      Next: Measurements
                    </Button>
                  ) : null}

                  {sheetStep === 3 ? (
                    <Button
                      type="button"
                      onClick={() => navigateToStep(4)}
                      disabled={savingAction !== null}
                    >
                      Next: Calculation &amp; Summary
                    </Button>
                  ) : null}

                  {sheetStep === 4 ? (
                    <Button
                      type="button"
                      onClick={() => void submitCompleteWorkflow()}
                      disabled={savingAction !== null}
                    >
                      {savingAction === "book" ? (
                        <>
                          <Spinner className="mr-2 h-4 w-4" />
                          Saving Order...
                        </>
                      ) : (
                        <>
                          <Scissors className="mr-2 h-4 w-4" />
                          Save Customer &amp; Complete Order
                        </>
                      )}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(credentials)} onOpenChange={(next) => (!next ? setCredentials(null) : undefined)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Customer Created &amp; Credentials Ready</DialogTitle>
            <DialogDescription>
              Share login details or jump directly to booking a custom order for {credentials?.name}.
            </DialogDescription>
          </DialogHeader>
          {credentials ? (
            <div className="space-y-2 rounded-md border bg-muted/20 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Email</span>
                <span className="font-mono text-xs font-medium">{credentials.email}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Default Password</span>
                <span className="rounded bg-background px-2 py-0.5 font-mono text-xs font-semibold">
                  {credentials.defaultPassword}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Phone</span>
                <span className="font-mono text-xs">{credentials.phone}</span>
              </div>
            </div>
          ) : null}
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!credentials) return
                const text = [
                  `Quick Auto-Fill Login: ${credentials.embeddedLoginUrl}`,
                  `Login URL: ${credentials.loginUrl}`,
                  `Email: ${credentials.email}`,
                  `Default Password: ${credentials.defaultPassword}`,
                ].join("\n")
                navigator.clipboard?.writeText(text)
                setCopiedCreds(true)
                toast.success("Credentials copied.")
              }}
            >
              {copiedCreds ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
              {copiedCreds ? "Copied" : "Copy Credentials"}
            </Button>
            {credentials?.whatsappUrl ? (
              <Button
                type="button"
                className="bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                onClick={() => window.open(credentials.whatsappUrl, "_blank", "noopener,noreferrer")}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Send Credentials on WhatsApp
              </Button>
            ) : null}
            {credentials ? (
              <Button
                type="button"
                onClick={() => {
                  const params = new URLSearchParams({ customerId: credentials.userId })
                  if (credentials.createdMeasurementId) {
                    params.set("measurementId", credentials.createdMeasurementId)
                  }
                  setCredentials(null)
                  router.push(`/admin/custom-orders/create?${params.toString()}`)
                }}
              >
                <Scissors className="mr-2 h-4 w-4" />
                Book Custom Order
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddressMapPickerModal
        open={Boolean(mapDraftId)}
        onClose={() => setMapDraftId(null)}
        onSelectAddress={(picked) => {
          if (!mapDraftId) return
          updateAddressDraft(mapDraftId, {
            street: picked.street,
            city: picked.city,
            state: picked.state,
            postalCode: picked.postalCode.replace(/\D/g, "").slice(0, 6),
            country: picked.country || "India",
            latitude: picked.lat,
            longitude: picked.lng,
          })
          setMapDraftId(null)
        }}
      />
    </>
  )
}
