"use client"

import { useEffect, useMemo, useRef, useState, FormEvent } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { RowActionsMenu } from "@/components/admin/row-actions-menu"
import { getStatusRowClass } from "@/lib/status-styles"
import { usePermissions } from "@/hooks/use-permissions"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { uploadFile, isValidImageFile } from "@/lib/file-upload"
import { ArrowDown, ArrowUp, Plus, Upload, X } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

type MeasurementField = {
  key: string
  label: string
  unit?: string
  image?: string | null
}

type StitchingService = {
  id: string
  key: string
  category: string
  name: string
  image?: string | null
  fabricStitchingImage?: string | null
  fabricOnlyImage?: string | null
  fabricMetersPerUnit?: number
  measurementType?: string | null
  measurementGuideImage?: string | null
  measurementFields?: MeasurementField[] | null
  customerPrice: number
  tailorRate: number
  cutterRate?: number
  isActive: boolean
  createdAt: string
}

type SpecialRequirement = {
  id: string
  name: string
  description?: string | null
  category?: string | null
  extraPrice: number
  isActive: boolean
}

type ServiceFormState = {
  id: string
  category: string
  name: string
  image: string
  fabricStitchingImage: string
  fabricOnlyImage: string
  fabricMetersPerUnit: string
  measurementType: string
  measurementGuideImage: string
  measurementFields: Array<{ clientId: string; key: string; label: string; unit?: string; image?: string | null }>
  customerPrice: string
  tailorRate: string
  cutterRate: string
  isActive: boolean
}

function createClientId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `field_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

const initialForm: ServiceFormState = {
  id: "",
  category: "",
  name: "",
  image: "",
  fabricStitchingImage: "",
  fabricOnlyImage: "",
  fabricMetersPerUnit: "1.5",
  measurementType: "CUSTOM",
  measurementGuideImage: "",
  measurementFields: [{ clientId: createClientId(), key: "measurement_1", label: "", unit: "in", image: null }],
  customerPrice: "",
  tailorRate: "",
  cutterRate: "",
  isActive: true,
}

function normalizeFieldKey(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
}

export default function AdminStitchingServicesPage() {
  const { can } = usePermissions()
  const canAdd = can("stitching_services", "add")
  const canEdit = can("stitching_services", "edit")
  const canDelete = can("stitching_services", "delete")
  const [services, setServices] = useState<StitchingService[]>([])
  const [loading, setLoading] = useState(true)
  const [actingId, setActingId] = useState<string | null>(null)
  const [pageTab, setPageTab] = useState<"SERVICES" | "REQUIREMENTS">("SERVICES")
  const [requirements, setRequirements] = useState<SpecialRequirement[]>([])
  const [srName, setSrName] = useState("")
  const [srCategory, setSrCategory] = useState("")
  const [srExtraPrice, setSrExtraPrice] = useState("0")
  const [srDesc, setSrDesc] = useState("")
  const [srActive, setSrActive] = useState(true)
  const [srEditingId, setSrEditingId] = useState("")
  const [srSaving, setSrSaving] = useState(false)
  const [srActingId, setSrActingId] = useState<string | null>(null)

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL")

  const [panelOpen, setPanelOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadingServiceImage, setUploadingServiceImage] = useState(false)
  const [uploadingFieldIndex, setUploadingFieldIndex] = useState<number | null>(null)
  const [form, setForm] = useState<ServiceFormState>(initialForm)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const serviceImageInputRef = useRef<HTMLInputElement | null>(null)

  const loadServices = async () => {
    try {
      const response = await fetch("/api/admin/stitching-services", { cache: "no-store" })
      if (!response.ok) {
        setServices([])
        toast.error("Failed to load stitching services.")
        return
      }
      const data = (await response.json()) as StitchingService[]
      setServices(data)
    } catch {
      setServices([])
      toast.error("Failed to load stitching services.")
    } finally {
      setLoading(false)
    }
  }

  const loadRequirements = async () => {
    try {
      const res = await fetch("/api/admin/special-requirements", { cache: "no-store" })
      if (res.ok) {
        const list = (await res.json()) as SpecialRequirement[]
        if (Array.isArray(list)) setRequirements(list)
      }
    } catch {
      // ignore load failure
    }
  }

  useEffect(() => {
    void loadServices()
    void loadRequirements()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return services.filter((service) => {
      const queryMatch =
        q.length === 0 ||
        service.key.toLowerCase().includes(q) ||
        service.category.toLowerCase().includes(q) ||
        service.name.toLowerCase().includes(q)

      const statusMatch =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && service.isActive) ||
        (statusFilter === "INACTIVE" && !service.isActive)

      return queryMatch && statusMatch
    })
  }, [services, search, statusFilter])

  const openCreate = () => {
    setForm(initialForm)
    setPanelOpen(true)
  }

  const openEdit = (service: StitchingService) => {
    const fields =
      Array.isArray(service.measurementFields) && service.measurementFields.length > 0
        ? service.measurementFields.map((field) => ({ ...field, clientId: createClientId() }))
        : [{ clientId: createClientId(), key: "measurement_1", label: "", unit: "in", image: null }]
    setForm({
      id: service.id,
      category: service.category,
      name: service.name,
      image: service.image || "",
      fabricStitchingImage: service.fabricStitchingImage || "",
      fabricOnlyImage: service.fabricOnlyImage || "",
      fabricMetersPerUnit: String(service.fabricMetersPerUnit ?? 1.5),
      measurementType: service.measurementType || "CUSTOM",
      measurementGuideImage: service.measurementGuideImage || "",
      measurementFields: fields,
      customerPrice: String(service.customerPrice),
      tailorRate: String(service.tailorRate),
      cutterRate: String(service.cutterRate ?? 0),
      isActive: service.isActive,
    })
    setPanelOpen(true)
  }

  const addField = () => {
    setForm((prev) => ({
      ...prev,
      measurementFields: [
        ...prev.measurementFields,
        { clientId: createClientId(), key: `measurement_${prev.measurementFields.length + 1}`, label: "", unit: "in", image: null },
      ],
    }))
  }

  const updateField = (index: number, next: Partial<MeasurementField>) => {
    setForm((prev) => ({
      ...prev,
      measurementFields: prev.measurementFields.map((field, fieldIndex) => {
        if (fieldIndex !== index) return field
        const label = typeof next.label === "string" ? next.label : field.label
        return {
          ...field,
          ...next,
          key: next.key ? normalizeFieldKey(next.key) : normalizeFieldKey(label) || field.key,
        }
      }),
    }))
  }

  const removeField = (index: number) => {
    setForm((prev) => ({
      ...prev,
      measurementFields: prev.measurementFields.filter((_, fieldIndex) => fieldIndex !== index),
    }))
  }

  const moveField = (index: number, direction: "up" | "down") => {
    setForm((prev) => {
      const next = [...prev.measurementFields]
      const swapWith = direction === "up" ? index - 1 : index + 1
      if (swapWith < 0 || swapWith >= next.length) return prev
      ;[next[index], next[swapWith]] = [next[swapWith], next[index]]
      return {
        ...prev,
        measurementFields: next,
      }
    })
  }

  const handleServiceImageUpload = async (file: File) => {
    if (!isValidImageFile(file)) {
      toast.error("Service cover image must be JPG/PNG/WebP/GIF and less than 10MB.")
      return
    }
    setUploadingServiceImage(true)
    try {
      const uploaded = await uploadFile(file, "/tailorhub/stitching-services/covers")
      setForm((prev) => ({ ...prev, image: uploaded.url }))
      toast.success("Service cover image uploaded.")
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Failed to upload service image.")
    } finally {
      setUploadingServiceImage(false)
    }
  }

  const handleGuideImageUpload = async (file: File) => {
    if (!isValidImageFile(file)) {
      toast.error("Guide image must be JPG/PNG/WebP/GIF and less than 10MB.")
      return
    }
    setUploadingImage(true)
    try {
      const uploaded = await uploadFile(file, "/tailorhub/stitching-services/guides")
      setForm((prev) => ({ ...prev, measurementGuideImage: uploaded.url }))
      toast.success("Guide image uploaded.")
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Failed to upload guide image.")
    } finally {
      setUploadingImage(false)
    }
  }

  const handleFieldImageUpload = async (index: number, file: File) => {
    if (!isValidImageFile(file)) {
      toast.error("Field image must be JPG/PNG/WebP/GIF and less than 10MB.")
      return
    }
    setUploadingFieldIndex(index)
    try {
      const uploaded = await uploadFile(file, "/tailorhub/stitching-services/field-guides")
      setForm((prev) => ({
        ...prev,
        measurementFields: prev.measurementFields.map((field, fieldIndex) =>
          fieldIndex === index ? { ...field, image: uploaded.url } : field,
        ),
      }))
      toast.success("Field image uploaded.")
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Failed to upload field image.")
    } finally {
      setUploadingFieldIndex(null)
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()

    const measurementFields = form.measurementFields
      .map((field) => ({
        key: normalizeFieldKey(field.key || field.label),
        label: field.label.trim(),
        unit: field.unit?.trim() || "in",
        image: field.image || null,
      }))
      .filter((field) => field.label.length > 0 && field.key.length > 0)

    if (measurementFields.length === 0) {
      toast.error("Add at least one measurement input field.")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        category: form.category,
        name: form.name,
        image: form.image.trim() || null,
        fabricStitchingImage: form.fabricStitchingImage.trim() || null,
        fabricOnlyImage: form.fabricOnlyImage.trim() || null,
        fabricMetersPerUnit:
          form.fabricMetersPerUnit.trim() && Number(form.fabricMetersPerUnit) > 0
            ? Number(form.fabricMetersPerUnit)
            : 1.5,
        measurementType: form.measurementType,
        measurementGuideImage: form.measurementGuideImage || null,
        measurementFields,
        customerPrice: Number(form.customerPrice),
        tailorRate: Number(form.tailorRate),
        cutterRate: form.cutterRate.trim() ? Number(form.cutterRate) : 0,
        isActive: form.isActive,
      }

      const isEdit = Boolean(form.id)
      const response = await fetch(isEdit ? `/api/admin/stitching-services/${form.id}` : "/api/admin/stitching-services", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: "Failed to save stitching service." }))
        toast.error(data.error || "Failed to save stitching service.")
        return
      }

      toast.success(isEdit ? "Service updated." : "Service created.")
      setPanelOpen(false)
      setForm(initialForm)
      await loadServices()
    } finally {
      setSubmitting(false)
    }
  }

  const onDelete = async (id: string) => {
    setActingId(id)
    try {
      const response = await fetch(`/api/admin/stitching-services/${id}`, { method: "DELETE" })
      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: "Failed to delete service." }))
        toast.error(data.error || "Failed to delete service.")
        return
      }
      toast.success("Service deleted.")
      await loadServices()
    } finally {
      setActingId(null)
    }
  }

  const onSaveRequirement = async (e: FormEvent) => {
    e.preventDefault()
    if (!srName.trim()) {
      toast.error("Special requirement name is required.")
      return
    }
    setSrSaving(true)
    try {
      const res = await fetch(
        srEditingId ? `/api/admin/special-requirements/${srEditingId}` : "/api/admin/special-requirements",
        {
          method: srEditingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: srName.trim(),
            category: srCategory.trim() || null,
            extraPrice: Number(srExtraPrice) || 0,
            description: srDesc.trim() || null,
            isActive: srActive,
          }),
        },
      )
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(d.error || "Failed to save special requirement.")
        return
      }
      toast.success(srEditingId ? "Special requirement updated." : "Special requirement added.")
      setSrEditingId("")
      setSrName("")
      setSrCategory("")
      setSrExtraPrice("0")
      setSrDesc("")
      setSrActive(true)
      await loadRequirements()
    } finally {
      setSrSaving(false)
    }
  }

  const onToggleRequirement = async (reqItem: SpecialRequirement) => {
    setSrActingId(reqItem.id)
    try {
      const res = await fetch(`/api/admin/special-requirements/${reqItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !reqItem.isActive }),
      })
      if (res.ok) {
        toast.success(reqItem.isActive ? "Special requirement disabled." : "Special requirement enabled.")
        await loadRequirements()
      }
    } finally {
      setSrActingId(null)
    }
  }

  const onDeleteRequirement = async (id: string) => {
    setSrActingId(id)
    try {
      const res = await fetch(`/api/admin/special-requirements/${id}`, { method: "DELETE" })
      if (res.ok) {
        toast.success("Special requirement deleted.")
        await loadRequirements()
      }
    } finally {
      setSrActingId(null)
    }
  }

  return (
    <div className="p-4 md:p-8 space-y-6 md:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl md:text-3xl font-bold">Stitching Services &amp; Requirements</h1>
          <div className="flex rounded-lg border bg-muted/40 p-1">
            <Button
              type="button"
              size="sm"
              variant={pageTab === "SERVICES" ? "default" : "ghost"}
              onClick={() => setPageTab("SERVICES")}
            >
              Services ({services.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={pageTab === "REQUIREMENTS" ? "default" : "ghost"}
              onClick={() => setPageTab("REQUIREMENTS")}
            >
              Special Requirements ({requirements.length})
            </Button>
          </div>
        </div>
        {canAdd && pageTab === "SERVICES" ? <Button type="button" onClick={openCreate}>Add Service</Button> : null}
      </div>

      {pageTab === "REQUIREMENTS" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Card className="h-fit p-5 space-y-4">
            <h2 className="text-lg font-semibold">
              {srEditingId ? "Edit Special Requirement" : "Add Special Requirement"}
            </h2>
            <form onSubmit={(e) => void onSaveRequirement(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium">Requirement Name *</label>
                <Input value={srName} onChange={(e) => setSrName(e.target.value)} placeholder="e.g. Collar Piping, Double Stitch" required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Category (Optional)</label>
                  <Input value={srCategory} onChange={(e) => setSrCategory(e.target.value)} placeholder="All or Shirt/Kurta" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Extra Charge (Rs.)</label>
                  <Input type="number" min="0" step="1" value={srExtraPrice} onChange={(e) => setSrExtraPrice(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium">Description (Optional)</label>
                <Input value={srDesc} onChange={(e) => setSrDesc(e.target.value)} placeholder="Tailoring instructions shown in studio" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={srActive} onChange={(e) => setSrActive(e.target.checked)} />
                <span>Active for customers &amp; staff</span>
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                {srEditingId ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSrEditingId("")
                      setSrName("")
                      setSrCategory("")
                      setSrExtraPrice("0")
                      setSrDesc("")
                      setSrActive(true)
                    }}
                  >
                    Cancel Edit
                  </Button>
                ) : null}
                <Button type="submit" size="sm" disabled={srSaving}>
                  {srSaving ? <><Spinner className="mr-1.5 h-3.5 w-3.5" />Saving...</> : srEditingId ? "Update Requirement" : "Add Requirement"}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-lg font-semibold">Saved Special Requirements ({requirements.length})</h2>
            {requirements.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No special requirements added yet. Add reusable add-ons like piping, hidden zip, or urgent delivery on the left.
              </p>
            ) : (
              <div className="space-y-2">
                {requirements.map((reqItem) => (
                  <div key={reqItem.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm">{reqItem.name}</p>
                        {reqItem.category ? <Badge variant="outline">{reqItem.category}</Badge> : null}
                        <Badge variant="secondary">
                          {reqItem.extraPrice > 0 ? `+Rs. ${reqItem.extraPrice}` : "Included"}
                        </Badge>
                        <Badge variant={reqItem.isActive ? "default" : "secondary"}>
                          {reqItem.isActive ? "ACTIVE" : "INACTIVE"}
                        </Badge>
                      </div>
                      {reqItem.description ? <p className="text-xs text-muted-foreground">{reqItem.description}</p> : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSrEditingId(reqItem.id)
                          setSrName(reqItem.name)
                          setSrCategory(reqItem.category || "")
                          setSrExtraPrice(String(reqItem.extraPrice || 0))
                          setSrDesc(reqItem.description || "")
                          setSrActive(reqItem.isActive)
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={srActingId === reqItem.id}
                        onClick={() => void onToggleRequirement(reqItem)}
                      >
                        {srActingId === reqItem.id ? <Spinner className="h-3.5 w-3.5" /> : reqItem.isActive ? "Disable" : "Enable"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={srActingId === reqItem.id}
                        onClick={() => void onDeleteRequirement(reqItem.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : (
      <Card className="p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full max-w-2xl space-y-1">
            <label htmlFor="service-search" className="text-sm font-medium">Search Services</label>
            <Input id="service-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search key/category/name" className="w-full" />
          </div>
          <div className="min-w-40 space-y-1">
            <label htmlFor="service-status-filter" className="text-sm font-medium">Status</label>
            <select id="service-status-filter" className="h-10 w-full rounded-md border bg-background" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}>
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="rounded-md border p-3">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="grid grid-cols-12 gap-2 border-b py-3 last:border-b-0">
                <Skeleton className="col-span-2 h-5 w-24" />
                <Skeleton className="col-span-2 h-5 w-28" />
                <Skeleton className="col-span-2 h-5 w-20" />
                <Skeleton className="col-span-2 h-5 w-24" />
                <Skeleton className="col-span-2 h-5 w-20" />
                <Skeleton className="col-span-2 h-8 w-24 justify-self-end" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Empty className="border-0 p-10">
            <EmptyHeader>
              <EmptyTitle>No stitching services found</EmptyTitle>
              <EmptyDescription>Try changing filters or add a new service.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead>Customer Price</TableHead>
                  <TableHead>Tailor Rate</TableHead>
                  <TableHead>Inputs</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((service) => (
                  <TableRow
                    key={service.id}
                    className={`${canEdit ? "cursor-pointer " : ""}${getStatusRowClass(service.isActive ? "ACTIVE" : "INACTIVE")}`}
                    onClick={(e) => {
                      if (!canEdit) return
                      if ((e.target as HTMLElement).closest("button,a,input,select,[role='menuitem']")) return
                      openEdit(service)
                    }}
                  >
                    <TableCell>{service.category}</TableCell>
                    <TableCell className="font-medium">{service.name}</TableCell>
                    <TableCell>{service.key}</TableCell>
                    <TableCell>Rs. {service.customerPrice.toFixed(2)}</TableCell>
                    <TableCell>Rs. {service.tailorRate.toFixed(2)}</TableCell>
                    <TableCell>{Array.isArray(service.measurementFields) ? service.measurementFields.length : 0}</TableCell>
                    <TableCell>
                      <Badge variant={service.isActive ? "default" : "secondary"}>{service.isActive ? "ACTIVE" : "INACTIVE"}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end">
                        <RowActionsMenu
                          loading={actingId === service.id}
                          items={[
                            ...(canEdit ? [{ label: "Edit", onSelect: () => openEdit(service) }] : []),
                            ...(canDelete
                              ? [
                                  {
                                    label: "Delete",
                                    onSelect: () => void onDelete(service.id),
                                    destructive: true,
                                    separatorBefore: canEdit,
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
      )}

      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-0">
          <SheetHeader>
            <SheetTitle>{form.id ? "Edit Service" : "Add Service"}</SheetTitle>
            <SheetDescription>
              Configure service, upload a guide image, and define measurement inputs. Fields marked with * are required.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={onSubmit} className="space-y-4 px-4 pb-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="service-category" className="text-sm font-medium">
                  Category <span className="text-destructive">*</span>
                </label>
                <Input id="service-category" value={form.category} onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))} placeholder="Category (e.g. Shirt)" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="service-name" className="text-sm font-medium">
                  Service Name <span className="text-destructive">*</span>
                </label>
                <Input id="service-name" value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Service name" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="service-measurement-type" className="text-sm font-medium">Measurement Type Tag</label>
                <Input id="service-measurement-type" value={form.measurementType} onChange={(e) => setForm((prev) => ({ ...prev, measurementType: e.target.value.toUpperCase() }))} placeholder="Optional (e.g. SHIRT)" />
              </div>
              <div className="space-y-1">
                <label htmlFor="service-customer-price" className="text-sm font-medium">
                  Customer Price <span className="text-destructive">*</span>
                </label>
                <Input id="service-customer-price" value={form.customerPrice} onChange={(e) => setForm((prev) => ({ ...prev, customerPrice: e.target.value }))} type="number" min="0" step="0.01" placeholder="Customer price" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="service-tailor-rate" className="text-sm font-medium">
                  Tailor Rate <span className="text-destructive">*</span>
                </label>
                <Input id="service-tailor-rate" value={form.tailorRate} onChange={(e) => setForm((prev) => ({ ...prev, tailorRate: e.target.value }))} type="number" min="0" step="0.01" placeholder="Tailor rate" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="service-cutter-rate" className="text-sm font-medium">Cutter Rate</label>
                <Input id="service-cutter-rate" value={form.cutterRate} onChange={(e) => setForm((prev) => ({ ...prev, cutterRate: e.target.value }))} type="number" min="0" step="0.01" placeholder="Cutter rate (optional)" />
              </div>
              <div className="space-y-1">
                <label htmlFor="service-fabric-meters" className="text-sm font-medium">Default Fabric Meters / Piece</label>
                <Input id="service-fabric-meters" value={form.fabricMetersPerUnit} onChange={(e) => setForm((prev) => ({ ...prev, fabricMetersPerUnit: e.target.value }))} type="number" min="0.1" step="0.1" placeholder="1.5" />
              </div>
            </div>

            <div className="rounded-md border bg-muted/10 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Service Showcase Image (ImageKit)</p>
                <Button type="button" variant="outline" size="sm" onClick={() => serviceImageInputRef.current?.click()} disabled={uploadingServiceImage}>
                  {uploadingServiceImage ? <><Spinner className="mr-2" />Uploading...</> : <><Upload className="mr-2 h-4 w-4" />Upload Image</>}
                </Button>
                <input
                  ref={serviceImageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ""
                    if (file) void handleServiceImageUpload(file)
                  }}
                />
              </div>
              <div className="flex items-center gap-3">
                {form.image ? (
                  <img
                    src={form.image}
                    alt={form.name || "Service preview"}
                    className="h-16 w-12 shrink-0 rounded border object-cover bg-background"
                  />
                ) : null}
                <Input
                  id="service-cover-image-url"
                  className="bg-background"
                  value={form.image}
                  onChange={(e) => setForm((prev) => ({ ...prev, image: e.target.value }))}
                  placeholder="https://ik.imagekit.io/..."
                />
              </div>
              <div className="grid grid-cols-1 gap-2 pt-1 md:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="service-fabric-stitching-image" className="text-xs font-medium text-muted-foreground">
                    Fabric + Stitching Image URL (Optional)
                  </label>
                  <Input
                    id="service-fabric-stitching-image"
                    className="bg-background"
                    value={form.fabricStitchingImage}
                    onChange={(e) => setForm((prev) => ({ ...prev, fabricStitchingImage: e.target.value }))}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="service-fabric-only-image" className="text-xs font-medium text-muted-foreground">
                    Fabric Only Image URL (Optional)
                  </label>
                  <Input
                    id="service-fabric-only-image"
                    className="bg-background"
                    value={form.fabricOnlyImage}
                    onChange={(e) => setForm((prev) => ({ ...prev, fabricOnlyImage: e.target.value }))}
                    placeholder="https://..."
                  />
                </div>
              </div>
            </div>

            <div className="rounded-md border bg-card p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base font-semibold">Measurement Inputs (Ordered)</p>
                <Button type="button" size="sm" variant="outline" onClick={addField}>
                  <Plus className="mr-2 h-4 w-4" /> Add Input
                </Button>
              </div>

              <div className="space-y-3">
                {form.measurementFields.map((field, index) => (
                    <div key={field.clientId} className="rounded-md border bg-background p-3 space-y-3">
                    <div className="text-xs font-medium text-muted-foreground">Input #{index + 1}</div>
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(0,1fr)_110px_auto]">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">Input Label</label>
                        <Input
                          className="bg-background"
                          value={field.label}
                          onChange={(e) => updateField(index, { label: e.target.value })}
                          placeholder={`e.g. Chest`}
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">Unit</label>
                        <Input
                          className="bg-background"
                          value={field.unit || "in"}
                          onChange={(e) => updateField(index, { unit: e.target.value })}
                          placeholder="in"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <Button type="button" size="icon" variant="ghost" onClick={() => moveField(index, "up")} disabled={index === 0}>
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => moveField(index, "down")}
                          disabled={index === form.measurementFields.length - 1}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => removeField(index)}
                          disabled={form.measurementFields.length <= 1}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_auto]">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">Field Image URL (Optional)</label>
                        <Input
                          className="bg-background"
                          value={field.image || ""}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              measurementFields: prev.measurementFields.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, image: e.target.value } : item,
                              ),
                            }))
                          }
                          placeholder="https://..."
                        />
                      </div>
                      <input
                        id={`field-image-${field.clientId}`}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.currentTarget.value = ""
                          if (file) void handleFieldImageUpload(index, file)
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingFieldIndex === index}
                        onClick={() => {
                          const picker = document.getElementById(`field-image-${field.clientId}`) as HTMLInputElement | null
                          picker?.click()
                        }}
                      >
                        {uploadingFieldIndex === index ? <><Spinner className="mr-2" />Uploading...</> : <><Upload className="mr-2 h-4 w-4" />Upload Field Image</>}
                      </Button>
                      {field.image ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              measurementFields: prev.measurementFields.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, image: null } : item,
                              ),
                            }))
                          }
                        >
                          Remove Image
                        </Button>
                      ) : (
                        <div className="h-9 w-0" />
                      )}
                    </div>

                    {field.image ? (
                      <img
                        src={field.image}
                        alt={`${field.label || `Field ${index + 1}`} guide`}
                        className="h-28 w-full rounded border object-contain bg-muted/20"
                      />
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="rounded-md border bg-muted/10 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">Main Guide Image (Visible to admin + customer)</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingImage}>
                    {uploadingImage ? <><Spinner className="mr-2" />Uploading...</> : <><Upload className="mr-2 h-4 w-4" />Upload</>}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ""
                      if (file) void handleGuideImageUpload(file)
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="service-guide-image-url" className="text-sm font-medium">Guide Image URL</label>
                  <Input
                    id="service-guide-image-url"
                    className="bg-background"
                    value={form.measurementGuideImage}
                    onChange={(e) => setForm((prev) => ({ ...prev, measurementGuideImage: e.target.value }))}
                    placeholder="Guide image URL"
                  />
                </div>
                <MeasurementGuidePanel
                  measurementType={form.measurementType}
                  imageSrc={form.measurementGuideImage || null}
                  title="Guide Preview"
                  fields={form.measurementFields.filter((item) => item.label.trim().length > 0)}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-md border p-3">
              <input id="service-active" type="checkbox" checked={form.isActive} onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))} />
              <label htmlFor="service-active" className="text-sm">Active service</label>
            </div>

            <SheetFooter className="px-0">
              <div className="flex w-full justify-end gap-3">
                <Button type="button" variant="outline" size="lg" className="min-w-32" onClick={() => setPanelOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="lg" className="min-w-36" disabled={submitting}>
                  {submitting ? <><Spinner className="mr-2" />Saving...</> : form.id ? "Update" : "Create"}
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  )
}
