"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { ChevronLeft, Copy, MapPin, MessageCircle, Minus, Plus, Upload, X, User, Package, UserPlus, Ruler } from "lucide-react"
import { openWhatsAppUrl, type WhatsAppLinkItem } from "@/lib/client-whatsapp"
import type { ClothType } from "@prisma/client"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { uploadFile, isValidImageFile } from "@/lib/file-upload"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { AddCustomerSheet, type CreatedCustomerResult } from "@/components/admin/add-customer-sheet"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { usePermissions } from "@/hooks/use-permissions"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type Customer = {
  id: string
  name: string
  email: string
  phone?: string | null
}

type MeasurementField = { key: string; label: string; unit?: string; image?: string | null }
type MeasurementOption = { id: string; name: string; isVerified?: boolean }
type ServiceOption = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  measurementType?: string
  measurementFields?: MeasurementField[]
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

type OrderItemForm = {
  clientId: string
  serviceKey: string
  measurementId: string
  quantity: number
  quantityText: string
  fabricMode: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
  clothType: string
  fabricOptionId: string
  fabricMeters: string
  fabricImageUrl: string
  notes: string
}

const clothTypes = [
  { value: "COTTON", label: "Cotton" },
  { value: "SILK", label: "Silk" },
  { value: "WOOL", label: "Wool" },
  { value: "LINEN", label: "Linen" },
  { value: "POLYESTER", label: "Polyester" },
  { value: "BLEND", label: "Fabric Blend" },
  { value: "CUSTOM", label: "Custom" },
]

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)

type TailorChoice = {
  id: string
  name: string
  email: string
  role?: string
  roles?: string[]
  specializations?: string
  isActive?: boolean
}

function makeClientId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function createItem(): OrderItemForm {
  return {
    clientId: makeClientId(),
    serviceKey: "",
    measurementId: "",
    quantity: 1,
    quantityText: "1",
    fabricMode: "WITHOUT_FABRIC",
    clothType: "",
    fabricOptionId: "",
    fabricMeters: "1",
    fabricImageUrl: "",
    notes: "",
  }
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

function AdminCreateCustomOrderInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialCustomerId = searchParams?.get("customerId") || ""
  const initialMeasurementId = searchParams?.get("measurementId") || ""
  const { can, loading: permsLoading } = usePermissions()
  const canAdd = can("custom_orders", "add")
  const canAddCustomer = can("users", "add")
  const [submitting, setSubmitting] = useState(false)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [loadingMeasurements, setLoadingMeasurements] = useState(false)
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [addMeasurementOpen, setAddMeasurementOpen] = useState(false)
  const [savingMeasurement, setSavingMeasurement] = useState(false)
  const [pendingCustomerWa, setPendingCustomerWa] = useState<{
    name: string
    phone?: string
    whatsappUrl?: string
    whatsappMobileUrl?: string
    defaultPassword?: string
  } | null>(null)
  const [createdOrderWaPrompt, setCreatedOrderWaPrompt] = useState<{
    count: number
    whatsappLinks: WhatsAppLinkItem[]
  } | null>(null)
  const [newMeasServiceKey, setNewMeasServiceKey] = useState("")
  const [newMeasName, setNewMeasName] = useState("")
  const [newMeasNotes, setNewMeasNotes] = useState("")
  const [newMeasValues, setNewMeasValues] = useState<Record<string, string>>({})
  const [error, setError] = useState("")

  const [customers, setCustomers] = useState<Customer[]>([])
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialCustomerId)
  const [pendingMeasurementId, setPendingMeasurementId] = useState<string>(initialMeasurementId)
  const [measurementOptions, setMeasurementOptions] = useState<MeasurementOption[]>([])
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([])
  const [fabricOptions, setFabricOptions] = useState<FabricOption[]>([])
  const [tailorOptions, setTailorOptions] = useState<TailorChoice[]>([])
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const [addingMeasForItemId, setAddingMeasForItemId] = useState<string | null>(null)

  const [items, setItems] = useState<OrderItemForm[]>([createItem()])
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)

  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [customerAddresses, setCustomerAddresses] = useState<CustomerAddressOption[]>([])
  const [addressLine1, setAddressLine1] = useState("")
  const [addressCity, setAddressCity] = useState("")
  const [addressState, setAddressState] = useState("")
  const [addressPostalCode, setAddressPostalCode] = useState("")
  const [addressCountry, setAddressCountry] = useState("India")
  const [addressLatitude, setAddressLatitude] = useState<number | null>(null)
  const [addressLongitude, setAddressLongitude] = useState<number | null>(null)
  const [mapModalOpen, setMapModalOpen] = useState(false)

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const notifyError = (msg: string) => {
    setError(msg)
    toast.error(msg)
  }

  const customerSelectOptions = useMemo(
    () =>
      customers.map((customer) => ({
        value: customer.id,
        label: `${customer.name} (${customer.email})${customer.phone ? ` - ${customer.phone}` : ""}`,
        searchText: `${customer.name} ${customer.email} ${customer.phone || ""}`,
      })),
    [customers],
  )

  const serviceSelectOptions = useMemo(
    () =>
      serviceOptions.map((service) => ({
        value: service.key,
        label: `${service.name} - Rs. ${formatCurrency(service.customerPrice)}`,
        searchText: `${service.name} ${service.category} ${service.key}`,
      })),
    [serviceOptions],
  )

  const measurementSelectOptions = useMemo(
    () =>
      measurementOptions.map((measurement) => ({
        value: measurement.id,
        label: `${measurement.name} ${measurement.isVerified ? "- Verified" : "- Suggested"}`,
        searchText: `${measurement.name} ${measurement.isVerified ? "verified" : "suggested"}`,
      })),
    [measurementOptions],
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

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [customersResponse, serviceResponse, fabricResponse, tailorsResponse] = await Promise.all([
          fetch("/api/admin/users?role=CUSTOMER", { cache: "no-store" }),
          fetch("/api/stitching-services", { cache: "no-store" }),
          fetch("/api/cloth-options", { cache: "no-store" }),
          fetch("/api/admin/tailors?craftRole=ALL", { cache: "no-store" }),
        ])

        if (customersResponse.ok) {
          const data = (await customersResponse.json()) as Customer[]
          setCustomers(data)
        }
        if (serviceResponse.ok) {
          const data = (await serviceResponse.json()) as ServiceOption[]
          setServiceOptions(data)
        }
        if (fabricResponse.ok) {
          const data = (await fabricResponse.json()) as FabricOption[]
          setFabricOptions(data)
        }
        if (tailorsResponse.ok) {
          const data = (await tailorsResponse.json()) as TailorChoice[]
          setTailorOptions(Array.isArray(data) ? data : [])
        }
      } finally {
        setLoadingMeta(false)
      }
    }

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
  }, [])

  const loadMeasurementsForCustomer = useCallback(async (customerId: string, preferredMeasId?: string) => {
    if (!customerId) {
      setMeasurementOptions([])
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
        setMeasurementOptions(data)
        const targetMeasId = preferredMeasId || data[0]?.id || ""
        if (targetMeasId) {
          setItems((prev) =>
            prev.map((item, idx) => (idx === 0 && !item.measurementId ? { ...item, measurementId: targetMeasId } : item)),
          )
        }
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

  // Load customer's measurements & default contact/address when customer is selected
  useEffect(() => {
    if (!selectedCustomerId) {
      setMeasurementOptions([])
      setCustomerAddresses([])
      return
    }
    void loadMeasurementsForCustomer(selectedCustomerId, pendingMeasurementId || undefined)
    if (pendingMeasurementId) setPendingMeasurementId("")
  }, [loadMeasurementsForCustomer, pendingMeasurementId, selectedCustomerId])

  const updateItem = (clientId: string, next: Partial<OrderItemForm>) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.clientId !== clientId) return item
        const merged = { ...item, ...next }
        if (next.serviceKey && !merged.measurementId && measurementOptions.length > 0) {
          const svc = serviceOptions.find((s) => s.key === next.serviceKey)
          const svcTokens = (svc?.name || next.serviceKey).toLowerCase().split(/[\s/-]+/).filter(Boolean)
          const matchedMeas =
            measurementOptions.find((m) => svcTokens.some((tok) => m.name.toLowerCase().includes(tok))) ||
            measurementOptions.find((m) => m.isVerified !== false) ||
            measurementOptions[0]
          if (matchedMeas) {
            merged.measurementId = matchedMeas.id
          }
        }
        if (next.fabricMode === "WITHOUT_FABRIC") {
          merged.fabricOptionId = ""
          merged.fabricMeters = "1"
          merged.fabricImageUrl = ""
        }
        if (next.fabricMode === "WITH_OWN_FABRIC") {
          merged.fabricOptionId = ""
          merged.fabricMeters = "1"
        }
        if (next.fabricMode === "WITH_SHOP_FABRIC") {
          merged.fabricImageUrl = ""
        }
        if (next.fabricOptionId) {
          const option = fabricOptions.find((fabric) => fabric.id === next.fabricOptionId)
          if (option) merged.clothType = option.clothType
        }
        return merged
      }),
    )
  }

  const addItem = (presetServiceKey?: string) => {
    const base = createItem()
    if (presetServiceKey) {
      base.serviceKey = presetServiceKey
      const svc = serviceOptions.find((s) => s.key === presetServiceKey)
      const svcTokens = (svc?.name || presetServiceKey).toLowerCase().split(/[\s/-]+/).filter(Boolean)
      const matchedMeas =
        measurementOptions.find((m) => svcTokens.some((tok) => m.name.toLowerCase().includes(tok))) ||
        measurementOptions.find((m) => m.isVerified !== false) ||
        measurementOptions[0]
      if (matchedMeas) base.measurementId = matchedMeas.id
    } else if (measurementOptions.length > 0) {
      base.measurementId = measurementOptions.find((m) => m.isVerified !== false)?.id || measurementOptions[0].id
    }
    setItems((prev) => {
      if (presetServiceKey && prev.length === 1 && !prev[0].serviceKey) {
        return [{ ...prev[0], serviceKey: base.serviceKey, measurementId: base.measurementId }]
      }
      return [...prev, base]
    })
  }

  const duplicateItem = (clientId: string) => {
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.clientId === clientId)
      if (idx < 0) return prev
      const copy: OrderItemForm = { ...prev[idx], clientId: makeClientId() }
      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]
    })
  }

  const removeItem = (clientId: string) => setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.clientId !== clientId) : prev))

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

  const selectedNewMeasService = serviceOptions.find((s) => s.key === newMeasServiceKey)
  const selectedNewMeasFields = selectedNewMeasService?.measurementFields || []

  const handleSaveInlineMeasurement = async () => {
    if (!selectedCustomerId || !newMeasName.trim()) {
      toast.error("Measurement profile name is required.")
      return
    }
    setSavingMeasurement(true)
    try {
      const measurementData = Object.entries(newMeasValues).reduce<Record<string, number | string | null>>(
        (acc, [key, rawValue]) => {
          if (!rawValue?.trim()) return acc
          const numeric = Number(rawValue)
          acc[key] = Number.isFinite(numeric) ? numeric : rawValue
          return acc
        },
        {},
      )
      const res = await fetch(`/api/admin/users/${selectedCustomerId}/measurements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceKey: newMeasServiceKey || undefined,
          name: newMeasName.trim(),
          notes: newMeasNotes.trim() || undefined,
          measurementType: selectedNewMeasService?.measurementType || undefined,
          measurementData,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!res.ok || !data.id) {
        toast.error(data.error || "Failed to add measurement.")
        return
      }
      toast.success("Verified measurement added.")
      const targetItemId = addingMeasForItemId
      setAddMeasurementOpen(false)
      setAddingMeasForItemId(null)
      setNewMeasServiceKey("")
      setNewMeasName("")
      setNewMeasNotes("")
      setNewMeasValues({})
      await loadMeasurementsForCustomer(selectedCustomerId, data.id)
      setItems((prev) =>
        prev.map((it) => {
          if (targetItemId && it.clientId === targetItemId) {
            return { ...it, measurementId: data.id! }
          }
          if (!targetItemId && !it.measurementId) {
            return { ...it, measurementId: data.id! }
          }
          return it
        }),
      )
    } finally {
      setSavingMeasurement(false)
    }
  }

  const handleFileChange = async (clientId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    setError("")
    if (!isValidImageFile(file)) {
      notifyError("Fabric image must be JPG/PNG/WebP/GIF and less than 10MB.")
      return
    }

    setUploadingItemId(clientId)
    setUploadProgress(0)
    try {
      const uploaded = await uploadFile(file, "/tailorhub/custom-orders/fabric", setUploadProgress)
      updateItem(clientId, { fabricImageUrl: uploaded.url })
      toast.success("Fabric image uploaded.")
    } catch (uploadError) {
      notifyError(uploadError instanceof Error ? uploadError.message : "Failed to upload fabric image.")
    } finally {
      setUploadingItemId(null)
    }
  }

  const lines = useMemo(() => {
    return items.map((item) => {
      const service = serviceOptions.find((serviceItem) => serviceItem.key === item.serviceKey)
      const qty = Math.max(1, item.quantity || 1)
      const stitchingUnit = service?.customerPrice || 0

      const selectedFabric = item.fabricMode === "WITH_SHOP_FABRIC" ? fabricOptions.find((fabric) => fabric.id === item.fabricOptionId) : null
      const meters = Number(item.fabricMeters)
      const safeMeters = Number.isFinite(meters) && meters > 0 ? meters : 0
      const fabricUnit = selectedFabric ? selectedFabric.sellRatePerMeter * safeMeters : 0

      return {
        clientId: item.clientId,
        serviceName: service?.name || "-",
        quantity: qty,
        stitchingUnit,
        fabricUnit,
        lineTotal: (stitchingUnit + fabricUnit) * qty,
        selectedFabric,
      }
    })
  }, [items, serviceOptions, fabricOptions])

  const estimatedTotal = lines.reduce((sum, line) => sum + line.lineTotal, 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!selectedCustomerId) {
      notifyError("Please select a customer.")
      return
    }

    if (items.length === 0) {
      notifyError("Add at least one stitching item.")
      return
    }

    for (const item of items) {
      if (!item.serviceKey || !item.measurementId) {
        notifyError("Select stitching service and measurement for every item.")
        return
      }
      if (item.fabricMode !== "WITH_SHOP_FABRIC" && !item.clothType) {
        notifyError("Select cloth type for each item when fabric is not selected from us.")
        return
      }
      if (item.fabricMode === "WITH_SHOP_FABRIC") {
        if (!item.fabricOptionId) {
          notifyError("Select fabric for each item marked as with fabric.")
          return
        }
        const meters = Number(item.fabricMeters)
        if (!Number.isFinite(meters) || meters <= 0) {
          notifyError("Enter valid required meters for all selected fabrics.")
          return
        }
        const selectedFabric = fabricOptions.find((fabric) => fabric.id === item.fabricOptionId)
        if (!selectedFabric) {
          notifyError("Selected fabric is invalid.")
          return
        }
        const required = meters * Math.max(1, item.quantity || 1)
        if (required > selectedFabric.stockMeters) {
          notifyError(`Not enough stock for ${selectedFabric.name}. Required ${required.toFixed(2)}m.`)
          return
        }
        if (!selectedFabric.image && !item.fabricImageUrl) {
          notifyError(`Upload a fabric photo for ${selectedFabric.name}.`)
          return
        }
      } else if (item.fabricMode === "WITH_OWN_FABRIC" && !item.fabricImageUrl) {
        notifyError("Upload customer's own fabric photo before creating the order.")
        return
      }
    }

    const hasAnyAddressInput = [addressLine1, addressCity, addressState, addressPostalCode]
      .some((value) => value.trim().length > 0)
    if (hasAnyAddressInput) {
      if (!addressLine1.trim() || !addressCity.trim() || !addressState.trim() || !addressPostalCode.trim() || !addressCountry.trim()) {
        notifyError("Complete all address fields or leave all blank.")
        return
      }
    }

    setSubmitting(true)
    try {
      const response = await fetch("/api/admin/custom-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomerId,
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
          items: items.map((item) => ({
            serviceKey: item.serviceKey,
            measurementId: item.measurementId,
            quantity: Math.max(1, item.quantity || 1),
            fabricMode: item.fabricMode,
            clothType: item.clothType || undefined,
            fabricOptionId: item.fabricOptionId || undefined,
            fabricMeters: item.fabricMode === "WITH_SHOP_FABRIC" ? Number(item.fabricMeters) : undefined,
            fabricImage:
              item.fabricMode === "WITH_OWN_FABRIC"
                ? item.fabricImageUrl || null
                : item.fabricMode === "WITH_SHOP_FABRIC"
                  ? item.fabricImageUrl || null
                  : null,
            notes: item.notes || undefined,
          })),
        }),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => ({ error: "Failed to create custom order." }))) as { error?: string }
        notifyError(data.error || "Failed to create custom order.")
        return
      }

      const data = (await response.json().catch(() => ({}))) as {
        count?: number
        whatsappLinks?: WhatsAppLinkItem[]
      }
      const links = Array.isArray(data.whatsappLinks) ? data.whatsappLinks : []
      toast.success("Custom order created successfully.")
      if (links.length > 0) {
        setCreatedOrderWaPrompt({ count: data.count || 1, whatsappLinks: links })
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
      <div className="p-4 md:p-8">
        <Card className="p-6 text-muted-foreground">Loading order form...</Card>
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

  return (
    <div className="p-4 md:p-8">
      <div className="max-w-5xl space-y-6">
        <Button variant="ghost" asChild>
          <Link href="/admin/custom-orders">
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Custom Orders
          </Link>
        </Button>

        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Create Custom Order for Customer</h1>
          <p className="text-muted-foreground">Create stitching orders on behalf of your customers with flexible fabric options.</p>
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : null}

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

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Selection */}
          <Card className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg md:text-xl font-semibold flex items-center gap-2">
                <User className="h-5 w-5" />
                Customer Details
              </h2>
              {canAddCustomer ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setAddCustomerOpen(true)}>
                  <UserPlus className="mr-1.5 h-4 w-4" />
                  New Customer
                </Button>
              ) : null}
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-medium">Select Customer *</label>
              <SearchableSelect
                id="admin-custom-order-customer"
                value={selectedCustomerId}
                onValueChange={setSelectedCustomerId}
                options={customerSelectOptions}
                placeholder="Choose a customer"
                searchPlaceholder="Search customers..."
                emptyLabel="No customer found."
              />
            </div>

            {selectedCustomerId && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground p-3 bg-muted/20 rounded-md">
                <span>
                  Selected customer: <strong className="text-foreground">{customers.find(c => c.id === selectedCustomerId)?.name}</strong>
                  {loadingMeasurements ? " (loading measurements...)" : ` (${measurementOptions.length} measurement profile(s))`}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAddingMeasForItemId(null)
                    setAddMeasurementOpen(true)
                  }}
                >
                  <Ruler className="mr-1.5 h-3.5 w-3.5" />
                  Add Verified Measurement
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 border-t pt-3 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium">Assign Cutter (Optional)</label>
                  {selectedCutterId ? (
                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelectedCutterId("")}>
                      Assign Later
                    </Button>
                  ) : null}
                </div>
                <SearchableSelect
                  id="admin-custom-order-cutter"
                  value={selectedCutterId}
                  onValueChange={setSelectedCutterId}
                  options={cutterSelectOptions}
                  placeholder="Assign later (optional) — or choose cutter"
                  searchPlaceholder="Search active cutters..."
                  emptyLabel="No cutter found."
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium">Assign Tailor (Optional)</label>
                  {selectedTailorId ? (
                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSelectedTailorId("")}>
                      Assign Later
                    </Button>
                  ) : null}
                </div>
                <SearchableSelect
                  id="admin-custom-order-tailor"
                  value={selectedTailorId}
                  onValueChange={setSelectedTailorId}
                  options={tailorSelectOptions}
                  placeholder="Assign later (optional) — or choose tailor"
                  searchPlaceholder="Search active tailors..."
                  emptyLabel="No tailor found."
                />
              </div>
            </div>
          </Card>

          {/* Order Items */}
          <Card className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg md:text-xl font-semibold flex items-center gap-2">
                  <Package className="h-5 w-5" />
                  Stitching Items
                </h2>
                <p className="text-xs text-muted-foreground">
                  {items.length} garment line(s) • {items.reduce((sum, it) => sum + Math.max(1, it.quantity || 1), 0)} total piece(s)
                </p>
              </div>
              <Button type="button" variant="outline" onClick={() => addItem()}>
                <Plus className="mr-2 h-4 w-4" />
                Add Item
              </Button>
            </div>

            {serviceOptions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground mr-1">Quick Add:</span>
                {serviceOptions.slice(0, 6).map((svc) => (
                  <Button
                    key={svc.key}
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => addItem(svc.key)}
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    {svc.name}
                  </Button>
                ))}
              </div>
            ) : null}

            <div className="space-y-4">
              {items.map((item, index) => {
                const selectedService = serviceOptions.find((service) => service.key === item.serviceKey)
                const filteredFabricOptions = fabricOptions.filter(
                  (fabric) => fabric.stockMeters > 0 && (!item.clothType || fabric.clothType === item.clothType),
                )
                const selectedFabric = fabricOptions.find((fabric) => fabric.id === item.fabricOptionId)
                const lineSummary = lines[index]

                return (
                  <div key={item.clientId} className="rounded-md border p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">Item #{index + 1}</span>
                        {lineSummary && lineSummary.serviceName !== "-" ? (
                          <span className="text-sm font-medium text-foreground">
                            {lineSummary.serviceName} × {lineSummary.quantity} = Rs. {formatCurrency(lineSummary.lineTotal)}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2.5 text-xs"
                          onClick={() => duplicateItem(item.clientId)}
                          title="Duplicate item"
                        >
                          <Copy className="mr-1 h-3.5 w-3.5" />
                          Duplicate
                        </Button>
                        <Button type="button" variant="ghost" size="icon" disabled={items.length <= 1} onClick={() => removeItem(item.clientId)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Stitching Service *</label>
                        <SearchableSelect
                          id={`admin-custom-order-service-${item.clientId}`}
                          value={item.serviceKey}
                          onValueChange={(value) => updateItem(item.clientId, { serviceKey: value })}
                          options={serviceSelectOptions}
                          placeholder="Select service"
                          searchPlaceholder="Search services..."
                          emptyLabel="No service found."
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-sm font-medium">Measurement Profile *</label>
                          {selectedCustomerId ? (
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="h-auto p-0 text-xs"
                              onClick={() => {
                                setAddingMeasForItemId(item.clientId)
                                if (item.serviceKey) {
                                  const svc = serviceOptions.find((s) => s.key === item.serviceKey)
                                  setNewMeasServiceKey(item.serviceKey)
                                  if (!newMeasName.trim()) setNewMeasName(`${svc?.name || "Custom"} - Verified`)
                                }
                                setAddMeasurementOpen(true)
                              }}
                            >
                              + Add New
                            </Button>
                          ) : null}
                        </div>
                        <SearchableSelect
                          id={`admin-custom-order-measurement-${item.clientId}`}
                          value={item.measurementId}
                          onValueChange={(value) => updateItem(item.clientId, { measurementId: value })}
                          options={measurementSelectOptions}
                          placeholder={selectedCustomerId ? "Select saved measurement" : "Select customer first"}
                          searchPlaceholder="Search measurements..."
                          emptyLabel="No measurement found."
                          disabled={!selectedCustomerId}
                        />
                      </div>

                      <div className="space-y-2">
                        <label htmlFor={`qty-${item.clientId}`} className="text-sm font-medium">Quantity *</label>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 shrink-0"
                            onClick={() => {
                              const nextQty = Math.max(1, (item.quantity || 1) - 1)
                              updateItem(item.clientId, { quantity: nextQty, quantityText: String(nextQty) })
                            }}
                            disabled={(item.quantity || 1) <= 1}
                          >
                            <Minus className="h-4 w-4" />
                          </Button>
                          <Input
                            id={`qty-${item.clientId}`}
                            type="text"
                            inputMode="numeric"
                            className="text-center"
                            value={item.quantityText}
                            onChange={(e) => {
                              const digitsOnly = e.target.value.replace(/\D/g, "")
                              const parsed = digitsOnly ? Number.parseInt(digitsOnly, 10) : 1
                              updateItem(item.clientId, {
                                quantityText: digitsOnly,
                                quantity: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
                              })
                            }}
                            onBlur={() => {
                              const parsed = item.quantityText ? Number.parseInt(item.quantityText, 10) : 1
                              const normalized = Number.isFinite(parsed) && parsed > 0 ? parsed : 1
                              updateItem(item.clientId, {
                                quantity: normalized,
                                quantityText: String(normalized),
                              })
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10 shrink-0"
                            onClick={() => {
                              const nextQty = (item.quantity || 1) + 1
                              updateItem(item.clientId, { quantity: nextQty, quantityText: String(nextQty) })
                            }}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium">Fabric Option *</label>
                        <Select value={item.fabricMode} onValueChange={(value) => updateItem(item.clientId, { fabricMode: value as OrderItemForm["fabricMode"] })}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select fabric mode" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="WITHOUT_FABRIC">Stitching Only (No Fabric)</SelectItem>
                            <SelectItem value="WITH_OWN_FABRIC">With Customer's Own Fabric</SelectItem>
                            <SelectItem value="WITH_SHOP_FABRIC">With Fabric from Shop</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-medium">
                          {item.fabricMode === "WITH_SHOP_FABRIC" ? "Filter by Cloth Type (Optional)" : "Cloth Type"}
                        </label>
                        {item.fabricMode === "WITH_SHOP_FABRIC" && item.clothType ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-xs"
                            onClick={() => updateItem(item.clientId, { clothType: "", fabricOptionId: "" })}
                          >
                            Show All Cloths
                          </Button>
                        ) : null}
                      </div>
                      <Select
                        value={item.clothType}
                        onValueChange={(value) => updateItem(item.clientId, { clothType: value, fabricOptionId: "" })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={item.fabricMode === "WITH_SHOP_FABRIC" ? "All cloth types (optional filter)" : "Select cloth type"} />
                        </SelectTrigger>
                        <SelectContent>
                          {clothTypes.map((clothType) => (
                            <SelectItem key={clothType.value} value={clothType.value}>
                              {clothType.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {item.fabricMode === "WITH_SHOP_FABRIC" ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <label className="text-sm font-medium">Select Fabric *</label>
                          <SearchableSelect
                            id={`admin-custom-order-fabric-${item.clientId}`}
                            value={item.fabricOptionId}
                            onValueChange={(value) => updateItem(item.clientId, { fabricOptionId: value })}
                            options={filteredFabricOptions.map((fabric) => ({
                              value: fabric.id,
                              label: `${fabric.name} (${fabric.clothType}) - Rs. ${formatCurrency(fabric.sellRatePerMeter)}/meter - Stock ${fabric.stockMeters.toFixed(2)}m`,
                              searchText: `${fabric.name} ${fabric.clothType}`,
                            }))}
                            placeholder="Select fabric"
                            searchPlaceholder="Search fabrics..."
                            emptyLabel="No fabric found."
                          />
                          {selectedFabric?.description ? (
                            <p className="text-xs text-muted-foreground">{selectedFabric.description}</p>
                          ) : null}
                          {selectedFabric ? (
                            <p className="text-xs text-muted-foreground">
                              Available stock: {selectedFabric.stockMeters.toFixed(2)}m
                            </p>
                          ) : null}
                        </div>
                        <div className="space-y-2">
                          <label htmlFor={`meters-${item.clientId}`} className="text-sm font-medium">Required Meters</label>
                          <Input
                            id={`meters-${item.clientId}`}
                            type="number"
                            min={0.1}
                            step={0.1}
                            value={item.fabricMeters}
                            onChange={(e) => updateItem(item.clientId, { fabricMeters: e.target.value })}
                          />
                        </div>
                        {(item.fabricImageUrl || selectedFabric?.image) ? (
                          <div className="md:col-span-2 space-y-2">
                            <p className="text-sm font-medium">Selected Fabric Preview</p>
                            <img src={item.fabricImageUrl || selectedFabric?.image || ""} alt={selectedFabric?.name || "Fabric"} className="h-36 w-full rounded-md border object-cover" />
                          </div>
                        ) : null}
                        <div className="md:col-span-2 space-y-2">
                          <input
                            ref={(node) => {
                              fileInputRefs.current[item.clientId] = node
                            }}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleFileChange(item.clientId, e)}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => fileInputRefs.current[item.clientId]?.click()}
                            disabled={uploadingItemId === item.clientId}
                          >
                            {uploadingItemId === item.clientId ? (
                              <>
                                <Spinner className="mr-2" />Uploading...
                              </>
                            ) : (
                              <>
                                <Upload className="mr-2 h-4 w-4" />
                                {selectedFabric?.image ? "Upload Bundle Swatch Photo (Optional)" : "Upload Fabric Photo *"}
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {item.fabricMode === "WITH_OWN_FABRIC" ? (
                      <div className="space-y-2 rounded-md border p-3">
                        <label className="text-sm font-medium">
                          Upload Customer&apos;s Fabric Image <span className="text-destructive">*</span>
                        </label>
                        <input
                          ref={(node) => {
                            fileInputRefs.current[item.clientId] = node
                          }}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleFileChange(item.clientId, e)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => fileInputRefs.current[item.clientId]?.click()}
                          disabled={uploadingItemId === item.clientId}
                        >
                          {uploadingItemId === item.clientId ? (
                            <>
                              <Spinner className="mr-2" />Uploading...
                            </>
                          ) : (
                            <>
                              <Upload className="mr-2 h-4 w-4" />Upload Fabric Image
                            </>
                          )}
                        </Button>
                        {uploadingItemId === item.clientId ? (
                          <div className="space-y-1">
                            <p className="text-xs text-muted-foreground">Uploading: {uploadProgress}%</p>
                            <Progress value={uploadProgress} />
                          </div>
                        ) : null}
                        {item.fabricImageUrl ? (
                          <img src={item.fabricImageUrl} alt="Uploaded fabric" className="h-32 w-full rounded border object-cover" />
                        ) : null}
                      </div>
                    ) : null}

                    <div className="space-y-2">
                      <label htmlFor={`notes-${item.clientId}`} className="text-sm font-medium">Item Notes</label>
                      <Textarea
                        id={`notes-${item.clientId}`}
                        value={item.notes}
                        onChange={(e) => updateItem(item.clientId, { notes: e.target.value })}
                        placeholder="Any special instructions for this item"
                        rows={2}
                      />
                    </div>

                    {selectedService ? (
                      <p className="text-xs text-muted-foreground">Base stitching: Rs. {formatCurrency(selectedService.customerPrice)} per piece</p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </Card>

          {/* Contact and Delivery Address */}
          <Card className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg md:text-xl font-semibold">Contact and Delivery Address</h2>
              <Button type="button" variant="outline" size="sm" onClick={() => setMapModalOpen(true)}>
                <MapPin className="mr-1.5 h-3.5 w-3.5" />
                Pick Real Location on Map
              </Button>
            </div>

            {customerAddresses.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Customer Saved Addresses ({customerAddresses.length}) — tap to fill:
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {customerAddresses.map((addr) => {
                    const active =
                      addressLine1.trim() === addr.street && addressPostalCode.trim() === addr.postalCode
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
                        className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                          active
                            ? "border-accent bg-accent/10 font-medium"
                            : "border-border hover:border-accent/50"
                        }`}
                      >
                        <p className="font-semibold text-foreground">
                          {addr.label || "Saved Address"}{addr.isDefault ? " (Default)" : ""}
                        </p>
                        <p className="line-clamp-2 text-muted-foreground">
                          {addr.street}, {addr.city}, {addr.state} - {addr.postalCode}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label htmlFor="contact-name" className="text-sm font-medium">Contact Name</label>
                <Input id="contact-name" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Receiver full name" />
              </div>
              <div className="space-y-2">
                <label htmlFor="contact-phone" className="text-sm font-medium">Phone Number</label>
                <PhoneInputWithContact id="contact-phone" value={contactPhone} onChange={setContactPhone} placeholder="10-digit mobile number" />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label htmlFor="address-line1" className="text-sm font-medium">Address Line</label>
                <Input id="address-line1" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="House no, street, area" />
              </div>
              <div className="space-y-2">
                <label htmlFor="address-city" className="text-sm font-medium">City</label>
                <Input id="address-city" value={addressCity} onChange={(e) => setAddressCity(e.target.value)} placeholder="City" />
              </div>
              <div className="space-y-2">
                <label htmlFor="address-state" className="text-sm font-medium">State</label>
                <Input id="address-state" value={addressState} onChange={(e) => setAddressState(e.target.value)} placeholder="State" />
              </div>
              <div className="space-y-2">
                <label htmlFor="address-postal" className="text-sm font-medium">Pincode</label>
                <Input id="address-postal" value={addressPostalCode} onChange={(e) => setAddressPostalCode(e.target.value.replace(/\D+/g, "").slice(0, 6))} placeholder="Pincode" />
              </div>
              <div className="space-y-2">
                <label htmlFor="address-country" className="text-sm font-medium">Country</label>
                <Input id="address-country" value={addressCountry} onChange={(e) => setAddressCountry(e.target.value)} placeholder="Country" />
              </div>
            </div>
            {addressLatitude !== null && addressLongitude !== null ? (
              <p className="text-xs text-muted-foreground">
                GPS pin attached: {addressLatitude.toFixed(5)}, {addressLongitude.toFixed(5)}
              </p>
            ) : null}
          </Card>

          {/* Bill Summary */}
          <Card className="p-5 md:p-6 space-y-4">
            <h2 className="text-lg md:text-xl font-semibold">Bill Summary</h2>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Stitching</th>
                    <th className="px-3 py-2 text-right">Fabric</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, idx) => (
                    <tr key={line.clientId} className="border-t">
                      <td className="px-3 py-2">{idx + 1}. {line.serviceName}</td>
                      <td className="px-3 py-2 text-right">Rs. {formatCurrency(line.stitchingUnit)}</td>
                      <td className="px-3 py-2 text-right">Rs. {formatCurrency(line.fabricUnit)}</td>
                      <td className="px-3 py-2 text-right">{line.quantity}</td>
                      <td className="px-3 py-2 text-right">Rs. {formatCurrency(line.lineTotal)}</td>
                    </tr>
                  ))}
                  <tr className="border-t bg-muted/20">
                    <td className="px-3 py-2 font-semibold" colSpan={4}>Estimated Total</td>
                    <td className="px-3 py-2 text-right font-semibold">Rs. {formatCurrency(estimatedTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <div className="flex justify-end">
              <Button type="submit" size="lg" className="min-w-44" disabled={submitting || !selectedCustomerId}>
                {submitting ? (
                  <>
                    <Spinner className="mr-2" />Creating...
                  </>
                ) : (
                  "Create Order"
                )}
              </Button>
            </div>
          </Card>
        </form>
      </div>

      <AddCustomerSheet
        open={addCustomerOpen}
        onOpenChange={setAddCustomerOpen}
        navigateOnBook={false}
        onCreated={handleCustomerCreated}
      />

      <Dialog open={addMeasurementOpen} onOpenChange={setAddMeasurementOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Verified Measurement</DialogTitle>
            <DialogDescription>
              Create a verified measurement profile for {customers.find((c) => c.id === selectedCustomerId)?.name || "customer"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Stitching Service</label>
              <SearchableSelect
                id="inline-new-meas-service"
                value={newMeasServiceKey}
                onValueChange={(value) => {
                  const svc = serviceOptions.find((s) => s.key === value)
                  setNewMeasServiceKey(value)
                  setNewMeasValues({})
                  if (!newMeasName.trim()) setNewMeasName(`${svc?.name || "Custom"} - Verified`)
                }}
                options={serviceSelectOptions}
                placeholder="Select service (optional)"
                searchPlaceholder="Search services..."
                emptyLabel="No service found."
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Measurement Profile Name *</label>
              <Input
                placeholder="e.g. Formal Shirt Fit"
                value={newMeasName}
                onChange={(e) => setNewMeasName(e.target.value)}
              />
            </div>
            {selectedNewMeasFields.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedNewMeasFields.map((field) => (
                    <div key={field.key} className="space-y-1">
                      <label className="text-xs font-medium text-muted-foreground">
                        {field.label}{field.unit ? ` (${field.unit})` : ""}
                      </label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder={field.label}
                        value={newMeasValues[field.key] || ""}
                        onChange={(e) => setNewMeasValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
                <MeasurementGuidePanel
                  measurementType={selectedNewMeasService?.measurementType}
                  imageSrc={selectedNewMeasService?.measurementGuideImage}
                  fields={selectedNewMeasFields}
                />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Notes</label>
              <Input
                placeholder="Optional tailoring fit notes"
                value={newMeasNotes}
                onChange={(e) => setNewMeasNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddMeasurementOpen(false)} disabled={savingMeasurement}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSaveInlineMeasurement()} disabled={savingMeasurement || !newMeasName.trim()}>
              {savingMeasurement ? <><Spinner className="mr-2" />Saving...</> : "Save Measurement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(createdOrderWaPrompt)}
        onOpenChange={(open) => {
          if (!open) {
            setCreatedOrderWaPrompt(null)
            router.push("/admin/custom-orders")
            router.refresh()
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Custom Order Booked ({createdOrderWaPrompt?.count || 1})</DialogTitle>
            <DialogDescription>
              Send the order summary and tracking link directly to the customer on WhatsApp.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCreatedOrderWaPrompt(null)
                router.push("/admin/custom-orders")
                router.refresh()
              }}
            >
              View Custom Orders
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
                WhatsApp {link.role === "TAILOR" ? link.name || "Tailor" : "Customer"}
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
