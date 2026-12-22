"use client"

import { useEffect, useMemo, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { Badge } from "@/components/ui/badge"
import { DatePicker } from "@/components/ui/date-picker"
import { ResponsiveFilterModal } from "@/components/ui/responsive-filter-modal"
import { Spinner } from "@/components/ui/spinner"
import { Skeleton } from "@/components/ui/skeleton"
import { RowActionsMenu } from "@/components/admin/row-actions-menu"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDate } from "@/lib/date-format"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Check, Copy, MessageCircle } from "lucide-react"
import { MeasurementGuidePanel } from "@/components/measurement-guide-panel"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { validateEmail, validateIndianMobile } from "@/lib/validation"
import { ALL_ROLES, normalizeUserRoles, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { toast } from "sonner"
import type { ClothType } from "@prisma/client"

type UserRecord = {
  id: string
  name: string
  email: string
  phone?: string | null
  dateOfBirth?: string | null
  role: AppRole
  roles?: AppRole[]
  status: "active" | "inactive"
  createdAt: string
}

type DatePreset = "ALL" | "TODAY" | "YESTERDAY" | "THIS_WEEK" | "LAST_WEEK" | "CUSTOM"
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
  tailorRate: number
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

const CLOTH_TYPE_OPTIONS: Array<{ value: ClothType; label: string }> = [
  { value: "COTTON", label: "Cotton" },
  { value: "SILK", label: "Silk" },
  { value: "WOOL", label: "Wool" },
  { value: "LINEN", label: "Linen" },
  { value: "POLYESTER", label: "Polyester" },
  { value: "BLEND", label: "Blend" },
  { value: "CUSTOM", label: "Custom" },
]

const EMPTY_MEASUREMENT_VALUES: Record<string, string> = {}

const createInitialMeasurementForm = () => ({
  serviceKey: "",
  name: "",
  notes: "",
  values: { ...EMPTY_MEASUREMENT_VALUES },
  createOrder: false,
  quantity: "1",
  fabricMode: "WITHOUT_FABRIC" as "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC",
  clothType: "",
  fabricOptionId: "",
  fabricMeters: "1",
  ownFabricImage: "",
})

const createInitialUserForm = () => ({
  name: "",
  email: "",
  phone: "",
  role: "CUSTOMER" as AppRole,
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
  measurementValues: { ...EMPTY_MEASUREMENT_VALUES },
  bookOrderAfterMeasurement: false,
  orderQuantity: "1",
  orderFabricMode: "WITHOUT_FABRIC" as "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC",
  orderClothType: "",
  orderFabricOptionId: "",
  orderFabricMeters: "1",
  orderOwnFabricImage: "",
})

const getStartOfDay = (date: Date) => {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  return start
}

const getEndOfDay = (date: Date) => {
  const end = new Date(date)
  end.setHours(23, 59, 59, 999)
  return end
}

const getStartOfWeek = (date: Date) => {
  const day = date.getDay()
  const diff = (day + 6) % 7
  const start = getStartOfDay(date)
  start.setDate(start.getDate() - diff)
  return start
}

export default function UsersPage() {
  const router = useRouter()
  const { can } = usePermissions()
  const canAdd = can("users", "add")
  const canEdit = can("users", "edit")
  const canDelete = can("users", "delete")
  const canBulk = canEdit || canDelete
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const [search, setSearch] = useState("")
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL")
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name_asc" | "name_desc">("newest")
  const [datePreset, setDatePreset] = useState<DatePreset>("ALL")
  const [customFromDate, setCustomFromDate] = useState("")
  const [customToDate, setCustomToDate] = useState("")
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false)

  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [bulkActionLoading, setBulkActionLoading] = useState<string | null>(null)
  const [actingRowId, setActingRowId] = useState<string | null>(null)
  const [editRolesTarget, setEditRolesTarget] = useState<UserRecord | null>(null)
  const [editRolesSelection, setEditRolesSelection] = useState<AppRole[]>([])
  const [savingRoles, setSavingRoles] = useState(false)
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false)
  const [isAddMeasurementOpen, setIsAddMeasurementOpen] = useState(false)
  const [creatingUser, setCreatingUser] = useState(false)
  const [creatingMeasurement, setCreatingMeasurement] = useState(false)
  const [loadingServices, setLoadingServices] = useState(false)
  const [serviceOptions, setServiceOptions] = useState<StitchingServiceOption[]>([])
  const [fabricOptions, setFabricOptions] = useState<FabricOption[]>([])
  const [loadingFabrics, setLoadingFabrics] = useState(false)
  const [newUserFormSubmitted, setNewUserFormSubmitted] = useState(false)
  const [createdCredentials, setCreatedCredentials] = useState<{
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
  } | null>(null)
  const [copiedCredentials, setCopiedCredentials] = useState(false)
  const [measurementTargetUser, setMeasurementTargetUser] = useState<{ id: string; name: string } | null>(null)
  const [measurementForm, setMeasurementForm] = useState(createInitialMeasurementForm)
  const [newUser, setNewUser] = useState(createInitialUserForm)

  const stitchingServiceSelectOptions = useMemo(
    () =>
      serviceOptions.map((service) => ({
        value: service.key,
        label: `${service.name} (${service.category}) - Rs. ${service.customerPrice}`,
        searchText: `${service.name} ${service.category} ${service.key}`,
      })),
    [serviceOptions],
  )

  const fabricSelectOptions = useMemo(
    () =>
      fabricOptions
        .filter((item) => item.stockMeters > 0)
        .map((item) => ({
          value: item.id,
          label: `${item.name}  - Rs. ${item.sellRatePerMeter}/m - Stock ${item.stockMeters.toFixed(2)}m`,
          searchText: `${item.name} ${item.clothType}`,
        })),
    [fabricOptions],
  )

  const isNewUserNameValid = newUser.name.trim().length >= 2
  const isNewUserEmailValid = validateEmail(newUser.email)
  const isNewUserPhoneValid = validateIndianMobile(newUser.phone)
  const isNewUserDobValid = !newUser.dateOfBirth || !Number.isNaN(new Date(newUser.dateOfBirth).getTime())
  const isNewUserStreetValid = !newUser.addAddress || newUser.street.trim().length > 0
  const isNewUserCityValid = !newUser.addAddress || newUser.city.trim().length > 0
  const isNewUserStateValid = !newUser.addAddress || newUser.state.trim().length > 0
  const isNewUserCountryValid = !newUser.addAddress || newUser.country.trim().length > 0
  const isNewUserPostalValid = !newUser.addAddress || /^\d{6}$/.test(newUser.postalCode)
  const selectedNewUserService = serviceOptions.find((service) => service.key === newUser.measurementServiceKey)
  const selectedNewUserMeasurementFields = selectedNewUserService?.measurementFields || []
  const selectedNewUserFabric = fabricOptions.find((item) => item.id === newUser.orderFabricOptionId)
  const selectedMeasurementService = serviceOptions.find((service) => service.key === measurementForm.serviceKey)
  const selectedMeasurementFields = selectedMeasurementService?.measurementFields || []
  const selectedMeasurementFabric = fabricOptions.find((item) => item.id === measurementForm.fabricOptionId)
  const isOptionalMeasurementValid =
    !newUser.measurementEnabled ||
    (newUser.measurementName.trim().length > 0 && (!serviceOptions.length || Boolean(newUser.measurementServiceKey)))
  const isNewUserOrderConfigValid =
    !newUser.measurementEnabled ||
    !newUser.bookOrderAfterMeasurement ||
    (Number(newUser.orderQuantity) >= 1 &&
      (newUser.orderFabricMode !== "WITH_SHOP_FABRIC" || Boolean(newUser.orderFabricOptionId)) &&
      (newUser.orderFabricMode !== "WITH_SHOP_FABRIC" || Number(newUser.orderFabricMeters) > 0))
  const canCreateUser =
    isNewUserNameValid &&
    isNewUserEmailValid &&
    isNewUserPhoneValid &&
    isNewUserDobValid &&
    isNewUserStreetValid &&
    isNewUserCityValid &&
    isNewUserStateValid &&
    isNewUserCountryValid &&
    isNewUserPostalValid &&
    isOptionalMeasurementValid &&
    isNewUserOrderConfigValid &&
    !creatingUser
  const canCreateMeasurement =
    measurementForm.name.trim().length > 0 &&
    (!serviceOptions.length || Boolean(measurementForm.serviceKey)) &&
    !creatingMeasurement

  const loadUsers = async () => {
    try {
      const response = await fetch("/api/admin/users?role=CUSTOMER", { cache: "no-store" })
      if (!response.ok) {
        setUsers([])
        setError("Failed to load users.")
        return
      }
      const data = (await response.json()) as UserRecord[]
      setUsers(data)
    } catch {
      setUsers([])
      setError("Failed to load users.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadUsers()
  }, [])

  useEffect(() => {
    const loadMeta = async () => {
      setLoadingServices(true)
      setLoadingFabrics(true)
      try {
        const [servicesResponse, fabricsResponse] = await Promise.all([
          fetch("/api/stitching-services", { cache: "no-store" }),
          fetch("/api/cloth-options", { cache: "no-store" }),
        ])
        if (servicesResponse.ok) {
          const data = (await servicesResponse.json()) as StitchingServiceOption[]
          setServiceOptions(data)
        }
        if (fabricsResponse.ok) {
          const data = (await fabricsResponse.json()) as FabricOption[]
          setFabricOptions(data)
        }
      } catch {
        setServiceOptions([])
        setFabricOptions([])
      } finally {
        setLoadingServices(false)
        setLoadingFabrics(false)
      }
    }
    void loadMeta()
  }, [])

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  useEffect(() => {
    if (success) toast.success(success)
  }, [success])

  const updateAddressFromPostalCode = async (postalCode: string) => {
    if (!/^\d{6}$/.test(postalCode)) return
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${postalCode}`)
      if (!response.ok) return
      const payload = (await response.json()) as Array<{
        Status?: string
        PostOffice?: Array<{ District?: string; State?: string; Country?: string }>
      }>
      const first = payload[0]
      const office = first?.PostOffice?.[0]
      if (first?.Status !== "Success" || !office) return
      setNewUser((prev) => ({
        ...prev,
        city: prev.city.trim() ? prev.city : office.District || prev.city,
        state: prev.state.trim() ? prev.state : office.State || prev.state,
        country: prev.country.trim() ? prev.country : office.Country || prev.country || "India",
      }))
    } catch {
      // best-effort autofill; silently ignore failures
    }
  }

  const autofillAddressFromLocation = async () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.")
      return
    }
    setNewUser((prev) => ({ ...prev, addAddress: true, autoLocating: true }))
    setError("")
    const getCurrentPosition = () =>
      new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
        })
      })

    try {
      const position = await getCurrentPosition()
      const { latitude, longitude } = position.coords
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1`,
      )
      if (!response.ok) throw new Error("Failed to resolve address from location.")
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
      const locationAddress = data.address || {}
      const normalizedPostCode = (locationAddress.postcode || "").replace(/\D/g, "").slice(0, 6)
      setNewUser((prev) => ({
        ...prev,
        street: prev.street || [locationAddress.road, locationAddress.suburb].filter(Boolean).join(", "),
        city: prev.city || locationAddress.city || locationAddress.town || locationAddress.village || "",
        state: prev.state || locationAddress.state || "",
        postalCode: prev.postalCode || normalizedPostCode,
        country: prev.country || locationAddress.country || "India",
      }))
    } catch {
      setError("Unable to auto-detect address. Please enter address manually.")
    } finally {
      setNewUser((prev) => ({ ...prev, autoLocating: false }))
    }
  }

  const setNewUserMeasurementValue = (fieldKey: string, value: string) => {
    setNewUser((prev) => ({
      ...prev,
      measurementValues: {
        ...prev.measurementValues,
        [fieldKey]: value,
      },
    }))
  }

  const setMeasurementValue = (fieldKey: string, value: string) => {
    setMeasurementForm((prev) => ({
      ...prev,
      values: {
        ...prev.values,
        [fieldKey]: value,
      },
    }))
  }

  const roleOptions = useMemo(() => {
    const values = Array.from(new Set(users.map((user) => user.role)))
    return values.sort((a, b) => a.localeCompare(b))
  }, [users])

  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (search.trim()) count += 1
    if (statusFilter !== "ALL") count += 1
    if (selectedRoles.length > 0) count += 1
    if (datePreset !== "ALL") count += 1
    if (datePreset === "CUSTOM" && (customFromDate || customToDate)) count += 1
    return count
  }, [search, statusFilter, selectedRoles, datePreset, customFromDate, customToDate])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const now = new Date()
    const todayStart = getStartOfDay(now)
    const yesterdayStart = getStartOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
    const yesterdayEnd = getEndOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
    const thisWeekStart = getStartOfWeek(now)
    const lastWeekStart = new Date(thisWeekStart)
    lastWeekStart.setDate(lastWeekStart.getDate() - 7)
    const lastWeekEnd = new Date(thisWeekStart)
    lastWeekEnd.setMilliseconds(lastWeekEnd.getMilliseconds() - 1)

    const filtered = users.filter((user) => {
      const queryMatch =
        q.length === 0 ||
        user.name.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        user.role.toLowerCase().includes(q)

      const statusMatch =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && user.status === "active") ||
        (statusFilter === "INACTIVE" && user.status === "inactive")

      const roleMatch = selectedRoles.length === 0 || selectedRoles.includes(user.role)

      const createdAt = new Date(user.createdAt)
      let dateMatch = true

      if (datePreset === "TODAY") {
        dateMatch = createdAt >= todayStart
      } else if (datePreset === "YESTERDAY") {
        dateMatch = createdAt >= yesterdayStart && createdAt <= yesterdayEnd
      } else if (datePreset === "THIS_WEEK") {
        dateMatch = createdAt >= thisWeekStart
      } else if (datePreset === "LAST_WEEK") {
        dateMatch = createdAt >= lastWeekStart && createdAt <= lastWeekEnd
      } else if (datePreset === "CUSTOM") {
        const from = customFromDate ? getStartOfDay(new Date(customFromDate)) : null
        const to = customToDate ? getEndOfDay(new Date(customToDate)) : null
        if (from && createdAt < from) dateMatch = false
        if (to && createdAt > to) dateMatch = false
      }

      return queryMatch && statusMatch && roleMatch && dateMatch
    })

    return filtered.sort((a, b) => {
      if (sortBy === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      if (sortBy === "oldest") return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      if (sortBy === "name_asc") return a.name.localeCompare(b.name)
      return b.name.localeCompare(a.name)
    })
  }, [users, search, selectedRoles, statusFilter, sortBy, datePreset, customFromDate, customToDate])

  useEffect(() => {
    setCurrentPage(1)
  }, [search, statusFilter, selectedRoles, sortBy, datePreset, customFromDate, customToDate])

  useEffect(() => {
    setSelectedRowIds((prev) => prev.filter((id) => filteredUsers.some((user) => user.id === id)))
  }, [filteredUsers])

  const totalRecords = filteredUsers.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const startIndex = (safeCurrentPage - 1) * pageSize
  const paginatedUsers = filteredUsers.slice(startIndex, startIndex + pageSize)

  const pageRowIds = paginatedUsers.map((user) => user.id)
  const allPageSelected = pageRowIds.length > 0 && pageRowIds.every((id) => selectedRowIds.includes(id))

  const toggleRowSelection = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((rowId) => rowId !== id) : [...prev, id]
    )
  }

  const toggleSelectAllPageRows = () => {
    setSelectedRowIds((prev) => {
      if (allPageSelected) {
        return prev.filter((id) => !pageRowIds.includes(id))
      }
      return Array.from(new Set([...prev, ...pageRowIds]))
    })
  }

  const updateUserRole = async (userId: string, role: "TAILOR" | "CUSTOMER") => {
    const response = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    })
    return response.ok
  }

  const openEditRolesDialog = (user: UserRecord) => {
    setEditRolesTarget(user)
    setEditRolesSelection(normalizeUserRoles(user.role, user.roles))
  }

  const saveEditedRoles = async () => {
    if (!editRolesTarget || editRolesSelection.length === 0) {
      toast.error("Select at least one role.")
      return
    }
    setSavingRoles(true)
    try {
      const response = await fetch(`/api/admin/users/${editRolesTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roles: editRolesSelection, role: editRolesSelection[0] }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toast.error(payload.error || "Failed to update user roles.")
        return
      }
      toast.success(`Roles updated for ${editRolesTarget.name}.`)
      setEditRolesTarget(null)
      await loadUsers()
    } finally {
      setSavingRoles(false)
    }
  }

  const deleteUser = async (userId: string) => {
    const response = await fetch(`/api/admin/users/${userId}`, { method: "DELETE" })
    return response.ok
  }

  const runBulk = async (action: "to-tailor" | "to-customer" | "delete") => {
    if (selectedRowIds.length === 0) return

    setError("")
    setSuccess("")
    setBulkActionLoading(action)

    try {
      const ids = [...selectedRowIds]
      const results = await Promise.allSettled(
        ids.map((id) => {
          if (action === "to-tailor") return updateUserRole(id, "TAILOR")
          if (action === "to-customer") return updateUserRole(id, "CUSTOMER")
          return deleteUser(id)
        })
      )

      const successCount = results.filter((result) => result.status === "fulfilled" && result.value).length
      const failedCount = ids.length - successCount

      if (successCount > 0) {
        const msg = `${successCount} user(s) updated.`
        setSuccess(msg)
        toast.success(msg)
      }
      if (failedCount > 0) {
        const msg = `${failedCount} user(s) failed.`
        setError(msg)
        toast.error(msg)
      }

      setSelectedRowIds([])
      await loadUsers()
    } finally {
      setBulkActionLoading(null)
    }
  }

  const runSingle = async (userId: string, action: "to-tailor" | "to-customer" | "delete") => {
    setError("")
    setSuccess("")
    setActingRowId(userId)
    try {
      const ok =
        action === "to-tailor"
          ? await updateUserRole(userId, "TAILOR")
          : action === "to-customer"
            ? await updateUserRole(userId, "CUSTOMER")
            : await deleteUser(userId)

      if (!ok) {
        setError("Failed to update user.")
        toast.error("Failed to update user.")
        return
      }

      const msg = action === "delete" ? "User deleted." : "User role updated."
      setSuccess(msg)
      toast.success(msg)
      await loadUsers()
    } finally {
      setActingRowId(null)
    }
  }

  const clearFilters = () => {
    setSearch("")
    setSelectedRoles([])
    setStatusFilter("ALL")
    setSortBy("newest")
    setDatePreset("ALL")
    setCustomFromDate("")
    setCustomToDate("")
  }

  const createUser = async () => {
    setNewUserFormSubmitted(true)
    setError("")
    setSuccess("")
    if (!canCreateUser) {
      setError("Please correct the highlighted fields before creating the user.")
      return
    }

    setCreatingUser(true)
    // Pre-open tab synchronously on user click so browser popup blocker allows WhatsApp Web auto-launch
    const waWindow = typeof window !== "undefined" ? window.open("about:blank", "_blank") : null

    try {
      const measurementData = Object.entries(newUser.measurementValues).reduce<Record<string, number | string | null>>(
        (acc, [key, rawValue]) => {
          if (!rawValue?.trim()) return acc
          const numeric = Number(rawValue)
          acc[key] = Number.isFinite(numeric) ? numeric : rawValue
          return acc
        },
        {},
      )

      const primaryRole = newUser.roles.includes("CUSTOMER") ? "CUSTOMER" : newUser.roles[0] || newUser.role
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          role: primaryRole,
          roles: newUser.roles,
          dateOfBirth: newUser.dateOfBirth,
          address: newUser.addAddress
            ? {
                street: newUser.street,
                city: newUser.city,
                state: newUser.state,
                postalCode: newUser.postalCode,
                country: newUser.country,
              }
            : undefined,
          measurement:
            newUser.roles.includes("CUSTOMER") && newUser.measurementEnabled && newUser.measurementName.trim()
              ? {
                  name: newUser.measurementName,
                  notes: newUser.measurementNotes,
                  serviceKey: newUser.measurementServiceKey || undefined,
                  measurementType: selectedNewUserService?.measurementType || undefined,
                  measurementData,
                }
              : undefined,
        }),
      })

      const data = (await response.json()) as {
        id?: string
        name?: string
        email?: string
        phone?: string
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

      if (!response.ok) {
        waWindow?.close()
        setError(data.error || "Failed to create customer.")
        return
      }

      const isMobileDevice =
        typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      const targetWhatsappUrl =
        isMobileDevice ? (data.whatsappMobileUrl || data.whatsappUrl || "") : (data.whatsappUrl || data.whatsappMobileUrl || "")

      if (targetWhatsappUrl && !data.whatsappSent && waWindow && !waWindow.closed) {
        waWindow.location.href = targetWhatsappUrl
        waWindow.focus()
      } else if (waWindow && !waWindow.closed) {
        waWindow.close()
      }

      setSuccess(
        data.whatsappSent
          ? "User added and credentials sent."
          : data.emailSent
            ? "User added, email sent, and WhatsApp opened in a new tab."
            : "User added and WhatsApp opened in a new tab.",
      )
      if (data.defaultPassword) {
        setCreatedCredentials({
          name: data.name || newUser.name,
          email: data.email || newUser.email,
          phone: data.phone || newUser.phone,
          defaultPassword: data.defaultPassword,
          loginUrl: data.loginUrl || `${window.location.origin}/login`,
          embeddedLoginUrl:
            data.embeddedLoginUrl ||
            `${window.location.origin}/login?email=${encodeURIComponent(data.email || newUser.email)}&password=${encodeURIComponent(data.defaultPassword)}`,
          emailSent: Boolean(data.emailSent),
          whatsappUrl: targetWhatsappUrl,
          whatsappSent: Boolean(data.whatsappSent),
          whatsappSender: data.whatsappSender || "9970538195",
        })
        setCopiedCredentials(false)
      }
      if (
        newUser.role === "CUSTOMER" &&
        newUser.measurementEnabled &&
        newUser.bookOrderAfterMeasurement &&
        data.id &&
        data.createdMeasurementId &&
        newUser.measurementServiceKey
      ) {
        const quantity = Math.max(1, Number(newUser.orderQuantity) || 1)
        const payloadItem: {
          serviceKey: string
          measurementId: string
          quantity: number
          fabricMode: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
          clothType?: ClothType
          fabricOptionId?: string
          fabricMeters?: number
          fabricImage?: string | null
          notes?: string
        } = {
          serviceKey: newUser.measurementServiceKey,
          measurementId: data.createdMeasurementId,
          quantity,
          fabricMode: newUser.orderFabricMode,
          notes: newUser.measurementNotes || undefined,
        }

        if (newUser.orderFabricMode === "WITH_SHOP_FABRIC") {
          if (!newUser.orderFabricOptionId) {
            setError("User created, but order not created: fabric option missing.")
          } else {
            payloadItem.fabricOptionId = newUser.orderFabricOptionId
            payloadItem.fabricMeters = Number(newUser.orderFabricMeters) || 1
          }
        } else if (newUser.orderFabricMode === "WITH_OWN_FABRIC") {
          if (newUser.orderClothType) payloadItem.clothType = newUser.orderClothType as ClothType
          payloadItem.fabricImage = newUser.orderOwnFabricImage || null
        } else if (newUser.orderClothType) {
          payloadItem.clothType = newUser.orderClothType as ClothType
        }

        if (!(newUser.orderFabricMode === "WITH_SHOP_FABRIC" && !newUser.orderFabricOptionId)) {
          const orderResponse = await fetch("/api/admin/custom-orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerId: data.id,
              items: [payloadItem],
            }),
          })
          if (orderResponse.ok) {
            setSuccess("User, verified measurement, and order created successfully.")
          } else {
            const orderData = (await orderResponse.json().catch(() => ({ error: "Failed to create order." }))) as { error?: string }
            setError(orderData.error || "User created, but order creation failed.")
          }
        }
      }
      setNewUser(createInitialUserForm())
      setNewUserFormSubmitted(false)
      setIsAddCustomerOpen(false)
      await loadUsers()
    } finally {
      if (waWindow && waWindow.location.href === "about:blank") {
        waWindow.close()
      }
      setCreatingUser(false)
    }
  }

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role)
        ? prev.filter((value) => value !== role)
        : [...prev, role]
    )
  }

  const openAddMeasurement = (user: UserRecord) => {
    setMeasurementTargetUser({ id: user.id, name: user.name })
    setMeasurementForm(createInitialMeasurementForm())
    setIsAddMeasurementOpen(true)
  }

  const addMeasurementForUser = async () => {
    if (!measurementTargetUser) return
    setError("")
    setSuccess("")
    setCreatingMeasurement(true)
    try {
      const measurementData = Object.entries(measurementForm.values).reduce<Record<string, number | string | null>>(
        (acc, [key, rawValue]) => {
          if (!rawValue?.trim()) return acc
          const numeric = Number(rawValue)
          acc[key] = Number.isFinite(numeric) ? numeric : rawValue
          return acc
        },
        {},
      )
      const response = await fetch(`/api/admin/users/${measurementTargetUser.id}/measurements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...measurementForm,
          measurementType: selectedMeasurementService?.measurementType || undefined,
          measurementData,
        }),
      })
      const data = (await response.json().catch(() => ({ error: "Failed to add measurement." }))) as {
        id?: string
        error?: string
      }
      if (!response.ok) {
        setError(data.error || "Failed to add measurement.")
        return
      }

      if (measurementForm.createOrder) {
        const quantity = Math.max(1, Number(measurementForm.quantity) || 1)
        const payloadItem: {
          serviceKey: string
          measurementId: string
          quantity: number
          fabricMode: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
          clothType?: ClothType
          fabricOptionId?: string
          fabricMeters?: number
          fabricImage?: string | null
          notes?: string
        } = {
          serviceKey: measurementForm.serviceKey,
          measurementId: data.id!,
          quantity,
          fabricMode: measurementForm.fabricMode,
          notes: measurementForm.notes,
        }

        if (measurementForm.fabricMode === "WITH_SHOP_FABRIC") {
          if (!measurementForm.fabricOptionId) {
            setError("Select fabric for with-fabric order.")
            return
          }
          const meters = Number(measurementForm.fabricMeters)
          if (!Number.isFinite(meters) || meters <= 0) {
            setError("Enter valid fabric meters.")
            return
          }
          if (selectedMeasurementFabric) {
            const required = meters * quantity
            if (required > selectedMeasurementFabric.stockMeters) {
              setError(`Insufficient stock for ${selectedMeasurementFabric.name}. Required ${required.toFixed(2)}m.`)
              return
            }
          }
          payloadItem.fabricOptionId = measurementForm.fabricOptionId
          payloadItem.fabricMeters = meters
        } else if (measurementForm.fabricMode === "WITH_OWN_FABRIC") {
          if (!measurementForm.clothType) {
            setError("Select cloth type for own fabric order.")
            return
          }
          payloadItem.clothType = measurementForm.clothType as ClothType
          payloadItem.fabricImage = measurementForm.ownFabricImage || null
        } else {
          if (measurementForm.clothType) {
            payloadItem.clothType = measurementForm.clothType as ClothType
          }
        }

        const orderResponse = await fetch("/api/admin/custom-orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: measurementTargetUser.id,
            items: [payloadItem],
          }),
        })
        const orderData = (await orderResponse.json().catch(() => ({ error: "Failed to create order." }))) as { error?: string }
        if (!orderResponse.ok) {
          setError(orderData.error || "Verified measurement added, but order creation failed.")
          return
        }
      }

      setSuccess(
        measurementForm.createOrder
          ? "Verified measurement added and order booked successfully."
          : "Verified measurement added successfully.",
      )
      setIsAddMeasurementOpen(false)
    } finally {
      setCreatingMeasurement(false)
    }
  }

  return (
    <div className="p-4 md:p-8 space-y-6 md:space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-bold">Customers</h1>
        {canAdd ? (
          <Button type="button" onClick={() => setIsAddCustomerOpen(true)}>
            Add Customer
          </Button>
        ) : null}
      </div>

      <Card className="p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name/email/role"
            className="w-full lg:max-w-2xl"
          />
          <Button type="button" variant="outline" onClick={() => setIsFilterModalOpen((prev) => !prev)}>
            Filters
            {activeFiltersCount > 0 ? (
              <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs text-primary-foreground">
                {activeFiltersCount}
              </span>
            ) : null}
          </Button>
          {activeFiltersCount > 0 ? (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear Filters
            </Button>
          ) : null}
          <div className="ml-auto text-sm text-muted-foreground whitespace-nowrap">
            Total Records: <span className="font-medium text-foreground">{totalRecords}</span>
          </div>
        </div>

        <ResponsiveFilterModal
          open={isFilterModalOpen}
          onOpenChange={setIsFilterModalOpen}
          title="Filter Users"
          footer={
            <>
              <Button type="button" size="sm" variant="outline" onClick={clearFilters}>Clear</Button>
              <Button type="button" size="sm" onClick={() => setIsFilterModalOpen(false)}>Done</Button>
            </>
          }
        >
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Status</p>
            <select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}>
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Sort</p>
            <select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={sortBy} onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "name_asc" | "name_desc")}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name_asc">Name A-Z</option>
              <option value="name_desc">Name Z-A</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Date Filter</p>
            <select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={datePreset} onChange={(e) => setDatePreset(e.target.value as DatePreset)}>
              <option value="ALL">All Dates</option>
              <option value="TODAY">Today</option>
              <option value="YESTERDAY">Yesterday</option>
              <option value="THIS_WEEK">This Week</option>
              <option value="LAST_WEEK">Last Week</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </div>
          {datePreset === "CUSTOM" ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Custom Date Range</p>
              <div className="grid grid-cols-2 gap-2">
                <DatePicker value={customFromDate} onChange={setCustomFromDate} placeholder="From date" />
                <DatePicker value={customToDate} onChange={setCustomToDate} placeholder="To date" />
              </div>
            </div>
          ) : null}
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <p className="text-xs font-medium text-muted-foreground">Roles (Multi Select)</p>
            <div className="flex flex-wrap gap-3 rounded-md border bg-background/60 p-2.5">
              {roleOptions.map((role) => (
                <label key={role} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={selectedRoles.includes(role)} onChange={() => toggleRole(role)} />
                  <span>{role}</span>
                </label>
              ))}
            </div>
          </div>
        </ResponsiveFilterModal>

        {selectedRowIds.length > 0 && canBulk ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-sm">
            <div className="font-medium text-foreground">
              Selected: <span className="font-semibold">{selectedRowIds.length}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canEdit ? (
                <>
                  <Button type="button" size="sm" variant="outline" onClick={() => void runBulk("to-tailor")} disabled={bulkActionLoading !== null}>
                    {bulkActionLoading === "to-tailor" ? "Updating..." : "Set Tailor"}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => void runBulk("to-customer")} disabled={bulkActionLoading !== null}>
                    {bulkActionLoading === "to-customer" ? "Updating..." : "Set Customer"}
                  </Button>
                </>
              ) : null}
              {canDelete ? (
                <Button type="button" size="sm" variant="destructive" onClick={() => void runBulk("delete")} disabled={bulkActionLoading !== null}>
                  {bulkActionLoading === "delete" ? "Deleting..." : "Delete Selected"}
                </Button>
              ) : null}
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedRowIds([])} disabled={bulkActionLoading !== null}>
                Clear Selection
              </Button>
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-md border p-3">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="grid grid-cols-12 gap-2 border-b py-3 last:border-b-0">
                <Skeleton className="col-span-1 h-5 w-5 rounded-sm" />
                <Skeleton className="col-span-2 h-5 w-24" />
                <Skeleton className="col-span-2 h-5 w-28" />
                <Skeleton className="col-span-1 h-5 w-16" />
                <Skeleton className="col-span-1 h-5 w-16" />
                <Skeleton className="col-span-1 h-5 w-16" />
                <Skeleton className="col-span-1 h-5 w-16" />
                <Skeleton className="col-span-1 h-5 w-20" />
                <Skeleton className="col-span-2 h-8 w-24 justify-self-end" />
              </div>
            ))}
          </div>
        ) : totalRecords === 0 ? (
          <Empty className="border-0 p-10">
            <EmptyHeader>
              <EmptyTitle>No users found</EmptyTitle>
              <EmptyDescription>Try changing filters or search terms.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canBulk ? (
                      <TableHead className="w-10">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleSelectAllPageRows}
                          aria-label="Select all rows on current page"
                        />
                      </TableHead>
                    ) : null}
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>DOB</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                    {canBulk ? <TableHead className="text-right">Actions</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedUsers.map((user) => (
                    <TableRow
                      key={user.id}
                      className={canEdit ? "cursor-pointer" : undefined}
                      onClick={(e) => {
                        if (!canEdit) return
                        if ((e.target as HTMLElement).closest("button,a,input,select,[role='menuitem']")) return
                        router.push(`/admin/users/${user.id}`)
                      }}
                    >
                      {canBulk ? (
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={selectedRowIds.includes(user.id)}
                            onClick={(event) => event.stopPropagation()}
                            onChange={() => toggleRowSelection(user.id)}
                            aria-label={`Select row for ${user.name}`}
                          />
                        </TableCell>
                      ) : null}
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>{user.phone || "-"}</TableCell>
                      <TableCell className="whitespace-nowrap">{user.dateOfBirth ? formatDisplayDate(user.dateOfBirth) : "-"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {normalizeUserRoles(user.role, user.roles).map((r) => (
                            <Badge key={r} variant={r === user.role ? "outline" : "secondary"}>
                              {ROLE_LABELS[r] ?? r}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.status === "active" ? "default" : "secondary"}>{user.status}</Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatDisplayDate(user.createdAt)}</TableCell>
                      {canBulk ? (
                        <TableCell>
                          <div className="flex items-center justify-end">
                            <RowActionsMenu
                            loading={actingRowId === user.id}
                            items={[
                              ...(canEdit
                                ? [
                                    {
                                      label: "Edit Roles",
                                      onSelect: () => openEditRolesDialog(user),
                                    },
                                    {
                                      label: "Book Custom Order",
                                      onSelect: () => router.push(`/admin/custom-orders/create?customerId=${user.id}`),
                                    },
                                    {
                                      label: user.role === "TAILOR" ? "Set Customer" : "Set Tailor",
                                      onSelect: () => void runSingle(user.id, user.role === "TAILOR" ? "to-customer" : "to-tailor"),
                                    },
                                    ...(normalizeUserRoles(user.role, user.roles).includes("CUSTOMER")
                                      ? [
                                          {
                                            label: "Add Measurement",
                                            onSelect: () => openAddMeasurement(user),
                                          },
                                        ]
                                      : []),
                                  ]
                                : []),
                              ...(canDelete
                                ? [
                                    {
                                      label: "Delete",
                                      onSelect: () => void runSingle(user.id, "delete"),
                                      destructive: true,
                                      separatorBefore: canEdit,
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </div>
                      </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <span>Rows per page</span>
                <select
                  className="h-9 rounded-md border bg-background"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Page {safeCurrentPage} of {totalPages}</span>
                <Button type="button" variant="outline" size="sm" onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))} disabled={safeCurrentPage <= 1}>
                  Previous
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))} disabled={safeCurrentPage >= totalPages}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Sheet
        open={isAddCustomerOpen}
        onOpenChange={(open) => {
          setIsAddCustomerOpen(open)
          if (!open) {
            setNewUser(createInitialUserForm())
            setNewUserFormSubmitted(false)
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-0">
          <SheetHeader>
            <SheetTitle>Add Customer</SheetTitle>
            <SheetDescription>Create a customer account. Fields marked with * are required.</SheetDescription>
          </SheetHeader>

          <div className="grid grid-cols-1 gap-3 px-4 pb-4">
            {error ? <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
            <div className="space-y-1">
              <label htmlFor="add-user-name" className="text-sm font-medium">
                Full Name <span className="text-destructive">*</span>
              </label>
              <Input
                id="add-user-name"
                placeholder="Full name"
                aria-invalid={!isNewUserNameValid && (Boolean(newUser.name) || newUserFormSubmitted)}
                value={newUser.name}
                onChange={(e) => setNewUser((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            {!isNewUserNameValid && (newUser.name || newUserFormSubmitted) ? <p className="text-xs text-red-600">Name is required (min 2 characters)</p> : null}
            <div className="space-y-1">
              <label htmlFor="add-user-email" className="text-sm font-medium">
                Email <span className="text-destructive">*</span>
              </label>
              <Input
                id="add-user-email"
                type="email"
                placeholder="Email"
                aria-invalid={!isNewUserEmailValid && (Boolean(newUser.email) || newUserFormSubmitted)}
                value={newUser.email}
                onChange={(e) => setNewUser((prev) => ({ ...prev, email: e.target.value }))}
              />
            </div>
            {!isNewUserEmailValid && (newUser.email || newUserFormSubmitted) ? <p className="text-xs text-red-600">Valid email is required</p> : null}
            <div className="space-y-1">
              <label htmlFor="add-user-phone" className="text-sm font-medium">
                Phone <span className="text-destructive">*</span>
              </label>
              <PhoneInputWithContact
                id="add-user-phone"
                value={newUser.phone}
                placeholder="Indian mobile (e.g. 9876543210)"
                onChange={(phone) => setNewUser((prev) => ({ ...prev, phone }))}
                onContactPicked={({ name }) => {
                  if (!name) return
                  setNewUser((prev) => (prev.name.trim() ? prev : { ...prev, name }))
                }}
              />
            </div>
            {!isNewUserPhoneValid && (newUser.phone || newUserFormSubmitted) ? (
              <p className="text-xs text-red-600">Valid 10-digit Indian mobile is required (starts with 6-9)</p>
            ) : null}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Assigned Roles (Multi-select) <span className="text-destructive">*</span>
              </label>
              <div className="flex flex-wrap gap-2 rounded-md border p-2.5">
                {ALL_ROLES.map((r) => {
                  const selected = newUser.roles.includes(r)
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() =>
                        setNewUser((prev) => {
                          const exists = prev.roles.includes(r)
                          if (exists && prev.roles.length === 1) {
                            toast.error("Select at least one role.")
                            return prev
                          }
                          const nextRoles = exists ? prev.roles.filter((x) => x !== r) : [...prev.roles, r]
                          return {
                            ...prev,
                            roles: nextRoles,
                            role: nextRoles.includes("CUSTOMER") ? "CUSTOMER" : nextRoles[0],
                          }
                        })
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {ROLE_LABELS[r]}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Date Of Birth (Optional)</label>
              <DatePicker
                value={newUser.dateOfBirth}
                onChange={(value) => setNewUser((prev) => ({ ...prev, dateOfBirth: value }))}
                placeholder="Date of birth"
              />
            </div>
            {!isNewUserDobValid && newUserFormSubmitted ? <p className="text-xs text-red-600">Invalid date of birth</p> : null}

            {!newUser.addAddress ? (
              <div className="rounded-md border border-dashed p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Address is optional while creating user.</p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setNewUser((prev) => ({ ...prev, addAddress: true }))}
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
                    <Button type="button" variant="outline" size="sm" onClick={() => void autofillAddressFromLocation()} disabled={newUser.autoLocating}>
                      {newUser.autoLocating ? "Detecting..." : "Use Current Location"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setNewUser((prev) => ({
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
                  <label htmlFor="add-user-street" className="text-sm font-medium">Street</label>
                  <Input id="add-user-street" placeholder="Street" value={newUser.street} onChange={(e) => setNewUser((prev) => ({ ...prev, street: e.target.value }))} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="add-user-city" className="text-sm font-medium">City</label>
                    <Input id="add-user-city" placeholder="City" value={newUser.city} onChange={(e) => setNewUser((prev) => ({ ...prev, city: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="add-user-state" className="text-sm font-medium">State</label>
                    <Input id="add-user-state" placeholder="State" value={newUser.state} onChange={(e) => setNewUser((prev) => ({ ...prev, state: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="add-user-postal" className="text-sm font-medium">PIN Code</label>
                    <Input
                      id="add-user-postal"
                      placeholder="PIN code"
                      inputMode="numeric"
                      maxLength={6}
                      value={newUser.postalCode}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 6)
                        setNewUser((prev) => ({ ...prev, postalCode: digitsOnly }))
                        if (digitsOnly.length === 6) {
                          void updateAddressFromPostalCode(digitsOnly)
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="add-user-country" className="text-sm font-medium">Country</label>
                    <Input id="add-user-country" placeholder="Country" value={newUser.country} onChange={(e) => setNewUser((prev) => ({ ...prev, country: e.target.value }))} />
                  </div>
                </div>
                {!isNewUserStreetValid && newUserFormSubmitted ? <p className="text-xs text-red-600">Street is required</p> : null}
                {!isNewUserCityValid && newUserFormSubmitted ? <p className="text-xs text-red-600">City is required</p> : null}
                {!isNewUserStateValid && newUserFormSubmitted ? <p className="text-xs text-red-600">State is required</p> : null}
                {!isNewUserPostalValid && newUserFormSubmitted ? <p className="text-xs text-red-600">PIN code must be 6 digits</p> : null}
                {!isNewUserCountryValid && newUserFormSubmitted ? <p className="text-xs text-red-600">Country is required</p> : null}
              </div>
            )}

            {newUser.roles.includes("CUSTOMER") ? (
              <div className="space-y-3 rounded-md border p-3">
                {!newUser.measurementEnabled ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">You can attach a verified measurement profile now.</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setNewUser((prev) => ({ ...prev, measurementEnabled: true }))}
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
                          setNewUser((prev) => ({
                            ...prev,
                            measurementEnabled: false,
                            measurementServiceKey: "",
                            measurementName: "",
                            measurementNotes: "",
                            measurementValues: {},
                            bookOrderAfterMeasurement: false,
                            orderQuantity: "1",
                            orderFabricMode: "WITHOUT_FABRIC",
                            orderClothType: "",
                            orderFabricOptionId: "",
                            orderFabricMeters: "1",
                            orderOwnFabricImage: "",
                          }))
                        }
                      >
                        Remove Measurement
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="add-user-measurement-service" className="text-sm font-medium">Stitching Service</label>
                      <SearchableSelect
                        id="add-user-measurement-service"
                        value={newUser.measurementServiceKey}
                        onValueChange={(value) => {
                          const selected = serviceOptions.find((service) => service.key === value)
                          setNewUser((prev) => ({
                            ...prev,
                            measurementServiceKey: value,
                            measurementValues: {},
                            measurementName: prev.measurementName || `${selected?.name || "Measurement"} - Admin Verified`,
                          }))
                        }}
                        options={stitchingServiceSelectOptions}
                        placeholder="Select stitching option"
                        searchPlaceholder="Search services..."
                        emptyLabel="No stitching service found."
                        disabled={loadingServices}
                      />
                    </div>
                    {!newUser.measurementServiceKey && newUserFormSubmitted ? <p className="text-xs text-red-600">Select stitching option for measurement</p> : null}
                    <div className="space-y-1">
                      <label htmlFor="add-user-measurement-name" className="text-sm font-medium">Measurement Profile Name</label>
                      <Input
                        id="add-user-measurement-name"
                        placeholder="Measurement profile name"
                        value={newUser.measurementName}
                        onChange={(e) => setNewUser((prev) => ({ ...prev, measurementName: e.target.value }))}
                      />
                    </div>
                    {!newUser.measurementName.trim() && newUserFormSubmitted ? <p className="text-xs text-red-600">Measurement profile name is required</p> : null}

                    {selectedNewUserMeasurementFields.length > 0 ? (
                      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_280px]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {selectedNewUserMeasurementFields.map((field) => (
                            <div key={field.key} className="space-y-2">
                              <label className="text-xs font-medium text-muted-foreground">
                                {field.label}{field.unit ? ` (${field.unit})` : ""}
                              </label>
                              {field.image ? (
                                <img src={field.image} alt={field.label} className="h-20 w-full rounded border object-cover" />
                              ) : null}
                              <Input
                                type="number"
                                inputMode="decimal"
                                placeholder={`Enter ${field.label}`}
                                value={newUser.measurementValues[field.key] || ""}
                                onChange={(e) => setNewUserMeasurementValue(field.key, e.target.value)}
                              />
                            </div>
                          ))}
                        </div>
                        <MeasurementGuidePanel
                          measurementType={selectedNewUserService?.measurementType}
                          imageSrc={selectedNewUserService?.measurementGuideImage}
                          fields={selectedNewUserMeasurementFields}
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {loadingServices ? "Loading stitching options..." : "Select stitching option to load measurement fields."}
                      </p>
                    )}

                    <div className="space-y-1">
                      <label htmlFor="add-user-measurement-notes" className="text-sm font-medium">Measurement Notes</label>
                      <Input
                        id="add-user-measurement-notes"
                        placeholder="Measurement notes"
                        value={newUser.measurementNotes}
                        onChange={(e) => setNewUser((prev) => ({ ...prev, measurementNotes: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-3 rounded-md border p-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={newUser.bookOrderAfterMeasurement}
                          onChange={(e) => setNewUser((prev) => ({ ...prev, bookOrderAfterMeasurement: e.target.checked }))}
                        />
                        Book order after creating this user
                      </label>
                      {newUser.bookOrderAfterMeasurement ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label htmlFor="add-user-order-quantity" className="text-sm font-medium">Quantity</label>
                              <Input
                                id="add-user-order-quantity"
                                type="number"
                                min={1}
                                placeholder="Quantity"
                                value={newUser.orderQuantity}
                                onChange={(e) => setNewUser((prev) => ({ ...prev, orderQuantity: e.target.value }))}
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="add-user-order-fabric-mode" className="text-sm font-medium">Fabric Mode</label>
                              <select
                                id="add-user-order-fabric-mode"
                                className="h-10 w-full rounded-md border bg-background px-3"
                                value={newUser.orderFabricMode}
                                onChange={(e) =>
                                  setNewUser((prev) => ({
                                    ...prev,
                                    orderFabricMode: e.target.value as "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC",
                                    orderFabricOptionId: "",
                                    orderFabricMeters: "1",
                                  }))
                                }
                              >
                                <option value="WITHOUT_FABRIC">Without Fabric</option>
                                <option value="WITH_OWN_FABRIC">With Own Fabric</option>
                                <option value="WITH_SHOP_FABRIC">With Fabric From Us</option>
                              </select>
                            </div>
                          </div>
                          {newUser.orderFabricMode !== "WITH_SHOP_FABRIC" ? (
                            <div className="space-y-1">
                              <label htmlFor="add-user-order-cloth-type" className="text-sm font-medium">Cloth Type</label>
                              <select
                                id="add-user-order-cloth-type"
                                className="h-10 w-full rounded-md border bg-background px-3"
                                value={newUser.orderClothType}
                                onChange={(e) => setNewUser((prev) => ({ ...prev, orderClothType: e.target.value }))}
                              >
                                <option value="">Select cloth type</option>
                                {CLOTH_TYPE_OPTIONS.map((item) => (
                                  <option key={item.value} value={item.value}>
                                    {item.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : null}
                          {newUser.orderFabricMode === "WITH_OWN_FABRIC" ? (
                            <div className="space-y-1">
                              <label htmlFor="add-user-order-own-fabric-image" className="text-sm font-medium">Own Fabric Image URL</label>
                              <Input
                                id="add-user-order-own-fabric-image"
                                placeholder="Own fabric image URL (optional)"
                                value={newUser.orderOwnFabricImage}
                                onChange={(e) => setNewUser((prev) => ({ ...prev, orderOwnFabricImage: e.target.value }))}
                              />
                            </div>
                          ) : null}
                          {newUser.orderFabricMode === "WITH_SHOP_FABRIC" ? (
                            <div className="space-y-3">
                              <div className="space-y-2">
                                <label htmlFor="add-user-order-fabric-option" className="text-sm font-medium">Select Fabric</label>
                                <SearchableSelect
                                  id="add-user-order-fabric-option"
                                  value={newUser.orderFabricOptionId}
                                  onValueChange={(value) => setNewUser((prev) => ({ ...prev, orderFabricOptionId: value }))}
                                  options={fabricSelectOptions}
                                  placeholder="Select fabric option"
                                  searchPlaceholder="Search fabrics..."
                                  emptyLabel="No fabric found."
                                  disabled={loadingFabrics}
                                />
                              </div>
                              <div className="space-y-1">
                                <label htmlFor="add-user-order-fabric-meters" className="text-sm font-medium">Required Meters</label>
                                <Input
                                  id="add-user-order-fabric-meters"
                                  type="number"
                                  min={0.1}
                                  step={0.1}
                                  placeholder="Required meters"
                                  value={newUser.orderFabricMeters}
                                  onChange={(e) => setNewUser((prev) => ({ ...prev, orderFabricMeters: e.target.value }))}
                                />
                              </div>
                              {selectedNewUserFabric ? (
                                <div className="rounded-md border p-3 space-y-3">
                                  <div className="flex items-start gap-3">
                                    {selectedNewUserFabric.image ? (
                                      <img
                                        src={selectedNewUserFabric.image}
                                        alt={selectedNewUserFabric.name}
                                        className="h-20 w-20 rounded border object-cover flex-shrink-0"
                                      />
                                    ) : (
                                      <div className="h-20 w-20 rounded border bg-muted flex-shrink-0 flex items-center justify-center">
                                        <span className="text-xs text-muted-foreground">No image</span>
                                      </div>
                                    )}
                                    <div className="flex-1">
                                      <h4 className="font-medium text-sm">{selectedNewUserFabric.name}</h4>
                                      <p className="text-xs text-muted-foreground mt-1">
                                        Type: {selectedNewUserFabric.clothType}
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        Price: Rs. {selectedNewUserFabric.sellRatePerMeter}/meter
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        Available Stock: {selectedNewUserFabric.stockMeters.toFixed(2)}m
                                      </p>
                                      {selectedNewUserFabric.description ? (
                                        <p className="text-xs text-muted-foreground mt-1">
                                          {selectedNewUserFabric.description}
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-xs text-muted-foreground">
                                  {loadingFabrics ? "Loading fabrics..." : "Select fabric to preview details."}
                                </p>
                              )}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>

          <SheetFooter className="px-4 pb-4">
            <div className="flex w-full justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="min-w-32"
              onClick={() => {
                setIsAddCustomerOpen(false)
                setNewUser(createInitialUserForm())
                setNewUserFormSubmitted(false)
              }}
              disabled={creatingUser}
            >
              Cancel
            </Button>
            <Button type="button" size="lg" className="min-w-40" onClick={createUser} disabled={creatingUser}>
              {creatingUser ? <><Spinner className="mr-2" />Creating...</> : "Create User"}
            </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(createdCredentials)}
        onOpenChange={(open) => {
          if (!open) setCreatedCredentials(null)
        }}
      >
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-lg overflow-hidden bg-background">
          <DialogHeader className="min-w-0">
            <DialogTitle>User Credentials &amp; WhatsApp</DialogTitle>
            <DialogDescription className="break-words">
              {createdCredentials?.whatsappSent
                ? `WhatsApp credentials were sent automatically from ${createdCredentials.whatsappSender} to ${createdCredentials.phone}.`
                : `Share login details on WhatsApp (from ${createdCredentials?.whatsappSender || "9970538195"} to ${createdCredentials?.phone || ""}). User will be asked to change password on first login.`}
            </DialogDescription>
          </DialogHeader>
          {createdCredentials ? (
            <div className="min-w-0 w-full space-y-3 rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="min-w-0 space-y-1">
                <span className="block text-xs text-muted-foreground">Normal Login URL</span>
                <a
                  href={createdCredentials.loginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full break-all rounded border bg-background px-2 py-1 font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                >
                  {createdCredentials.loginUrl}
                </a>
              </div>
              <div className="min-w-0 space-y-1">
                <span className="block text-xs text-muted-foreground">Auto-Fill Login URL</span>
                <a
                  href={createdCredentials.embeddedLoginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full break-all rounded border bg-background px-2 py-1 font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                >
                  {createdCredentials.embeddedLoginUrl}
                </a>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-muted-foreground">Email Delivery</span>
                <span className="text-xs font-medium">
                  {createdCredentials.emailSent ? "Sent automatically" : "SMTP not configured"}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Username / Email</span>
                <span className="break-all font-mono text-xs font-medium">{createdCredentials.email}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Default Password</span>
                <span className="rounded bg-background px-2 py-0.5 font-mono text-xs font-semibold">
                  {createdCredentials.defaultPassword}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">User Phone</span>
                <span className="font-mono text-xs">{createdCredentials.phone}</span>
              </div>
            </div>
          ) : null}
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!createdCredentials) return
                const text = [
                  `Quick Auto-Fill Login: ${createdCredentials.embeddedLoginUrl}`,
                  `Normal Login URL: ${createdCredentials.loginUrl}`,
                  `Email: ${createdCredentials.email}`,
                  `Default Password: ${createdCredentials.defaultPassword}`,
                ].join("\n")
                navigator.clipboard?.writeText(text)
                setCopiedCredentials(true)
              }}
            >
              {copiedCredentials ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
              {copiedCredentials ? "Copied" : "Copy Credentials"}
            </Button>
            {createdCredentials?.whatsappUrl ? (
              <Button
                type="button"
                className="bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                onClick={() => {
                  window.open(createdCredentials.whatsappUrl, "_blank", "noopener,noreferrer")
                }}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Send Credentials on WhatsApp
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet
        open={isAddMeasurementOpen}
        onOpenChange={(open) => {
          setIsAddMeasurementOpen(open)
          if (!open) {
            setMeasurementForm(createInitialMeasurementForm())
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto p-0">
          <SheetHeader>
            <SheetTitle>Add Verified Measurement</SheetTitle>
            <SheetDescription>
              Add admin-verified measurement for {measurementTargetUser?.name || "customer"}.
            </SheetDescription>
          </SheetHeader>

          <div className="grid grid-cols-1 gap-3 px-4 pb-4">
            <div className="space-y-2">
              <label htmlFor="add-measurement-service" className="text-sm font-medium">Stitching Service</label>
              <SearchableSelect
                id="add-measurement-service"
                value={measurementForm.serviceKey}
                onValueChange={(value) => {
                  const selected = serviceOptions.find((service) => service.key === value)
                  setMeasurementForm((prev) => ({
                    ...prev,
                    serviceKey: value,
                    values: {},
                    name: prev.name || `${selected?.name || "Measurement"} - Admin Verified`,
                  }))
                }}
                options={stitchingServiceSelectOptions}
                placeholder="Select stitching option"
                searchPlaceholder="Search services..."
                emptyLabel="No stitching service found."
                disabled={loadingServices}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="add-measurement-profile-name" className="text-sm font-medium">Measurement Profile Name</label>
              <Input
                id="add-measurement-profile-name"
                placeholder="Measurement profile name"
                value={measurementForm.name}
                onChange={(e) => setMeasurementForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            {selectedMeasurementFields.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_260px]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedMeasurementFields.map((field) => (
                    <div key={field.key} className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground">
                        {field.label}{field.unit ? ` (${field.unit})` : ""}
                      </label>
                      {field.image ? (
                        <img src={field.image} alt={field.label} className="h-20 w-full rounded border object-cover" />
                      ) : null}
                      <Input
                        type="number"
                        inputMode="decimal"
                        placeholder={`Enter ${field.label}`}
                        value={measurementForm.values[field.key] || ""}
                        onChange={(e) => setMeasurementValue(field.key, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                <MeasurementGuidePanel
                  measurementType={selectedMeasurementService?.measurementType}
                  imageSrc={selectedMeasurementService?.measurementGuideImage}
                  fields={selectedMeasurementFields}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {loadingServices ? "Loading stitching options..." : "Select stitching option to load measurement fields."}
              </p>
            )}
            <div className="space-y-1">
              <label htmlFor="add-measurement-notes" className="text-sm font-medium">Notes</label>
              <Input
                id="add-measurement-notes"
                placeholder="Notes"
                value={measurementForm.notes}
                onChange={(e) => setMeasurementForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </div>
            <div className="space-y-3 rounded-md border p-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={measurementForm.createOrder}
                  onChange={(e) =>
                    setMeasurementForm((prev) => ({
                      ...prev,
                      createOrder: e.target.checked,
                    }))
                  }
                />
                Book order now with this measurement
              </label>
              {measurementForm.createOrder ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="add-measurement-order-quantity" className="text-sm font-medium">Quantity</label>
                      <Input
                        id="add-measurement-order-quantity"
                        type="number"
                        min={1}
                        placeholder="Quantity"
                        value={measurementForm.quantity}
                        onChange={(e) => setMeasurementForm((prev) => ({ ...prev, quantity: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="add-measurement-order-fabric-mode" className="text-sm font-medium">Fabric Mode</label>
                      <select
                        id="add-measurement-order-fabric-mode"
                        className="h-10 w-full rounded-md border bg-background px-3"
                        value={measurementForm.fabricMode}
                        onChange={(e) =>
                          setMeasurementForm((prev) => ({
                            ...prev,
                            fabricMode: e.target.value as "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC",
                            fabricOptionId: "",
                            fabricMeters: "1",
                            ownFabricImage: "",
                          }))
                        }
                      >
                        <option value="WITHOUT_FABRIC">Without Fabric</option>
                        <option value="WITH_OWN_FABRIC">With Own Fabric</option>
                        <option value="WITH_SHOP_FABRIC">With Fabric From Us</option>
                      </select>
                    </div>
                  </div>

                  {measurementForm.fabricMode !== "WITH_SHOP_FABRIC" ? (
                    <div className="space-y-1">
                      <label htmlFor="add-measurement-order-cloth-type" className="text-sm font-medium">Cloth Type</label>
                      <select
                        id="add-measurement-order-cloth-type"
                        className="h-10 w-full rounded-md border bg-background px-3"
                        value={measurementForm.clothType}
                        onChange={(e) => setMeasurementForm((prev) => ({ ...prev, clothType: e.target.value }))}
                      >
                        <option value="">Select cloth type</option>
                        {CLOTH_TYPE_OPTIONS.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {measurementForm.fabricMode === "WITH_OWN_FABRIC" ? (
                    <div className="space-y-1">
                      <label htmlFor="add-measurement-order-own-fabric-image" className="text-sm font-medium">Own Fabric Image URL</label>
                      <Input
                        id="add-measurement-order-own-fabric-image"
                        placeholder="Own fabric image URL (optional)"
                        value={measurementForm.ownFabricImage}
                        onChange={(e) => setMeasurementForm((prev) => ({ ...prev, ownFabricImage: e.target.value }))}
                      />
                    </div>
                  ) : null}

                  {measurementForm.fabricMode === "WITH_SHOP_FABRIC" ? (
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <label htmlFor="add-measurement-order-fabric-option" className="text-sm font-medium">Select Fabric</label>
                        <SearchableSelect
                          id="add-measurement-order-fabric-option"
                          value={measurementForm.fabricOptionId}
                          onValueChange={(value) => setMeasurementForm((prev) => ({ ...prev, fabricOptionId: value }))}
                          options={fabricSelectOptions}
                          placeholder="Select fabric option"
                          searchPlaceholder="Search fabrics..."
                          emptyLabel="No fabric found."
                          disabled={loadingFabrics}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="add-measurement-order-fabric-meters" className="text-sm font-medium">Required Meters</label>
                        <Input
                          id="add-measurement-order-fabric-meters"
                          type="number"
                          min={0.1}
                          step={0.1}
                          placeholder="Required meters"
                          value={measurementForm.fabricMeters}
                          onChange={(e) => setMeasurementForm((prev) => ({ ...prev, fabricMeters: e.target.value }))}
                        />
                      </div>
                      {selectedMeasurementFabric ? (
                        <div className="rounded-md border p-3 space-y-3">
                          <div className="flex items-start gap-3">
                            {selectedMeasurementFabric.image ? (
                              <img
                                src={selectedMeasurementFabric.image}
                                alt={selectedMeasurementFabric.name}
                                className="h-20 w-20 rounded border object-cover flex-shrink-0"
                              />
                            ) : (
                              <div className="h-20 w-20 rounded border bg-muted flex-shrink-0 flex items-center justify-center">
                                <span className="text-xs text-muted-foreground">No image</span>
                              </div>
                            )}
                            <div className="flex-1">
                              <h4 className="font-medium text-sm">{selectedMeasurementFabric.name}</h4>
                              <p className="text-xs text-muted-foreground mt-1">
                                Type: {selectedMeasurementFabric.clothType}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Price: Rs. {selectedMeasurementFabric.sellRatePerMeter}/meter
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Available Stock: {selectedMeasurementFabric.stockMeters.toFixed(2)}m
                              </p>
                              {selectedMeasurementFabric.description ? (
                                <p className="text-xs text-muted-foreground mt-1">
                                  {selectedMeasurementFabric.description}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {loadingFabrics ? "Loading fabrics..." : "Select fabric to preview details."}
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <SheetFooter className="px-4 pb-4">
            <div className="flex w-full justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsAddMeasurementOpen(false)
                setMeasurementForm(createInitialMeasurementForm())
              }}
              disabled={creatingMeasurement}
            >
              Cancel
            </Button>
            <Button type="button" onClick={addMeasurementForUser} disabled={!canCreateMeasurement}>
              {creatingMeasurement ? <><Spinner className="mr-2" />Saving...</> : "Save Verified Measurement"}
            </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(editRolesTarget)} onOpenChange={(next) => (!next ? setEditRolesTarget(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Roles — {editRolesTarget?.name}</DialogTitle>
            <DialogDescription>
              Assign one or more roles to this user. Permissions from all selected roles will be combined.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2 py-2">
            {ALL_ROLES.map((r) => {
              const selected = editRolesSelection.includes(r)
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() =>
                    setEditRolesSelection((prev) => {
                      const exists = prev.includes(r)
                      if (exists && prev.length === 1) {
                        toast.error("Select at least one role.")
                        return prev
                      }
                      return exists ? prev.filter((x) => x !== r) : [...prev, r]
                    })
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {ROLE_LABELS[r]}
                </button>
              )
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditRolesTarget(null)} disabled={savingRoles}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void saveEditedRoles()} disabled={savingRoles || editRolesSelection.length === 0}>
              {savingRoles ? <><Spinner className="mr-2" />Saving...</> : "Save Roles"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
