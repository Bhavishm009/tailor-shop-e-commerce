import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Check, ChevronRight, Lock, RotateCcw, Shield, X } from "lucide-react-native"
import { ALL_ROLES_LIST, type AppRole, MODULE_LABELS, type PermissionFlags } from "../../config/roles"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"
import { SwipeableBottomSheet } from "../SwipeableBottomSheet"
import { UnderlineInput } from "../UnderlineInput"
import { DetailField, RoleEmptyOrLoading, type RolePanelContext, RoleSectionToolbar, StatusPill } from "./roleShared"

type StaffOrCustomer = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: AppRole
  createdAt?: string
}

type UserDetailPayload = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: AppRole
  measurements?: Array<{ id: string; name?: string; measurementType?: string; chest?: number; waist?: number; notes?: string }>
  summary?: {
    readyMadeOrders: number
    customOrders: number
    readyMadeAmount: number
    customAmount: number
  }
}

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

  const [selected, setSelected] = useState<UserDetailPayload | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [specInput, setSpecInput] = useState("")
  const [savingSpec, setSavingSpec] = useState(false)

  // Add staff modal
  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newPhone, setNewPhone] = useState("")
  const [newPass, setNewPass] = useState("")
  const [newRole, setNewRole] = useState<AppRole>("TAILOR")
  const [creating, setCreating] = useState(false)

  // Permissions matrix
  const [permMatrix, setPermMatrix] = useState<Record<AppRole, Record<string, PermissionFlags>> | null>(null)
  const [permModules, setPermModules] = useState<Array<{ key: string; label: string }>>([])
  const [activePermRole, setActivePermRole] = useState<AppRole>("TAILOR")
  const [savingPerms, setSavingPerms] = useState(false)

  const loadPeopleOrPerms = useCallback(async () => {
    setLoading(true)
    try {
      if (section === "permissions") {
        const res = await ctx.authFetch("/api/admin/permissions")
        if (!res.ok) return
        const data = (await res.json()) as {
          modules?: Array<{ key: string; label: string }>
          matrix?: Record<AppRole, Record<string, PermissionFlags>>
        }
        setPermModules(data.modules || [])
        setPermMatrix(data.matrix || null)
        return
      }
      const endpoint = section === "users" ? "/api/admin/users" : "/api/admin/roles"
      const res = await ctx.authFetch(endpoint)
      if (!res.ok) {
        setRows([])
        return
      }
      const data = (await res.json()) as StaffOrCustomer[] | { users?: StaffOrCustomer[] }
      setRows(Array.isArray(data) ? data : data.users || [])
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
    void loadPeopleOrPerms()
  }, [loadPeopleOrPerms, section])

  const openPersonDetail = async (person: StaffOrCustomer) => {
    setSelected(person)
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

  const handleSaveSpecializations = async () => {
    if (!selected) return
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

  const handleCreateStaff = async () => {
    if (!newName.trim() || !newEmail.trim()) {
      Alert.alert("Required", "Name and email are required.")
      return
    }
    setCreating(true)
    try {
      const res = await ctx.authFetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          phone: newPhone.trim() || undefined,
          role: newRole,
          password: newPass.trim() || undefined,
        }),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) {
        Alert.alert("Create Failed", json.error || "Could not create business user.")
        return
      }
      setAddOpen(false)
      setNewName("")
      setNewEmail("")
      setNewPhone("")
      setNewPass("")
      await loadPeopleOrPerms()
    } finally {
      setCreating(false)
    }
  }

  const togglePerm = (moduleKey: string, flag: keyof PermissionFlags) => {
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
    if (!permMatrix) return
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
          <Pressable
            disabled={savingPerms}
            onPress={() => void savePermissions(true)}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <RotateCcw size={13} color={tokens.mutedForeground} />
            <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Reset</Text>
          </Pressable>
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

            <AnimatedPressable
              disabled={savingPerms}
              onPress={() => void savePermissions(false)}
              style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 6 }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                {savingPerms ? "Saving Matrix..." : `Save ${activePermRole} Permissions`}
              </Text>
            </AnimatedPressable>
          </View>
        )}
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
        canAdd={section === "roles" && ctx.role === "ADMIN"}
        addLabel="Add Staff"
        onAdd={() => setAddOpen(true)}
        filters={section === "roles" ? ["ALL", "ADMIN", "MANAGER", "TAILOR", "CUTTER", "ACCOUNTANT", "CUSTOMER_CARE"] : undefined}
        activeFilter={roleFilter}
        onSelectFilter={setRoleFilter}
      />

      {loading || filtered.length === 0 ? (
        <RoleEmptyOrLoading loading={loading} emptyText="No users found." />
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((person) => (
            <AnimatedPressable
              key={person.id}
              scaleTo={0.98}
              onPress={() => void openPersonDetail(person)}
              style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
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
              <ChevronRight size={15} color={tokens.mutedForeground} />
            </AnimatedPressable>
          ))}
        </View>
      )}

      {/* User / Tailor Details Sheet */}
      <SwipeableBottomSheet
        visible={Boolean(selected)}
        onClose={() => setSelected(null)}
        header={
          selected ? (
            <View style={styles.sheetTop}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                <Shield size={17} color={tokens.accent} />
                <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                  {selected.name}
                </Text>
              </View>
              <Pressable onPress={() => setSelected(null)} style={{ padding: 4 }}>
                <X size={20} color={tokens.foreground} />
              </Pressable>
            </View>
          ) : undefined
        }
      >
        {selected ? (
          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
            {detailLoading ? <ActivityIndicator color={tokens.accent} /> : null}
            <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}>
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
              <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}>
                <UnderlineInput
                  label="Tailor Specializations (comma separated)"
                  value={specInput}
                  onChangeText={setSpecInput}
                  placeholder="shirt, kurta, blazer"
                />
                <AnimatedPressable
                  disabled={savingSpec}
                  onPress={() => void handleSaveSpecializations()}
                  style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                    {savingSpec ? "Saving..." : "Save Specializations"}
                  </Text>
                </AnimatedPressable>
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
                    style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}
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
          </ScrollView>
        ) : null}
      </SwipeableBottomSheet>

      {/* Add Business User Sheet */}
      <SwipeableBottomSheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        header={
          <View style={styles.sheetTop}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground, flex: 1 }}>
              Create Business Staff / Tailor
            </Text>
            <Pressable onPress={() => setAddOpen(false)} style={{ padding: 4 }}>
              <X size={20} color={tokens.foreground} />
            </Pressable>
          </View>
        }
      >
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
          <UnderlineInput label="Full Name" value={newName} onChangeText={setNewName} placeholder="Master Tailor Name" />
          <UnderlineInput label="Email" value={newEmail} onChangeText={setNewEmail} autoCapitalize="none" keyboardType="email-address" placeholder="staff@tailorhub.com" />
          <UnderlineInput label="Phone" value={newPhone} onChangeText={setNewPhone} keyboardType="phone-pad" placeholder="+91..." />
          <UnderlineInput label="Password (optional)" value={newPass} onChangeText={setNewPass} secureTextEntry placeholder="Leave empty for auto-password" />

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>ASSIGN ROLE</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {(["TAILOR", "CUTTER", "MANAGER", "ACCOUNTANT", "CUSTOMER_CARE", "ADMIN"] as AppRole[]).map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setNewRole(r)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: newRole === r ? tokens.primary : tokens.secondary,
                      borderColor: newRole === r ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: newRole === r ? tokens.primaryForeground : tokens.foreground }}>
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <AnimatedPressable
            disabled={creating}
            onPress={() => void handleCreateStaff()}
            style={[styles.saveBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
          >
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
              {creating ? "Creating..." : "Create Business Account"}
            </Text>
          </AnimatedPressable>
        </ScrollView>
      </SwipeableBottomSheet>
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
  sheetTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  detailBox: {
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  saveBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
})
