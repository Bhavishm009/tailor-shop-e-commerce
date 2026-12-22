"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PhoneInputWithContact } from "@/components/ui/phone-input-with-contact"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ResponsiveFilterModal } from "@/components/ui/responsive-filter-modal"
import { RowActionsMenu } from "@/components/admin/row-actions-menu"
import { DatePicker } from "@/components/ui/date-picker"
import { ALL_ROLES, BUSINESS_ROLES, normalizeUserRoles, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDate } from "@/lib/date-format"
import { toast } from "sonner"
import { Check, Copy, KeyRound, MessageCircle, Plus } from "lucide-react"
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

type StaffUser = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: AppRole
  roles?: AppRole[]
  createdAt: string
}

type DatePreset = "ALL" | "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS" | "CUSTOM"

type CredentialsModalData = {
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
}

export default function AdminRolesPage() {
  const { can } = usePermissions()
  const canAdd = can("roles_permissions", "add")
  const canEdit = can("roles_permissions", "edit")
  const canDelete = can("roles_permissions", "delete")

  const [users, setUsers] = useState<StaffUser[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedRoles, setSelectedRoles] = useState<AppRole[]>([])
  const [datePreset, setDatePreset] = useState<DatePreset>("ALL")
  const [customFromDate, setCustomFromDate] = useState("")
  const [customToDate, setCustomToDate] = useState("")
  const [isFilterOpen, setIsFilterOpen] = useState(false)

  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formName, setFormName] = useState("")
  const [formEmail, setFormEmail] = useState("")
  const [formPhone, setFormPhone] = useState("")
  const [formRoles, setFormRoles] = useState<AppRole[]>(["TAILOR"])
  const [formPassword, setFormPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [actingId, setActingId] = useState<string | null>(null)
  const [generatingPassword, setGeneratingPassword] = useState(false)

  const [credentialsModal, setCredentialsModal] = useState<CredentialsModalData | null>(null)
  const [copiedCreds, setCopiedCreds] = useState(false)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/roles", { cache: "no-store" })
      if (res.ok) {
        setUsers((await res.json()) as StaffUser[])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

    return users.filter((u) => {
      const userRoles = normalizeUserRoles(u.role, u.roles)
      if (q) {
        const match =
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone || "").toLowerCase().includes(q) ||
          userRoles.some((r) => ROLE_LABELS[r].toLowerCase().includes(q) || r.toLowerCase().includes(q))
        if (!match) return false
      }

      if (selectedRoles.length > 0 && !selectedRoles.some((r) => userRoles.includes(r))) {
        return false
      }

      const createdTs = new Date(u.createdAt).getTime()
      if (datePreset === "TODAY" && createdTs < startOfToday) return false
      if (datePreset === "LAST_7_DAYS" && createdTs < startOfToday - 6 * 86400000) return false
      if (datePreset === "LAST_30_DAYS" && createdTs < startOfToday - 29 * 86400000) return false
      if (datePreset === "CUSTOM") {
        if (customFromDate) {
          const fromTs = new Date(`${customFromDate}T00:00:00`).getTime()
          if (createdTs < fromTs) return false
        }
        if (customToDate) {
          const toTs = new Date(`${customToDate}T23:59:59`).getTime()
          if (createdTs > toTs) return false
        }
      }
      return true
    })
  }, [users, search, selectedRoles, datePreset, customFromDate, customToDate])

  useEffect(() => {
    setCurrentPage(1)
  }, [search, selectedRoles, datePreset, customFromDate, customToDate, pageSize])

  const totalRecords = filteredUsers.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedUsers = filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize)

  const activeFiltersCount = selectedRoles.length + (datePreset !== "ALL" ? 1 : 0)

  const clearFilters = () => {
    setSearch("")
    setSelectedRoles([])
    setDatePreset("ALL")
    setCustomFromDate("")
    setCustomToDate("")
  }

  const toggleRoleFilter = (role: AppRole) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    )
  }

  const openCreateSheet = () => {
    setEditingId(null)
    setFormName("")
    setFormEmail("")
    setFormPhone("")
    setFormRoles(["TAILOR"])
    setFormPassword("")
    setSheetOpen(true)
  }

  const openEditSheet = (user: StaffUser) => {
    setEditingId(user.id)
    setFormName(user.name)
    setFormEmail(user.email)
    setFormPhone(user.phone || "")
    setFormRoles(normalizeUserRoles(user.role, user.roles))
    setFormPassword("")
    setSheetOpen(true)
  }

  const toggleFormRole = (role: AppRole) => {
    setFormRoles((prev) => {
      const exists = prev.includes(role)
      if (exists && prev.length === 1) {
        toast.error("Select at least one role.")
        return prev
      }
      return exists ? prev.filter((r) => r !== role) : [...prev, role]
    })
  }

  const handleCredentialsResponse = (
    payload: {
      name?: string
      email?: string
      phone?: string | null
      defaultPassword?: string
      loginUrl?: string
      embeddedLoginUrl?: string
      emailSent?: boolean
      whatsappUrl?: string
      whatsappMobileUrl?: string
      whatsappSent?: boolean
      whatsappSender?: string
    },
    waWindow: Window | null,
  ) => {
    const isMobileDevice =
      typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    const targetWhatsappUrl = isMobileDevice
      ? payload.whatsappMobileUrl || payload.whatsappUrl || ""
      : payload.whatsappUrl || payload.whatsappMobileUrl || ""

    if (targetWhatsappUrl && !payload.whatsappSent && waWindow && !waWindow.closed) {
      waWindow.location.href = targetWhatsappUrl
      waWindow.focus()
    } else if (waWindow && !waWindow.closed) {
      waWindow.close()
    }

    if (payload.defaultPassword) {
      setCredentialsModal({
        name: payload.name || formName,
        email: payload.email || formEmail,
        phone: payload.phone || formPhone || "",
        defaultPassword: payload.defaultPassword,
        loginUrl: payload.loginUrl || `${window.location.origin}/login`,
        embeddedLoginUrl: payload.embeddedLoginUrl || `${window.location.origin}/login`,
        emailSent: Boolean(payload.emailSent),
        whatsappUrl: targetWhatsappUrl,
        whatsappSent: Boolean(payload.whatsappSent),
        whatsappSender: payload.whatsappSender || "9970538195",
      })
      setCopiedCreds(false)
      if (targetWhatsappUrl && !payload.whatsappSent) {
        toast.success("Account ready — send login credentials on WhatsApp.", {
          duration: 10000,
          action: {
            label: "Send on WhatsApp",
            onClick: () => window.open(targetWhatsappUrl, "_blank", "noopener,noreferrer"),
          },
        })
      }
    }
  }

  const handleSave = async () => {
    if (!formName.trim() || !formEmail.trim()) {
      toast.error("Name and email are required.")
      return
    }
    if (!formRoles.some((r) => BUSINESS_ROLES.includes(r))) {
      toast.error("Select at least one business role.")
      return
    }
    if (formPassword.trim() && formPassword.trim().length < 6) {
      toast.error("Password must be at least 6 characters.")
      return
    }

    const isCreateOrNewPass = !editingId || Boolean(formPassword.trim())
    const waWindow =
      isCreateOrNewPass && formPhone.trim() && typeof window !== "undefined"
        ? window.open("about:blank", "_blank")
        : null

    setSaving(true)
    try {
      const url = editingId ? `/api/admin/roles/${editingId}` : "/api/admin/roles"
      const method = editingId ? "PATCH" : "POST"
      const primaryBizRole = formRoles.find((r) => BUSINESS_ROLES.includes(r)) || "TAILOR"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim(),
          role: primaryBizRole,
          roles: formRoles,
          ...(formPassword.trim() ? { password: formPassword.trim() } : {}),
        }),
      })
      const payload = (await res.json()) as {
        error?: string
        name?: string
        email?: string
        phone?: string | null
        defaultPassword?: string
        loginUrl?: string
        embeddedLoginUrl?: string
        emailSent?: boolean
        whatsappUrl?: string
        whatsappMobileUrl?: string
        whatsappSent?: boolean
        whatsappSender?: string
      }

      if (!res.ok) {
        waWindow?.close()
        toast.error(payload.error || "Failed to save business user.")
        return
      }

      handleCredentialsResponse(payload, waWindow)
      toast.success(editingId ? "Business user updated." : "Business user created.")
      setSheetOpen(false)
      await loadUsers()
    } finally {
      if (waWindow && waWindow.location.href === "about:blank") {
        waWindow.close()
      }
      setSaving(false)
    }
  }

  const handleGeneratePassword = async (targetUser: { id: string; name: string; email: string; phone?: string | null }) => {
    const waWindow =
      targetUser.phone && typeof window !== "undefined" ? window.open("about:blank", "_blank") : null

    setGeneratingPassword(true)
    setActingId(targetUser.id)
    try {
      const res = await fetch(`/api/admin/roles/${targetUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generatePassword: true }),
      })
      const payload = (await res.json()) as {
        error?: string
        name?: string
        email?: string
        phone?: string | null
        defaultPassword?: string
        loginUrl?: string
        embeddedLoginUrl?: string
        emailSent?: boolean
        whatsappUrl?: string
        whatsappMobileUrl?: string
        whatsappSent?: boolean
        whatsappSender?: string
      }
      if (!res.ok) {
        waWindow?.close()
        toast.error(payload.error || "Failed to generate password.")
        return
      }
      handleCredentialsResponse(payload, waWindow)
      toast.success("New default password generated and sent.")
    } finally {
      if (waWindow && waWindow.location.href === "about:blank") {
        waWindow.close()
      }
      setGeneratingPassword(false)
      setActingId(null)
    }
  }

  const handleDelete = async (id: string) => {
    setActingId(id)
    try {
      const res = await fetch(`/api/admin/roles/${id}`, { method: "DELETE" })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(payload.error || "Failed to delete business user.")
        return
      }
      toast.success("Business user deleted.")
      setSelectedRowIds((prev) => prev.filter((item) => item !== id))
      await loadUsers()
    } finally {
      setActingId(null)
    }
  }

  const handleBulkDelete = async () => {
    if (selectedRowIds.length === 0) return
    setBulkDeleting(true)
    try {
      const results = await Promise.allSettled(
        selectedRowIds.map((id) => fetch(`/api/admin/roles/${id}`, { method: "DELETE" })),
      )
      const okCount = results.filter((r) => r.status === "fulfilled" && r.value.ok).length
      const failCount = selectedRowIds.length - okCount
      if (okCount > 0) toast.success(`${okCount} business user(s) deleted.`)
      if (failCount > 0) toast.error(`${failCount} business user(s) failed to delete.`)
      setSelectedRowIds([])
      await loadUsers()
    } finally {
      setBulkDeleting(false)
    }
  }

  const allPageSelected =
    paginatedUsers.length > 0 && paginatedUsers.every((u) => selectedRowIds.includes(u.id))

  const toggleSelectAllPage = () => {
    const ids = paginatedUsers.map((u) => u.id)
    if (allPageSelected) {
      setSelectedRowIds((prev) => prev.filter((id) => !ids.includes(id)))
    } else {
      setSelectedRowIds((prev) => Array.from(new Set([...prev, ...ids])))
    }
  }

  return (
    <div className="p-4 md:p-8 space-y-6 md:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Business Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage Admins, Managers, Tailors, Cutters, Accountants, and Customer Care staff.
          </p>
        </div>
        {canAdd ? (
          <Button type="button" onClick={openCreateSheet}>
            <Plus className="mr-2 h-4 w-4" />
            Add Business User
          </Button>
        ) : null}
      </div>

      <Card className="p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone, or role..."
            className="w-full lg:max-w-2xl"
          />
          <Button type="button" variant="outline" onClick={() => setIsFilterOpen((prev) => !prev)}>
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
          open={isFilterOpen}
          onOpenChange={setIsFilterOpen}
          title="Filter Business Users"
          footer={
            <>
              <Button type="button" size="sm" variant="outline" onClick={clearFilters}>Clear</Button>
              <Button type="button" size="sm" onClick={() => setIsFilterOpen(false)}>Done</Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Role</p>
              <div className="flex flex-wrap gap-1.5">
                {BUSINESS_ROLES.map((role) => (
                  <Button
                    key={role}
                    type="button"
                    size="sm"
                    variant={selectedRoles.includes(role) ? "default" : "outline"}
                    onClick={() => toggleRoleFilter(role)}
                  >
                    {ROLE_LABELS[role]}
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Created Date</p>
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DatePreset)}
              >
                <option value="ALL">All Dates</option>
                <option value="TODAY">Today</option>
                <option value="LAST_7_DAYS">Last 7 Days</option>
                <option value="LAST_30_DAYS">Last 30 Days</option>
                <option value="CUSTOM">Custom Range</option>
              </select>
            </div>
            {datePreset === "CUSTOM" ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DatePicker value={customFromDate} onChange={setCustomFromDate} placeholder="From date" />
                <DatePicker value={customToDate} onChange={setCustomToDate} placeholder="To date" />
              </div>
            ) : null}
          </div>
        </ResponsiveFilterModal>

        {canDelete && selectedRowIds.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 p-3">
            <p className="text-sm font-medium">Selected: {selectedRowIds.length}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="destructive" onClick={handleBulkDelete} disabled={bulkDeleting}>
                {bulkDeleting ? <><Spinner className="mr-2 h-3.5 w-3.5" />Deleting...</> : "Delete Selected"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedRowIds([])}>
                Clear Selection
              </Button>
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full" />
            ))}
          </div>
        ) : totalRecords === 0 ? (
          <Empty className="border-0 p-10">
            <EmptyHeader>
              <EmptyTitle>No business users found</EmptyTitle>
              <EmptyDescription>Try changing filters or add a new business user.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canDelete ? (
                      <TableHead className="w-10">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={toggleSelectAllPage}
                          aria-label="Select all business users"
                        />
                      </TableHead>
                    ) : null}
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Created</TableHead>
                    {canEdit || canDelete ? <TableHead className="text-right">Actions</TableHead> : null}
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
                        openEditSheet(user)
                      }}
                    >
                      {canDelete ? (
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={selectedRowIds.includes(user.id)}
                            onChange={() =>
                              setSelectedRowIds((prev) =>
                                prev.includes(user.id)
                                  ? prev.filter((item) => item !== user.id)
                                  : [...prev, user.id],
                              )
                            }
                            aria-label={`Select ${user.name}`}
                          />
                        </TableCell>
                      ) : null}
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>{user.phone || "-"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {normalizeUserRoles(user.role, user.roles).map((r) => (
                            <Badge key={r} variant={r === user.role ? "default" : "secondary"}>
                              {ROLE_LABELS[r] ?? r}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatDisplayDate(user.createdAt)}</TableCell>
                      {canEdit || canDelete ? (
                        <TableCell>
                          <div className="flex justify-end">
                            <RowActionsMenu
                              loading={actingId === user.id}
                              items={[
                                ...(canEdit ? [{ label: "Edit", onSelect: () => openEditSheet(user) }] : []),
                                ...(canEdit
                                  ? [
                                      {
                                        label: "Generate Password & Send",
                                        onSelect: () => void handleGeneratePassword(user),
                                      },
                                    ]
                                  : []),
                                ...(canDelete
                                  ? [
                                      {
                                        label: "Delete",
                                        onSelect: () => void handleDelete(user.id),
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

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Rows per page</span>
                <select
                  className="h-9 rounded-md border bg-background px-2 text-sm text-foreground"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {safePage} of {totalPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto p-0">
          <SheetHeader>
            <SheetTitle>{editingId ? "Edit Business User" : "Add Business User"}</SheetTitle>
            <SheetDescription>
              {editingId
                ? "Update details, change role, or generate a new password."
                : "Create a business user. Fields marked with * are required."}
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-1.5">
              <Label htmlFor="biz-name">
                Full Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="biz-name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Full name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-email">
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="biz-email"
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="staff@tailorhub.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-phone">Phone (for WhatsApp)</Label>
              <PhoneInputWithContact
                id="biz-phone"
                value={formPhone}
                onChange={setFormPhone}
                placeholder="10-digit mobile number"
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Assigned Roles (Multi-select) <span className="text-destructive">*</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                Select one or more roles for this user (at least one business role is required).
              </p>
              <div className="flex flex-wrap gap-2 rounded-md border p-2.5">
                {ALL_ROLES.map((role) => {
                  const selected = formRoles.includes(role)
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleFormRole(role)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        selected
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

            <div className="space-y-1.5">
              <Label htmlFor="biz-password">
                {editingId ? "New Password (optional)" : "Password (optional)"}
              </Label>
              <Input
                id="biz-password"
                type="password"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                placeholder={
                  editingId
                    ? "Leave blank to keep current password"
                    : "Leave blank to auto-generate default password"
                }
              />
            </div>

            {editingId && canEdit ? (
              <div className="rounded-lg border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Reset &amp; Send Default Password</p>
                  <p className="text-xs text-muted-foreground">
                    Generates a fresh default password and sends via Email &amp; WhatsApp.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={generatingPassword}
                  onClick={() =>
                    void handleGeneratePassword({
                      id: editingId,
                      name: formName,
                      email: formEmail,
                      phone: formPhone,
                    })
                  }
                >
                  <KeyRound className="mr-2 h-4 w-4" />
                  {generatingPassword ? "Generating..." : "Generate & Send"}
                </Button>
              </div>
            ) : null}
          </div>

          <SheetFooter className="px-4 pb-4">
            <div className="flex w-full justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="button" onClick={handleSave} disabled={saving}>
                {saving ? <><Spinner className="mr-2" />Saving...</> : editingId ? "Save Changes" : "Create User"}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(credentialsModal)}
        onOpenChange={(open) => {
          if (!open) setCredentialsModal(null)
        }}
      >
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-lg overflow-hidden bg-background">
          <DialogHeader className="min-w-0">
            <DialogTitle>Business User Credentials</DialogTitle>
            <DialogDescription className="break-words">
              {credentialsModal?.emailSent
                ? "Email sent automatically. Share on WhatsApp if needed."
                : "Share login details with the user. They will be asked to change password on first login."}
            </DialogDescription>
          </DialogHeader>
          {credentialsModal ? (
            <div className="min-w-0 w-full space-y-3 rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="min-w-0 space-y-1">
                <span className="block text-xs text-muted-foreground">Normal Login URL</span>
                <a
                  href={credentialsModal.loginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full break-all rounded border bg-background px-2 py-1 font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                >
                  {credentialsModal.loginUrl}
                </a>
              </div>
              <div className="min-w-0 space-y-1">
                <span className="block text-xs text-muted-foreground">Auto-Fill Login URL</span>
                <a
                  href={credentialsModal.embeddedLoginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full break-all rounded border bg-background px-2 py-1 font-mono text-xs font-medium text-primary underline-offset-2 hover:underline"
                >
                  {credentialsModal.embeddedLoginUrl}
                </a>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Username / Email</span>
                <span className="break-all font-mono text-xs font-medium">{credentialsModal.email}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">Default Password</span>
                <span className="rounded bg-background px-2 py-0.5 font-mono text-xs font-semibold">
                  {credentialsModal.defaultPassword}
                </span>
              </div>
            </div>
          ) : null}
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!credentialsModal) return
                const text = [
                  `Quick Auto-Fill Login: ${credentialsModal.embeddedLoginUrl}`,
                  `Normal Login URL: ${credentialsModal.loginUrl}`,
                  `Email: ${credentialsModal.email}`,
                  `Default Password: ${credentialsModal.defaultPassword}`,
                ].join("\n")
                navigator.clipboard?.writeText(text)
                setCopiedCreds(true)
              }}
            >
              {copiedCreds ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
              {copiedCreds ? "Copied" : "Copy Credentials"}
            </Button>
            {credentialsModal?.whatsappUrl ? (
              <Button
                type="button"
                className="bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                onClick={() => window.open(credentialsModal.whatsappUrl, "_blank", "noopener,noreferrer")}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Send Credentials on WhatsApp
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
