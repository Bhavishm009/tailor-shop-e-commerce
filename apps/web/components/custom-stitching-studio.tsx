"use client"

import type React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  MapPin,
  Minus,
  Plus,
  Ruler,
  Scissors,
  Search,
  Trash2,
  Upload,
} from "lucide-react"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Progress } from "@/components/ui/progress"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"
import { useI18n } from "@/components/i18n-provider"
import { compressImageToDataUrl, dataUrlToFile, isValidImageFile, uploadFile } from "@/lib/file-upload"
import { cn } from "@/lib/utils"

const GUEST_CUSTOM_DRAFT_KEY = "tailorhub_web_guest_custom_draft_v1"

export type StudioServiceOption = {
  id: string
  key: string
  name: string
  category: string
  image?: string | null
  customerPrice: number
  measurementType?: string | null
  measurementGuideImage?: string | null
  measurementFields?: Array<{ key: string; label: string; unit?: string; image?: string | null }>
}

export type StudioSpecialRequirementOption = {
  id: string
  name: string
  description?: string | null
  category?: string | null
  extraPrice: number
}

export type StudioFabricOption = {
  id: string
  name: string
  clothType: string
  sellRatePerMeter: number
  stockMeters: number
  image?: string | null
  description?: string | null
}

type ServiceOption = StudioServiceOption
type FabricOption = StudioFabricOption

type MeasurementOption = {
  id: string
  name: string
  isVerified?: boolean
  chest?: number | null
  waist?: number | null
  shoulder?: number | null
  garmentLength?: number | null
}

type SavedAddress = {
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

type FabricMode = "WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC"

export type StudioOrderItemDraft = {
  clientId: string
  serviceKey: string
  quantity: number
  quantityText: string
  fabricMode: FabricMode
  clothType: string
  fabricOptionId: string
  fabricMeters: string
  fabricImageUrl: string
  selectedMeasurementId: string
  measurementName: string
  chest: string
  waist: string
  shoulder: string
  garmentLength: string
  hip: string
  sleeveLength: string
  customValues?: Record<string, string>
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }>
  notes: string
}

type WebCustomOrderDraft = {
  step: 1 | 2 | 3 | 4
  items?: StudioOrderItemDraft[]
  // Legacy single-item fallback fields
  serviceKey?: string
  quantity?: number
  fabricMode?: FabricMode
  clothType?: string
  fabricOptionId?: string
  fabricMeters?: string
  fabricImageUrl?: string
  selectedMeasurementId?: string
  measurementName?: string
  chest?: string
  waist?: string
  shoulder?: string
  garmentLength?: string
  hip?: string
  sleeveLength?: string
  notes?: string
  contactName: string
  contactPhone: string
  addressLine1: string
  addressCity: string
  addressState: string
  addressPostalCode: string
  addressCountry: string
  addressLatitude?: number | null
  addressLongitude?: number | null
  pendingAutoSubmit?: boolean
  createdAt: number
}

const CLOTH_TYPES = [
  { value: "COTTON", label: "Cotton" },
  { value: "SILK", label: "Silk" },
  { value: "WOOL", label: "Wool" },
  { value: "LINEN", label: "Linen" },
  { value: "POLYESTER", label: "Polyester" },
  { value: "BLEND", label: "Fabric Blend" },
  { value: "CUSTOM", label: "Custom" },
]

const METER_PRESETS = ["1.5", "2", "2.5", "3", "3.5"]

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)

function makeDraftId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `garment_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function createStudioItem(
  serviceKey = "",
  fabricOptionId = "",
  overrides?: Partial<StudioOrderItemDraft>,
): StudioOrderItemDraft {
  return {
    clientId: makeDraftId(),
    serviceKey,
    quantity: 1,
    quantityText: "1",
    fabricMode: "WITH_SHOP_FABRIC",
    clothType: "COTTON",
    fabricOptionId,
    fabricMeters: "2.5",
    fabricImageUrl: "",
    selectedMeasurementId: "",
    measurementName: "",
    chest: "40",
    waist: "33",
    shoulder: "17.5",
    garmentLength: "29",
    hip: "",
    sleeveLength: "",
    customValues: {},
    specialRequirements: [],
    notes: "",
    ...overrides,
  }
}

export function CustomStitchingStudio({
  initialServices = [],
  initialFabrics = [],
  initialSpecialRequirements = [],
}: {
  initialServices?: StudioServiceOption[]
  initialFabrics?: StudioFabricOption[]
  initialSpecialRequirements?: StudioSpecialRequirementOption[]
}) {
  const router = useRouter()
  const { data: session, status } = useSession()
  const { dictionary } = useI18n()
  const role = session?.user?.role
  const isCustomer = Boolean(session?.user && role === "CUSTOMER")

  const defaultFabricId = (initialFabrics.find((f) => f.stockMeters > 0) || initialFabrics[0])?.id || ""

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [services, setServices] = useState<ServiceOption[]>(initialServices)
  const [fabrics, setFabrics] = useState<FabricOption[]>(initialFabrics)
  const [specialRequirements, setSpecialRequirements] = useState<StudioSpecialRequirementOption[]>(
    initialSpecialRequirements,
  )
  const [measurements, setMeasurements] = useState<MeasurementOption[]>([])
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [loadingCatalog, setLoadingCatalog] = useState(initialServices.length === 0)

  const [items, setItems] = useState<StudioOrderItemDraft[]>(() => [
    createStudioItem(initialServices[0]?.key || "", defaultFabricId),
  ])
  const [activeItemIdx, setActiveItemIdx] = useState(0)

  const [serviceSearch, setServiceSearch] = useState("")
  const [serviceCategory, setServiceCategory] = useState("ALL")
  const [fabricSearch, setFabricSearch] = useState("")

  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)

  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [useNewAddress, setUseNewAddress] = useState(false)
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

  const [submitting, setSubmitting] = useState(false)
  const [autoFinalizing, setAutoFinalizing] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const autoSubmitTriggeredRef = useRef(false)

  const safeIdx = Math.min(Math.max(0, activeItemIdx), Math.max(0, items.length - 1))
  const activeItem = items[safeIdx] || items[0]

  const updateActiveItem = (patch: Partial<StudioOrderItemDraft>) => {
    setItems((prev) =>
      prev.map((it, idx) => (idx === safeIdx ? { ...it, ...patch } : it)),
    )
  }

  const addAnotherGarment = () => {
    const availFab = fabrics.find((f) => f.stockMeters > 0) || fabrics[0]
    const nextItem = createStudioItem(services[0]?.key || "", availFab?.id || "")
    setItems((prev) => {
      const next = [...prev, nextItem]
      setActiveItemIdx(next.length - 1)
      return next
    })
  }

  const duplicateActiveGarment = () => {
    if (!activeItem) return
    const copy: StudioOrderItemDraft = { ...activeItem, clientId: makeDraftId() }
    setItems((prev) => {
      const next = [...prev.slice(0, safeIdx + 1), copy, ...prev.slice(safeIdx + 1)]
      setActiveItemIdx(safeIdx + 1)
      return next
    })
  }

  const removeGarmentAt = (idxToRemove: number) => {
    setItems((prev) => {
      if (prev.length <= 1) return prev
      const next = prev.filter((_, idx) => idx !== idxToRemove)
      setActiveItemIdx((cur) => Math.min(cur, next.length - 1))
      return next
    })
  }

  const copyMeasurementsFromFirst = () => {
    if (items.length < 2 || safeIdx === 0) return
    const first = items[0]
    updateActiveItem({
      selectedMeasurementId: first.selectedMeasurementId,
      measurementName: first.measurementName,
      chest: first.chest,
      waist: first.waist,
      shoulder: first.shoulder,
      garmentLength: first.garmentLength,
      hip: first.hip,
      sleeveLength: first.sleeveLength,
    })
  }

  // Sync query-selected service & refresh catalog only if initial SSR props were empty
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requestedService = params.get("service")?.trim()
    if (requestedService && initialServices.some((s) => s.key === requestedService)) {
      setItems((prev) => prev.map((it, idx) => (idx === 0 ? { ...it, serviceKey: requestedService } : it)))
    }
    if (initialServices.length > 0 && initialFabrics.length > 0 && initialSpecialRequirements.length > 0) {
      setLoadingCatalog(false)
      return
    }
    let mounted = true
    void (async () => {
      try {
        const [servicesRes, fabricsRes, srRes] = await Promise.all([
          initialServices.length > 0 ? Promise.resolve(null) : fetch("/api/stitching-services", { cache: "no-store" }),
          initialFabrics.length > 0 ? Promise.resolve(null) : fetch("/api/cloth-options", { cache: "no-store" }),
          initialSpecialRequirements.length > 0
            ? Promise.resolve(null)
            : fetch("/api/special-requirements", { cache: "no-store" }),
        ])
        const servicesData = servicesRes && servicesRes.ok ? ((await servicesRes.json()) as ServiceOption[]) : null
        const fabricsData = fabricsRes && fabricsRes.ok ? ((await fabricsRes.json()) as FabricOption[]) : null
        const srData = srRes && srRes.ok ? ((await srRes.json()) as StudioSpecialRequirementOption[]) : null
        if (mounted && Array.isArray(srData)) setSpecialRequirements(srData)
        if (!mounted) return
        const svcList = Array.isArray(servicesData) ? servicesData : []
        const fabList = Array.isArray(fabricsData) ? fabricsData : []
        setServices(svcList)
        setFabrics(fabList)

        const availableFabric = fabList.find((f) => f.stockMeters > 0) || fabList[0]
        setItems((prev) =>
          prev.map((it, idx) => ({
            ...it,
            serviceKey:
              idx === 0 && requestedService && svcList.some((s) => s.key === requestedService)
                ? requestedService
                : it.serviceKey && svcList.some((s) => s.key === it.serviceKey)
                  ? it.serviceKey
                  : svcList[0]?.key || "",
            fabricOptionId: it.fabricOptionId || availableFabric?.id || "",
          })),
        )
      } finally {
        if (mounted) setLoadingCatalog(false)
      }
    })()
    return () => {
      mounted = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Restore draft from localStorage on mount (supports both legacy single & multi-item drafts)
  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const raw = window.localStorage.getItem(GUEST_CUSTOM_DRAFT_KEY)
      if (!raw) return
      const draft = JSON.parse(raw) as Partial<WebCustomOrderDraft>
      if (Array.isArray(draft.items) && draft.items.length > 0) {
        setItems(
          draft.items.map((it) => ({
            ...createStudioItem(),
            ...it,
            clientId: it.clientId || makeDraftId(),
            quantityText: it.quantityText || String(it.quantity || 1),
          })),
        )
      } else if (draft.serviceKey) {
        setItems([
          createStudioItem(draft.serviceKey, draft.fabricOptionId || "", {
            quantity: typeof draft.quantity === "number" && draft.quantity > 0 ? draft.quantity : 1,
            quantityText: String(typeof draft.quantity === "number" && draft.quantity > 0 ? draft.quantity : 1),
            fabricMode: draft.fabricMode || "WITH_SHOP_FABRIC",
            clothType: draft.clothType || "COTTON",
            fabricMeters: draft.fabricMeters || "2.5",
            fabricImageUrl: draft.fabricImageUrl || "",
            selectedMeasurementId: draft.selectedMeasurementId || "",
            measurementName: draft.measurementName || "",
            chest: draft.chest || "40",
            waist: draft.waist || "33",
            shoulder: draft.shoulder || "17.5",
            garmentLength: draft.garmentLength || "29",
            hip: draft.hip || "",
            sleeveLength: draft.sleeveLength || "",
            notes: draft.notes || "",
          }),
        ])
      }
      if (draft.contactName) setContactName(draft.contactName)
      if (draft.contactPhone) setContactPhone(draft.contactPhone)
      if (draft.addressLine1) setAddressLine1(draft.addressLine1)
      if (draft.addressCity) setAddressCity(draft.addressCity)
      if (draft.addressState) setAddressState(draft.addressState)
      if (draft.addressPostalCode) setAddressPostalCode(draft.addressPostalCode)
      if (draft.addressCountry) setAddressCountry(draft.addressCountry)
      if (typeof draft.addressLatitude === "number") setAddressLatitude(draft.addressLatitude)
      if (typeof draft.addressLongitude === "number") setAddressLongitude(draft.addressLongitude)
      if (draft.step && [1, 2, 3, 4].includes(draft.step)) {
        setStep(draft.step)
      }
    } catch {
      // ignore invalid stored draft
    }
  }, [])

  // Load saved customer measurements & addresses when signed in as customer
  useEffect(() => {
    if (!isCustomer) {
      setMeasurements([])
      setAddresses([])
      return
    }
    let mounted = true
    void (async () => {
      try {
        const [mRes, aRes] = await Promise.all([
          fetch("/api/measurements", { cache: "no-store" }),
          fetch("/api/account/addresses", { cache: "no-store" }),
        ])
        if (!mounted) return
        if (mRes.ok) {
          const mData = (await mRes.json()) as MeasurementOption[]
          if (Array.isArray(mData)) setMeasurements(mData)
        }
        if (aRes.ok) {
          const aData = (await aRes.json()) as SavedAddress[]
          if (Array.isArray(aData) && aData.length > 0) {
            setAddresses(aData)
            const def = aData.find((a) => a.isDefault) || aData[0]
            if (def) setSelectedAddressId((prev) => prev || def.id)
          }
        }
      } catch {
        // keep manual entry available
      }
    })()

    setContactName((prev) => prev || session?.user?.name || "")
    return () => {
      mounted = false
    }
  }, [isCustomer, session?.user?.name])

  const serviceCategories = useMemo(
    () => ["ALL", ...Array.from(new Set(services.map((s) => s.category).filter(Boolean)))],
    [services],
  )

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase()
    return services.filter((s) => {
      if (serviceCategory !== "ALL" && s.category !== serviceCategory) return false
      if (!q) return true
      return `${s.name} ${s.category} ${s.key}`.toLowerCase().includes(q)
    })
  }, [serviceCategory, serviceSearch, services])

  const filteredFabrics = useMemo(() => {
    const q = fabricSearch.trim().toLowerCase()
    if (!q) return fabrics
    return fabrics.filter((f) => `${f.name} ${f.clothType} ${f.description || ""}`.toLowerCase().includes(q))
  }, [fabricSearch, fabrics])

  const itemBreakdowns = useMemo(() => {
    return items.map((item) => {
      const svc = services.find((s) => s.key === item.serviceKey) || null
      const fab =
        item.fabricMode === "WITH_SHOP_FABRIC" ? fabrics.find((f) => f.id === item.fabricOptionId) || null : null
      const meters = Number(item.fabricMeters)
      const safeMeters = Number.isFinite(meters) && meters > 0 ? meters : 0
      const qty = Math.max(1, item.quantity || 1)
      const srExtra = (item.specialRequirements || []).reduce((sum, r) => sum + (Number(r.extraPrice) || 0), 0)
      const unitStitching = (svc?.customerPrice || 0) + srExtra
      const unitFabric = fab ? fab.sellRatePerMeter * safeMeters : 0
      return {
        item,
        svc,
        fab,
        safeMeters,
        qty,
        unitStitching,
        unitFabric,
        lineTotal: (unitStitching + unitFabric) * qty,
      }
    })
  }, [fabrics, items, services])

  const totalPieces = itemBreakdowns.reduce((sum, b) => sum + b.qty, 0)
  const totalStitching = itemBreakdowns.reduce((sum, b) => sum + b.unitStitching * b.qty, 0)
  const totalFabric = itemBreakdowns.reduce((sum, b) => sum + b.unitFabric * b.qty, 0)
  const estimatedTotal = totalStitching + totalFabric

  const buildDraftPayload = useCallback(
    (pendingAutoSubmit: boolean): WebCustomOrderDraft => ({
      step,
      items,
      contactName,
      contactPhone,
      addressLine1,
      addressCity,
      addressState,
      addressPostalCode,
      addressCountry,
      addressLatitude,
      addressLongitude,
      pendingAutoSubmit,
      createdAt: Date.now(),
    }),
    [
      addressCity,
      addressCountry,
      addressLatitude,
      addressLine1,
      addressLongitude,
      addressPostalCode,
      addressState,
      contactName,
      contactPhone,
      items,
      step,
    ],
  )

  const submitDraftOrder = useCallback(
    async (draft: WebCustomOrderDraft, chosenSavedAddress?: SavedAddress) => {
      const draftItems: StudioOrderItemDraft[] =
        Array.isArray(draft.items) && draft.items.length > 0
          ? draft.items
          : draft.serviceKey
            ? [
                createStudioItem(draft.serviceKey, draft.fabricOptionId || "", {
                  quantity: draft.quantity || 1,
                  fabricMode: draft.fabricMode || "WITH_SHOP_FABRIC",
                  clothType: draft.clothType || "COTTON",
                  fabricMeters: draft.fabricMeters || "2.5",
                  fabricImageUrl: draft.fabricImageUrl || "",
                  selectedMeasurementId: draft.selectedMeasurementId || "",
                  measurementName: draft.measurementName || "",
                  chest: draft.chest || "40",
                  waist: draft.waist || "33",
                  shoulder: draft.shoulder || "17.5",
                  garmentLength: draft.garmentLength || "29",
                  hip: draft.hip || "",
                  sleeveLength: draft.sleeveLength || "",
                  notes: draft.notes || "",
                }),
              ]
            : []

      const addrPayload = chosenSavedAddress
        ? {
            contactName: draft.contactName.trim() || session?.user?.name || undefined,
            contactPhone: draft.contactPhone.trim() || undefined,
            addressLine1: chosenSavedAddress.street,
            addressCity: chosenSavedAddress.city,
            addressState: chosenSavedAddress.state,
            addressPostalCode: chosenSavedAddress.postalCode,
            addressCountry: chosenSavedAddress.country || "India",
            addressLatitude: chosenSavedAddress.latitude ?? null,
            addressLongitude: chosenSavedAddress.longitude ?? null,
          }
        : {
            contactName: draft.contactName.trim() || session?.user?.name || undefined,
            contactPhone: draft.contactPhone.trim() || undefined,
            addressLine1: draft.addressLine1.trim() || undefined,
            addressCity: draft.addressCity.trim() || undefined,
            addressState: draft.addressState.trim() || undefined,
            addressPostalCode: draft.addressPostalCode.trim() || undefined,
            addressCountry: draft.addressCountry.trim() || "India",
            addressLatitude: draft.addressLatitude ?? null,
            addressLongitude: draft.addressLongitude ?? null,
          }

      if (
        !chosenSavedAddress &&
        draft.addressLine1.trim() &&
        draft.addressCity.trim() &&
        draft.addressState.trim() &&
        draft.addressPostalCode.trim()
      ) {
        await fetch("/api/account/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            street: draft.addressLine1.trim(),
            city: draft.addressCity.trim(),
            state: draft.addressState.trim(),
            postalCode: draft.addressPostalCode.trim(),
            country: draft.addressCountry.trim() || "India",
            latitude: draft.addressLatitude ?? null,
            longitude: draft.addressLongitude ?? null,
            isDefault: true,
          }),
        }).catch(() => undefined)
      }

      const payloadItems = []
      for (const it of draftItems) {
        const targetService = services.find((s) => s.key === it.serviceKey)
        const targetFabric = it.fabricMode === "WITH_SHOP_FABRIC" ? fabrics.find((f) => f.id === it.fabricOptionId) : null
        let resolvedFabricImage = it.fabricImageUrl || ""
        if (resolvedFabricImage.startsWith("data:image/")) {
          const fileFromDraft = await dataUrlToFile(resolvedFabricImage, `fabric-${it.clientId}.jpg`)
          const uploaded = await uploadFile(fileFromDraft, "/tailorhub/custom-orders/fabric")
          resolvedFabricImage = uploaded.url
        }
        const measurementData: Record<string, number | string> = {
          chest: Number(it.chest) || 40,
          waist: Number(it.waist) || 33,
          shoulder: Number(it.shoulder) || 17.5,
          garmentLength: Number(it.garmentLength) || 29,
        }
        if (Number(it.hip) > 0) measurementData.hip = Number(it.hip)
        if (Number(it.sleeveLength) > 0) measurementData.sleeveLength = Number(it.sleeveLength)
        if (it.customValues) {
          for (const [k, raw] of Object.entries(it.customValues)) {
            if (!raw?.trim()) continue
            const n = Number(raw)
            measurementData[k] = Number.isFinite(n) ? n : raw.trim()
          }
        }

        payloadItems.push({
          serviceKey: it.serviceKey,
          quantity: Math.max(1, it.quantity || 1),
          fabricMode: it.fabricMode,
          clothType:
            it.fabricMode === "WITH_SHOP_FABRIC" && targetFabric ? targetFabric.clothType : it.clothType || "COTTON",
          fabricOptionId: it.fabricMode === "WITH_SHOP_FABRIC" ? it.fabricOptionId : undefined,
          fabricMeters: it.fabricMode === "WITH_SHOP_FABRIC" ? Number(it.fabricMeters) || 2.5 : undefined,
          fabricImage:
            it.fabricMode === "WITH_OWN_FABRIC" || it.fabricMode === "WITHOUT_FABRIC"
              ? resolvedFabricImage || null
              : it.fabricMode === "WITH_SHOP_FABRIC"
                ? resolvedFabricImage || targetFabric?.image || null
                : null,
          measurementId: it.selectedMeasurementId || undefined,
          measurementName: it.selectedMeasurementId
            ? undefined
            : it.measurementName.trim() || `${targetService?.name || "Garment"} Custom Fit`,
          measurementData: it.selectedMeasurementId ? undefined : measurementData,
          specialRequirements: it.specialRequirements && it.specialRequirements.length > 0 ? it.specialRequirements : undefined,
          notes: it.notes.trim() || undefined,
        })
      }

      const response = await fetch("/api/stitching-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...addrPayload,
          items: payloadItems,
        }),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error || "Failed to place custom order.")
      }

      if (typeof window !== "undefined") {
        window.localStorage.removeItem(GUEST_CUSTOM_DRAFT_KEY)
      }
      setSuccess("Custom tailoring order placed successfully!")
      router.push("/customer/orders")
      router.refresh()
    },
    [fabrics, router, services, session?.user?.name],
  )

  // Auto-finalize draft when returning from login/signup with ?complete=1
  useEffect(() => {
    if (typeof window === "undefined") return
    if (status !== "authenticated" || loadingCatalog || autoSubmitTriggeredRef.current) return

    const params = new URLSearchParams(window.location.search)
    if (params.get("complete") !== "1") return

    if (!isCustomer) {
      setError("Please sign in with a customer account to finalize your custom order.")
      return
    }

    const raw = window.localStorage.getItem(GUEST_CUSTOM_DRAFT_KEY)
    if (!raw) return

    try {
      const draft = JSON.parse(raw) as WebCustomOrderDraft
      const hasItems = (Array.isArray(draft.items) && draft.items.length > 0) || Boolean(draft.serviceKey)
      if (!draft.pendingAutoSubmit || !hasItems) return
      autoSubmitTriggeredRef.current = true
      setAutoFinalizing(true)
      setError("")
      void submitDraftOrder(draft).catch((err) => {
        autoSubmitTriggeredRef.current = false
        setAutoFinalizing(false)
        setError(err instanceof Error ? err.message : "Could not finalize your saved custom order.")
      })
    } catch {
      // ignore invalid draft
    }
  }, [isCustomer, loadingCatalog, status, submitDraftOrder])

  const validateBeforeStep = (targetStep: 1 | 2 | 3 | 4): boolean => {
    setError("")
    if (targetStep >= 2) {
      const missingServiceIdx = items.findIndex((it) => !it.serviceKey)
      if (missingServiceIdx >= 0) {
        setActiveItemIdx(missingServiceIdx)
        setError(`Please select a garment service for Item #${missingServiceIdx + 1}.`)
        return false
      }
    }
    if (targetStep >= 3) {
      const shopTotals = new Map<string, number>()
      for (let idx = 0; idx < items.length; idx += 1) {
        const it = items[idx]
        if (it.fabricMode === "WITH_SHOP_FABRIC") {
          if (!it.fabricOptionId) {
            setActiveItemIdx(idx)
            setError(`Please select an atelier fabric for Item #${idx + 1}.`)
            return false
          }
          const m = Number(it.fabricMeters)
          if (!Number.isFinite(m) || m <= 0) {
            setActiveItemIdx(idx)
            setError(`Enter valid required meters for Item #${idx + 1}.`)
            return false
          }
          const needed = m * Math.max(1, it.quantity || 1)
          shopTotals.set(it.fabricOptionId, (shopTotals.get(it.fabricOptionId) || 0) + needed)
          const fab = fabrics.find((f) => f.id === it.fabricOptionId)
          if (fab && !fab.image && !it.fabricImageUrl) {
            setActiveItemIdx(idx)
            setError(`Please upload a fabric photo for ${fab.name} on Item #${idx + 1}.`)
            return false
          }
        } else if (!it.clothType) {
          setActiveItemIdx(idx)
          setError(`Please select a cloth type for Item #${idx + 1}.`)
          return false
        } else if (it.fabricMode === "WITH_OWN_FABRIC" && !it.fabricImageUrl) {
          setActiveItemIdx(idx)
          setError(`Please upload your cloth photo for Item #${idx + 1}.`)
          return false
        }
      }
      for (const [fabId, totalNeeded] of shopTotals.entries()) {
        const fab = fabrics.find((f) => f.id === fabId)
        if (fab && totalNeeded > fab.stockMeters) {
          setError(`Only ${fab.stockMeters.toFixed(2)}m available for ${fab.name}. Total needed: ${totalNeeded.toFixed(2)}m.`)
          return false
        }
      }
    }
    if (targetStep >= 4) {
      for (let idx = 0; idx < items.length; idx += 1) {
        const it = items[idx]
        const svc = services.find((s) => s.key === it.serviceKey)
        const hasCustomFields = Array.isArray(svc?.measurementFields) && svc.measurementFields.length > 0
        const hasAnyCustomVal =
          hasCustomFields &&
          Object.values(it.customValues || {}).some((v) => String(v || "").trim().length > 0)
        const isPickupMeas = it.measurementName === "Measure at Pickup / Tailor Visit"
        if (
          !it.selectedMeasurementId &&
          !isPickupMeas &&
          !hasAnyCustomVal &&
          (!(Number(it.chest) > 0) || !(Number(it.waist) > 0) || !(Number(it.shoulder) > 0) || !(Number(it.garmentLength) > 0))
        ) {
          setActiveItemIdx(idx)
          setError(`Please enter measurements or choose "Measure at Pickup" for Item #${idx + 1}.`)
          return false
        }
      }
    }
    return true
  }

  const validateBookingInputs = (): boolean => {
    if (!validateBeforeStep(4)) return false
    const usingSavedAddress = isCustomer && addresses.length > 0 && !useNewAddress
    if (!usingSavedAddress) {
      if (!contactName.trim() || !contactPhone.trim()) {
        setError("Please enter your contact name and mobile number.")
        return false
      }
      if (!addressLine1.trim() || !addressCity.trim() || !addressState.trim() || !addressPostalCode.trim()) {
        setError("Please complete your pickup & delivery address.")
        return false
      }
    }
    return true
  }

  const handleFinalSubmit = async (authAction: "submit" | "login" | "signup" = "submit") => {
    setError("")
    setSuccess("")
    if (!validateBookingInputs()) return

    if (!session?.user) {
      const draft = buildDraftPayload(true)
      if (typeof window !== "undefined") {
        window.localStorage.setItem(GUEST_CUSTOM_DRAFT_KEY, JSON.stringify(draft))
      }
      const callbackUrl = encodeURIComponent("/custom-stitching?complete=1")
      router.push(authAction === "signup" ? `/signup?callbackUrl=${callbackUrl}` : `/login?callbackUrl=${callbackUrl}`)
      return
    }

    if (!isCustomer) {
      setError("Please sign in with a customer account to place custom orders.")
      return
    }

    setSubmitting(true)
    try {
      const chosenSavedAddress =
        addresses.length > 0 && !useNewAddress
          ? addresses.find((a) => a.id === selectedAddressId) || addresses[0]
          : undefined
      await submitDraftOrder(buildDraftPayload(false), chosenSavedAddress)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place custom order.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleFabricImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeItem) return
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError("")
    if (!isValidImageFile(file)) {
      setError("Fabric image must be JPG, PNG, WebP, or GIF under 10MB.")
      return
    }
    setUploadingItemId(activeItem.clientId)
    setUploadProgress(0)
    try {
      if (isCustomer) {
        const uploaded = await uploadFile(file, "/tailorhub/custom-orders/fabric", setUploadProgress)
        updateActiveItem({ fabricImageUrl: uploaded.url })
      } else {
        setUploadProgress(50)
        const previewDataUrl = await compressImageToDataUrl(file, 960, 0.8)
        setUploadProgress(100)
        updateActiveItem({ fabricImageUrl: previewDataUrl })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload fabric image.")
    } finally {
      setUploadingItemId(null)
    }
  }

  const renderItemSelectorStrip = () => (
    <div className="space-y-2 rounded-xl border border-border/80 bg-secondary/25 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Garments in Order ({items.length}) • {totalPieces} piece(s)
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={duplicateActiveGarment}>
            <Copy className="mr-1 h-3 w-3" />
            Duplicate
          </Button>
          <Button type="button" variant="secondary" size="sm" className="h-7 px-2.5 text-xs" onClick={addAnotherGarment}>
            <Plus className="mr-1 h-3 w-3" />
            Add Garment
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {items.map((it, idx) => {
          const svcName = services.find((s) => s.key === it.serviceKey)?.name || "Pick garment"
          const isActive = idx === safeIdx
          return (
            <div
              key={it.clientId}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border pl-3 pr-1.5 py-1 text-xs font-medium transition-colors",
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground hover:border-accent/50",
              )}
            >
              <button type="button" onClick={() => setActiveItemIdx(idx)} className="truncate max-w-[170px] text-left">
                {idx + 1}. {svcName} × {it.quantity}
              </button>
              {items.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove garment ${idx + 1}`}
                  onClick={() => removeGarmentAt(idx)}
                  className={cn(
                    "rounded-full p-0.5 transition-colors",
                    isActive ? "hover:bg-primary-foreground/20" : "text-muted-foreground hover:text-destructive",
                  )}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: dictionary.customStitching.title,
    description: dictionary.customStitching.subtitle,
    provider: { "@type": "Organization", name: "TailorHub", url: baseUrl },
    areaServed: "IN",
    url: `${baseUrl}/custom-stitching`,
  }
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: dictionary.common.home, item: baseUrl },
      { "@type": "ListItem", position: 2, name: dictionary.navbar.customStitching, item: `${baseUrl}/custom-stitching` },
    ],
  }

  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-6xl space-y-6 px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
        <h1 className="sr-only">{dictionary.customStitching.title}</h1>

        {/* 4-Step Studio Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {[
            { id: 1 as const, shortLabel: "1. Garment", label: "1. Garments" },
            { id: 2 as const, shortLabel: "2. Fabric", label: "2. Fabric" },
            { id: 3 as const, shortLabel: "3. Fit", label: "3. Measurements" },
            { id: 4 as const, shortLabel: "4. Book", label: "4. Book" },
          ].map((item) => {
            const active = step === item.id
            const done = step > item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id <= step || validateBeforeStep(item.id)) {
                    setStep(item.id)
                  }
                }}
                className={cn(
                  "flex min-w-0 items-center justify-center gap-1 rounded-full border px-2 py-2 text-[11px] font-semibold transition-all sm:gap-1.5 sm:px-3 sm:text-sm",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : done
                      ? "border-accent/35 bg-sidebar-accent text-sidebar-accent-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {done ? <Check className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" /> : null}
                <span className="truncate sm:hidden">{item.shortLabel}</span>
                <span className="hidden truncate sm:inline">{item.label}</span>
              </button>
            )
          })}
        </div>

        <FeedbackToasts error={error} success={success} />

        {autoFinalizing ? (
          <Card className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <Spinner className="h-6 w-6 text-accent" />
            <h2 className="text-lg font-semibold">Finalizing Your Custom Order...</h2>
            <p className="text-sm text-muted-foreground">
              Saving your measurements, address, and submitting all garment items.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
            <div className="min-w-0 space-y-4">
              {loadingCatalog ? (
                <Card className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
                  <Spinner />
                  <span>Loading tailoring garments and fabrics...</span>
                </Card>
              ) : step === 1 && activeItem ? (
                <Card className="space-y-4 p-5 sm:p-6">
                  {renderItemSelectorStrip()}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold sm:text-xl">
                        Garment #{safeIdx + 1}: Select Service
                      </h2>
                      <p className="text-xs text-muted-foreground sm:text-sm">
                        Pick a garment below or add multiple garments to the same order.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-full border border-border bg-background px-2 py-1">
                      <span className="text-xs font-medium text-muted-foreground pl-1">Qty</span>
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => {
                          const nextQ = Math.max(1, (activeItem.quantity || 1) - 1)
                          updateActiveItem({ quantity: nextQ, quantityText: String(nextQ) })
                        }}
                        className="rounded-full p-1 hover:bg-secondary"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <Input
                        type="text"
                        inputMode="numeric"
                        aria-label="Quantity"
                        value={activeItem.quantityText}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "")
                          const parsed = digits ? Number.parseInt(digits, 10) : 1
                          updateActiveItem({
                            quantityText: digits,
                            quantity: Number.isFinite(parsed) && parsed > 0 ? Math.min(50, parsed) : 1,
                          })
                        }}
                        onBlur={() => {
                          const parsed = activeItem.quantityText ? Number.parseInt(activeItem.quantityText, 10) : 1
                          const normalized = Number.isFinite(parsed) && parsed > 0 ? Math.min(50, parsed) : 1
                          updateActiveItem({ quantity: normalized, quantityText: String(normalized) })
                        }}
                        className="h-7 w-12 border-0 bg-transparent px-1 text-center text-sm font-semibold tabular-nums focus-visible:ring-0"
                      />
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => {
                          const nextQ = Math.min(50, (activeItem.quantity || 1) + 1)
                          updateActiveItem({ quantity: nextQ, quantityText: String(nextQ) })
                        }}
                        className="rounded-full p-1 hover:bg-secondary"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Search & Wrap Category Filters (no horizontal scroll) */}
                  <div className="space-y-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={serviceSearch}
                        onChange={(e) => setServiceSearch(e.target.value)}
                        placeholder="Search shirt, kurta, blazer, blouse..."
                        className="pl-9"
                      />
                    </div>
                    {serviceCategories.length > 2 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {serviceCategories.map((cat) => {
                          const active = serviceCategory === cat
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setServiceCategory(cat)}
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {cat === "ALL" ? "All Services" : cat}
                            </button>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>

                  {filteredServices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No matching stitching services found.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredServices.map((svc) => {
                        const selected = activeItem.serviceKey === svc.key
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => updateActiveItem({ serviceKey: svc.key })}
                            className={cn(
                              "group flex items-center gap-3.5 rounded-2xl border p-3 text-left transition-all",
                              selected
                                ? "border-accent bg-sidebar-accent/45 ring-1 ring-accent/40"
                                : "border-border bg-background hover:border-accent/50",
                            )}
                          >
                            <div className="flex aspect-[3/4] w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-secondary/40">
                              {svc.image ? (
                                <img
                                  src={svc.image}
                                  alt={svc.name}
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <Scissors className="h-5 w-5 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {svc.category}
                              </p>
                              <p className="truncate text-sm font-semibold text-foreground">{svc.name}</p>
                              <p className="text-sm font-bold text-accent">
                                Rs. {formatCurrency(svc.customerPrice)}
                              </p>
                            </div>
                            {selected ? <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" /> : null}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
                    <Button type="button" variant="outline" onClick={addAnotherGarment}>
                      <Plus className="mr-1.5 h-4 w-4" />
                      Add Another Garment
                    </Button>
                    <Button
                      type="button"
                      className="w-full sm:w-auto"
                      onClick={() => {
                        if (validateBeforeStep(2)) setStep(2)
                      }}
                    >
                      Continue to Fabric
                      <ChevronRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ) : step === 2 && activeItem ? (
                <Card className="space-y-4 p-5 sm:p-6">
                  {items.length > 1 ? renderItemSelectorStrip() : null}

                  <div>
                    <h2 className="text-lg font-semibold sm:text-xl">
                      {items.length > 1 ? `Item #${safeIdx + 1}: ` : ""}Choose Fabric Option
                    </h2>
                    <p className="text-xs text-muted-foreground sm:text-sm">
                      Select from our atelier fabric catalog, send your own cloth, or book stitching only.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {[
                      { id: "WITH_SHOP_FABRIC" as const, title: "Atelier Fabric", desc: "Pick from shop catalog" },
                      { id: "WITH_OWN_FABRIC" as const, title: "Send Own Cloth", desc: "We pick up or you drop off" },
                      { id: "WITHOUT_FABRIC" as const, title: "Stitching Only", desc: "Specify cloth type only" },
                    ].map((opt) => {
                      const active = activeItem.fabricMode === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            const patch: Partial<StudioOrderItemDraft> = { fabricMode: opt.id }
                            if (opt.id === "WITH_SHOP_FABRIC" && !activeItem.fabricOptionId) {
                              const firstAvailable = fabrics.find((f) => f.stockMeters > 0) || fabrics[0]
                              if (firstAvailable) patch.fabricOptionId = firstAvailable.id
                            }
                            updateActiveItem(patch)
                          }}
                          className={cn(
                            "rounded-xl border p-3 text-left transition-all",
                            active
                              ? "border-primary bg-primary text-primary-foreground shadow-xs"
                              : "border-border bg-background text-foreground hover:border-accent/50",
                          )}
                        >
                          <p className="text-sm font-semibold">{opt.title}</p>
                          <p
                            className={cn(
                              "text-xs",
                              active ? "text-primary-foreground/80" : "text-muted-foreground",
                            )}
                          >
                            {opt.desc}
                          </p>
                        </button>
                      )
                    })}
                  </div>

                  {activeItem.fabricMode === "WITH_SHOP_FABRIC" ? (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Required Fabric Meters (per piece)</label>
                        <div className="flex flex-wrap items-center gap-2">
                          {METER_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => updateActiveItem({ fabricMeters: preset })}
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                                activeItem.fabricMeters === preset
                                  ? "border-accent bg-sidebar-accent text-sidebar-accent-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {preset}m
                            </button>
                          ))}
                          <Input
                            type="number"
                            min={0.5}
                            step={0.1}
                            value={activeItem.fabricMeters}
                            onChange={(e) => updateActiveItem({ fabricMeters: e.target.value })}
                            className="h-8 w-24 text-sm"
                            aria-label="Custom fabric meters"
                          />
                        </div>
                      </div>

                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={fabricSearch}
                          onChange={(e) => setFabricSearch(e.target.value)}
                          placeholder="Search fabrics by name or material (Cotton, Silk, Linen)..."
                          className="pl-9"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {filteredFabrics.map((fab) => {
                          const selected = activeItem.fabricOptionId === fab.id
                          const outOfStock = fab.stockMeters <= 0
                          return (
                            <button
                              key={fab.id}
                              type="button"
                              disabled={outOfStock}
                              onClick={() => updateActiveItem({ fabricOptionId: fab.id, clothType: fab.clothType })}
                              className={cn(
                                "flex items-center gap-3 rounded-2xl border p-3 text-left transition-all",
                                outOfStock && "cursor-not-allowed opacity-50",
                                selected
                                  ? "border-accent bg-sidebar-accent/45 ring-1 ring-accent/40"
                                  : "border-border bg-background hover:border-accent/50",
                              )}
                            >
                              <div className="flex h-16 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-secondary/40">
                                {fab.image ? (
                                  <img src={fab.image} alt={fab.name} className="h-full w-full object-cover" />
                                ) : (
                                  <Scissors className="h-4 w-4 text-muted-foreground" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="truncate text-sm font-semibold">{fab.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {fab.clothType} • Rs. {formatCurrency(fab.sellRatePerMeter)}/m
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {outOfStock ? "Out of stock" : `${fab.stockMeters.toFixed(1)}m available`}
                                </p>
                              </div>
                              {selected ? <CheckCircle2 className="h-5 w-5 shrink-0 text-accent" /> : null}
                            </button>
                          )
                        })}
                      </div>

                      {(() => {
                        const chosenShopFab = fabrics.find((f) => f.id === activeItem.fabricOptionId)
                        if (!chosenShopFab) return null
                        const needsPhoto = !chosenShopFab.image && !activeItem.fabricImageUrl
                        return (
                          <div className="space-y-2 rounded-xl border border-border/80 bg-secondary/25 p-3.5 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-medium text-foreground">
                                  Fabric Reference Photo {needsPhoto ? <span className="text-destructive">*</span> : "(Optional Swatch Photo)"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {chosenShopFab.image
                                    ? "Catalog fabric photo is attached automatically. Upload a bundle photo if needed."
                                    : "This catalog fabric has no photo yet — please upload a photo for the workshop."}
                                </p>
                              </div>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => void handleFabricImageUpload(e)}
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={uploadingItemId === activeItem.clientId}
                                onClick={() => fileInputRef.current?.click()}
                              >
                                <Upload className="mr-1.5 h-3.5 w-3.5" />
                                {uploadingItemId === activeItem.clientId ? "Processing..." : activeItem.fabricImageUrl ? "Change Bundle Photo" : "Upload Fabric Photo"}
                              </Button>
                            </div>
                            {uploadingItemId === activeItem.clientId ? <Progress value={uploadProgress} /> : null}
                            {activeItem.fabricImageUrl ? (
                              <img
                                src={activeItem.fabricImageUrl}
                                alt="Selected fabric swatch"
                                className="h-28 w-44 rounded-lg border object-cover"
                              />
                            ) : null}
                          </div>
                        )
                      })()}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Cloth Type</label>
                        <div className="flex flex-wrap gap-2">
                          {CLOTH_TYPES.map((ct) => (
                            <button
                              key={ct.value}
                              type="button"
                              onClick={() => updateActiveItem({ clothType: ct.value })}
                              className={cn(
                                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                                activeItem.clothType === ct.value
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {ct.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {activeItem.fabricMode === "WITH_OWN_FABRIC" || activeItem.fabricMode === "WITHOUT_FABRIC" ? (
                        <div className="space-y-2.5 rounded-xl border border-border/80 bg-secondary/25 p-4 text-sm">
                          <p className="font-medium text-foreground">
                            {activeItem.fabricMode === "WITH_OWN_FABRIC" ? (
                              <>
                                Customer Fabric Photo <span className="text-destructive">*</span>
                              </>
                            ) : (
                              "Customer Cloth Photo (Optional)"
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {activeItem.fabricMode === "WITH_OWN_FABRIC"
                              ? "Upload a photo of your cloth so the cutter and tailor confirm the exact fabric."
                              : "Optionally attach a photo of your fabric so the cutter, tailor, and receipt keep the reference."}
                          </p>
                          <div className="space-y-2 pt-1">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleFabricImageUpload(e)}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={uploadingItemId === activeItem.clientId}
                              onClick={() => fileInputRef.current?.click()}
                            >
                              <Upload className="mr-1.5 h-3.5 w-3.5" />
                              {uploadingItemId === activeItem.clientId
                                ? "Processing..."
                                : activeItem.fabricImageUrl
                                  ? "Change Fabric Photo"
                                  : activeItem.fabricMode === "WITH_OWN_FABRIC"
                                    ? "Upload Fabric Photo *"
                                    : "Upload Reference Photo (Optional)"}
                            </Button>
                            {uploadingItemId === activeItem.clientId ? <Progress value={uploadProgress} /> : null}
                            {activeItem.fabricImageUrl ? (
                              <img
                                src={activeItem.fabricImageUrl}
                                alt="Uploaded fabric"
                                className="h-32 w-48 rounded-lg border object-cover"
                              />
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                    <Button type="button" variant="outline" onClick={() => setStep(1)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        if (validateBeforeStep(3)) setStep(3)
                      }}
                    >
                      Continue to Measurements
                      <ChevronRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ) : step === 3 && activeItem ? (
                <Card className="space-y-4 p-5 sm:p-6">
                  {items.length > 1 ? renderItemSelectorStrip() : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Ruler className="h-5 w-5 text-accent" />
                      <div>
                        <h2 className="text-lg font-semibold sm:text-xl">
                          {items.length > 1 ? `Item #${safeIdx + 1}: ` : ""}Add Your Measurements
                        </h2>
                        <p className="text-xs text-muted-foreground sm:text-sm">
                          Enter fit dimensions in inches — saved automatically when you book.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={activeItem.measurementName === "Measure at Pickup / Atelier Visit" ? "default" : "outline"}
                        size="sm"
                        onClick={() =>
                          updateActiveItem({
                            selectedMeasurementId: "",
                            measurementName: "Measure at Pickup / Atelier Visit",
                            notes: activeItem.notes || "Customer requested tailor measurement at pickup/shop.",
                          })
                        }
                      >
                        Measure at Pickup (No Tape Needed)
                      </Button>
                      {items.length > 1 && safeIdx > 0 ? (
                        <Button type="button" variant="outline" size="sm" onClick={copyMeasurementsFromFirst}>
                          <Copy className="mr-1.5 h-3.5 w-3.5" />
                          Copy Fit from Item #1
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {measurements.length > 0 ? (
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Saved Fit Profiles
                      </p>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {measurements.map((m) => {
                          const selected = activeItem.selectedMeasurementId === m.id
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                updateActiveItem({ selectedMeasurementId: selected ? "" : m.id })
                              }
                              className={cn(
                                "flex items-center justify-between rounded-xl border p-3 text-left transition-all",
                                selected
                                  ? "border-accent bg-sidebar-accent/45 ring-1 ring-accent/40"
                                  : "border-border bg-background hover:border-accent/50",
                              )}
                            >
                              <div>
                                <p className="text-sm font-semibold">{m.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {[
                                    m.chest ? `Chest ${m.chest}"` : null,
                                    m.waist ? `Waist ${m.waist}"` : null,
                                    m.isVerified ? "Verified" : "Saved",
                                  ]
                                    .filter(Boolean)
                                    .join(" • ")}
                                </p>
                              </div>
                              {selected ? <CheckCircle2 className="h-4 w-4 text-accent" /> : null}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}

                  {!activeItem.selectedMeasurementId ? (
                    <div className="space-y-4 rounded-xl border border-border/80 bg-secondary/20 p-4">
                      <div className="space-y-1.5">
                        <label htmlFor="m-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Profile Label (Optional)
                        </label>
                        <Input
                          id="m-name"
                          value={activeItem.measurementName}
                          onChange={(e) => updateActiveItem({ measurementName: e.target.value })}
                          placeholder={`${services.find((s) => s.key === activeItem.serviceKey)?.name || "Garment"} Custom Fit`}
                        />
                      </div>

                      {(() => {
                        const activeSvc = services.find((s) => s.key === activeItem.serviceKey)
                        const customFields = activeSvc?.measurementFields || []
                        if (customFields.length > 0) {
                          return (
                            <div className="space-y-3">
                              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                {customFields.map((field) => (
                                  <div key={field.key} className="space-y-1">
                                    <label className="text-xs font-medium">
                                      {field.label}
                                      {field.unit ? ` (${field.unit})` : ""}
                                    </label>
                                    {field.image ? (
                                      <img
                                        src={field.image}
                                        alt={field.label}
                                        className="h-16 w-full rounded border bg-background object-contain"
                                      />
                                    ) : null}
                                    <Input
                                      type="number"
                                      step="0.5"
                                      min="1"
                                      placeholder={`Enter ${field.label}`}
                                      value={activeItem.customValues?.[field.key] ?? ""}
                                      onChange={(e) =>
                                        updateActiveItem({
                                          customValues: {
                                            ...(activeItem.customValues || {}),
                                            [field.key]: e.target.value,
                                          },
                                        })
                                      }
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )
                        }
                        return (
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            <div className="space-y-1">
                              <label htmlFor="m-chest" className="text-xs font-medium">
                                Chest (in) <span className="text-destructive">*</span>
                              </label>
                              <Input
                                id="m-chest"
                                type="number"
                                step="0.5"
                                min="1"
                                value={activeItem.chest}
                                onChange={(e) => updateActiveItem({ chest: e.target.value })}
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="m-waist" className="text-xs font-medium">
                                Waist (in) <span className="text-destructive">*</span>
                              </label>
                              <Input
                                id="m-waist"
                                type="number"
                                step="0.5"
                                min="1"
                                value={activeItem.waist}
                                onChange={(e) => updateActiveItem({ waist: e.target.value })}
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="m-shoulder" className="text-xs font-medium">
                                Shoulder (in) <span className="text-destructive">*</span>
                              </label>
                              <Input
                                id="m-shoulder"
                                type="number"
                                step="0.5"
                                min="1"
                                value={activeItem.shoulder}
                                onChange={(e) => updateActiveItem({ shoulder: e.target.value })}
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="m-length" className="text-xs font-medium">
                                Garment Length (in) <span className="text-destructive">*</span>
                              </label>
                              <Input
                                id="m-length"
                                type="number"
                                step="0.5"
                                min="1"
                                value={activeItem.garmentLength}
                                onChange={(e) => updateActiveItem({ garmentLength: e.target.value })}
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="m-hip" className="text-xs font-medium">
                                Hip (in)
                              </label>
                              <Input
                                id="m-hip"
                                type="number"
                                step="0.5"
                                min="1"
                                value={activeItem.hip}
                                onChange={(e) => updateActiveItem({ hip: e.target.value })}
                                placeholder="Optional"
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="m-sleeve" className="text-xs font-medium">
                                Sleeve (in)
                              </label>
                              <Input
                                id="m-sleeve"
                                type="number"
                                step="0.5"
                                min="1"
                                value={activeItem.sleeveLength}
                                onChange={(e) => updateActiveItem({ sleeveLength: e.target.value })}
                                placeholder="Optional"
                              />
                            </div>
                          </div>
                        )
                      })()}
                    </div>
                  ) : null}

                  {specialRequirements.length > 0 ? (
                    <div className="space-y-2 rounded-xl border border-border/80 bg-secondary/15 p-3.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Special Requirements (Select Multiple • {(activeItem.specialRequirements || []).length} selected)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {specialRequirements.map((sr) => {
                          const selected = (activeItem.specialRequirements || []).some((r) => r.id === sr.id)
                          return (
                            <button
                              key={sr.id}
                              type="button"
                              onClick={() => {
                                const cur = activeItem.specialRequirements || []
                                updateActiveItem({
                                  specialRequirements: selected
                                    ? cur.filter((r) => r.id !== sr.id)
                                    : [...cur, { id: sr.id, name: sr.name, extraPrice: sr.extraPrice || 0 }],
                                })
                              }}
                              className={cn(
                                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background hover:border-accent",
                              )}
                            >
                              {sr.name}
                              {sr.extraPrice > 0 ? ` (+Rs. ${sr.extraPrice})` : ""}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <label htmlFor="m-notes" className="text-sm font-medium">
                      Tailoring Notes (Optional)
                    </label>
                    <Textarea
                      id="m-notes"
                      rows={2}
                      value={activeItem.notes}
                      onChange={(e) => updateActiveItem({ notes: e.target.value })}
                      placeholder="Collar style, cuff fit, pocket preference, lining instructions..."
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                    <Button type="button" variant="outline" onClick={() => setStep(2)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        if (validateBeforeStep(4)) setStep(4)
                      }}
                    >
                      Continue to Delivery &amp; Book
                      <ChevronRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ) : (
                <Card className="space-y-5 p-5 sm:p-6">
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

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold sm:text-xl">Delivery Details &amp; Confirm Booking</h2>
                      <p className="text-xs text-muted-foreground sm:text-sm">
                        {session?.user
                          ? "Verify your pickup & delivery location to place your custom order."
                          : "Enter your pickup & delivery location, then sign in or create an account to confirm."}
                      </p>
                    </div>
                    {!isCustomer || addresses.length === 0 || useNewAddress ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => setMapModalOpen(true)}>
                        <MapPin className="mr-1.5 h-3.5 w-3.5" />
                        Select Real Location
                      </Button>
                    ) : null}
                  </div>

                  {isCustomer && addresses.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Saved Addresses
                        </p>
                        <button
                          type="button"
                          onClick={() => setUseNewAddress((prev) => !prev)}
                          className="text-xs font-semibold text-accent hover:underline"
                        >
                          {useNewAddress ? "Use Saved Address" : "+ Use Different / Map Location"}
                        </button>
                      </div>
                      {!useNewAddress ? (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {addresses.map((addr) => {
                            const active = selectedAddressId === addr.id
                            return (
                              <button
                                key={addr.id}
                                type="button"
                                onClick={() => setSelectedAddressId(addr.id)}
                                className={cn(
                                  "flex items-center justify-between rounded-xl border p-3 text-left transition-all",
                                  active
                                    ? "border-accent bg-sidebar-accent/45 ring-1 ring-accent/40"
                                    : "border-border bg-background hover:border-accent/50",
                                )}
                              >
                                <div className="min-w-0 pr-2">
                                  <p className="truncate text-sm font-semibold">
                                    {addr.label ? `${addr.label} • ` : ""}
                                    {addr.street}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {addr.city}, {addr.state} {addr.postalCode}
                                  </p>
                                </div>
                                {active ? <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" /> : null}
                              </button>
                            )
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {!isCustomer || addresses.length === 0 || useNewAddress ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="c-name" className="text-xs font-medium">
                          Contact Name <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-name"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Your full name"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="c-phone" className="text-xs font-medium">
                          Mobile Number <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-phone"
                          type="tel"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="10-digit mobile number"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label htmlFor="c-street" className="text-xs font-medium">
                          Address Line <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-street"
                          value={addressLine1}
                          onChange={(e) => setAddressLine1(e.target.value)}
                          placeholder="House no, street, area"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="c-city" className="text-xs font-medium">
                          City <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-city"
                          value={addressCity}
                          onChange={(e) => setAddressCity(e.target.value)}
                          placeholder="City"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="c-state" className="text-xs font-medium">
                          State <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-state"
                          value={addressState}
                          onChange={(e) => setAddressState(e.target.value)}
                          placeholder="State"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="c-pin" className="text-xs font-medium">
                          Pincode <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-pin"
                          value={addressPostalCode}
                          onChange={(e) => setAddressPostalCode(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                          placeholder="560001"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="c-country" className="text-xs font-medium">
                          Country <span className="text-destructive">*</span>
                        </label>
                        <Input
                          id="c-country"
                          value={addressCountry}
                          onChange={(e) => setAddressCountry(e.target.value)}
                          placeholder="India"
                        />
                      </div>
                      {addressLatitude !== null && addressLongitude !== null ? (
                        <p className="text-[11px] text-muted-foreground sm:col-span-2">
                          Pinned coordinates attached: {addressLatitude.toFixed(5)}, {addressLongitude.toFixed(5)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border/70 pt-4">
                    <Button type="button" variant="outline" onClick={() => setStep(3)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>

                    {!session?.user ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void handleFinalSubmit("signup")}
                        >
                          Create Account &amp; Book
                        </Button>
                        <Button
                          type="button"
                          onClick={() => void handleFinalSubmit("login")}
                        >
                          Sign In &amp; Confirm Order
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        disabled={submitting || !isCustomer}
                        onClick={() => void handleFinalSubmit("submit")}
                      >
                        {submitting ? (
                          <>
                            <Spinner className="mr-2" />
                            Placing Order...
                          </>
                        ) : (
                          `Place Custom Order (${totalPieces} piece${totalPieces > 1 ? "s" : ""})`
                        )}
                      </Button>
                    )}
                  </div>
                </Card>
              )}
            </div>

            {/* Live Order Summary Sidebar */}
            <Card className="h-fit space-y-4 p-5 lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold">Custom Order Summary</h3>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold">
                  {totalPieces} pc
                </span>
              </div>

              <div className="space-y-3 text-sm">
                {itemBreakdowns.map((b, idx) => (
                  <div
                    key={b.item.clientId}
                    className="space-y-1 rounded-xl border border-border/70 bg-secondary/20 p-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {idx + 1}. {b.svc?.name || "Garment"} × {b.qty}
                      </span>
                      <span className="font-semibold text-accent tabular-nums">
                        Rs. {formatCurrency(b.lineTotal)}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      {b.item.fabricMode === "WITH_SHOP_FABRIC"
                        ? b.fab
                          ? `${b.fab.name} (${b.safeMeters}m/pc)`
                          : "Select atelier fabric"
                        : b.item.fabricMode === "WITH_OWN_FABRIC"
                          ? `Own Cloth (${b.item.clothType})`
                          : `Stitching Only (${b.item.clothType})`}
                    </p>
                    <p className="text-muted-foreground">
                      Fit:{" "}
                      {b.item.selectedMeasurementId
                        ? measurements.find((m) => m.id === b.item.selectedMeasurementId)?.name || "Saved profile"
                        : b.svc?.measurementFields && b.svc.measurementFields.length > 0
                          ? b.item.measurementName || `${b.svc.measurementFields.length} custom inputs`
                          : `${b.item.chest}" C • ${b.item.waist}" W • ${b.item.shoulder}" S`}
                    </p>
                    {b.item.specialRequirements && b.item.specialRequirements.length > 0 ? (
                      <p className="text-[11px] font-medium text-accent">
                        Req: {b.item.specialRequirements.map((r) => r.name).join(", ")}
                      </p>
                    ) : null}
                  </div>
                ))}

                <div className="space-y-1.5 border-t border-border pt-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Stitching Total</span>
                    <span className="tabular-nums">Rs. {formatCurrency(totalStitching)}</span>
                  </div>
                  {totalFabric > 0 ? (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Atelier Fabric Total</span>
                      <span className="tabular-nums">Rs. {formatCurrency(totalFabric)}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between pt-1 text-base font-semibold">
                    <span>Estimated Total</span>
                    <span className="text-accent tabular-nums">Rs. {formatCurrency(estimatedTotal)}</span>
                  </div>
                </div>
              </div>
              {!session?.user ? (
                <p className="rounded-xl bg-secondary/60 p-3 text-xs leading-relaxed text-muted-foreground">
                  Add as many garments, fabrics, and measurements as you need. Sign in happens only at the final step.
                </p>
              ) : null}
            </Card>
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  )
}
