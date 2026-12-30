import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native"
import { Check, CheckSquare, ChevronRight, Lock, MapPin, MessageCircle, Minus, Pencil, Plus, RotateCcw, Scissors, Square, Trash2, X } from "lucide-react-native"
import { ALL_ROLES_LIST, type AppRole, MODULE_LABELS, normalizeMobileRoles, type PermissionFlags, ROLE_LABELS } from "../../config/roles"
import { useMobileTheme } from "../../context/ThemeContext"
import { openWhatsAppUrl, promptWhatsAppShare } from "../../utils/whatsapp"
import { AddressMapPickerModal } from "../AddressMapPickerModal"
import { MobileImageUploader } from "../MobileImageUploader"
import { MobileSearchableSelect } from "../MobileSearchableSelect"
import { MobileServiceSelector } from "../MobileServiceSelector"
import {
  FilterChipGroup,
  FilterDatePresetSection,
  FilterMultiChipGroup,
  getPresetDateBounds,
  MobileFilterSheet,
  MobileFilterTriggerButton,
} from "../MobileFilterSheet"
import { AnimatedPressable } from "../Motion"
import { ContactPickerButton } from "../ContactPickerButton"
import { UnderlineInput } from "../UnderlineInput"
import {
  DetailField,
  RoleEmptyOrLoading,
  type RolePanelContext,
  RoleSectionToolbar,
  RoleSubPageHeader,
  StatusPill,
  SummaryCalcRow,
} from "./roleShared"

type StaffOrCustomer = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: AppRole
  roles?: AppRole[]
  status?: string
  createdAt?: string
}

type CustomOrderTypeChoice = "STITCHING_ONLY" | "FABRIC_AND_STITCHING" | "FABRIC_ONLY"

type StitchingServiceField = {
  key: string
  label: string
  unit?: string
  required?: boolean
  image?: string | null
}

type MobileOrderItemDraft = {
  clientId: string
  serviceKey: string
  orderType: CustomOrderTypeChoice
  qtyText: string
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

type MobileItemMeasurementState = {
  profileName: string
  notes: string
  values: Record<string, string>
}

const makeMobileOrderItem = (service?: StitchingServiceChoice): MobileOrderItemDraft => {
  const perUnit = service?.fabricMetersPerUnit && service.fabricMetersPerUnit > 0 ? service.fabricMetersPerUnit : 1.5
  return {
    clientId: `mord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    serviceKey: service?.key || "",
    orderType: "STITCHING_ONLY",
    qtyText: "1",
    clothType: "COTTON",
    fabricId: "",
    metersText: String(Number(perUnit.toFixed(2))),
    metersManuallyEdited: false,
    customFabricPriceText: "",
    fabricPriceManuallyEdited: false,
    fabricImage: "",
    specialRequirements: [],
    notes: "",
  }
}

function parseMobilePositiveInt(raw: string): number | null {
  const t = raw.trim()
  if (!/^[1-9]\d*$/.test(t)) return null
  const n = Number.parseInt(t, 10)
  return Number.isInteger(n) && n >= 1 ? n : null
}

function parseMobileNonNegative(raw: string): number | null {
  const t = raw.trim()
  if (!t) return 0
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function getMobileTodayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function addDaysIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

type SpecialRequirementChoice = {
  id: string
  name: string
  category?: string | null
  extraPrice: number
}

type StitchingServiceChoice = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  measurementType?: string
  measurementFields?: StitchingServiceField[]
  image?: string | null
  fabricStitchingImage?: string | null
  fabricOnlyImage?: string | null
  fabricMetersPerUnit?: number
}

function resolveMobileOrderPreviewUrl(
  service: StitchingServiceChoice | undefined,
  orderType: CustomOrderTypeChoice,
  fabric: { image?: string | null } | undefined,
): string | null {
  if (orderType === "FABRIC_ONLY") {
    return fabric?.image || service?.fabricOnlyImage || service?.image || null
  }
  if (orderType === "FABRIC_AND_STITCHING") {
    return service?.fabricStitchingImage || fabric?.image || service?.image || null
  }
  return service?.image || null
}

type UserDetailPayload = StaffOrCustomer & {
  tailorProfile?: { isActive?: boolean; specializations?: string } | null
  measurements?: Array<{ id: string; name?: string; measurementType?: string; chest?: number; waist?: number; notes?: string }>
  summary?: {
    readyMadeOrders: number
    customOrders: number
    readyMadeAmount: number
    customAmount: number
  }
}

type SubView = "list" | "detail" | "form"

type MobileAddressDraft = {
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
}

const makeMobileId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

const makeMobileAddrDraft = (isDefault = false): MobileAddressDraft => ({
  draftId: makeMobileId("addr"),
  label: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  latitude: null,
  longitude: null,
  isDefault,
})

const BUSINESS_ROLE_CHOICES: AppRole[] = ["TAILOR", "CUTTER", "MANAGER", "ACCOUNTANT", "CUSTOMER_CARE", "ADMIN"]

export function RolePeopleAndPermissionsPanel({
  section,
  ctx,
}: {
  section: "users" | "roles" | "permissions"
  ctx: RolePanelContext
}) {
  const { tokens } = useMobileTheme()
  const [rows, setRows] = useState<StaffOrCustomer[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("ALL")
  const [selectedRolesFilter, setSelectedRolesFilter] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [sortBy, setSortBy] = useState("newest")
  const [datePreset, setDatePreset] = useState("ALL")
  const [customFrom, setCustomFrom] = useState("")
  const [customTo, setCustomTo] = useState("")
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)

  const [subView, setSubView] = useState<SubView>("list")
  const [selected, setSelected] = useState<UserDetailPayload | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkBusy, setBulkBusy] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)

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
  const [specInput, setSpecInput] = useState("")
  const [savingSpec, setSavingSpec] = useState(false)

  // Add / Edit user/staff form
  const [editingId, setEditingId] = useState<string | null>(null)
  const [fName, setFName] = useState("")
  const [fEmail, setFEmail] = useState("")
  const [fPhone, setFPhone] = useState("")
  const [fPass, setFPass] = useState("")
  const [fRoles, setFRoles] = useState<AppRole[]>(["TAILOR"])
  const [fActive, setFActive] = useState(true)
  const [savingForm, setSavingForm] = useState(false)

  // Multi-address & 4-tab Add Customer workflow state
  const [fAddresses, setFAddresses] = useState<MobileAddressDraft[]>([])
  const [mapDraftId, setMapDraftId] = useState<string | null>(null)
  const [services, setServices] = useState<StitchingServiceChoice[]>([])
  const [fabrics, setFabrics] = useState<Array<{ id: string; name: string; clothType: string; sellRatePerMeter: number; stockMeters: number; image?: string | null }>>([])
  const [craftStaff, setCraftStaff] = useState<Array<{ id: string; name: string; role?: string; roles?: AppRole[]; specializations?: string; isActive?: boolean }>>([])
  const [loadingCatalog, setLoadingCatalog] = useState(false)
  const [catalogError, setCatalogError] = useState("")
  const [custWizardStep, setCustWizardStep] = useState<1 | 2 | 3 | 4>(1)
  const [showCustomerRoles, setShowCustomerRoles] = useState(false)

  // Tab 2: Dynamic Order Details
  const [specialReqs, setSpecialReqs] = useState<SpecialRequirementChoice[]>([])
  const [optItems, setOptItems] = useState<MobileOrderItemDraft[]>([])
  const [deliveryDate, setDeliveryDate] = useState("")
  const [optCutterId, setOptCutterId] = useState("")
  const [optTailorId, setOptTailorId] = useState("")
  const [srAddTargetId, setSrAddTargetId] = useState<string | null>(null)
  const [srQuickName, setSrQuickName] = useState("")
  const [srQuickPrice, setSrQuickPrice] = useState("0")
  const [savingQuickSr, setSavingQuickSr] = useState(false)

  // Tab 3: Dynamic Measurements keyed by item clientId
  const [measByItem, setMeasByItem] = useState<Record<string, MobileItemMeasurementState>>({})

  // Tab 4: Financial Adjustments
  const [discountText, setDiscountText] = useState("0")
  const [additionalChargesText, setAdditionalChargesText] = useState("0")
  const [advancePaymentText, setAdvancePaymentText] = useState("0")

  // Permissions matrix
  const [permMatrix, setPermMatrix] = useState<Record<AppRole, Record<string, PermissionFlags>> | null>(null)
  const [permModules, setPermModules] = useState<Array<{ key: string; label: string }>>([])
  const [activePermRole, setActivePermRole] = useState<AppRole>("TAILOR")
  const [savingPerms, setSavingPerms] = useState(false)

  const canAddStaff = section === "roles" && ctx.can("roles_permissions", "add")
  const canAddCustomer = section === "users" && ctx.can("users", "add")
  const canAddPerson = canAddStaff || canAddCustomer
  const canEditPerson = section === "roles" ? ctx.can("roles_permissions", "edit") : ctx.can("users", "edit")
  const canDeletePerson = ctx.can("users", "delete") || (section === "roles" && ctx.can("roles_permissions", "delete"))
  const canEditMatrix = ctx.can("roles_permissions", "edit")

  const loadPeopleOrPerms = useCallback(async (force = true) => {
    const cacheKey = `people:${section}`
    if (!force) {
      if (section === "permissions") {
        const cachedPerms = ctx.getCache<{
          modules: Array<{ key: string; label: string }>
          matrix: Record<AppRole, Record<string, PermissionFlags>> | null
        }>(cacheKey)
        if (cachedPerms) {
          setPermModules(cachedPerms.modules)
          setPermMatrix(cachedPerms.matrix)
          setLoading(false)
          return
        }
      } else {
        const cachedRows = ctx.getCache<StaffOrCustomer[]>(cacheKey)
        if (cachedRows) {
          setRows(cachedRows)
          setLoading(false)
          return
        }
      }
    }
    setLoading(true)
    try {
      if (section === "permissions") {
        const res = await ctx.authFetch("/api/admin/permissions")
        if (!res.ok) return
        const data = (await res.json()) as {
          modules?: Array<{ key: string; label: string }>
          matrix?: Record<AppRole, Record<string, PermissionFlags>>
        }
        const payload = { modules: data.modules || [], matrix: data.matrix || null }
        ctx.setCache(cacheKey, payload)
        setPermModules(payload.modules)
        setPermMatrix(payload.matrix)
        return
      }
      const endpoint = section === "users" ? "/api/admin/users?role=CUSTOMER" : "/api/admin/roles"
      const res = await ctx.authFetch(endpoint)
      if (!res.ok) {
        setRows([])
        return
      }
      const data = (await res.json()) as StaffOrCustomer[] | { users?: StaffOrCustomer[] }
      const list = Array.isArray(data) ? data : data.users || []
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
    setRoleFilter("ALL")
    setSelectedRolesFilter([])
    setStatusFilter("ALL")
    setSortBy("newest")
    setDatePreset("ALL")
    setCustomFrom("")
    setCustomTo("")
    setSelected(null)
    setSelectedIds([])
    setEditingId(null)
    setSubView("list")
    void loadPeopleOrPerms(false)
  }, [loadPeopleOrPerms, section])

  const loadCustomerCatalog = useCallback(async () => {
    setLoadingCatalog(true)
    setCatalogError("")
    try {
      const [srvRes, fabRes, staffRes, srRes] = await Promise.all([
        ctx.authFetch("/api/stitching-services"),
        ctx.authFetch("/api/cloth-options"),
        ctx.authFetch("/api/admin/tailors?craftRole=ALL"),
        ctx.authFetch("/api/special-requirements"),
      ])
      if (!srvRes.ok) {
        throw new Error("Could not load tailoring services.")
      }
      const [list, fList, sList, srList] = await Promise.all([
        srvRes.json(),
        fabRes.ok ? fabRes.json() : [],
        staffRes.ok ? staffRes.json() : [],
        srRes.ok ? srRes.json() : [],
      ])
      if (Array.isArray(list)) setServices(list as StitchingServiceChoice[])
      if (Array.isArray(fList)) setFabrics(fList)
      if (Array.isArray(sList)) setCraftStaff(sList)
      if (Array.isArray(srList)) setSpecialReqs(srList as SpecialRequirementChoice[])
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : "Failed to load catalog.")
    } finally {
      setLoadingCatalog(false)
    }
  }, [ctx])

  useEffect(() => {
    if (section !== "users" || services.length > 0 || loadingCatalog) return
    void loadCustomerCatalog()
  }, [section, services.length, loadingCatalog, loadCustomerCatalog])

  useEffect(() => {
    setMeasByItem((prev) => {
      const next: Record<string, MobileItemMeasurementState> = {}
      let changed = false
      for (const it of optItems) {
        const svc = services.find((s) => s.key === it.serviceKey)
        const needsMeas =
          it.orderType !== "FABRIC_ONLY" &&
          Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
        if (!needsMeas || !svc) continue
        if (prev[it.clientId]) {
          next[it.clientId] = prev[it.clientId]
        } else {
          next[it.clientId] = {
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
  }, [optItems, services])

  const openCreatePage = useCallback(() => {
    if (!canAddPerson) return
    setEditingId(null)
    setFName("")
    setFEmail("")
    setFPhone("")
    setFPass("")
    setFRoles([section === "users" ? "CUSTOMER" : "TAILOR"])
    setFActive(true)
    setFAddresses([])
    setMapDraftId(null)
    setCustWizardStep(1)
    setShowCustomerRoles(false)
    setOptItems([])
    setDeliveryDate("")
    setMeasByItem({})
    setDiscountText("0")
    setAdditionalChargesText("0")
    setAdvancePaymentText("0")
    setOptCutterId("")
    setOptTailorId("")
    setSrAddTargetId(null)
    setSrQuickName("")
    setSrQuickPrice("0")
    setSubView("form")
  }, [canAddPerson, section])

  useEffect(() => {
    if (section === "users" && ctx.pendingAction === "add_customer" && canAddCustomer) {
      ctx.clearPendingAction?.()
      openCreatePage()
    }
  }, [canAddCustomer, ctx, openCreatePage, section])

  const openPersonDetail = async (person: StaffOrCustomer) => {
    setSelected(person)
    setSubView("detail")
    setDetailLoading(true)
    setSpecInput("")
    try {
      const res = await ctx.authFetch(`/api/admin/users/${person.id}`)
      if (res.ok) {
        const detail = (await res.json()) as UserDetailPayload
        setSelected(detail)
      }
      const pRoles = normalizeMobileRoles(person.role, person.roles)
      if (pRoles.includes("TAILOR") || pRoles.includes("CUTTER")) {
        const sRes = await ctx.authFetch(`/api/admin/tailors/${person.id}/specializations`)
        if (sRes.ok) {
          const sData = (await sRes.json()) as { specializations?: string }
          setSpecInput(sData.specializations || "")
        }
      }
    } finally {
      setDetailLoading(false)
    }
  }

  const openEditPage = (person: UserDetailPayload) => {
    if (!canEditPerson) return
    setSelected(person)
    setEditingId(person.id)
    setFName(person.name || "")
    setFEmail(person.email || "")
    setFPhone(person.phone || "")
    setFPass("")
    setFRoles(normalizeMobileRoles(person.role, person.roles))
    setFActive(person.tailorProfile?.isActive ?? person.status !== "inactive")
    setSubView("form")
  }

  const toggleFormRole = (role: AppRole) => {
    setFRoles((prev) => {
      const exists = prev.includes(role)
      if (exists && prev.length === 1) {
        ctx.showToast?.("Select at least one role.", "error")
        return prev
      }
      return exists ? prev.filter((r) => r !== role) : [...prev, role]
    })
  }

  const itemsNeedingMeasMobile = useMemo(
    () =>
      optItems.filter((item) => {
        if (item.orderType === "FABRIC_ONLY") return false
        const svc = services.find((s) => s.key === item.serviceKey)
        return Boolean(svc?.measurementFields && svc.measurementFields.length > 0)
      }),
    [optItems, services],
  )

  const mobileBreakdowns = useMemo(
    () =>
      optItems.map((item) => {
        const svc = services.find((s) => s.key === item.serviceKey)
        const fab = fabrics.find((f) => f.id === item.fabricId)
        const qty = parseMobilePositiveInt(item.qtyText) ?? 1
        const meters =
          Number.isFinite(Number(item.metersText)) && Number(item.metersText) > 0 ? Number(item.metersText) : 0
        const includeStitching = item.orderType !== "FABRIC_ONLY"
        const includeFabric = item.orderType !== "STITCHING_ONLY"
        const stitchUnit = includeStitching ? svc?.customerPrice || 0 : 0
        const srUnit = includeStitching
          ? item.specialRequirements.reduce((s, r) => s + (r.extraPrice || 0), 0)
          : 0
        const stitchTotal = Math.round(stitchUnit * qty * 100) / 100
        const srTotal = Math.round(srUnit * qty * 100) / 100
        const catalogFabricTotal = includeFabric && fab ? Math.round(fab.sellRatePerMeter * meters * 100) / 100 : 0
        const customParsed =
          item.fabricPriceManuallyEdited && item.customFabricPriceText.trim() !== ""
            ? Number(item.customFabricPriceText)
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
          item,
          service: svc,
          fabric: fab,
          qty,
          meters,
          previewUrl: resolveMobileOrderPreviewUrl(svc, item.orderType, fab),
          stitchUnit,
          stitchTotal,
          srTotal,
          catalogFabricTotal,
          fabricAdjustment,
          fabricTotal,
          itemTotal,
        }
      }),
    [optItems, services, fabrics],
  )

  const mobileFinancials = useMemo(() => {
    const subtotal = Math.round(mobileBreakdowns.reduce((s, b) => s + b.itemTotal, 0) * 100) / 100
    const discountParsed = parseMobileNonNegative(discountText)
    const addParsed = parseMobileNonNegative(additionalChargesText)
    const advParsed = parseMobileNonNegative(advancePaymentText)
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
  }, [mobileBreakdowns, discountText, additionalChargesText, advancePaymentText])

  const getMobileTab1Err = () => {
    if (fRoles.length === 0) return "Select at least one role."
    if (!fName.trim() || !fPhone.trim()) return "Full name and 10-digit mobile number are required."
    for (let i = 0; i < fAddresses.length; i += 1) {
      const a = fAddresses[i]
      if (!a.street.trim() || !a.city.trim() || !a.state.trim() || !/^\d{6}$/.test(a.postalCode.trim())) {
        return `Complete street, city, state, and 6-digit PIN for Address #${i + 1}.`
      }
    }
    return ""
  }

  const getMobileTab2Err = () => {
    if (optItems.length === 0) return "Select at least one tailoring service."
    for (let i = 0; i < optItems.length; i += 1) {
      const it = optItems[i]
      const svc = services.find((s) => s.key === it.serviceKey)
      const label = svc?.name || `Item #${i + 1}`
      if (parseMobilePositiveInt(it.qtyText) === null) {
        return `Enter a valid positive whole number quantity (min 1) for ${label}.`
      }
      if (it.orderType === "FABRIC_AND_STITCHING" || it.orderType === "FABRIC_ONLY") {
        const fab = fabrics.find((f) => f.id === it.fabricId)
        if (!fab) return `Select a shop fabric for ${label}.`
        const m = Number(it.metersText)
        if (!Number.isFinite(m) || m <= 0) return `Enter valid fabric meters for ${label}.`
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
    if (deliveryDate.trim() < getMobileTodayIso()) {
      return "Delivery date cannot be in the past."
    }
    return ""
  }

  const getMobileTab3Err = () => {
    for (const item of itemsNeedingMeasMobile) {
      const svc = services.find((s) => s.key === item.serviceKey)
      const st = measByItem[item.clientId]
      const label = svc?.name || "Service"
      if (!st?.profileName?.trim()) return `Enter measurement profile name for ${label}.`
      for (const f of svc?.measurementFields || []) {
        const raw = st.values[f.key]?.trim() || ""
        if (f.required && !raw) return `Measurement "${f.label}" is required for ${label}.`
        if (raw) {
          const n = Number(raw)
          if (!Number.isFinite(n) || n <= 0) return `Enter a valid positive number for "${f.label}" in ${label}.`
        }
      }
    }
    return ""
  }

  const getMobileTab4Err = () => {
    if (mobileFinancials.additionalInvalid) return "Additional charges must be zero or positive."
    if (mobileFinancials.discountInvalid) return "Discount cannot exceed Subtotal + Additional Charges."
    if (mobileFinancials.advanceInvalid) return "Advance payment cannot exceed Grand Total."
    return ""
  }

  const navigateMobileCustStep = (target: 1 | 2 | 3 | 4) => {
    if (target <= custWizardStep) {
      setCustWizardStep(target)
      return
    }
    if (target >= 2) {
      const e1 = getMobileTab1Err()
      if (e1) {
        Alert.alert("Customer Information", e1)
        setCustWizardStep(1)
        return
      }
    }
    if (target >= 3) {
      const e2 = getMobileTab2Err()
      if (e2) {
        Alert.alert("Order Details", e2)
        setCustWizardStep(2)
        return
      }
    }
    if (target >= 4) {
      const e3 = getMobileTab3Err()
      if (e3) {
        Alert.alert("Measurements", e3)
        setCustWizardStep(3)
        return
      }
    }
    setCustWizardStep(target)
  }

  const handleSaveForm = async (saveCustomerOnly = false) => {
    if (!editingId && section === "users") {
      const e1 = getMobileTab1Err()
      if (e1) {
        Alert.alert("Customer Information", e1)
        setCustWizardStep(1)
        return
      }
      if (!saveCustomerOnly) {
        const e2 = getMobileTab2Err()
        if (e2) {
          Alert.alert("Order Details", e2)
          setCustWizardStep(2)
          return
        }
        const e3 = getMobileTab3Err()
        if (e3) {
          Alert.alert("Measurements", e3)
          setCustWizardStep(3)
          return
        }
        const e4 = getMobileTab4Err()
        if (e4) {
          Alert.alert("Calculation & Summary", e4)
          setCustWizardStep(4)
          return
        }
      }
    } else {
      if (fRoles.length === 0) {
        Alert.alert("Required", "Select at least one role.")
        return
      }
      if (!editingId && section !== "users" && (!fName.trim() || (!fEmail.trim() && !fPhone.trim()))) {
        Alert.alert("Required", "Name and mobile number (or email) are required.")
        return
      }
      if (section === "roles" && !fRoles.some((r) => BUSINESS_ROLE_CHOICES.includes(r))) {
        Alert.alert("Required", "Select at least one business role.")
        return
      }
    }

    setSavingForm(true)
    try {
      if (!editingId && section === "users") {
        const addressesPayload = fAddresses.map((a) => ({
          label: a.label.trim() || undefined,
          street: a.street.trim(),
          city: a.city.trim(),
          state: a.state.trim(),
          postalCode: a.postalCode.trim(),
          country: a.country.trim() || "India",
          latitude: a.latitude,
          longitude: a.longitude,
          isDefault: a.isDefault,
        }))

        const measurementsPayload = saveCustomerOnly
          ? []
          : itemsNeedingMeasMobile.map((it) => {
              const svc = services.find((s) => s.key === it.serviceKey)
              const st = measByItem[it.clientId]
              const measurementData = Object.entries(st?.values || {}).reduce<Record<string, number | string | null>>(
                (acc, [k, v]) => {
                  if (!v?.trim()) return acc
                  const num = Number(v)
                  acc[k] = Number.isFinite(num) ? num : v.trim()
                  return acc
                },
                {},
              )
              return {
                _itemClientId: it.clientId,
                name: (st?.profileName || `${svc?.name || "Garment"} Fit`).trim(),
                notes: st?.notes?.trim() || undefined,
                serviceKey: it.serviceKey,
                measurementType: svc?.measurementType || undefined,
                measurementData,
              }
            })

        const primaryRole: AppRole = fRoles.includes("CUSTOMER") ? "CUSTOMER" : fRoles[0]
        const res = await ctx.authFetch("/api/admin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fName.trim(),
            ...(fEmail.trim() ? { email: fEmail.trim() } : {}),
            phone: fPhone.trim(),
            role: primaryRole,
            roles: fRoles,
            addresses: addressesPayload.length > 0 ? addressesPayload : undefined,
            measurements:
              measurementsPayload.length > 0
                ? measurementsPayload.map(({ _itemClientId: _u, ...rest }) => rest)
                : undefined,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as {
          id?: string
          name?: string
          email?: string
          phone?: string | null
          createdMeasurementId?: string | null
          createdMeasurementIds?: string[]
          defaultPassword?: string
          whatsappUrl?: string
          whatsappMobileUrl?: string
          whatsappSent?: boolean
          error?: string
        }
        if (!res.ok || !json.id) {
          const msg = json.error || "Could not create customer."
          ctx.showToast?.(msg, "error")
          Alert.alert("Create Failed", msg)
          return
        }
        const customerOrderTarget = {
          id: json.id,
          name: json.name || fName.trim(),
          email: json.email || fEmail.trim(),
          phone: json.phone || fPhone.trim(),
          measurementId: json.createdMeasurementId || undefined,
        }

        if (!saveCustomerOnly) {
          const createdIds = json.createdMeasurementIds || []
          const itemToMeas = new Map<string, string>()
          measurementsPayload.forEach((m, idx) => {
            if (createdIds[idx]) itemToMeas.set(m._itemClientId, createdIds[idx])
          })
          const hasTailoring = optItems.some((it) => it.orderType !== "FABRIC_ONLY")
          const addr0 = addressesPayload.find((a) => a.isDefault) || addressesPayload[0]

          const ordRes = await ctx.authFetch("/api/admin/custom-orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerId: json.id,
              cutterId: hasTailoring && optCutterId ? optCutterId : undefined,
              tailorId: hasTailoring && optTailorId ? optTailorId : undefined,
              deliveryDate: deliveryDate.trim(),
              discount: mobileFinancials.discount,
              additionalCharges: mobileFinancials.additionalCharges,
              advanceAmount: mobileFinancials.advance,
              contactName: fName.trim(),
              contactPhone: fPhone.trim(),
              ...(addr0
                ? {
                    addressLine1: addr0.street,
                    addressCity: addr0.city,
                    addressState: addr0.state,
                    addressPostalCode: addr0.postalCode,
                    addressCountry: addr0.country,
                    addressLatitude: addr0.latitude,
                    addressLongitude: addr0.longitude,
                  }
                : {}),
              items: optItems.map((it) => {
                const svc = services.find((s) => s.key === it.serviceKey)
                const chosenFab = fabrics.find((f) => f.id === it.fabricId)
                const parsedQty = parseMobilePositiveInt(it.qtyText) ?? 1
                const isFab = it.orderType === "FABRIC_AND_STITCHING" || it.orderType === "FABRIC_ONLY"
                return {
                  serviceKey: it.serviceKey,
                  orderType: it.orderType,
                  measurementId: it.orderType === "FABRIC_ONLY" ? null : itemToMeas.get(it.clientId) || null,
                  quantity: parsedQty,
                  fabricMode:
                    it.orderType === "STITCHING_ONLY"
                      ? it.fabricImage
                        ? "WITH_OWN_FABRIC"
                        : "WITHOUT_FABRIC"
                      : "WITH_SHOP_FABRIC",
                  clothType: isFab ? chosenFab?.clothType : it.clothType,
                  fabricOptionId: isFab ? it.fabricId : undefined,
                  fabricMeters: isFab ? Number(it.metersText) || 0 : undefined,
                  fabricConsumptionMode: isFab ? "TOTAL" : undefined,
                  customFabricPrice:
                    isFab && it.fabricPriceManuallyEdited && it.customFabricPriceText.trim() !== ""
                      ? Number(it.customFabricPriceText)
                      : undefined,
                  fabricImage:
                    it.fabricImage ||
                    resolveMobileOrderPreviewUrl(svc, it.orderType, chosenFab),
                  specialRequirements:
                    it.orderType !== "FABRIC_ONLY" && it.specialRequirements.length > 0
                      ? it.specialRequirements
                      : undefined,
                  notes: it.notes.trim() || undefined,
                }
              }),
            }),
          })
          if (!ordRes.ok) {
            const ordErr = (await ordRes.json().catch(() => ({}))) as { error?: string }
            ctx.showToast?.(ordErr.error || "Customer saved, but order failed.", "error")
            Alert.alert("Order Error", ordErr.error || "Customer saved, but order creation failed.")
            return
          }
          setEditingId(null)
          setSelected(null)
          setSubView("list")
          await loadPeopleOrPerms(true)
          ctx.showToast?.(`Customer ${customerOrderTarget.name} & ${optItems.length} order item(s) saved!`, "success")
          promptWhatsAppShare({
            title: "Customer & Order Ready",
            message: `${customerOrderTarget.name} created and order booked!${json.defaultPassword ? `\nDefault Password: ${json.defaultPassword}` : ""}\nShare login details on WhatsApp?`,
            whatsappMobileUrl: json.whatsappMobileUrl,
            whatsappUrl: json.whatsappUrl,
            primaryLabel: "Send on WhatsApp",
            secondaryLabel: "Done",
            onError: (msg) => ctx.showToast?.(msg, "error"),
          })
          return
        }

        setEditingId(null)
        setSelected(null)
        setSubView("list")
        await loadPeopleOrPerms(true)
        ctx.showToast?.(`Customer ${customerOrderTarget.name} created.`, "success")
        promptWhatsAppShare({
          title: "Customer Created — Share on WhatsApp",
          message: `Name: ${customerOrderTarget.name}${json.email ? `\nEmail: ${json.email}` : ""}${json.defaultPassword ? `\nDefault Password: ${json.defaultPassword}` : ""}\n\nSend login details via WhatsApp?`,
          whatsappMobileUrl: json.whatsappMobileUrl,
          whatsappUrl: json.whatsappUrl,
          primaryLabel: "Send on WhatsApp",
          secondaryLabel: "Done",
          onError: (msg) => ctx.showToast?.(msg, "error"),
        })
        return
      }

      if (!editingId) {
        const res = await ctx.authFetch("/api/admin/roles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fName.trim(),
            email: fEmail.trim(),
            phone: fPhone.trim() || undefined,
            role: fRoles.find((r) => BUSINESS_ROLE_CHOICES.includes(r)) || fRoles[0],
            roles: fRoles,
            password: fPass.trim() || undefined,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as {
          name?: string
          email?: string
          phone?: string | null
          defaultPassword?: string
          whatsappUrl?: string
          whatsappMobileUrl?: string
          error?: string
        }
        if (!res.ok) {
          const msg = json.error || "Could not create business user."
          ctx.showToast?.(msg, "error")
          Alert.alert("Create Failed", msg)
          return
        }
        ctx.showToast?.("Staff / Tailor user created.", "success")
        promptWhatsAppShare({
          title: "Staff / Tailor Account Ready",
          message: `Account created for ${json.name || fName.trim()} (${fRoles.join(", ")}).${json.defaultPassword ? `\nDefault Password: ${json.defaultPassword}` : ""}${json.whatsappMobileUrl || json.whatsappUrl ? "\n\nSend login credentials via WhatsApp?" : "\n(Add a phone number to share via WhatsApp.)"}`,
          whatsappMobileUrl: json.whatsappMobileUrl,
          whatsappUrl: json.whatsappUrl,
          primaryLabel: "Send on WhatsApp",
          secondaryLabel: "Done",
          onError: (msg) => ctx.showToast?.(msg, "error"),
        })
      } else if (section === "roles" || fRoles.some((r) => BUSINESS_ROLE_CHOICES.includes(r))) {
        const primary =
          section === "roles"
            ? fRoles.find((r) => BUSINESS_ROLE_CHOICES.includes(r)) || fRoles[0]
            : fRoles[0]
        const res = await ctx.authFetch(`/api/admin/roles/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fName.trim(),
            email: fEmail.trim(),
            phone: fPhone.trim(),
            role: primary,
            roles: fRoles,
            ...(fPass.trim() ? { password: fPass.trim() } : {}),
          }),
        })
        const json = (await res.json().catch(() => ({}))) as {
          name?: string
          defaultPassword?: string
          whatsappUrl?: string
          whatsappMobileUrl?: string
          error?: string
        }
        if (!res.ok) {
          const msg = json.error || "Could not update user roles."
          ctx.showToast?.(msg, "error")
          Alert.alert("Update Failed", msg)
          return
        }
        ctx.showToast?.("User & roles updated.", "success")
        if (json.whatsappMobileUrl || json.whatsappUrl) {
          promptWhatsAppShare({
            title: "Updated Credentials Ready",
            message: `Send updated login details for ${json.name || fName.trim()} on WhatsApp?`,
            whatsappMobileUrl: json.whatsappMobileUrl,
            whatsappUrl: json.whatsappUrl,
            primaryLabel: "Send on WhatsApp",
            secondaryLabel: "Done",
            onError: (msg) => ctx.showToast?.(msg, "error"),
          })
        }
      } else {
        const res = await ctx.authFetch(`/api/admin/users/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: fRoles[0] || "CUSTOMER",
            roles: fRoles,
            isActive: fActive,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        if (!res.ok) {
          const msg = json.error || "Could not update user."
          ctx.showToast?.(msg, "error")
          Alert.alert("Update Failed", msg)
          return
        }
        ctx.showToast?.("User updated.", "success")
      }

      setEditingId(null)
      setSelected(null)
      setSubView("list")
      await loadPeopleOrPerms(true)
    } finally {
      setSavingForm(false)
    }
  }

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleBulkStatus = async (nextActive: boolean) => {
    if (!canEditPerson || selectedIds.length === 0) return
    setBulkBusy(true)
    try {
      await Promise.all(
        selectedIds.map((id) =>
          ctx.authFetch(`/api/admin/users/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: nextActive }),
          }),
        ),
      )
      setSelectedIds([])
      await loadPeopleOrPerms()
    } finally {
      setBulkBusy(false)
    }
  }

  const handleBulkDelete = () => {
    if (!canDeletePerson || selectedIds.length === 0) return
    const deletable = selectedIds.filter((id) => id !== ctx.userId)
    if (deletable.length === 0) {
      Alert.alert("Notice", "You cannot delete your own active account.")
      return
    }
    Alert.alert("Delete Accounts", `Delete ${deletable.length} selected user(s) permanently?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setBulkBusy(true)
            try {
              await Promise.all(
                deletable.map((id) => ctx.authFetch(`/api/admin/users/${id}`, { method: "DELETE" })),
              )
              setSelectedIds([])
              await loadPeopleOrPerms()
            } finally {
              setBulkBusy(false)
            }
          })()
        },
      },
    ])
  }

  const handleDeletePerson = (person: StaffOrCustomer) => {
    if (!canDeletePerson || person.id === ctx.userId) return
    Alert.alert("Delete Account", `Remove ${person.name} (${person.email}) permanently?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void (async () => {
            const res = await ctx.authFetch(`/api/admin/users/${person.id}`, { method: "DELETE" })
            const json = (await res.json().catch(() => ({}))) as { error?: string }
            if (!res.ok) {
              Alert.alert("Delete Failed", json.error || "Could not delete account.")
              return
            }
            setSelected(null)
            setSubView("list")
            await loadPeopleOrPerms()
          })()
        },
      },
    ])
  }

  const handleSaveSpecializations = async () => {
    if (!selected || !canEditPerson) return
    setSavingSpec(true)
    try {
      const res = await ctx.authFetch(`/api/admin/tailors/${selected.id}/specializations`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ specializations: specInput }),
      })
      if (!res.ok) {
        Alert.alert("Save Failed", "Unable to update tailor specializations.")
        return
      }
      Alert.alert("Saved", "Tailor specializations updated.")
    } finally {
      setSavingSpec(false)
    }
  }

  const togglePerm = (moduleKey: string, flag: keyof PermissionFlags) => {
    if (!canEditMatrix) return
    setPermMatrix((prev) => {
      if (!prev) return prev
      const rolePerms = prev[activePermRole] || {}
      const current = rolePerms[moduleKey] || { canView: false, canAdd: false, canEdit: false, canDelete: false }
      return {
        ...prev,
        [activePermRole]: {
          ...rolePerms,
          [moduleKey]: { ...current, [flag]: !current[flag] },
        },
      }
    })
  }

  const savePermissions = async (reset = false) => {
    if (!permMatrix || !canEditMatrix) return
    setSavingPerms(true)
    try {
      const res = await ctx.authFetch("/api/admin/permissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: activePermRole,
          reset,
          permissions: permMatrix[activePermRole],
        }),
      })
      if (!res.ok) {
        Alert.alert("Save Failed", "Could not update permissions matrix.")
        return
      }
      Alert.alert("Saved", `${activePermRole} permissions updated across web & mobile.`)
      await loadPeopleOrPerms()
    } finally {
      setSavingPerms(false)
    }
  }

  const activePeopleFilterCount = useMemo(() => {
    let count = 0
    if (selectedRolesFilter.length > 0) count += 1
    if (statusFilter !== "ALL") count += 1
    if (sortBy !== "newest") count += 1
    if (datePreset !== "ALL") count += 1
    return count
  }, [datePreset, selectedRolesFilter.length, sortBy, statusFilter])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const { from, to } = getPresetDateBounds(datePreset, customFrom, customTo)
    const list = rows.filter((r) => {
      const rRoles = normalizeMobileRoles(r.role, r.roles)
      if (section === "roles" && roleFilter !== "ALL" && !rRoles.includes(roleFilter as AppRole)) return false
      if (selectedRolesFilter.length > 0 && !selectedRolesFilter.some((sr) => rRoles.includes(sr as AppRole))) return false
      if (statusFilter === "ACTIVE" && (r.status || "ACTIVE").toUpperCase() !== "ACTIVE") return false
      if (statusFilter === "INACTIVE" && (r.status || "ACTIVE").toUpperCase() === "ACTIVE") return false
      if (from || to) {
        const dt = r.createdAt ? new Date(r.createdAt) : null
        if (!dt || Number.isNaN(dt.getTime())) return false
        if (from && dt < from) return false
        if (to && dt > to) return false
      }
      if (!q) return true
      return `${r.name} ${r.email} ${r.phone || ""} ${rRoles.join(" ")}`.toLowerCase().includes(q)
    })

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortBy === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      if (sortBy === "name_asc") return a.name.localeCompare(b.name)
      if (sortBy === "name_desc") return b.name.localeCompare(a.name)
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })
    return sorted
  }, [customFrom, customTo, datePreset, roleFilter, rows, search, section, selectedRolesFilter, sortBy, statusFilter])

  if (section === "permissions") {
    const currentRoleMap = permMatrix?.[activePermRole] || {}
    return (
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Lock size={17} color={tokens.accent} />
            <Text style={{ fontSize: 19, fontWeight: "700", color: tokens.foreground }}>Permissions Matrix</Text>
          </View>
          {canEditMatrix ? (
            <Pressable
              disabled={savingPerms}
              onPress={() => void savePermissions(true)}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <RotateCcw size={13} color={tokens.mutedForeground} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Reset</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {ALL_ROLES_LIST.map((r) => {
            const active = activePermRole === r
            return (
              <Pressable
                key={r}
                onPress={() => setActivePermRole(r)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.primary : tokens.card,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                  {r}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {loading ? (
          <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
        ) : (
          <View style={{ gap: 8 }}>
            {(permModules.length > 0 ? permModules : Object.keys(currentRoleMap).map((key) => ({ key, label: MODULE_LABELS[key] || key }))).map(
              (mod) => {
                const flags = currentRoleMap[mod.key] || { canView: false, canAdd: false, canEdit: false, canDelete: false }
                const actions: Array<{ key: keyof PermissionFlags; label: string }> = [
                  { key: "canView", label: "View" },
                  { key: "canAdd", label: "Add" },
                  { key: "canEdit", label: "Edit" },
                  { key: "canDelete", label: "Del" },
                ]
                return (
                  <View
                    key={mod.key}
                    style={[styles.permRow, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground, flex: 1 }} numberOfLines={1}>
                      {mod.label}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 4 }}>
                      {actions.map((act) => {
                        const enabled = Boolean(flags[act.key])
                        return (
                          <Pressable
                            key={act.key}
                            onPress={() => togglePerm(mod.key, act.key)}
                            style={[
                              styles.permChip,
                              {
                                backgroundColor: enabled ? tokens.primary : tokens.secondary,
                                borderColor: enabled ? tokens.primary : tokens.border,
                              },
                            ]}
                          >
                            {enabled ? <Check size={10} color={tokens.primaryForeground} /> : <X size={10} color={tokens.mutedForeground} />}
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: "700",
                                color: enabled ? tokens.primaryForeground : tokens.mutedForeground,
                              }}
                            >
                              {act.label}
                            </Text>
                          </Pressable>
                        )
                      })}
                    </View>
                  </View>
                )
              },
            )}

            {canEditMatrix ? (
              <AnimatedPressable
                disabled={savingPerms}
                onPress={() => void savePermissions(false)}
                style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 6, opacity: savingPerms ? 0.7 : 1 }]}
              >
                {savingPerms ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                  {savingPerms ? "Saving Matrix..." : `Save ${activePermRole} Permissions`}
                </Text>
              </AnimatedPressable>
            ) : null}
          </View>
        )}
      </View>
    )
  }

  // Separate Create / Edit Sub-Page
  if (subView === "form") {
    const isCustomerCreate = section === "users" && !editingId
    const isBusinessEdit = section === "roles" || fRoles.some((r) => BUSINESS_ROLE_CHOICES.includes(r))
    const servicePickerOptions = services.map((svc) => ({
      value: svc.key,
      label: svc.name,
      subtitle: `${svc.category} • Rs. ${svc.customerPrice}`,
      searchText: `${svc.name} ${svc.category} ${svc.key}`,
    }))

    return (
      <View style={{ gap: 14 }}>
        <AddressMapPickerModal
          visible={Boolean(mapDraftId)}
          onClose={() => setMapDraftId(null)}
          onConfirm={(picked) => {
            if (!mapDraftId) return
            setFAddresses((prev) =>
              prev.map((a) =>
                a.draftId === mapDraftId
                  ? {
                      ...a,
                      street: picked.street,
                      city: picked.city || a.city,
                      state: picked.state || a.state,
                      postalCode: (picked.postalCode || a.postalCode).replace(/\D/g, "").slice(0, 6),
                      country: picked.country || "India",
                      latitude: picked.lat,
                      longitude: picked.lng,
                    }
                  : a,
              ),
            )
            setMapDraftId(null)
          }}
        />
        <RoleSubPageHeader
          title={editingId ? "Edit User Account & Roles" : isCustomerCreate ? "Add Customer & Order" : "New Business Staff / Tailor"}
          subtitle={
            section === "roles"
              ? "Business Users & Tailors"
              : isCustomerCreate
                ? `Step ${custWizardStep} of 4 — ${
                    custWizardStep === 1
                      ? "Customer Information"
                      : custWizardStep === 2
                        ? "Order Details"
                        : custWizardStep === 3
                          ? "Measurements"
                          : "Calculation & Summary"
                  }`
                : "Customers"
          }
          onBack={() => setSubView(selected && editingId ? "detail" : "list")}
        />

        {isCustomerCreate ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[
              { step: 1 as const, label: "1. Info" },
              { step: 2 as const, label: "2. Order" },
              { step: 3 as const, label: "3. Measure" },
              { step: 4 as const, label: "4. Summary" },
            ].map((s) => {
              const active = custWizardStep === s.step
              const done = custWizardStep > s.step
              return (
                <Pressable
                  key={s.step}
                  onPress={() => navigateMobileCustStep(s.step)}
                  style={[
                    styles.chip,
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
                    {s.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        ) : null}

        <View style={[styles.detailBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          {(!editingId && (!isCustomerCreate || custWizardStep === 1)) || isBusinessEdit ? (
            <>
              <UnderlineInput label="Full Name *" value={fName} onChangeText={setFName} placeholder={isCustomerCreate ? "Customer Full Name" : "Master Tailor Name"} />
              <UnderlineInput label={isCustomerCreate ? "Email (Optional)" : "Email (Optional if phone set)"} value={fEmail} onChangeText={setFEmail} autoCapitalize="none" keyboardType="email-address" placeholder={isCustomerCreate ? "customer@example.com (optional)" : "staff@tailorhub.com"} />
              <UnderlineInput
                label={isCustomerCreate ? "Phone *" : "Phone"}
                value={fPhone}
                onChangeText={setFPhone}
                keyboardType="phone-pad"
                placeholder="10-digit mobile number"
                rightElement={
                  <ContactPickerButton
                    onSelectContact={(picked) => {
                      setFPhone(picked.phone)
                      if (!fName && picked.name) setFName(picked.name)
                    }}
                  />
                }
              />
              {!isCustomerCreate ? (
                <UnderlineInput
                  label={editingId ? "New Password (optional)" : "Password (optional)"}
                  value={fPass}
                  onChangeText={setFPass}
                  secureTextEntry
                  placeholder={editingId ? "Leave blank to keep existing" : "Leave empty for auto-password"}
                />
              ) : null}
            </>
          ) : !isCustomerCreate ? (
            <View style={{ gap: 4 }}>
              <DetailField label="Account" value={`${fName} (${fEmail})`} />
            </View>
          ) : null}

          {!isCustomerCreate ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                ASSIGNED ROLES (MULTI-SELECT)
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {ALL_ROLES_LIST.map((r) => {
                  const active = fRoles.includes(r)
                  return (
                    <Pressable
                      key={r}
                      onPress={() => toggleFormRole(r)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.secondary,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {ROLE_LABELS[r] || r}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          ) : custWizardStep === 1 ? (
            <View style={{ gap: 6 }}>
              <Pressable onPress={() => setShowCustomerRoles((p) => !p)}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>
                  {showCustomerRoles ? "Hide Optional Roles" : `Optional: Roles (${fRoles.length} selected)`}
                </Text>
              </Pressable>
              {showCustomerRoles ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {ALL_ROLES_LIST.map((r) => {
                    const active = fRoles.includes(r)
                    return (
                      <Pressable
                        key={r}
                        onPress={() => toggleFormRole(r)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? tokens.primary : tokens.secondary,
                            borderColor: active ? tokens.primary : tokens.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                          {ROLE_LABELS[r] || r}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>
              ) : null}
            </View>
          ) : null}

          {isCustomerCreate && custWizardStep === 1 ? (
            <>
              {/* Multi-Addresses Section */}
              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                      ADDRESSES ({fAddresses.length})
                    </Text>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                      Add home, office, or pickup locations via Map / GPS
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setFAddresses((prev) => [...prev, makeMobileAddrDraft(prev.length === 0)])}
                    style={[styles.chip, { backgroundColor: tokens.secondary, borderColor: tokens.border, flexDirection: "row", alignItems: "center", gap: 4 }]}
                  >
                    <Plus size={12} color={tokens.foreground} />
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>
                      {fAddresses.length === 0 ? "Add Address" : "Add Another"}
                    </Text>
                  </Pressable>
                </View>

                {fAddresses.map((addr, aIdx) => (
                  <View
                    key={addr.draftId}
                    style={{
                      borderWidth: 1,
                      borderColor: tokens.border,
                      backgroundColor: tokens.background,
                      borderRadius: tokens.radius,
                      padding: 10,
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                          ADDRESS #{aIdx + 1}
                        </Text>
                        <Pressable
                          onPress={() =>
                            setFAddresses((prev) =>
                              prev.map((a) => ({ ...a, isDefault: a.draftId === addr.draftId })),
                            )
                          }
                          style={[
                            styles.chip,
                            {
                              backgroundColor: addr.isDefault ? tokens.primary : tokens.card,
                              borderColor: addr.isDefault ? tokens.primary : tokens.border,
                              paddingVertical: 3,
                              paddingHorizontal: 8,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 10, fontWeight: "700", color: addr.isDefault ? tokens.primaryForeground : tokens.mutedForeground }}>
                            {addr.isDefault ? "Default" : "Set Default"}
                          </Text>
                        </Pressable>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Pressable
                          onPress={() => setMapDraftId(addr.draftId)}
                          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                        >
                          <MapPin size={13} color={tokens.accent} />
                          <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Pick on Map</Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            setFAddresses((prev) => {
                              const next = prev.filter((a) => a.draftId !== addr.draftId)
                              if (next.length > 0 && !next.some((a) => a.isDefault)) {
                                next[0] = { ...next[0], isDefault: true }
                              }
                              return next
                            })
                          }
                        >
                          <Trash2 size={14} color={tokens.destructive} />
                        </Pressable>
                      </View>
                    </View>

                    <UnderlineInput
                      label="Label (Optional)"
                      value={addr.label}
                      onChangeText={(txt) =>
                        setFAddresses((prev) => prev.map((a) => (a.draftId === addr.draftId ? { ...a, label: txt } : a)))
                      }
                      placeholder="Home / Office / Studio"
                    />
                    <UnderlineInput
                      label="Street *"
                      value={addr.street}
                      onChangeText={(txt) =>
                        setFAddresses((prev) => prev.map((a) => (a.draftId === addr.draftId ? { ...a, street: txt } : a)))
                      }
                      placeholder="House no, street, area"
                    />
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <UnderlineInput
                          label="City *"
                          value={addr.city}
                          onChangeText={(txt) =>
                            setFAddresses((prev) => prev.map((a) => (a.draftId === addr.draftId ? { ...a, city: txt } : a)))
                          }
                          placeholder="City"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <UnderlineInput
                          label="State *"
                          value={addr.state}
                          onChangeText={(txt) =>
                            setFAddresses((prev) => prev.map((a) => (a.draftId === addr.draftId ? { ...a, state: txt } : a)))
                          }
                          placeholder="State"
                        />
                      </View>
                    </View>
                    <UnderlineInput
                      label="PIN Code *"
                      value={addr.postalCode}
                      onChangeText={(v) =>
                        setFAddresses((prev) =>
                          prev.map((a) =>
                            a.draftId === addr.draftId ? { ...a, postalCode: v.replace(/\D/g, "").slice(0, 6) } : a,
                          ),
                        )
                      }
                      keyboardType="number-pad"
                      placeholder="6-digit PIN"
                    />
                    {addr.latitude !== null && addr.longitude !== null ? (
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>
                        GPS Pin: {addr.latitude.toFixed(5)}, {addr.longitude.toFixed(5)}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {/* TAB 2 — ORDER DETAILS (NO CUSTOMER PII DISPLAYED) */}
          {isCustomerCreate && custWizardStep === 2 ? (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                    SELECT TAILORING SERVICES
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    Dynamic catalog from backend — select multiple services
                  </Text>
                </View>
                {catalogError ? (
                  <Pressable
                    onPress={() => void loadCustomerCatalog()}
                    style={[styles.chip, { borderColor: tokens.accent, backgroundColor: tokens.secondary }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Retry</Text>
                  </Pressable>
                ) : null}
              </View>

              {loadingCatalog ? (
                <ActivityIndicator color={tokens.accent} style={{ marginVertical: 14 }} />
              ) : catalogError ? (
                <Text style={{ fontSize: 12, color: tokens.destructive }}>{catalogError}</Text>
              ) : services.length === 0 ? (
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                  No active tailoring services found.
                </Text>
              ) : (
                <MobileServiceSelector
                  services={services}
                  selectedKeys={optItems.map((it) => it.serviceKey)}
                  onAddService={(svc) => {
                    const fullSvc = services.find((s) => s.key === svc.key)
                    if (fullSvc) setOptItems((prev) => [...prev, makeMobileOrderItem(fullSvc)])
                  }}
                />
              )}

              {optItems.map((it, idx) => {
                const svc = services.find((s) => s.key === it.serviceKey)
                const selectedFab = fabrics.find((f) => f.id === it.fabricId)
                const previewUrl = resolveMobileOrderPreviewUrl(svc, it.orderType, selectedFab)
                const parsedQty = parseMobilePositiveInt(it.qtyText)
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
                      <Pressable onPress={() => setOptItems((prev) => prev.filter((r) => r.clientId !== it.clientId))}>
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
                              setOptItems((prev) =>
                                prev.map((r) => {
                                  if (r.clientId !== it.clientId) return r
                                  const q = parseMobilePositiveInt(r.qtyText) ?? 1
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
                              styles.chip,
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

                    {/* Editable Quantity (allows clearing "1" while typing) */}
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                        QUANTITY *
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Pressable
                          onPress={() => {
                            const cur = parseMobilePositiveInt(it.qtyText) ?? 1
                            const nextQ = Math.max(1, cur - 1)
                            setOptItems((prev) =>
                              prev.map((r) =>
                                r.clientId === it.clientId
                                  ? {
                                      ...r,
                                      qtyText: String(nextQ),
                                      metersText: !r.metersManuallyEdited
                                        ? String(Number((perUnitM * nextQ).toFixed(2)))
                                        : r.metersText,
                                    }
                                  : r,
                              ),
                            )
                          }}
                          style={[styles.chip, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                        >
                          <Minus size={14} color={tokens.foreground} />
                        </Pressable>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput
                            label="Service Quantity"
                            value={it.qtyText}
                            onChangeText={(txt) => {
                              const cleaned = txt.replace(/[^0-9]/g, "")
                              const parsed = parseMobilePositiveInt(cleaned)
                              setOptItems((prev) =>
                                prev.map((r) =>
                                  r.clientId === it.clientId
                                    ? {
                                        ...r,
                                        qtyText: cleaned,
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
                            const cur = parseMobilePositiveInt(it.qtyText) ?? 1
                            const nextQ = cur + 1
                            setOptItems((prev) =>
                              prev.map((r) =>
                                r.clientId === it.clientId
                                  ? {
                                      ...r,
                                      qtyText: String(nextQ),
                                      metersText: !r.metersManuallyEdited
                                        ? String(Number((perUnitM * nextQ).toFixed(2)))
                                        : r.metersText,
                                    }
                                  : r,
                              ),
                            )
                          }}
                          style={[styles.chip, { borderColor: tokens.border, backgroundColor: tokens.card }]}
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
                          value={it.fabricId}
                          options={fabrics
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
                            setOptItems((prev) =>
                              prev.map((r) =>
                                r.clientId === it.clientId
                                  ? { ...r, fabricId: v, fabricPriceManuallyEdited: false, customFabricPriceText: "" }
                                  : r,
                              ),
                            )
                          }
                        />
                        <UnderlineInput
                          label={`Total Fabric Meters (Rule: ${suggestedM}m) *`}
                          value={it.metersText}
                          onChangeText={(txt) =>
                            setOptItems((prev) =>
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
                                    setOptItems((prev) =>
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
                                  setOptItems((prev) =>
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
                        value={it.fabricImage}
                        onChange={(url) =>
                          setOptItems((prev) =>
                            prev.map((r) => (r.clientId === it.clientId ? { ...r, fabricImage: url } : r)),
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
                          <Pressable onPress={() => setSrAddTargetId((prev) => (prev === it.clientId ? null : it.clientId))}>
                            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>
                              {srAddTargetId === it.clientId ? "Close" : "+ Add New"}
                            </Text>
                          </Pressable>
                        </View>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                          {specialReqs.map((sr) => {
                            const picked = it.specialRequirements.some((r) => r.id === sr.id)
                            return (
                              <Pressable
                                key={sr.id}
                                onPress={() =>
                                  setOptItems((prev) =>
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
                                  styles.chip,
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
                        {srAddTargetId === it.clientId ? (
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
                                      setSpecialReqs((prev) => [...prev, created])
                                      setOptItems((prev) =>
                                        prev.map((row) =>
                                          row.clientId === it.clientId
                                            ? {
                                                ...row,
                                                specialRequirements: [...row.specialRequirements, { id: created.id, name: created.name, extraPrice: created.extraPrice || 0 }],
                                              }
                                            : row,
                                        ),
                                      )
                                      setSrAddTargetId(null)
                                      setSrQuickName("")
                                      setSrQuickPrice("0")
                                    }
                                  } finally {
                                    setSavingQuickSr(false)
                                  }
                                })()
                              }
                              style={[styles.chip, { alignSelf: "flex-start", backgroundColor: tokens.primary, borderColor: tokens.primary }]}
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
                        setOptItems((prev) =>
                          prev.map((r) => (r.clientId === it.clientId ? { ...r, notes: txt } : r)),
                        )
                      }
                      placeholder="Order instructions..."
                    />
                  </View>
                )
              })}

              {/* Expected Delivery Date & Optional Workshop Staff */}
              <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 10 }}>
                <UnderlineInput
                  label="Expected Delivery Date (YYYY-MM-DD) *"
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                  placeholder="YYYY-MM-DD"
                />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {[3, 7, 14, 30].map((d) => {
                    const iso = addDaysIso(d)
                    return (
                      <Pressable
                        key={d}
                        onPress={() => setDeliveryDate(iso)}
                        style={[
                          styles.chip,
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

                {optItems.some((it) => it.orderType !== "FABRIC_ONLY") ? (
                  <View style={{ gap: 8, marginTop: 4 }}>
                    <MobileSearchableSelect
                      label="Assign Cutter (Optional)"
                      value={optCutterId}
                      options={craftStaff
                        .filter((s) => s.isActive !== false && (Array.isArray(s.roles) && s.roles.length > 0 ? s.roles.includes("CUTTER") : s.role === "CUTTER"))
                        .map((s) => ({
                          value: s.id,
                          label: s.name,
                          subtitle: s.specializations || "Cutter",
                          searchText: `${s.name} ${s.specializations || ""}`,
                        }))}
                      placeholder="Assign Cutter later"
                      modalTitle="Select Cutter"
                      allowClear
                      clearLabel="Assign Later"
                      onValueChange={setOptCutterId}
                    />
                    <MobileSearchableSelect
                      label="Assign Tailor (Optional)"
                      value={optTailorId}
                      options={craftStaff
                        .filter((s) => s.isActive !== false && (Array.isArray(s.roles) && s.roles.length > 0 ? s.roles.includes("TAILOR") : s.role === "TAILOR"))
                        .map((s) => ({
                          value: s.id,
                          label: s.name,
                          subtitle: s.specializations || "Tailor",
                          searchText: `${s.name} ${s.specializations || ""}`,
                        }))}
                      placeholder="Assign Tailor later"
                      modalTitle="Select Tailor"
                      allowClear
                      clearLabel="Assign Later"
                      onValueChange={setOptTailorId}
                    />
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* TAB 3 — MEASUREMENTS (BACKEND-DRIVEN, NO CUSTOMER PII) */}
          {isCustomerCreate && custWizardStep === 3 ? (
            <View style={{ gap: 12 }}>
              {itemsNeedingMeasMobile.length === 0 ? (
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: tokens.border,
                    backgroundColor: tokens.background,
                    borderRadius: tokens.radius,
                    padding: 16,
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    No Measurements Required
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground, textAlign: "center" }}>
                    All selected items are Fabric Only. Tap Next to view Calculation &amp; Summary.
                  </Text>
                </View>
              ) : (
                itemsNeedingMeasMobile.map((it, idx) => {
                  const svc = services.find((s) => s.key === it.serviceKey)
                  const fields = svc?.measurementFields || []
                  const st = measByItem[it.clientId] || {
                    profileName: `${svc?.name || "Garment"} Fit`,
                    notes: "",
                    values: {},
                  }
                  const qty = parseMobilePositiveInt(it.qtyText) ?? 1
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
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                        #{idx + 1} {svc?.name || it.serviceKey} • Qty: {qty}
                      </Text>

                      <UnderlineInput
                        label="Measurement Profile Name *"
                        value={st.profileName}
                        onChangeText={(txt) =>
                          setMeasByItem((prev) => ({
                            ...prev,
                            [it.clientId]: { ...st, profileName: txt },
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
                            [it.clientId]: { ...st, notes: txt },
                          }))
                        }
                        placeholder="Optional fit notes"
                      />
                    </View>
                  )
                })
              )}
            </View>
          ) : null}

          {/* TAB 4 — CALCULATION & SUMMARY (NO CUSTOMER PII) */}
          {isCustomerCreate && custWizardStep === 4 ? (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                  ORDER ITEMS BREAKDOWN ({mobileBreakdowns.length})
                </Text>
                <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.accent }}>
                  Delivery: {deliveryDate}
                </Text>
              </View>

              {mobileBreakdowns.map((b, idx) => {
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

              <View
                style={{
                  borderWidth: 1,
                  borderColor: tokens.border,
                  backgroundColor: tokens.secondary,
                  borderRadius: tokens.radius,
                  padding: 12,
                  gap: 8,
                }}
              >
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
                  <SummaryCalcRow label="Subtotal" value={`Rs. ${mobileFinancials.subtotal.toLocaleString("en-IN")}`} />
                  <SummaryCalcRow
                    label="Additional Charges"
                    value={`+ Rs. ${mobileFinancials.additionalCharges.toLocaleString("en-IN")}`}
                  />
                  <SummaryCalcRow
                    label="Discount"
                    value={`- Rs. ${mobileFinancials.discount.toLocaleString("en-IN")}`}
                  />
                  <SummaryCalcRow
                    label="Grand Total"
                    value={`Rs. ${mobileFinancials.grandTotal.toLocaleString("en-IN")}`}
                    bold
                  />
                  <SummaryCalcRow
                    label="Advance Payment"
                    value={`Rs. ${mobileFinancials.advance.toLocaleString("en-IN")}`}
                  />
                  <SummaryCalcRow
                    label="Remaining Balance"
                    value={`Rs. ${mobileFinancials.remainingBalance.toLocaleString("en-IN")}`}
                    bold
                    accent
                  />
                </View>
              </View>
            </View>
          ) : null}

          {Boolean(editingId) && !isBusinessEdit ? (
            <Pressable
              onPress={() => setFActive((p) => !p)}
              style={[styles.toggleRow, { borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Profile Active</Text>
              <StatusPill status={fActive ? "ACTIVE" : "INACTIVE"} />
            </Pressable>
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
            <AnimatedPressable
              disabled={savingForm}
              onPress={() => {
                if (isCustomerCreate && custWizardStep > 1) {
                  navigateMobileCustStep((custWizardStep - 1) as 1 | 2 | 3 | 4)
                } else {
                  setSubView(selected && editingId ? "detail" : "list")
                }
              }}
              style={[styles.outlineBtn, { borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
                {isCustomerCreate && custWizardStep > 1 ? "Back" : "Cancel"}
              </Text>
            </AnimatedPressable>

            {!isCustomerCreate || custWizardStep === 4 ? (
              <AnimatedPressable
                disabled={savingForm}
                onPress={() => void handleSaveForm(false)}
                style={[
                  styles.saveBtn,
                  {
                    flex: 1,
                    alignSelf: "auto",
                    backgroundColor: tokens.primary,
                    borderRadius: tokens.radius,
                    opacity: savingForm ? 0.65 : 1,
                    flexDirection: "row",
                    gap: 6,
                  },
                ]}
              >
                {savingForm ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  {savingForm
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : isCustomerCreate
                        ? "Save Customer & Book Order"
                        : "Create Account"}
                </Text>
              </AnimatedPressable>
            ) : (
              <>
                {custWizardStep === 1 ? (
                  <AnimatedPressable
                    disabled={savingForm}
                    onPress={() => void handleSaveForm(true)}
                    style={[styles.outlineBtn, { borderColor: tokens.border, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Save Customer</Text>
                  </AnimatedPressable>
                ) : null}
                <AnimatedPressable
                  onPress={() => navigateMobileCustStep((custWizardStep + 1) as 1 | 2 | 3 | 4)}
                  style={[styles.saveBtn, { flex: 1, alignSelf: "auto", backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                    {custWizardStep === 1
                      ? "Next: Order Details"
                      : custWizardStep === 2
                        ? "Next: Measurements"
                        : "Next: Calculation & Summary"}
                  </Text>
                </AnimatedPressable>
              </>
            )}
          </View>
        </View>
      </View>
    )
  }

  // Separate User / Tailor Detail Sub-Page
  if (subView === "detail" && selected) {
    const selectedRoles = normalizeMobileRoles(selected.role, selected.roles)
    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={selected.name}
          subtitle={`${selectedRoles.map((r) => ROLE_LABELS[r] || r).join(" • ")} • ${selected.email}`}
          onBack={() => {
            setSelected(null)
            setSubView("list")
          }}
          rightAction={
            canDeletePerson && selected.id !== ctx.userId ? (
              <AnimatedPressable
                onPress={() => handleDeletePerson(selected)}
                style={[styles.miniBtn, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
                accessibilityLabel="Delete account"
              >
                <Trash2 size={16} color={tokens.destructive} />
              </AnimatedPressable>
            ) : undefined
          }
        />

        {detailLoading ? <ActivityIndicator color={tokens.accent} /> : null}

        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground, letterSpacing: 0.6 }}>ROLES</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {selectedRoles.map((r) => (
                <StatusPill key={r} status={r} />
              ))}
            </View>
          </View>
          <DetailField label="Email" value={selected.email} />
          <DetailField label="Phone" value={selected.phone || "N/A"} />
          {selected.summary ? (
            <DetailField
              label="Order Activity"
              value={`Ready-Made: ${selected.summary.readyMadeOrders} (Rs. ${selected.summary.readyMadeAmount}) • Custom: ${selected.summary.customOrders} (Rs. ${selected.summary.customAmount})`}
            />
          ) : null}
        </View>

        {selected.phone ? (
          <AnimatedPressable
            onPress={() => {
              const digits = (selected.phone || "").replace(/\D+/g, "")
              const normalized = digits.length === 10 ? `91${digits}` : digits
              const msg = encodeURIComponent(`Hello ${selected.name}, TailorHub atelier update regarding your account.`)
              void openWhatsAppUrl(`https://wa.me/${normalized}?text=${msg}`, undefined, () => {
                ctx.showToast?.("Could not open WhatsApp.", "error")
              })
            }}
            style={[styles.saveBtn, { backgroundColor: "#25D366", borderRadius: tokens.radius, flexDirection: "row", gap: 8 }]}
          >
            <MessageCircle size={15} color="#FFFFFF" />
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
              Message {selected.name} on WhatsApp
            </Text>
          </AnimatedPressable>
        ) : null}

        {ctx.can("custom_orders", "add") && ctx.onBookOrderForCustomer ? (
          <AnimatedPressable
            onPress={() =>
              ctx.onBookOrderForCustomer?.({
                id: selected.id,
                name: selected.name,
                email: selected.email,
                phone: selected.phone,
                measurementId: selected.measurements?.[0]?.id,
              })
            }
            style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, flexDirection: "row", gap: 8 }]}
          >
            <Scissors size={15} color={tokens.primaryForeground} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
              Book Custom Order for {selected.name}
            </Text>
          </AnimatedPressable>
        ) : null}

        {selectedRoles.includes("TAILOR") || selectedRoles.includes("CUTTER") ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <UnderlineInput
              label="Tailor Specializations (comma separated)"
              value={specInput}
              onChangeText={setSpecInput}
              placeholder="shirt, kurta, blazer"
            />
            {canEditPerson ? (
              <AnimatedPressable
                disabled={savingSpec}
                onPress={() => void handleSaveSpecializations()}
                style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: savingSpec ? 0.7 : 1 }]}
              >
                {savingSpec ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  {savingSpec ? "Saving..." : "Save Specializations"}
                </Text>
              </AnimatedPressable>
            ) : null}
          </View>
        ) : null}

        {selected.measurements && selected.measurements.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
              SAVED MEASUREMENTS ({selected.measurements.length})
            </Text>
            {selected.measurements.map((m) => (
              <View
                key={m.id}
                style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                  {m.name || m.measurementType || "Profile"}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                  {[m.chest ? `Chest: ${m.chest}"` : null, m.waist ? `Waist: ${m.waist}"` : null, m.notes]
                    .filter(Boolean)
                    .join(" • ") || "Saved custom specs"}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ flexDirection: "row", gap: 10 }}>
          {canEditPerson ? (
            <AnimatedPressable
              onPress={() => openEditPage(selected)}
              style={[styles.saveBtn, { flex: 1, alignSelf: "auto", backgroundColor: tokens.primary, borderRadius: tokens.radius, flexDirection: "row", gap: 6 }]}
            >
              <Pencil size={14} color={tokens.primaryForeground} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Edit Account &amp; Role</Text>
            </AnimatedPressable>
          ) : null}
          {canDeletePerson && selected.id !== ctx.userId ? (
            <AnimatedPressable
              onPress={() => handleDeletePerson(selected)}
              style={[styles.outlineBtn, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
            >
              <Trash2 size={16} color={tokens.destructive} />
            </AnimatedPressable>
          ) : null}
        </View>
      </View>
    )
  }

  return (
    <View style={{ gap: 12 }}>
      <RoleSectionToolbar
        title={section === "users" ? "Customers" : "Business Users & Tailors"}
        count={filtered.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, email, phone..."
        rightActions={
          <MobileFilterTriggerButton
            activeCount={activePeopleFilterCount}
            onPress={() => setFilterSheetOpen(true)}
          />
        }
        canAdd={canAddPerson}
        addLabel={section === "users" ? "Add Customer" : "Add Staff"}
        onAdd={openCreatePage}
        filters={section === "roles" ? ["ALL", "ADMIN", "MANAGER", "TAILOR", "CUTTER", "ACCOUNTANT", "CUSTOMER_CARE"] : undefined}
        activeFilter={roleFilter}
        onSelectFilter={setRoleFilter}
      />

      <MobileFilterSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title={section === "users" ? "Filter Customers" : "Filter Staff & Tailors"}
        onReset={() => {
          setRoleFilter("ALL")
          setSelectedRolesFilter([])
          setStatusFilter("ALL")
          setSortBy("newest")
          setDatePreset("ALL")
          setCustomFrom("")
          setCustomTo("")
        }}
      >
        <FilterMultiChipGroup
          label="Roles"
          selected={selectedRolesFilter}
          options={ALL_ROLES_LIST.map((r) => ({ value: r, label: ROLE_LABELS[r] || r }))}
          onToggle={(r) =>
            setSelectedRolesFilter((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]))
          }
        />
        <FilterChipGroup
          label="Account Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "ALL", label: "All Status" },
            { value: "ACTIVE", label: "Active" },
            { value: "INACTIVE", label: "Inactive" },
          ]}
        />
        <FilterChipGroup
          label="Sort Users"
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            { value: "name_asc", label: "Name A-Z" },
            { value: "name_desc", label: "Name Z-A" },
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
            {canEditPerson ? (
              <>
                <Pressable
                  disabled={bulkBusy}
                  onPress={() => void handleBulkStatus(true)}
                  style={[styles.bulkBtn, { backgroundColor: "rgba(22,163,74,0.14)", borderColor: "#16A34A" }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: "#16A34A" }}>Active</Text>
                </Pressable>
                <Pressable
                  disabled={bulkBusy}
                  onPress={() => void handleBulkStatus(false)}
                  style={[styles.bulkBtn, { backgroundColor: tokens.secondary, borderColor: tokens.border }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>Inactive</Text>
                </Pressable>
                {selectedIds.length === 1 ? (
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
            {canDeletePerson ? (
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
          Tap any user for details • Press &amp; hold for multi-select actions
        </Text>
      )}

      {loading || filtered.length === 0 ? (
        <RoleEmptyOrLoading loading={loading} emptyText="No users found." />
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((person) => {
            const isChecked = selectedIds.includes(person.id)
            const inSelectMode = selectedIds.length > 0
            return (
              <AnimatedPressable
                key={person.id}
                scaleTo={0.98}
                onPress={() => {
                  if (inSelectMode) {
                    toggleSelectId(person.id)
                  } else {
                    void openPersonDetail(person)
                  }
                }}
                onLongPress={() => toggleSelectId(person.id)}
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
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {person.name}
                    </Text>
                    {normalizeMobileRoles(person.role, person.roles).map((r) => (
                      <StatusPill key={r} status={r} />
                    ))}
                  </View>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
                    {[person.email, person.phone].filter(Boolean).join(" • ")}
                  </Text>
                </View>
                {!inSelectMode ? <ChevronRight size={15} color={tokens.mutedForeground} /> : null}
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
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  permRow: {
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  permChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  detailBox: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  toggleRow: {
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  saveBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 7,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  outlineBtn: {
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  miniBtn: {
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
})
