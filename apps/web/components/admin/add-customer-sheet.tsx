"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Copy, MapPin, MessageCircle, Plus, Scissors, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Spinner } from "@/components/ui/spinner"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { pickWhatsAppTargetUrl } from "@/lib/client-whatsapp"
import { isValidImageFile, uploadFile } from "@/lib/file-upload"
import { validateEmail, validateIndianMobile } from "@/lib/validation"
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

type MeasurementField = {
  key: string
  label: string
  unit?: string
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
  measurementGuideImage?: string | null
}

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

type MeasurementDraft = {
  draftId: string
  serviceKey: string
  name: string
  notes: string
  values: Record<string, string>
}

const makeMeasDraft = (): MeasurementDraft => ({
  draftId:
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  serviceKey: "",
  name: "",
  notes: "",
  values: {},
})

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
  draftId:
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `addr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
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

const createInitialForm = () => ({
  name: "",
  email: "",
  phone: "",
  roles: ["CUSTOMER"] as AppRole[],
  dateOfBirth: "",
  addresses: [] as AddressDraft[],
  measurements: [] as MeasurementDraft[],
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
  const [form, setForm] = useState(createInitialForm)
  const [submitted, setSubmitted] = useState(false)
  const [savingAction, setSavingAction] = useState<null | "save" | "book">(null)
  const [formError, setFormError] = useState("")
  const [services, setServices] = useState<StitchingServiceOption[]>([])
  const [fabrics, setFabrics] = useState<Array<{ id: string; name: string; clothType: string; sellRatePerMeter: number; stockMeters: number; image?: string | null }>>([])
  const [craftStaff, setCraftStaff] = useState<Array<{ id: string; name: string; role?: string; roles?: AppRole[]; specializations?: string; isActive?: boolean }>>([])
  const [loadingServices, setLoadingServices] = useState(false)
  const [credentials, setCredentials] = useState<CreatedCredentials | null>(null)
  const [copiedCreds, setCopiedCreds] = useState(false)
  const [mapDraftId, setMapDraftId] = useState<string | null>(null)
  const [sheetStep, setSheetStep] = useState<1 | 2 | 3>(1)
  const [showAdvancedProfile, setShowAdvancedProfile] = useState(false)

  // Step 3 Optional Inline Custom Order Booking
  const [bookInlineOrder, setBookInlineOrder] = useState(false)
  const [inlineServiceKey, setInlineServiceKey] = useState("")
  const [inlineQuantity, setInlineQuantity] = useState(1)
  const [inlineFabricMode, setInlineFabricMode] = useState<"WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC">("WITHOUT_FABRIC")
  const [inlineClothType, setInlineClothType] = useState("COTTON")
  const [inlineFabricId, setInlineFabricId] = useState("")
  const [inlineMeters, setInlineMeters] = useState("2.5")
  const [inlineFabricImage, setInlineFabricImage] = useState("")
  const [inlineCutterId, setInlineCutterId] = useState("")
  const [inlineTailorId, setInlineTailorId] = useState("")
  const [uploadingInlinePhoto, setUploadingInlinePhoto] = useState(false)

  useEffect(() => {
    if (!open || services.length > 0) return
    let active = true
    setLoadingServices(true)
    void (async () => {
      try {
        const [srvRes, fabRes, staffRes] = await Promise.all([
          fetch("/api/stitching-services", { cache: "no-store" }),
          fetch("/api/cloth-options", { cache: "no-store" }),
          fetch("/api/admin/tailors?craftRole=ALL", { cache: "no-store" }),
        ])
        const [data, fabData, staffData] = await Promise.all([
          srvRes.ok ? srvRes.json() : [],
          fabRes.ok ? fabRes.json() : [],
          staffRes.ok ? staffRes.json() : [],
        ])
        if (active && Array.isArray(data)) {
          setServices(data)
          if (data[0]?.key) setInlineServiceKey((prev) => prev || data[0].key)
        }
        if (active && Array.isArray(fabData)) setFabrics(fabData)
        if (active && Array.isArray(staffData)) setCraftStaff(staffData)
      } catch {
        // ignore service load failure
      } finally {
        if (active) setLoadingServices(false)
      }
    })()
    return () => {
      active = false
    }
  }, [open, services.length])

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

  const resetInlineOrder = () => {
    setBookInlineOrder(false)
    setInlineServiceKey(services[0]?.key || "")
    setInlineQuantity(1)
    setInlineFabricMode("WITHOUT_FABRIC")
    setInlineClothType("COTTON")
    setInlineFabricId("")
    setInlineMeters("2.5")
    setInlineFabricImage("")
    setInlineCutterId("")
    setInlineTailorId("")
  }

  const serviceOptions = useMemo(
    () =>
      services.map((service) => ({
        value: service.key,
        label: `${service.name} (${service.category}) - Rs. ${service.customerPrice}`,
        searchText: `${service.name} ${service.category} ${service.key}`,
      })),
    [services],
  )

  const isNameValid = form.name.trim().length >= 2
  const isEmailValid = validateEmail(form.email)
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
  const isMeasurementValid = form.measurements.every(
    (m) => m.name.trim().length > 0 && (!services.length || Boolean(m.serviceKey)),
  )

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

  const addMeasurementDraft = () =>
    setForm((prev) => ({ ...prev, measurements: [...prev.measurements, makeMeasDraft()] }))

  const removeMeasurementDraft = (draftId: string) =>
    setForm((prev) => ({
      ...prev,
      measurements: prev.measurements.filter((m) => m.draftId !== draftId),
    }))

  const updateMeasurementDraft = (draftId: string, patch: Partial<MeasurementDraft>) =>
    setForm((prev) => ({
      ...prev,
      measurements: prev.measurements.map((m) => (m.draftId === draftId ? { ...m, ...patch } : m)),
    }))

  const isFormValid =
    isNameValid &&
    isEmailValid &&
    isPhoneValid &&
    isDobValid &&
    isAddressValid &&
    isMeasurementValid &&
    form.roles.length > 0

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

  const submitCustomer = async (action: "save" | "book") => {
    setSubmitted(true)
    setFormError("")
    if (!isFormValid) {
      const reasons: string[] = []
      if (!isNameValid) reasons.push("Full name (min 2 chars)")
      if (!isEmailValid) reasons.push("Valid email")
      if (!isPhoneValid) reasons.push("Valid 10-digit Indian mobile number")
      if (form.roles.length === 0) reasons.push("At least one role")
      if (!isAddressValid) {
        reasons.push("Complete 6-digit PIN & address details")
      }
      if (!isMeasurementValid) {
        reasons.push("Stitching service & measurement profile name")
      }
      const msg = reasons.length > 0 ? `Please check: ${reasons.join(", ")}.` : "Please correct the highlighted fields."
      setFormError(msg)
      toast.error(msg)
      return
    }

    if (bookInlineOrder) {
      if (!inlineServiceKey) {
        setFormError("Select a stitching service for the optional custom order.")
        return
      }
      if (inlineFabricMode === "WITH_OWN_FABRIC" && !inlineFabricImage) {
        setFormError("Upload customer's cloth photo for Own Fabric custom order.")
        return
      }
      if (inlineFabricMode === "WITH_SHOP_FABRIC") {
        const chosenFab = fabrics.find((f) => f.id === inlineFabricId)
        if (!chosenFab) {
          setFormError("Select an atelier fabric for custom order.")
          return
        }
        if (!chosenFab.image && !inlineFabricImage) {
          setFormError("Upload fabric photo for selected atelier fabric.")
          return
        }
      }
    }

    setSavingAction(action)
    const waWindow =
      action === "save" && !bookInlineOrder && typeof window !== "undefined" ? window.open("about:blank", "_blank") : null

    try {
      const measurementsPayload = form.measurements
        .filter((m) => m.name.trim().length > 0)
        .map((m) => {
          const svc = services.find((s) => s.key === m.serviceKey)
          const measurementData = Object.entries(m.values).reduce<Record<string, number | string | null>>(
            (acc, [key, rawValue]) => {
              if (!rawValue?.trim()) return acc
              const numeric = Number(rawValue)
              acc[key] = Number.isFinite(numeric) ? numeric : rawValue
              return acc
            },
            {},
          )
          return {
            name: m.name.trim(),
            notes: m.notes.trim(),
            serviceKey: m.serviceKey || undefined,
            measurementType: svc?.measurementType || undefined,
            measurementData,
          }
        })

      if (bookInlineOrder && measurementsPayload.length === 0) {
        const ordSvc = services.find((s) => s.key === inlineServiceKey)
        measurementsPayload.push({
          name: `${ordSvc?.name || "Garment"} Standard Fit`,
          notes: "",
          serviceKey: inlineServiceKey,
          measurementType: ordSvc?.measurementType || undefined,
          measurementData: { chest: 40, waist: 33, shoulder: 17.5, garmentLength: 29 },
        })
      }

      const primaryRole: AppRole = form.roles.includes("CUSTOMER") ? "CUSTOMER" : form.roles[0]
      const addressesPayload = form.addresses.map((addr) => ({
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
      const addressPayload = addressesPayload.find((a) => a.isDefault) || addressesPayload[0] || undefined

      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          role: primaryRole,
          roles: form.roles,
          dateOfBirth: form.dateOfBirth || undefined,
          addresses: addressesPayload.length > 0 ? addressesPayload : undefined,
          measurements: measurementsPayload.length > 0 ? measurementsPayload : undefined,
        }),
      })

      const data = (await response.json().catch(() => ({}))) as {
        id?: string
        name?: string
        email?: string
        phone?: string
        role?: AppRole
        roles?: AppRole[]
        createdMeasurementId?: string | null
        createdMeasurementIds?: string[]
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

      if (action === "save") {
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
            createdMeasurementId: data.createdMeasurementId ?? null,
          })
          setCopiedCreds(false)
        }
        toast.success("Customer created — share login credentials on WhatsApp.", {
          duration: 10000,
          action: targetWhatsappUrl
            ? {
                label: "Send on WhatsApp",
                onClick: () => window.open(targetWhatsappUrl, "_blank", "noopener,noreferrer"),
              }
            : undefined,
        })
      } else if (!bookInlineOrder) {
        waWindow?.close()
        if (targetWhatsappUrl && typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(
              "tailorhub:pending_customer_wa",
              JSON.stringify({
                name: data.name || form.name.trim(),
                phone: data.phone || form.phone.trim(),
                whatsappUrl: data.whatsappUrl || "",
                whatsappMobileUrl: data.whatsappMobileUrl || "",
                defaultPassword: data.defaultPassword || "",
              }),
            )
          } catch {
            // ignore storage errors
          }
        }
        toast.success("Customer added! Opening order booking...", {
          duration: 10000,
          action: targetWhatsappUrl
            ? {
                label: "Send Login on WhatsApp",
                onClick: () => window.open(targetWhatsappUrl, "_blank", "noopener,noreferrer"),
              }
            : undefined,
        })
      }

      const createdResult: CreatedCustomerResult = {
        user: {
          id: data.id,
          name: data.name || form.name.trim(),
          email: data.email || form.email.trim(),
          phone: data.phone || form.phone.trim(),
          role: data.role || primaryRole,
          roles: data.roles || form.roles,
        },
        createdMeasurementId: data.createdMeasurementId ?? null,
        createdMeasurementIds: data.createdMeasurementIds ?? (data.createdMeasurementId ? [data.createdMeasurementId] : []),
        whatsappUrl: data.whatsappUrl,
        whatsappMobileUrl: data.whatsappMobileUrl,
        defaultPassword: data.defaultPassword,
        address: addressPayload ?? null,
        addresses: addressesPayload,
        action,
      }

      if (bookInlineOrder && data.createdMeasurementId) {
        const chosenFab = fabrics.find((f) => f.id === inlineFabricId)
        const orderRes = await fetch("/api/admin/custom-orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: data.id,
            cutterId: inlineCutterId || undefined,
            tailorId: inlineTailorId || undefined,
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
            items: [
              {
                serviceKey: inlineServiceKey,
                measurementId: data.createdMeasurementId,
                quantity: Math.max(1, Math.min(50, inlineQuantity || 1)),
                fabricMode: inlineFabricMode,
                clothType: inlineFabricMode === "WITH_SHOP_FABRIC" ? chosenFab?.clothType : inlineClothType,
                fabricOptionId: inlineFabricMode === "WITH_SHOP_FABRIC" ? inlineFabricId : undefined,
                fabricMeters: inlineFabricMode === "WITH_SHOP_FABRIC" ? Number(inlineMeters) || 2.5 : undefined,
                fabricImage:
                  inlineFabricMode === "WITH_OWN_FABRIC"
                    ? inlineFabricImage
                    : inlineFabricMode === "WITH_SHOP_FABRIC"
                      ? inlineFabricImage || chosenFab?.image || null
                      : null,
              },
            ],
          }),
        })
        if (!orderRes.ok) {
          const errOrd = (await orderRes.json().catch(() => ({}))) as { error?: string }
          const errMsg = errOrd.error || "Customer created, but inline custom order failed."
          setFormError(errMsg)
          toast.error(errMsg)
          return
        } else {
          const ordPayload = (await orderRes.json().catch(() => ({}))) as { orders?: Array<{ id: string }> }
          toast.success("Customer created and Custom Order booked!", { duration: 8000 })
          setForm(createInitialForm())
          resetInlineOrder()
          setSubmitted(false)
          setSheetStep(1)
          setShowAdvancedProfile(false)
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
            createdMeasurementId: data.createdMeasurementId ?? null,
            whatsappUrl: data.whatsappUrl,
            whatsappMobileUrl: data.whatsappMobileUrl,
            defaultPassword: data.defaultPassword,
            address: addressPayload ?? null,
            addresses: addressesPayload,
            action: "book",
          })
          if (ordPayload.orders?.[0]?.id) {
            router.push(`/admin/custom-orders/${ordPayload.orders[0].id}`)
          }
          return
        }
      }

      setForm(createInitialForm())
      resetInlineOrder()
      setSubmitted(false)
      setSheetStep(1)
      setShowAdvancedProfile(false)
      onOpenChange(false)
      onCreated?.(createdResult)

      if (action === "book" && navigateOnBook) {
        const params = new URLSearchParams({ customerId: data.id })
        if (data.createdMeasurementId) params.set("measurementId", data.createdMeasurementId)
        router.push(`/admin/custom-orders/create?${params.toString()}`)
      }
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

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          onOpenChange(nextOpen)
          if (!nextOpen) {
            setForm(createInitialForm())
            setSubmitted(false)
            setFormError("")
            setSheetStep(1)
            setShowAdvancedProfile(false)
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-0">
          <SheetHeader className="border-b px-4 py-4">
            <SheetTitle>Add Customer</SheetTitle>
            <SheetDescription>
              Step {sheetStep} of 3 — {sheetStep === 1 ? "Required customer info" : sheetStep === 2 ? "Measurements (optional)" : "Custom order booking (optional)"}
            </SheetDescription>
            <div className="grid grid-cols-3 gap-1.5 pt-2">
              {[
                { id: 1 as const, label: "1. Required Info" },
                { id: 2 as const, label: "2. Fit (Optional)" },
                { id: 3 as const, label: "3. Order (Optional)" },
              ].map((st) => {
                const active = sheetStep === st.id
                const done = sheetStep > st.id
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSheetStep(st.id)}
                    className={`rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : done
                          ? "border-accent/40 bg-accent/15 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {st.label}
                  </button>
                )
              })}
            </div>
          </SheetHeader>

          <div className="grid grid-cols-1 gap-3 px-4 py-4">
            {formError ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </p>
            ) : null}

            {sheetStep === 1 ? (
              <>

            <div className="space-y-1">
              <label htmlFor="quick-add-customer-name" className="text-sm font-medium">
                Full Name <span className="text-destructive">*</span>
              </label>
              <Input
                id="quick-add-customer-name"
                placeholder="Full name"
                aria-invalid={!isNameValid && (Boolean(form.name) || submitted)}
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
              {!isNameValid && (form.name || submitted) ? (
                <p className="text-xs text-destructive">Name is required (min 2 characters)</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="quick-add-customer-email" className="text-sm font-medium">
                  Email <span className="text-destructive">*</span>
                </label>
                <Input
                  id="quick-add-customer-email"
                  type="email"
                  placeholder="customer@example.com"
                  aria-invalid={!isEmailValid && (Boolean(form.email) || submitted)}
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                />
                {!isEmailValid && (form.email || submitted) ? (
                  <p className="text-xs text-destructive">Valid email is required</p>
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
                {!isPhoneValid && (form.phone || submitted) ? (
                  <p className="text-xs text-destructive">Valid 10-digit Indian mobile is required</p>
                ) : null}
              </div>
            </div>

            {(allowRoleSelection || true) ? (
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
            ) : null}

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

            {sheetStep === 2 ? (
            <div className="space-y-3 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Verified Measurements ({form.measurements.length})</p>
                  <p className="text-xs text-muted-foreground">
                    Attach one or multiple verified measurement profiles (e.g. Shirt, Pant, Kurta).
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addMeasurementDraft}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {form.measurements.length === 0 ? "Add Measurement" : "Add Another"}
                </Button>
              </div>

              {form.measurements.map((draft, mIndex) => {
                const draftService = services.find((s) => s.key === draft.serviceKey)
                const draftFields = draftService?.measurementFields || []
                return (
                  <div key={draft.draftId} className="space-y-3 rounded-md border bg-muted/20 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Measurement #{mIndex + 1}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                        onClick={() => removeMeasurementDraft(draft.draftId)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Remove
                      </Button>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium">Stitching Service *</label>
                      <SearchableSelect
                        id={`quick-add-measurement-service-${draft.draftId}`}
                        value={draft.serviceKey}
                        onValueChange={(value) => {
                          const selected = services.find((service) => service.key === value)
                          updateMeasurementDraft(draft.draftId, {
                            serviceKey: value,
                            values: {},
                            name: draft.name || `${selected?.name || "Measurement"} - Verified`,
                          })
                        }}
                        options={serviceOptions}
                        placeholder="Select stitching option"
                        searchPlaceholder="Search services..."
                        emptyLabel="No stitching service found."
                        disabled={loadingServices}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-medium">Measurement Profile Name *</label>
                      <Input
                        placeholder="e.g. Formal Shirt Fit"
                        value={draft.name}
                        onChange={(e) => updateMeasurementDraft(draft.draftId, { name: e.target.value })}
                      />
                    </div>
                    {draftFields.length > 0 ? (
                      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {draftFields.map((field) => (
                            <div key={field.key} className="space-y-1.5">
                              <label className="text-xs font-medium text-muted-foreground">
                                {field.label}
                                {field.unit ? ` (${field.unit})` : ""}
                              </label>
                              <Input
                                type="number"
                                inputMode="decimal"
                                placeholder={`Enter ${field.label}`}
                                value={draft.values[field.key] || ""}
                                onChange={(e) =>
                                  updateMeasurementDraft(draft.draftId, {
                                    values: { ...draft.values, [field.key]: e.target.value },
                                  })
                                }
                              />
                            </div>
                          ))}
                        </div>
                        <MeasurementGuidePanel
                          measurementType={draftService?.measurementType}
                          imageSrc={draftService?.measurementGuideImage}
                          fields={draftFields}
                        />
                      </div>
                    ) : null}
                    <div className="space-y-1">
                      <label className="text-sm font-medium">Measurement Notes</label>
                      <Input
                        placeholder="Fit notes (optional)"
                        value={draft.notes}
                        onChange={(e) => updateMeasurementDraft(draft.draftId, { notes: e.target.value })}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
            ) : null}

            {sheetStep === 3 ? (
              <div className="space-y-4">
                <div className="space-y-2 rounded-md border bg-muted/20 p-3.5 text-sm">
                  <p className="font-semibold text-foreground">Customer Summary</p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
                    <p><span className="text-muted-foreground">Name:</span> <strong>{form.name || "-"}</strong></p>
                    <p><span className="text-muted-foreground">Phone:</span> <strong>{form.phone || "-"}</strong></p>
                    <p><span className="text-muted-foreground">Email:</span> <strong>{form.email || "-"}</strong></p>
                    <p><span className="text-muted-foreground">Addresses / Fits:</span> <strong>{form.addresses.length} / {form.measurements.length}</strong></p>
                  </div>
                </div>

                <div className="space-y-3 rounded-md border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">Book Custom Order Now (Optional)</p>
                      <p className="text-xs text-muted-foreground">
                        Skip to save customer only, or turn on to book a custom order immediately.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={bookInlineOrder ? "default" : "outline"}
                      onClick={() => setBookInlineOrder((p) => !p)}
                    >
                      {bookInlineOrder ? "Included" : "Add Order"}
                    </Button>
                  </div>

                  {bookInlineOrder ? (
                    <div className="space-y-3 border-t pt-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="space-y-1 sm:col-span-2">
                          <label className="text-xs font-medium">Stitching Service *</label>
                          <SearchableSelect
                            value={inlineServiceKey}
                            onValueChange={setInlineServiceKey}
                            options={serviceOptions}
                            placeholder="Select garment service"
                            searchPlaceholder="Search garments..."
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Quantity</label>
                          <Input
                            type="number"
                            min={1}
                            max={50}
                            value={inlineQuantity}
                            onChange={(e) => setInlineQuantity(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: "WITHOUT_FABRIC" as const, label: "Stitching Only" },
                          { id: "WITH_OWN_FABRIC" as const, label: "Own Cloth (Photo Required)" },
                          { id: "WITH_SHOP_FABRIC" as const, label: "Atelier Fabric" },
                        ].map((m) => (
                          <Button
                            key={m.id}
                            type="button"
                            size="sm"
                            variant={inlineFabricMode === m.id ? "default" : "outline"}
                            onClick={() => setInlineFabricMode(m.id)}
                          >
                            {m.label}
                          </Button>
                        ))}
                      </div>

                      {inlineFabricMode === "WITH_SHOP_FABRIC" ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-xs font-medium">Select Atelier Fabric *</label>
                            <SearchableSelect
                              value={inlineFabricId}
                              onValueChange={setInlineFabricId}
                              options={fabrics
                                .filter((f) => f.stockMeters > 0)
                                .map((f) => ({
                                  value: f.id,
                                  label: `${f.name} (${f.clothType}) — Rs. ${f.sellRatePerMeter}/m`,
                                  searchText: `${f.name} ${f.clothType}`,
                                }))}
                              placeholder="Choose fabric swatch"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-medium">Meters</label>
                            <Input value={inlineMeters} onChange={(e) => setInlineMeters(e.target.value)} />
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"].map((ct) => (
                            <Button
                              key={ct}
                              type="button"
                              size="sm"
                              variant={inlineClothType === ct ? "default" : "outline"}
                              onClick={() => setInlineClothType(ct)}
                            >
                              {ct}
                            </Button>
                          ))}
                        </div>
                      )}

                      {inlineFabricMode !== "WITHOUT_FABRIC" ? (
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium">
                            {inlineFabricMode === "WITH_OWN_FABRIC" ? "Own Cloth Photo *" : "Bundle Photo (Optional)"}
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted">
                              <Upload className="h-3.5 w-3.5" />
                              {uploadingInlinePhoto ? "Uploading..." : inlineFabricImage ? "Change Photo" : "Upload Cloth Photo"}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0]
                                  e.target.value = ""
                                  if (!f || !isValidImageFile(f)) return
                                  setUploadingInlinePhoto(true)
                                  try {
                                    const up = await uploadFile(f, "/tailorhub/custom-orders/fabric")
                                    setInlineFabricImage(up.url)
                                  } finally {
                                    setUploadingInlinePhoto(false)
                                  }
                                }}
                              />
                            </label>
                            {inlineFabricImage ? (
                              <img src={inlineFabricImage} alt="Cloth" className="h-12 w-12 rounded border object-cover" />
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Assign Cutter (Optional — Cutters Only)</label>
                          <SearchableSelect
                            value={inlineCutterId}
                            onValueChange={setInlineCutterId}
                            options={cutterSelectOptions}
                            placeholder="Assign later (optional)"
                            searchPlaceholder="Search cutters..."
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Assign Tailor (Optional — Tailors Only)</label>
                          <SearchableSelect
                            value={inlineTailorId}
                            onValueChange={setInlineTailorId}
                            options={tailorSelectOptions}
                            placeholder="Assign later (optional)"
                            searchPlaceholder="Search tailors..."
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}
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
                  onClick={() => (sheetStep > 1 ? setSheetStep((s) => (s - 1) as 1 | 2 | 3) : onOpenChange(false))}
                  disabled={savingAction !== null}
                >
                  {sheetStep > 1 ? "Back" : "Cancel"}
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  {sheetStep < 3 ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void submitCustomer("save")}
                        disabled={savingAction !== null}
                      >
                        {savingAction === "save" ? <><Spinner className="mr-2 h-4 w-4" />Saving...</> : "Quick Save"}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setSheetStep((s) => (s + 1) as 1 | 2 | 3)}
                        disabled={savingAction !== null}
                      >
                        {sheetStep === 1 ? "Next: Measurements" : "Next: Order (Optional)"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        onClick={() => void submitCustomer(bookInlineOrder ? "book" : "save")}
                        disabled={savingAction !== null}
                      >
                        {savingAction !== null ? (
                          <>
                            <Spinner className="mr-2 h-4 w-4" />
                            {bookInlineOrder ? "Saving & Booking..." : "Saving..."}
                          </>
                        ) : bookInlineOrder ? (
                          <>
                            <Scissors className="mr-2 h-4 w-4" />
                            Save Customer &amp; Book Order
                          </>
                        ) : (
                          "Save Customer"
                        )}
                      </Button>
                      {!bookInlineOrder ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => void submitCustomer("book")}
                          disabled={savingAction !== null}
                        >
                          <Scissors className="mr-2 h-4 w-4" />
                          Open Multi-Item Studio
                        </Button>
                      ) : null}
                    </>
                  )}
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
