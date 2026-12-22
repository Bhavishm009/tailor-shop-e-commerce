"use client"

import type React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Minus,
  Plus,
  Ruler,
  Scissors,
  Sparkles,
  Upload,
} from "lucide-react"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Progress } from "@/components/ui/progress"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"
import { useI18n } from "@/components/i18n-provider"
import { isValidImageFile, uploadFile } from "@/lib/file-upload"
import { getDashboardByRole } from "@/lib/role-routes"
import { cn } from "@/lib/utils"

const GUEST_CUSTOM_DRAFT_KEY = "tailorhub_web_guest_custom_draft_v1"

type ServiceOption = {
  id: string
  key: string
  name: string
  category: string
  image?: string | null
  customerPrice: number
}

type FabricOption = {
  id: string
  name: string
  clothType: string
  sellRatePerMeter: number
  stockMeters: number
  image?: string | null
  description?: string | null
}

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
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  isDefault: boolean
}

type FabricMode = "WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC"

type WebCustomOrderDraft = {
  step: 1 | 2 | 3 | 4
  serviceKey: string
  quantity: number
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
  notes: string
  contactName: string
  contactPhone: string
  addressLine1: string
  addressCity: string
  addressState: string
  addressPostalCode: string
  addressCountry: string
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

export default function CustomStitchingPage() {
  const router = useRouter()
  const { data: session, status } = useSession()
  const { dictionary } = useI18n()
  const role = session?.user?.role
  const isCustomer = Boolean(session?.user && role === "CUSTOMER")
  const isStaff = Boolean(session?.user && role && role !== "CUSTOMER")

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [services, setServices] = useState<ServiceOption[]>([])
  const [fabrics, setFabrics] = useState<FabricOption[]>([])
  const [measurements, setMeasurements] = useState<MeasurementOption[]>([])
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [loadingCatalog, setLoadingCatalog] = useState(true)

  const [serviceKey, setServiceKey] = useState("")
  const [quantity, setQuantity] = useState(1)
  const [fabricMode, setFabricMode] = useState<FabricMode>("WITH_SHOP_FABRIC")
  const [clothType, setClothType] = useState("COTTON")
  const [fabricOptionId, setFabricOptionId] = useState("")
  const [fabricMeters, setFabricMeters] = useState("2.5")
  const [fabricImageUrl, setFabricImageUrl] = useState("")
  const [uploadingFabric, setUploadingFabric] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)

  const [selectedMeasurementId, setSelectedMeasurementId] = useState("")
  const [measurementName, setMeasurementName] = useState("")
  const [chest, setChest] = useState("40")
  const [waist, setWaist] = useState("33")
  const [shoulder, setShoulder] = useState("17.5")
  const [garmentLength, setGarmentLength] = useState("29")
  const [hip, setHip] = useState("")
  const [sleeveLength, setSleeveLength] = useState("")
  const [notes, setNotes] = useState("")

  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [useNewAddress, setUseNewAddress] = useState(false)
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [addressLine1, setAddressLine1] = useState("")
  const [addressCity, setAddressCity] = useState("")
  const [addressState, setAddressState] = useState("")
  const [addressPostalCode, setAddressPostalCode] = useState("")
  const [addressCountry, setAddressCountry] = useState("India")
  const [mapModalOpen, setMapModalOpen] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [autoFinalizing, setAutoFinalizing] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const autoSubmitTriggeredRef = useRef(false)

  // Load public catalog (garment services + shop fabrics) immediately with zero login required
  useEffect(() => {
    let mounted = true
    void (async () => {
      try {
        const [servicesRes, fabricsRes] = await Promise.all([
          fetch("/api/stitching-services", { cache: "no-store" }),
          fetch("/api/cloth-options", { cache: "no-store" }),
        ])
        const servicesData = servicesRes.ok ? ((await servicesRes.json()) as ServiceOption[]) : []
        const fabricsData = fabricsRes.ok ? ((await fabricsRes.json()) as FabricOption[]) : []
        if (!mounted) return
        const svcList = Array.isArray(servicesData) ? servicesData : []
        const fabList = Array.isArray(fabricsData) ? fabricsData : []
        setServices(svcList)
        setFabrics(fabList)

        const params = new URLSearchParams(window.location.search)
        const requestedService = params.get("service")?.trim()
        setServiceKey((prev) => {
          if (requestedService && svcList.some((s) => s.key === requestedService)) {
            return requestedService
          }
          if (prev && svcList.some((s) => s.key === prev)) return prev
          return svcList[0]?.key || ""
        })

        const availableFabric = fabList.find((f) => f.stockMeters > 0) || fabList[0]
        if (availableFabric) {
          setFabricOptionId((prev) => prev || availableFabric.id)
        }
      } finally {
        if (mounted) setLoadingCatalog(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  // Restore draft from localStorage on mount
  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const raw = window.localStorage.getItem(GUEST_CUSTOM_DRAFT_KEY)
      if (!raw) return
      const draft = JSON.parse(raw) as Partial<WebCustomOrderDraft>
      if (draft.serviceKey) setServiceKey(draft.serviceKey)
      if (typeof draft.quantity === "number" && draft.quantity > 0) setQuantity(draft.quantity)
      if (draft.fabricMode) setFabricMode(draft.fabricMode)
      if (draft.clothType) setClothType(draft.clothType)
      if (draft.fabricOptionId) setFabricOptionId(draft.fabricOptionId)
      if (draft.fabricMeters) setFabricMeters(draft.fabricMeters)
      if (draft.fabricImageUrl) setFabricImageUrl(draft.fabricImageUrl)
      if (draft.measurementName) setMeasurementName(draft.measurementName)
      if (draft.chest) setChest(draft.chest)
      if (draft.waist) setWaist(draft.waist)
      if (draft.shoulder) setShoulder(draft.shoulder)
      if (draft.garmentLength) setGarmentLength(draft.garmentLength)
      if (draft.hip) setHip(draft.hip)
      if (draft.sleeveLength) setSleeveLength(draft.sleeveLength)
      if (draft.notes) setNotes(draft.notes)
      if (draft.contactName) setContactName(draft.contactName)
      if (draft.contactPhone) setContactPhone(draft.contactPhone)
      if (draft.addressLine1) setAddressLine1(draft.addressLine1)
      if (draft.addressCity) setAddressCity(draft.addressCity)
      if (draft.addressState) setAddressState(draft.addressState)
      if (draft.addressPostalCode) setAddressPostalCode(draft.addressPostalCode)
      if (draft.addressCountry) setAddressCountry(draft.addressCountry)
      if (draft.step && [1, 2, 3, 4].includes(draft.step)) {
        setStep(draft.step)
      }
    } catch {
      // ignore invalid stored draft
    }
  }, [])

  // Load saved customer measurements & addresses only when signed in as customer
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

  const selectedService = useMemo(
    () => services.find((s) => s.key === serviceKey) || null,
    [serviceKey, services],
  )
  const selectedFabric = useMemo(
    () => (fabricMode === "WITH_SHOP_FABRIC" ? fabrics.find((f) => f.id === fabricOptionId) || null : null),
    [fabricMode, fabricOptionId, fabrics],
  )

  const metersNum = Number(fabricMeters)
  const safeMeters = Number.isFinite(metersNum) && metersNum > 0 ? metersNum : 0
  const unitStitchingPrice = selectedService?.customerPrice || 0
  const unitFabricPrice =
    fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? selectedFabric.sellRatePerMeter * safeMeters : 0
  const estimatedTotal = (unitStitchingPrice + unitFabricPrice) * Math.max(1, quantity)

  const buildDraftPayload = useCallback(
    (pendingAutoSubmit: boolean): WebCustomOrderDraft => ({
      step,
      serviceKey,
      quantity,
      fabricMode,
      clothType:
        fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? selectedFabric.clothType : clothType || "COTTON",
      fabricOptionId,
      fabricMeters,
      fabricImageUrl,
      selectedMeasurementId,
      measurementName,
      chest,
      waist,
      shoulder,
      garmentLength,
      hip,
      sleeveLength,
      notes,
      contactName,
      contactPhone,
      addressLine1,
      addressCity,
      addressState,
      addressPostalCode,
      addressCountry,
      pendingAutoSubmit,
      createdAt: Date.now(),
    }),
    [
      addressCity,
      addressCountry,
      addressLine1,
      addressPostalCode,
      addressState,
      chest,
      clothType,
      contactName,
      contactPhone,
      fabricImageUrl,
      fabricMeters,
      fabricMode,
      fabricOptionId,
      garmentLength,
      hip,
      measurementName,
      notes,
      quantity,
      selectedFabric,
      selectedMeasurementId,
      serviceKey,
      shoulder,
      sleeveLength,
      step,
      waist,
    ],
  )

  const submitDraftOrder = useCallback(
    async (draft: WebCustomOrderDraft, chosenSavedAddress?: SavedAddress) => {
      const targetService = services.find((s) => s.key === draft.serviceKey)
      const targetFabric =
        draft.fabricMode === "WITH_SHOP_FABRIC" ? fabrics.find((f) => f.id === draft.fabricOptionId) : null

      const addrPayload = chosenSavedAddress
        ? {
            contactName: draft.contactName.trim() || session?.user?.name || undefined,
            contactPhone: draft.contactPhone.trim() || undefined,
            addressLine1: chosenSavedAddress.street,
            addressCity: chosenSavedAddress.city,
            addressState: chosenSavedAddress.state,
            addressPostalCode: chosenSavedAddress.postalCode,
            addressCountry: chosenSavedAddress.country || "India",
          }
        : {
            contactName: draft.contactName.trim() || session?.user?.name || undefined,
            contactPhone: draft.contactPhone.trim() || undefined,
            addressLine1: draft.addressLine1.trim() || undefined,
            addressCity: draft.addressCity.trim() || undefined,
            addressState: draft.addressState.trim() || undefined,
            addressPostalCode: draft.addressPostalCode.trim() || undefined,
            addressCountry: draft.addressCountry.trim() || "India",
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
            isDefault: true,
          }),
        }).catch(() => undefined)
      }

      const measurementData: Record<string, number> = {
        chest: Number(draft.chest) || 40,
        waist: Number(draft.waist) || 33,
        shoulder: Number(draft.shoulder) || 17.5,
        garmentLength: Number(draft.garmentLength) || 29,
      }
      if (Number(draft.hip) > 0) measurementData.hip = Number(draft.hip)
      if (Number(draft.sleeveLength) > 0) measurementData.sleeveLength = Number(draft.sleeveLength)

      const response = await fetch("/api/stitching-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...addrPayload,
          items: [
            {
              serviceKey: draft.serviceKey,
              quantity: Math.max(1, draft.quantity || 1),
              fabricMode: draft.fabricMode,
              clothType:
                draft.fabricMode === "WITH_SHOP_FABRIC" && targetFabric
                  ? targetFabric.clothType
                  : draft.clothType || "COTTON",
              fabricOptionId: draft.fabricMode === "WITH_SHOP_FABRIC" ? draft.fabricOptionId : undefined,
              fabricMeters: draft.fabricMode === "WITH_SHOP_FABRIC" ? Number(draft.fabricMeters) || 2.5 : undefined,
              fabricImage: draft.fabricMode === "WITH_OWN_FABRIC" ? draft.fabricImageUrl || null : null,
              measurementId: draft.selectedMeasurementId || undefined,
              measurementName: draft.selectedMeasurementId
                ? undefined
                : draft.measurementName.trim() || `${targetService?.name || "Garment"} Custom Fit`,
              measurementData: draft.selectedMeasurementId ? undefined : measurementData,
              notes: draft.notes.trim() || undefined,
            },
          ],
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
      if (!draft.pendingAutoSubmit || !draft.serviceKey) return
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
    if (targetStep >= 2 && !serviceKey) {
      setError("Please select a garment service first.")
      return false
    }
    if (targetStep >= 3) {
      if (fabricMode === "WITH_SHOP_FABRIC") {
        if (!fabricOptionId) {
          setError("Please select an atelier fabric.")
          return false
        }
        if (!Number.isFinite(metersNum) || metersNum <= 0) {
          setError("Enter valid required fabric meters.")
          return false
        }
        if (selectedFabric && metersNum * quantity > selectedFabric.stockMeters) {
          setError(`Only ${selectedFabric.stockMeters.toFixed(2)}m available for ${selectedFabric.name}.`)
          return false
        }
      } else if (!clothType) {
        setError("Please select a cloth type.")
        return false
      }
    }
    if (targetStep >= 4 && !selectedMeasurementId) {
      if (!(Number(chest) > 0) || !(Number(waist) > 0) || !(Number(shoulder) > 0) || !(Number(garmentLength) > 0)) {
        setError("Please enter valid measurements (chest, waist, shoulder, and length).")
        return false
      }
    }
    return true
  }

  const validateBookingInputs = (): boolean => {
    if (!validateBeforeStep(4)) return false
    if (!selectedMeasurementId) {
      if (!(Number(chest) > 0) || !(Number(waist) > 0) || !(Number(shoulder) > 0) || !(Number(garmentLength) > 0)) {
        setError("Please enter valid measurements (chest, waist, shoulder, and length).")
        setStep(3)
        return false
      }
    }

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
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError("")
    if (!isValidImageFile(file)) {
      setError("Fabric image must be JPG, PNG, WebP, or GIF under 10MB.")
      return
    }
    setUploadingFabric(true)
    setUploadProgress(0)
    try {
      const uploaded = await uploadFile(file, "/tailorhub/custom-orders/fabric", setUploadProgress)
      setFabricImageUrl(uploaded.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload fabric image.")
    } finally {
      setUploadingFabric(false)
    }
  }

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
      <GlobalNavbar />
      <section className="mx-auto max-w-6xl space-y-6 px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />

        <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{dictionary.customStitching.badge}</span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              {dictionary.customStitching.title}
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Choose your garment, fabric, and measurements right here — sign in only at the final confirmation step.
            </p>
          </div>
          {isStaff && role ? (
            <Button variant="outline" asChild className="shrink-0">
              <Link href={getDashboardByRole(role)}>{dictionary.customStitching.openDashboard}</Link>
            </Button>
          ) : null}
        </div>

        {/* 4-Step Studio Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {[
            { id: 1 as const, shortLabel: "1. Garment", label: "1. Garment" },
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
              Saving your measurements, address, and submitting your tailoring request.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_330px]">
            <div className="min-w-0 space-y-4">
              {loadingCatalog ? (
                <Card className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
                  <Spinner />
                  <span>Loading tailoring garments and fabrics...</span>
                </Card>
              ) : step === 1 ? (
                <Card className="space-y-5 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold sm:text-xl">Select Garment Service</h2>
                      <p className="text-xs text-muted-foreground sm:text-sm">
                        Pick what you want stitched. You can customize fabric and fit next.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 rounded-full border border-border bg-background px-2.5 py-1">
                      <span className="text-xs font-medium text-muted-foreground">Qty</span>
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="rounded-full p-1 hover:bg-secondary"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-5 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                        className="rounded-full p-1 hover:bg-secondary"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {services.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No active stitching services available right now.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {services.map((svc) => {
                        const selected = serviceKey === svc.key
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => setServiceKey(svc.key)}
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

                  <div className="flex flex-col pt-2 sm:flex-row sm:justify-end">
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
              ) : step === 2 ? (
                <Card className="space-y-5 p-5 sm:p-6">
                  <div>
                    <h2 className="text-lg font-semibold sm:text-xl">Choose Fabric Option</h2>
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
                      const active = fabricMode === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFabricMode(opt.id)
                            if (opt.id === "WITH_SHOP_FABRIC" && !fabricOptionId) {
                              const firstAvailable = fabrics.find((f) => f.stockMeters > 0) || fabrics[0]
                              if (firstAvailable) setFabricOptionId(firstAvailable.id)
                            }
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

                  {fabricMode === "WITH_SHOP_FABRIC" ? (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Required Fabric Meters</label>
                        <div className="flex flex-wrap items-center gap-2">
                          {METER_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setFabricMeters(preset)}
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                                fabricMeters === preset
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
                            value={fabricMeters}
                            onChange={(e) => setFabricMeters(e.target.value)}
                            className="h-8 w-24 text-sm"
                            aria-label="Custom fabric meters"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {fabrics.map((fab) => {
                          const selected = fabricOptionId === fab.id
                          const outOfStock = fab.stockMeters <= 0
                          return (
                            <button
                              key={fab.id}
                              type="button"
                              disabled={outOfStock}
                              onClick={() => setFabricOptionId(fab.id)}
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
                              onClick={() => setClothType(ct.value)}
                              className={cn(
                                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                                clothType === ct.value
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {ct.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {fabricMode === "WITH_OWN_FABRIC" ? (
                        <div className="space-y-2 rounded-xl border border-border/80 bg-secondary/25 p-4 text-sm">
                          <p className="text-muted-foreground">
                            Our pickup partner collects your fabric after booking, or you can drop it at the studio.
                          </p>
                          {isCustomer ? (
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
                                disabled={uploadingFabric}
                                onClick={() => fileInputRef.current?.click()}
                              >
                                <Upload className="mr-1.5 h-3.5 w-3.5" />
                                {uploadingFabric ? "Uploading..." : "Upload Fabric Photo (Optional)"}
                              </Button>
                              {uploadingFabric ? <Progress value={uploadProgress} /> : null}
                              {fabricImageUrl ? (
                                <img
                                  src={fabricImageUrl}
                                  alt="Uploaded fabric"
                                  className="h-28 w-44 rounded-lg border object-cover"
                                />
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                    <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setStep(1)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      className="w-full sm:w-auto"
                      onClick={() => {
                        if (validateBeforeStep(3)) setStep(3)
                      }}
                    >
                      Continue to Measurements
                      <ChevronRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ) : step === 3 ? (
                <Card className="space-y-5 p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <Ruler className="h-5 w-5 text-accent" />
                    <div>
                      <h2 className="text-lg font-semibold sm:text-xl">Add Your Measurements</h2>
                      <p className="text-xs text-muted-foreground sm:text-sm">
                        Enter your fit dimensions in inches — saved automatically when you book.
                      </p>
                    </div>
                  </div>

                  {measurements.length > 0 ? (
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Saved Fit Profiles
                      </p>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {measurements.map((m) => {
                          const selected = selectedMeasurementId === m.id
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setSelectedMeasurementId(selected ? "" : m.id)}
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

                  {!selectedMeasurementId ? (
                    <div className="space-y-4 rounded-xl border border-border/80 bg-secondary/20 p-4">
                      <div className="space-y-1.5">
                        <label htmlFor="m-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Profile Label (Optional)
                        </label>
                        <Input
                          id="m-name"
                          value={measurementName}
                          onChange={(e) => setMeasurementName(e.target.value)}
                          placeholder={`${selectedService?.name || "Garment"} Custom Fit`}
                        />
                      </div>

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
                            value={chest}
                            onChange={(e) => setChest(e.target.value)}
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
                            value={waist}
                            onChange={(e) => setWaist(e.target.value)}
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
                            value={shoulder}
                            onChange={(e) => setShoulder(e.target.value)}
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
                            value={garmentLength}
                            onChange={(e) => setGarmentLength(e.target.value)}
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
                            value={hip}
                            onChange={(e) => setHip(e.target.value)}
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
                            value={sleeveLength}
                            onChange={(e) => setSleeveLength(e.target.value)}
                            placeholder="Optional"
                          />
                        </div>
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
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Collar style, cuff fit, pocket preference, lining instructions..."
                    />
                  </div>

                  <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                    <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setStep(2)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      className="w-full sm:w-auto"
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
                    onSelectAddress={(picked) => {
                      setAddressLine1(picked.street)
                      if (picked.city) setAddressCity(picked.city)
                      if (picked.state) setAddressState(picked.state)
                      if (picked.postalCode) setAddressPostalCode(picked.postalCode)
                      if (picked.country) setAddressCountry(picked.country)
                    }}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold sm:text-xl">Delivery Details &amp; Confirm Booking</h2>
                      <p className="text-xs text-muted-foreground sm:text-sm">
                        {session?.user
                          ? "Verify your pickup & delivery details to place your custom order."
                          : "Enter your delivery details, then sign in or create an account to confirm."}
                      </p>
                    </div>
                    {!isCustomer || addresses.length === 0 || useNewAddress ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => setMapModalOpen(true)}>
                        <MapPin className="mr-1.5 h-3.5 w-3.5" />
                        Select on Map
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
                          {useNewAddress ? "Use Saved Address" : "+ Use Different Address"}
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
                                  <p className="truncate text-sm font-semibold">{addr.street}</p>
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
                        <PhoneInputWithContact
                          id="c-phone"
                          value={contactPhone}
                          onChange={setContactPhone}
                          onContactPicked={(c) => {
                            if (c.name && !contactName) setContactName(c.name)
                          }}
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
                    </div>
                  ) : null}

                  <div className="flex flex-col-reverse gap-2.5 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setStep(3)}>
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Back
                    </Button>

                    {!session?.user ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full sm:w-auto"
                          onClick={() => void handleFinalSubmit("signup")}
                        >
                          Create Account &amp; Book
                        </Button>
                        <Button
                          type="button"
                          className="w-full sm:w-auto"
                          onClick={() => void handleFinalSubmit("login")}
                        >
                          Sign In &amp; Confirm Order
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        className="w-full sm:w-auto"
                        disabled={submitting || !isCustomer}
                        onClick={() => void handleFinalSubmit("submit")}
                      >
                        {submitting ? (
                          <>
                            <Spinner className="mr-2" />
                            Placing Order...
                          </>
                        ) : (
                          "Place Custom Tailoring Order"
                        )}
                      </Button>
                    )}
                  </div>
                </Card>
              )}
            </div>

            {/* Live Order Summary Sidebar */}
            <Card className="h-fit space-y-4 p-5 lg:sticky lg:top-24">
              <h3 className="text-base font-semibold">Custom Order Summary</h3>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-muted-foreground">Garment</span>
                  <span className="text-right font-medium">
                    {selectedService ? `${selectedService.name} × ${quantity}` : "Not selected"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-muted-foreground">Fabric</span>
                  <span className="text-right font-medium">
                    {fabricMode === "WITH_SHOP_FABRIC"
                      ? selectedFabric
                        ? `${selectedFabric.name} (${safeMeters}m)`
                        : "Select fabric"
                      : fabricMode === "WITH_OWN_FABRIC"
                        ? `Own Cloth (${clothType})`
                        : `Stitching Only (${clothType})`}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-muted-foreground">Measurements</span>
                  <span className="text-right font-medium">
                    {selectedMeasurementId
                      ? measurements.find((m) => m.id === selectedMeasurementId)?.name || "Saved profile"
                      : `${chest}" C • ${waist}" W • ${shoulder}" S`}
                  </span>
                </div>
                <div className="border-t border-border pt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Stitching</span>
                    <span className="tabular-nums">Rs. {formatCurrency(unitStitchingPrice * quantity)}</span>
                  </div>
                  {fabricMode === "WITH_SHOP_FABRIC" ? (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Fabric ({safeMeters}m × {quantity})</span>
                      <span className="tabular-nums">Rs. {formatCurrency(unitFabricPrice * quantity)}</span>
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
                  No sign-in needed while choosing garments, fabrics, or measurements. We only ask you to sign in at the final step to confirm your booking.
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
