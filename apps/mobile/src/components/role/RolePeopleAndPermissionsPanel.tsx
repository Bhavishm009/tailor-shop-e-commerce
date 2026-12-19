import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Check, CheckSquare, ChevronRight, Lock, Pencil, RotateCcw, Square, Trash2, X } from "lucide-react-native"
import { ALL_ROLES_LIST, type AppRole, MODULE_LABELS, type PermissionFlags } from "../../config/roles"
import { useMobileTheme } from "../../context/ThemeContext"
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
  status?: string
  createdAt?: string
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
  const [fRole, setFRole] = useState<AppRole>("TAILOR")
  const [fActive, setFActive] = useState(true)
  const [savingForm, setSavingForm] = useState(false)

  // Permissions matrix
  const [permMatrix, setPermMatrix] = useState<Record<AppRole, Record<string, PermissionFlags>> | null>(null)
  const [permModules, setPermModules] = useState<Array<{ key: string; label: string }>>([])
  const [activePermRole, setActivePermRole] = useState<AppRole>("TAILOR")
  const [savingPerms, setSavingPerms] = useState(false)

  const canAddStaff = section === "roles" && ctx.can("roles_permissions", "add")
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
      const endpoint = section === "users" ? "/api/admin/users" : "/api/admin/roles"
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
      if (person.role === "TAILOR" || person.role === "CUTTER") {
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

  const openCreatePage = () => {
    if (!canAddStaff) return
    setEditingId(null)
    setFName("")
    setFEmail("")
    setFPhone("")
    setFPass("")
    setFRole("TAILOR")
    setFActive(true)
    setSubView("form")
  }

  const openEditPage = (person: UserDetailPayload) => {
    if (!canEditPerson) return
    setSelected(person)
    setEditingId(person.id)
    setFName(person.name || "")
    setFEmail(person.email || "")
    setFPhone(person.phone || "")
    setFPass("")
    setFRole(person.role)
    setFActive(person.tailorProfile?.isActive ?? person.status !== "inactive")
    setSubView("form")
  }

  const handleSaveForm = async () => {
    if (section === "roles" && (!fName.trim() || !fEmail.trim())) {
      Alert.alert("Required", "Name and email are required.")
      return
    }
    setSavingForm(true)
    try {
      if (!editingId) {
        const res = await ctx.authFetch("/api/admin/roles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fName.trim(),
            email: fEmail.trim(),
            phone: fPhone.trim() || undefined,
            role: fRole,
            password: fPass.trim() || undefined,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        if (!res.ok) {
          Alert.alert("Create Failed", json.error || "Could not create business user.")
          return
        }
      } else if (section === "roles" || BUSINESS_ROLE_CHOICES.includes(selected?.role || fRole)) {
        const res = await ctx.authFetch(`/api/admin/roles/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fName.trim(),
            email: fEmail.trim(),
            phone: fPhone.trim(),
            role: fRole,
            ...(fPass.trim() ? { password: fPass.trim() } : {}),
          }),
        })
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        if (!res.ok) {
          Alert.alert("Update Failed", json.error || "Could not update business user.")
          return
        }
      } else {
        const res = await ctx.authFetch(`/api/admin/users/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: fRole === "ADMIN" || fRole === "TAILOR" ? fRole : "CUSTOMER",
            isActive: fActive,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        if (!res.ok) {
          Alert.alert("Update Failed", json.error || "Could not update user.")
          return
        }
      }

      setEditingId(null)
      setSelected(null)
      setSubView("list")
      await loadPeopleOrPerms()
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
      if (section === "roles" && roleFilter !== "ALL" && r.role !== roleFilter) return false
      if (!q) return true
      return `${r.name} ${r.email} ${r.phone || ""} ${r.role}`.toLowerCase().includes(q)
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
    const isBusiness = section === "roles" || BUSINESS_ROLE_CHOICES.includes(selected?.role || fRole)
    const roleOptions = isBusiness ? BUSINESS_ROLE_CHOICES : (["CUSTOMER", "TAILOR", "ADMIN"] as AppRole[])

    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={editingId ? "Edit User Account" : "New Business Staff / Tailor"}
          subtitle={section === "roles" ? "Business Users & Tailors" : "Customers"}
          onBack={() => setSubView(selected && editingId ? "detail" : "list")}
        />

        <View style={[styles.detailBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          {isBusiness ? (
            <>
              <UnderlineInput label="Full Name" value={fName} onChangeText={setFName} placeholder="Master Tailor Name" />
              <UnderlineInput label="Email" value={fEmail} onChangeText={setFEmail} autoCapitalize="none" keyboardType="email-address" placeholder="staff@tailorhub.com" />
              <UnderlineInput
                label="Phone"
                value={fPhone}
                onChangeText={setFPhone}
                keyboardType="phone-pad"
                placeholder="+91..."
                rightElement={
                  <ContactPickerButton
                    onSelectContact={(picked) => {
                      setFPhone(picked.phone)
                      if (!fName && picked.name) setFName(picked.name)
                    }}
                  />
                }
              />
              <UnderlineInput
                label={editingId ? "New Password (optional)" : "Password (optional)"}
                value={fPass}
                onChangeText={setFPass}
                secureTextEntry
                placeholder={editingId ? "Leave blank to keep existing" : "Leave empty for auto-password"}
              />
            </>
          ) : (
            <View style={{ gap: 4 }}>
              <DetailField label="Account" value={`${fName} (${fEmail})`} />
            </View>
          )}

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>ROLE</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {roleOptions.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setFRole(r)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: fRole === r ? tokens.primary : tokens.secondary,
                      borderColor: fRole === r ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: fRole === r ? tokens.primaryForeground : tokens.foreground }}>
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {!isBusiness ? (
            <Pressable
              onPress={() => setFActive((p) => !p)}
              style={[styles.toggleRow, { borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Profile Active</Text>
              <StatusPill status={fActive ? "ACTIVE" : "INACTIVE"} />
            </Pressable>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
            <AnimatedPressable
              onPress={() => setSubView(selected && editingId ? "detail" : "list")}
              style={[styles.outlineBtn, { borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Cancel</Text>
            </AnimatedPressable>
            <AnimatedPressable
              disabled={savingForm}
              onPress={() => void handleSaveForm()}
              style={[styles.saveBtn, { flex: 1, backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: savingForm ? 0.65 : 1 }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                {savingForm ? "Saving..." : editingId ? "Save Changes" : "Create Account"}
              </Text>
            </AnimatedPressable>
          </View>
        </View>
      </View>
    )
  }

  // Separate User / Tailor Detail Sub-Page
  if (subView === "detail" && selected) {
    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={selected.name}
          subtitle={`${selected.role} • ${selected.email}`}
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
          <DetailField label="Role" value={selected.role} />
          <DetailField label="Email" value={selected.email} />
          <DetailField label="Phone" value={selected.phone || "N/A"} />
          {selected.summary ? (
            <DetailField
              label="Order Activity"
              value={`Ready-Made: ${selected.summary.readyMadeOrders} (Rs. ${selected.summary.readyMadeAmount}) • Custom: ${selected.summary.customOrders} (Rs. ${selected.summary.customAmount})`}
            />
          ) : null}
        </View>

        {selected.role === "TAILOR" || selected.role === "CUTTER" ? (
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
        canAdd={canAddStaff}
        addLabel="Add Staff"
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
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {person.name}
                    </Text>
                    <StatusPill status={person.role} />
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
