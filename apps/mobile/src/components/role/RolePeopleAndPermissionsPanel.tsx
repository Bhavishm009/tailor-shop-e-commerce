import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Check, CheckSquare, ChevronRight, Lock, MessageCircle, Pencil, RotateCcw, Scissors, Square, Trash2, X } from "lucide-react-native"
import { ALL_ROLES_LIST, type AppRole, MODULE_LABELS, normalizeMobileRoles, type PermissionFlags, ROLE_LABELS } from "../../config/roles"
import { useMobileTheme } from "../../context/ThemeContext"
import { openWhatsAppUrl, promptWhatsAppShare } from "../../utils/whatsapp"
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

type StitchingServiceField = {
  key: string
  label: string
  unit?: string
}

type StitchingServiceChoice = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  measurementType?: string
  measurementFields?: StitchingServiceField[]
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

  // Customer address & measurement options during Add Customer
  const [fAddAddress, setFAddAddress] = useState(false)
  const [fStreet, setFStreet] = useState("")
  const [fCity, setFCity] = useState("")
  const [fState, setFState] = useState("")
  const [fPostal, setFPostal] = useState("")
  const [fAddMeasurement, setFAddMeasurement] = useState(false)
  const [services, setServices] = useState<StitchingServiceChoice[]>([])
  const [fMeasServiceKey, setFMeasServiceKey] = useState("")
  const [fMeasName, setFMeasName] = useState("")
  const [fMeasNotes, setFMeasNotes] = useState("")
  const [fMeasValues, setFMeasValues] = useState<Record<string, string>>({})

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
    setSelected(null)
    setSelectedIds([])
    setEditingId(null)
    setSubView("list")
    void loadPeopleOrPerms(false)
  }, [loadPeopleOrPerms, section])

  useEffect(() => {
    if (section !== "users" || services.length > 0) return
    void (async () => {
      try {
        const res = await ctx.authFetch("/api/stitching-services")
        if (res.ok) {
          const list = (await res.json()) as StitchingServiceChoice[]
          if (Array.isArray(list)) setServices(list)
        }
      } catch {
        // ignore service prefetch failure
      }
    })()
  }, [ctx, section, services.length])

  const openCreatePage = useCallback(() => {
    if (!canAddPerson) return
    setEditingId(null)
    setFName("")
    setFEmail("")
    setFPhone("")
    setFPass("")
    setFRoles([section === "users" ? "CUSTOMER" : "TAILOR"])
    setFActive(true)
    setFAddAddress(false)
    setFStreet("")
    setFCity("")
    setFState("")
    setFPostal("")
    setFAddMeasurement(false)
    setFMeasServiceKey("")
    setFMeasName("")
    setFMeasNotes("")
    setFMeasValues({})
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

  const handleSaveForm = async (afterCreateBookOrder = false) => {
    if (fRoles.length === 0) {
      Alert.alert("Required", "Select at least one role.")
      return
    }
    if (!editingId && (!fName.trim() || !fEmail.trim())) {
      Alert.alert("Required", "Name and email are required.")
      return
    }
    if (!editingId && section === "users" && !fPhone.trim()) {
      Alert.alert("Required", "Valid 10-digit Indian mobile number is required for customers.")
      return
    }
    if (section === "roles" && !fRoles.some((r) => BUSINESS_ROLE_CHOICES.includes(r))) {
      Alert.alert("Required", "Select at least one business role.")
      return
    }
    setSavingForm(true)
    try {
      if (!editingId && section === "users") {
        const measurementData = Object.entries(fMeasValues).reduce<Record<string, number | string | null>>(
          (acc, [k, v]) => {
            if (!v.trim()) return acc
            const num = Number(v)
            acc[k] = Number.isFinite(num) ? num : v.trim()
            return acc
          },
          {},
        )
        const selectedSvc = services.find((s) => s.key === fMeasServiceKey)
        const primaryRole: AppRole = fRoles.includes("CUSTOMER") ? "CUSTOMER" : fRoles[0]
        const res = await ctx.authFetch("/api/admin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fName.trim(),
            email: fEmail.trim(),
            phone: fPhone.trim(),
            role: primaryRole,
            roles: fRoles,
            address:
              fAddAddress && fStreet.trim() && fCity.trim() && fState.trim() && fPostal.trim()
                ? {
                    street: fStreet.trim(),
                    city: fCity.trim(),
                    state: fState.trim(),
                    postalCode: fPostal.trim(),
                    country: "India",
                  }
                : undefined,
            measurement:
              fAddMeasurement && fMeasName.trim()
                ? {
                    name: fMeasName.trim(),
                    notes: fMeasNotes.trim() || undefined,
                    serviceKey: fMeasServiceKey || undefined,
                    measurementType: selectedSvc?.measurementType || undefined,
                    measurementData,
                  }
                : undefined,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as {
          id?: string
          name?: string
          email?: string
          phone?: string | null
          createdMeasurementId?: string | null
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
        setEditingId(null)
        setSelected(null)
        setSubView("list")
        await loadPeopleOrPerms(true)
        const customerOrderTarget = {
          id: json.id,
          name: json.name || fName.trim(),
          email: json.email || fEmail.trim(),
          phone: json.phone || fPhone.trim(),
          measurementId: json.createdMeasurementId || undefined,
        }
        if (afterCreateBookOrder && ctx.onBookOrderForCustomer) {
          ctx.showToast?.("Customer created! Send login on WhatsApp or continue booking.", "success")
          promptWhatsAppShare({
            title: "Customer Created",
            message: `${customerOrderTarget.name} is ready.${json.defaultPassword ? `\nDefault Password: ${json.defaultPassword}` : ""}\nSend login credentials on WhatsApp before booking?`,
            whatsappMobileUrl: json.whatsappMobileUrl,
            whatsappUrl: json.whatsappUrl,
            primaryLabel: "Send WhatsApp & Book",
            secondaryLabel: "Book Order Now",
            onAfter: () => ctx.onBookOrderForCustomer?.(customerOrderTarget),
            onError: (msg) => ctx.showToast?.(msg, "error"),
          })
        } else {
          ctx.showToast?.(`Customer ${customerOrderTarget.name} created.`, "success")
          promptWhatsAppShare({
            title: "Customer Created — Share on WhatsApp",
            message: `Name: ${customerOrderTarget.name}\nEmail: ${customerOrderTarget.email}${json.defaultPassword ? `\nDefault Password: ${json.defaultPassword}` : ""}\n\nSend login details via WhatsApp?`,
            whatsappMobileUrl: json.whatsappMobileUrl,
            whatsappUrl: json.whatsappUrl,
            primaryLabel: "Send on WhatsApp",
            secondaryLabel: "Done",
            onError: (msg) => ctx.showToast?.(msg, "error"),
          })
        }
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      const rRoles = normalizeMobileRoles(r.role, r.roles)
      if (section === "roles" && roleFilter !== "ALL" && !rRoles.includes(roleFilter as AppRole)) return false
      if (!q) return true
      return `${r.name} ${r.email} ${r.phone || ""} ${rRoles.join(" ")}`.toLowerCase().includes(q)
    })
  }, [roleFilter, rows, search, section])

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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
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
        </ScrollView>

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
                style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 6 }]}
              >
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
    const selectedMeasSvc = services.find((s) => s.key === fMeasServiceKey)
    const measFields = selectedMeasSvc?.measurementFields || []

    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={editingId ? "Edit User Account & Roles" : isCustomerCreate ? "Add Customer" : "New Business Staff / Tailor"}
          subtitle={section === "roles" ? "Business Users & Tailors" : "Customers"}
          onBack={() => setSubView(selected && editingId ? "detail" : "list")}
        />

        <View style={[styles.detailBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          {!editingId || isBusinessEdit ? (
            <>
              <UnderlineInput label="Full Name *" value={fName} onChangeText={setFName} placeholder={isCustomerCreate ? "Customer Full Name" : "Master Tailor Name"} />
              <UnderlineInput label="Email *" value={fEmail} onChangeText={setFEmail} autoCapitalize="none" keyboardType="email-address" placeholder={isCustomerCreate ? "customer@example.com" : "staff@tailorhub.com"} />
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
          ) : (
            <View style={{ gap: 4 }}>
              <DetailField label="Account" value={`${fName} (${fEmail})`} />
            </View>
          )}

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

          {isCustomerCreate ? (
            <>
              <Pressable
                onPress={() => setFAddAddress((p) => !p)}
                style={[styles.toggleRow, { borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Add Address (Optional)</Text>
                <StatusPill status={fAddAddress ? "ACTIVE" : "INACTIVE"} />
              </Pressable>

              {fAddAddress ? (
                <View style={{ gap: 8, paddingTop: 2 }}>
                  <UnderlineInput label="Street *" value={fStreet} onChangeText={setFStreet} placeholder="House no, street, area" />
                  <UnderlineInput label="City *" value={fCity} onChangeText={setFCity} placeholder="City" />
                  <UnderlineInput label="State *" value={fState} onChangeText={setFState} placeholder="State" />
                  <UnderlineInput label="PIN Code *" value={fPostal} onChangeText={(v) => setFPostal(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="6-digit PIN" />
                </View>
              ) : null}

              <Pressable
                onPress={() => setFAddMeasurement((p) => !p)}
                style={[styles.toggleRow, { borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Add Verified Measurement</Text>
                <StatusPill status={fAddMeasurement ? "ACTIVE" : "INACTIVE"} />
              </Pressable>

              {fAddMeasurement ? (
                <View style={{ gap: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>STITCHING SERVICE</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {services.map((svc) => {
                      const active = fMeasServiceKey === svc.key
                      return (
                        <Pressable
                          key={svc.id}
                          onPress={() => {
                            setFMeasServiceKey(svc.key)
                            setFMeasValues({})
                            if (!fMeasName.trim()) setFMeasName(`${svc.name} - Verified`)
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? tokens.primary : tokens.secondary,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {svc.name}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </ScrollView>
                  <UnderlineInput label="Measurement Profile Name *" value={fMeasName} onChangeText={setFMeasName} placeholder="e.g. Formal Shirt Fit" />
                  {measFields.map((field) => (
                    <UnderlineInput
                      key={field.key}
                      label={`${field.label}${field.unit ? ` (${field.unit})` : ""}`}
                      value={fMeasValues[field.key] || ""}
                      onChangeText={(val) => setFMeasValues((prev) => ({ ...prev, [field.key]: val }))}
                      keyboardType="decimal-pad"
                      placeholder={`Enter ${field.label}`}
                    />
                  ))}
                  <UnderlineInput label="Measurement Notes" value={fMeasNotes} onChangeText={setFMeasNotes} placeholder="Optional fit notes" />
                </View>
              ) : null}
            </>
          ) : null}

          {!isBusinessEdit ? (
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
              onPress={() => setSubView(selected && editingId ? "detail" : "list")}
              style={[styles.outlineBtn, { borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Cancel</Text>
            </AnimatedPressable>
            <AnimatedPressable
              disabled={savingForm}
              onPress={() => void handleSaveForm(false)}
              style={[
                styles.saveBtn,
                {
                  flex: 1,
                  backgroundColor: isCustomerCreate ? tokens.secondary : tokens.primary,
                  borderColor: tokens.border,
                  borderWidth: isCustomerCreate ? 1 : 0,
                  borderRadius: tokens.radius,
                  opacity: savingForm ? 0.65 : 1,
                  flexDirection: "row",
                  gap: 6,
                },
              ]}
            >
              {savingForm ? <ActivityIndicator size="small" color={isCustomerCreate ? tokens.foreground : tokens.primaryForeground} /> : null}
              <Text style={{ fontSize: 13, fontWeight: "700", color: isCustomerCreate ? tokens.foreground : tokens.primaryForeground }}>
                {savingForm ? "Saving..." : editingId ? "Save Changes" : isCustomerCreate ? "Save Customer" : "Create Account"}
              </Text>
            </AnimatedPressable>
            {isCustomerCreate && ctx.can("custom_orders", "add") && ctx.onBookOrderForCustomer ? (
              <AnimatedPressable
                disabled={savingForm}
                onPress={() => void handleSaveForm(true)}
                style={[styles.saveBtn, { flex: 1, backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: savingForm ? 0.65 : 1, flexDirection: "row", gap: 6 }]}
              >
                {savingForm ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : <Scissors size={14} color={tokens.primaryForeground} />}
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  Save &amp; Book Order
                </Text>
              </AnimatedPressable>
            ) : null}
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
                style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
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
              style={[styles.saveBtn, { flex: 1, backgroundColor: tokens.primary, borderRadius: tokens.radius, flexDirection: "row", gap: 6 }]}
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
        canAdd={canAddPerson}
        addLabel={section === "users" ? "Add Customer" : "Add Staff"}
        onAdd={openCreatePage}
        filters={section === "roles" ? ["ALL", "ADMIN", "MANAGER", "TAILOR", "CUTTER", "ACCOUNTANT", "CUSTOMER_CARE"] : undefined}
        activeFilter={roleFilter}
        onSelectFilter={setRoleFilter}
      />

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
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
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
