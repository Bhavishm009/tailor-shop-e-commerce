"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Copy, MessageCircle, Scissors } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Spinner } from "@/components/ui/spinner"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { pickWhatsAppTargetUrl } from "@/lib/client-whatsapp"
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
  whatsappUrl?: string
  whatsappMobileUrl?: string
  defaultPassword?: string
  address?: {
    street?: string
    city?: string
    state?: string
    postalCode?: string
    country?: string
  } | null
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

const createInitialForm = () => ({
  name: "",
  email: "",
  phone: "",
  roles: ["CUSTOMER"] as AppRole[],
  dateOfBirth: "",
  addAddress: false,
  street: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  autoLocating: false,
  measurementEnabled: false,
  measurementServiceKey: "",
  measurementName: "",
  measurementNotes: "",
  measurementValues: {} as Record<string, string>,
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
  const [loadingServices, setLoadingServices] = useState(false)
  const [credentials, setCredentials] = useState<CreatedCredentials | null>(null)
  const [copiedCreds, setCopiedCreds] = useState(false)

  useEffect(() => {
    if (!open || services.length > 0) return
    let active = true
    setLoadingServices(true)
    void (async () => {
      try {
        const res = await fetch("/api/stitching-services", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as StitchingServiceOption[]
        if (active && Array.isArray(data)) setServices(data)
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

  const serviceOptions = useMemo(
    () =>
      services.map((service) => ({
        value: service.key,
        label: `${service.name} (${service.category}) - Rs. ${service.customerPrice}`,
        searchText: `${service.name} ${service.category} ${service.key}`,
      })),
    [services],
  )

  const selectedService = services.find((service) => service.key === form.measurementServiceKey)
  const selectedMeasurementFields = selectedService?.measurementFields || []

  const isNameValid = form.name.trim().length >= 2
  const isEmailValid = validateEmail(form.email)
  const isPhoneValid = validateIndianMobile(form.phone)
  const isDobValid = !form.dateOfBirth || !Number.isNaN(new Date(form.dateOfBirth).getTime())
  const isStreetValid = !form.addAddress || form.street.trim().length > 0
  const isCityValid = !form.addAddress || form.city.trim().length > 0
  const isStateValid = !form.addAddress || form.state.trim().length > 0
  const isCountryValid = !form.addAddress || form.country.trim().length > 0
  const isPostalValid = !form.addAddress || /^\d{6}$/.test(form.postalCode)
  const isMeasurementValid =
    !form.measurementEnabled ||
    (form.measurementName.trim().length > 0 && (!services.length || Boolean(form.measurementServiceKey)))

  const isFormValid =
    isNameValid &&
    isEmailValid &&
    isPhoneValid &&
    isDobValid &&
    isStreetValid &&
    isCityValid &&
    isStateValid &&
    isCountryValid &&
    isPostalValid &&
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

  const updateAddressFromPostalCode = async (postalCode: string) => {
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
        city: prev.city.trim() ? prev.city : office.District || prev.city,
        state: prev.state.trim() ? prev.state : office.State || prev.state,
        country: prev.country.trim() ? prev.country : office.Country || prev.country || "India",
      }))
    } catch {
      // ignore postal lookup failures
    }
  }

  const autofillFromLocation = async () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported in this browser.")
      return
    }
    setForm((prev) => ({ ...prev, addAddress: true, autoLocating: true }))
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
        street: prev.street || [addr.road, addr.suburb].filter(Boolean).join(", "),
        city: prev.city || addr.city || addr.town || addr.village || "",
        state: prev.state || addr.state || "",
        postalCode: prev.postalCode || normalizedPin,
        country: prev.country || addr.country || "India",
      }))
      toast.success("Address filled from current location.")
    } catch {
      toast.error("Unable to auto-detect address. Please enter manually.")
    } finally {
      setForm((prev) => ({ ...prev, autoLocating: false }))
    }
  }

  const submitCustomer = async (action: "save" | "book") => {
    setSubmitted(true)
    setFormError("")
    if (!isFormValid) {
      const msg = "Please correct the highlighted fields before continuing."
      setFormError(msg)
      toast.error(msg)
      return
    }

    setSavingAction(action)
    const waWindow =
      action === "save" && typeof window !== "undefined" ? window.open("about:blank", "_blank") : null

    try {
      const measurementData = Object.entries(form.measurementValues).reduce<Record<string, number | string | null>>(
        (acc, [key, rawValue]) => {
          if (!rawValue?.trim()) return acc
          const numeric = Number(rawValue)
          acc[key] = Number.isFinite(numeric) ? numeric : rawValue
          return acc
        },
        {},
      )

      const primaryRole: AppRole = form.roles.includes("CUSTOMER") ? "CUSTOMER" : form.roles[0]
      const addressPayload = form.addAddress
        ? {
            street: form.street.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postalCode: form.postalCode.trim(),
            country: form.country.trim(),
          }
        : undefined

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
          address: addressPayload,
          measurement:
            form.measurementEnabled && form.measurementName.trim()
              ? {
                  name: form.measurementName.trim(),
                  notes: form.measurementNotes.trim(),
                  serviceKey: form.measurementServiceKey || undefined,
                  measurementType: selectedService?.measurementType || undefined,
                  measurementData,
                }
              : undefined,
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
      } else {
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
        whatsappUrl: data.whatsappUrl,
        whatsappMobileUrl: data.whatsappMobileUrl,
        defaultPassword: data.defaultPassword,
        address: addressPayload ?? null,
        action,
      }

      setForm(createInitialForm())
      setSubmitted(false)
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
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-0">
          <SheetHeader>
            <SheetTitle>Add Customer</SheetTitle>
            <SheetDescription>
              Create a customer account, optionally record verified measurements, and book a custom order right away.
            </SheetDescription>
          </SheetHeader>

          <div className="grid grid-cols-1 gap-3 px-4 pb-4">
            {formError ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {formError}
              </p>
            ) : null}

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

            {allowRoleSelection ? (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Assigned Roles (Multi-select) <span className="text-destructive">*</span>
                </label>
                <div className="flex flex-wrap gap-2 rounded-md border p-2.5">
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
              <label className="text-sm font-medium">Date Of Birth (Optional)</label>
              <DatePicker
                value={form.dateOfBirth}
                onChange={(value) => setForm((prev) => ({ ...prev, dateOfBirth: value }))}
                placeholder="Date of birth"
              />
            </div>

            {!form.addAddress ? (
              <div className="rounded-md border border-dashed p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Delivery / pickup address is optional.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setForm((prev) => ({ ...prev, addAddress: true }))}
                  >
                    Add Address
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-md border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">Address Details</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void autofillFromLocation()}
                      disabled={form.autoLocating}
                    >
                      {form.autoLocating ? (
                        <>
                          <Spinner className="mr-1.5 h-3.5 w-3.5" />
                          Detecting...
                        </>
                      ) : (
                        "Use Current Location"
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          addAddress: false,
                          street: "",
                          city: "",
                          state: "",
                          postalCode: "",
                          country: "India",
                          autoLocating: false,
                        }))
                      }
                    >
                      Remove Address
                    </Button>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Street</label>
                  <Input
                    placeholder="Street / House No."
                    value={form.street}
                    onChange={(e) => setForm((prev) => ({ ...prev, street: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">City</label>
                    <Input
                      placeholder="City"
                      value={form.city}
                      onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">State</label>
                    <Input
                      placeholder="State"
                      value={form.state}
                      onChange={(e) => setForm((prev) => ({ ...prev, state: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">PIN Code</label>
                    <Input
                      placeholder="6-digit PIN"
                      inputMode="numeric"
                      maxLength={6}
                      value={form.postalCode}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 6)
                        setForm((prev) => ({ ...prev, postalCode: digitsOnly }))
                        if (digitsOnly.length === 6) {
                          void updateAddressFromPostalCode(digitsOnly)
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Country</label>
                    <Input
                      placeholder="Country"
                      value={form.country}
                      onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3 rounded-md border p-3">
              {!form.measurementEnabled ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Attach an admin-verified measurement profile (optional).</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setForm((prev) => ({ ...prev, measurementEnabled: true }))}
                  >
                    Add Measurement
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">Verified Measurement</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          measurementEnabled: false,
                          measurementServiceKey: "",
                          measurementName: "",
                          measurementNotes: "",
                          measurementValues: {},
                        }))
                      }
                    >
                      Remove Measurement
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Stitching Service</label>
                    <SearchableSelect
                      id="quick-add-measurement-service"
                      value={form.measurementServiceKey}
                      onValueChange={(value) => {
                        const selected = services.find((service) => service.key === value)
                        setForm((prev) => ({
                          ...prev,
                          measurementServiceKey: value,
                          measurementValues: {},
                          measurementName: prev.measurementName || `${selected?.name || "Measurement"} - Verified`,
                        }))
                      }}
                      options={serviceOptions}
                      placeholder="Select stitching option"
                      searchPlaceholder="Search services..."
                      emptyLabel="No stitching service found."
                      disabled={loadingServices}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Measurement Profile Name</label>
                    <Input
                      placeholder="e.g. Formal Shirt Fit"
                      value={form.measurementName}
                      onChange={(e) => setForm((prev) => ({ ...prev, measurementName: e.target.value }))}
                    />
                  </div>
                  {selectedMeasurementFields.length > 0 ? (
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {selectedMeasurementFields.map((field) => (
                          <div key={field.key} className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">
                              {field.label}
                              {field.unit ? ` (${field.unit})` : ""}
                            </label>
                            <Input
                              type="number"
                              inputMode="decimal"
                              placeholder={`Enter ${field.label}`}
                              value={form.measurementValues[field.key] || ""}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  measurementValues: { ...prev.measurementValues, [field.key]: e.target.value },
                                }))
                              }
                            />
                          </div>
                        ))}
                      </div>
                      <MeasurementGuidePanel
                        measurementType={selectedService?.measurementType}
                        imageSrc={selectedService?.measurementGuideImage}
                        fields={selectedMeasurementFields}
                      />
                    </div>
                  ) : null}
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Measurement Notes</label>
                    <Input
                      placeholder="Fit notes (optional)"
                      value={form.measurementNotes}
                      onChange={(e) => setForm((prev) => ({ ...prev, measurementNotes: e.target.value }))}
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <SheetFooter className="border-t px-4 py-4">
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={savingAction !== null}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void submitCustomer("save")}
                disabled={savingAction !== null}
              >
                {savingAction === "save" ? (
                  <>
                    <Spinner className="mr-2 h-4 w-4" />
                    Saving...
                  </>
                ) : (
                  "Save Customer"
                )}
              </Button>
              <Button
                type="button"
                onClick={() => void submitCustomer("book")}
                disabled={savingAction !== null}
              >
                {savingAction === "book" ? (
                  <>
                    <Spinner className="mr-2 h-4 w-4" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Scissors className="mr-2 h-4 w-4" />
                    Save &amp; Book Order
                  </>
                )}
              </Button>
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
    </>
  )
}
