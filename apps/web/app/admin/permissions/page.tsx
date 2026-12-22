"use client"

import type React from "react"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ALL_ROLES, formatRolesLabel, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import type { PermissionFlags, PermissionModuleRecord } from "@/lib/permissions"
import { invalidatePermissionsCache } from "@/hooks/use-permissions"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import { KeyRound, Plus, RotateCcw, Save, Search, ShieldCheck, Trash2, UserCheck } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type MatrixResponse = {
  roles: AppRole[]
  modules: PermissionModuleRecord[]
  matrix: Record<AppRole, Record<string, PermissionFlags>>
}

type UserSummary = {
  id: string
  name: string
  email: string
  role: AppRole
  roles?: AppRole[]
}

type UserPermissionsResponse = {
  users: UserSummary[]
  modules: PermissionModuleRecord[]
  selectedUser: UserSummary | null
  overrides: Record<string, PermissionFlags>
  effective: Record<string, PermissionFlags>
}

function AdminPermissionsInner() {
  const [scopeMode, setScopeMode] = useState<"role" | "user">("role")
  const [selectedRole, setSelectedRole] = useState<AppRole>("ADMIN")
  const [modules, setModules] = useState<PermissionModuleRecord[]>([])
  const [matrix, setMatrix] = useState<Record<AppRole, Record<string, PermissionFlags>> | null>(null)

  const [users, setUsers] = useState<UserSummary[]>([])
  const [selectedUserId, setSelectedUserId] = useState<string>("")
  const [userOverrides, setUserOverrides] = useState<Record<string, PermissionFlags>>({})
  const [userPerms, setUserPerms] = useState<Record<string, PermissionFlags>>({})

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [adding, setAdding] = useState(false)
  const [deletingKey, setDeletingKey] = useState<string | null>(null)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [query, setQuery] = useState("")

  const [newLabel, setNewLabel] = useState("")
  const [newKey, setNewKey] = useState("")
  const [newDesc, setNewDesc] = useState("")

  const loadRoleMatrix = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/permissions", { cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as MatrixResponse
      setModules(data.modules)
      setMatrix(data.matrix)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadUserMatrix = useCallback(async (uid?: string) => {
    setLoading(true)
    try {
      const url = uid
        ? `/api/admin/user-permissions?userId=${encodeURIComponent(uid)}`
        : "/api/admin/user-permissions"
      const res = await fetch(url, { cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as UserPermissionsResponse
      setUsers(data.users || [])
      setModules(data.modules || [])
      if (data.selectedUser) {
        setSelectedUserId(data.selectedUser.id)
      }
      setUserOverrides(data.overrides || {})
      setUserPerms(data.effective || {})
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (scopeMode === "role") {
      void loadRoleMatrix()
    } else {
      void loadUserMatrix(selectedUserId || undefined)
    }
  }, [scopeMode, selectedUserId, loadRoleMatrix, loadUserMatrix])

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return modules
    return modules.filter(
      (m) => m.label.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || m.key.includes(q),
    )
  }, [modules, query])

  const handleAddPermission = async (e: React.FormEvent) => {
    e.preventDefault()
    setAdding(true)
    try {
      const res = await fetch("/api/admin/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newLabel,
          key: newKey,
          description: newDesc,
        }),
      })
      const payload = (await res.json()) as { error?: string }
      if (!res.ok) {
        toast.error(payload.error || "Failed to add permission")
        return
      }
      toast.success("Custom permission added")
      setNewLabel("")
      setNewKey("")
      setNewDesc("")
      setAddModalOpen(false)
      if (scopeMode === "role") await loadRoleMatrix()
      else await loadUserMatrix(selectedUserId || undefined)
    } finally {
      setAdding(false)
    }
  }

  const handleDeleteModule = async (key: string) => {
    setDeletingKey(key)
    try {
      const res = await fetch(`/api/admin/permissions?key=${encodeURIComponent(key)}`, {
        method: "DELETE",
      })
      const payload = (await res.json()) as { error?: string }
      if (!res.ok) {
        toast.error(payload.error || "Failed to delete permission")
        return
      }
      toast.success("Custom permission deleted")
      if (scopeMode === "role") await loadRoleMatrix()
      else await loadUserMatrix(selectedUserId || undefined)
    } finally {
      setDeletingKey(null)
    }
  }

  const toggleFlag = (moduleKey: string, field: keyof PermissionFlags, value: boolean) => {
    if (scopeMode === "role") {
      setMatrix((prev) => {
        if (!prev) return prev
        const roleMap = prev[selectedRole] || {}
        const current = roleMap[moduleKey] || { canView: false, canAdd: false, canEdit: false, canDelete: false }
        return {
          ...prev,
          [selectedRole]: {
            ...roleMap,
            [moduleKey]: {
              ...current,
              [field]: value,
            },
          },
        }
      })
    } else {
      setUserPerms((prev) => {
        const current = prev[moduleKey] || { canView: false, canAdd: false, canEdit: false, canDelete: false }
        return {
          ...prev,
          [moduleKey]: {
            ...current,
            [field]: value,
          },
        }
      })
    }
  }

  const toggleAllForModule = (moduleKey: string, value: boolean) => {
    if (scopeMode === "role") {
      setMatrix((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          [selectedRole]: {
            ...(prev[selectedRole] || {}),
            [moduleKey]: {
              canView: value,
              canAdd: value,
              canEdit: value,
              canDelete: value,
            },
          },
        }
      })
    } else {
      setUserPerms((prev) => ({
        ...prev,
        [moduleKey]: {
          canView: value,
          canAdd: value,
          canEdit: value,
          canDelete: value,
        },
      }))
    }
  }

  const savePermissions = async () => {
    setSaving(true)
    try {
      if (scopeMode === "role") {
        if (!matrix) return
        const res = await fetch("/api/admin/permissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: selectedRole,
            permissions: matrix[selectedRole],
          }),
        })
        if (!res.ok) {
          toast.error("Failed to save role permissions")
          return
        }
        const data = (await res.json()) as { permissions: Record<string, PermissionFlags> }
        setMatrix((prev) => (prev ? { ...prev, [selectedRole]: data.permissions } : prev))
        toast.success(`Saved ${ROLE_LABELS[selectedRole]} permissions`)
        invalidatePermissionsCache()
      } else {
        if (!selectedUserId) return
        const res = await fetch("/api/admin/user-permissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: selectedUserId,
            permissions: userPerms,
          }),
        })
        if (!res.ok) {
          toast.error("Failed to save user permissions")
          return
        }
        toast.success("Saved individual user permissions")
        invalidatePermissionsCache()
        await loadUserMatrix(selectedUserId)
      }
    } finally {
      setSaving(false)
    }
  }

  const resetDefaults = async () => {
    setSaving(true)
    try {
      if (scopeMode === "role") {
        const res = await fetch("/api/admin/permissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: selectedRole,
            reset: true,
          }),
        })
        if (!res.ok) {
          toast.error("Failed to reset role permissions")
          return
        }
        const data = (await res.json()) as { permissions: Record<string, PermissionFlags> }
        setMatrix((prev) => (prev ? { ...prev, [selectedRole]: data.permissions } : prev))
        toast.success(`Reset ${ROLE_LABELS[selectedRole]} to defaults`)
        invalidatePermissionsCache()
      } else {
        if (!selectedUserId) return
        const res = await fetch("/api/admin/user-permissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: selectedUserId,
            reset: true,
          }),
        })
        if (!res.ok) {
          toast.error("Failed to reset user permissions")
          return
        }
        toast.success("Reverted user to role defaults")
        await loadUserMatrix(selectedUserId)
      }
    } finally {
      setSaving(false)
    }
  }

  const activeFlagsMap = scopeMode === "role" ? matrix?.[selectedRole] || {} : userPerms
  const selectedUser = users.find((u) => u.id === selectedUserId) || null

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Access Control</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Role & User Permissions</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Easily add custom permissions and edit View, Add, Edit, and Delete access per role or user.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAddModalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Permission Module
          </Button>
          <Button variant="outline" onClick={() => void resetDefaults()} disabled={saving || loading}>
            <RotateCcw className="mr-2 h-4 w-4" />
            {scopeMode === "role" ? "Reset Role Defaults" : "Revert to Role Defaults"}
          </Button>
          <Button onClick={() => void savePermissions()} disabled={saving || loading}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save Permissions"}
          </Button>
        </div>
      </div>

      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add New Permission Module</DialogTitle>
            <DialogDescription>Create a custom module key to manage View, Add, Edit, and Delete permissions.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddPermission} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="perm-label">Permission Name <span className="text-destructive">*</span></Label>
              <Input
                id="perm-label"
                value={newLabel}
                onChange={(e) => {
                  setNewLabel(e.target.value)
                  if (!newKey) {
                    setNewKey(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9\s_-]/g, "")
                        .replace(/[\s-]+/g, "_"),
                    )
                  }
                }}
                placeholder="VIP Fitting Lounge"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="perm-key">Module Key <span className="text-destructive">*</span></Label>
              <Input
                id="perm-key"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="vip_fitting"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="perm-desc">Description</Label>
              <Input
                id="perm-desc"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Allow booking and managing private VIP fittings"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={adding}>
                {adding ? "Adding..." : "Add Permission"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Mode Switch */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={scopeMode} onValueChange={(v) => setScopeMode(v as "role" | "user")}>
          <TabsList>
            <TabsTrigger value="role">
              <KeyRound className="mr-1.5 h-3.5 w-3.5" />
              By Role
            </TabsTrigger>
            <TabsTrigger value="user">
              <UserCheck className="mr-1.5 h-3.5 w-3.5" />
              By Individual User
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {scopeMode === "user" && (
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            aria-label="Select user for permission override"
            className="min-w-[280px]"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email}) — {formatRolesLabel(u.role, u.roles)}
              </option>
            ))}
          </select>
        )}
      </div>

      {scopeMode === "role" && (
        <div className="flex flex-wrap gap-2">
          {ALL_ROLES.map((role) => {
            const active = selectedRole === role
            return (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`cursor-pointer inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border bg-card text-foreground hover:bg-muted/60"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                {ROLE_LABELS[role]}
              </button>
            )
          })}
        </div>
      )}

      <Card className="p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-accent" />
            <h2 className="font-display text-xl font-semibold">
              {scopeMode === "role"
                ? `${ROLE_LABELS[selectedRole]} Permissions`
                : selectedUser
                  ? `${selectedUser.name} (${formatRolesLabel(selectedUser.role, selectedUser.roles)})`
                  : "User Permissions"}
            </h2>
            <Badge variant="outline">{modules.length} Modules</Badge>
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter modules..."
              className="pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 pr-4 font-semibold">Module</th>
                  <th className="px-4 py-3 text-center font-semibold">View</th>
                  <th className="px-4 py-3 text-center font-semibold">Add</th>
                  <th className="px-4 py-3 text-center font-semibold">Edit</th>
                  <th className="px-4 py-3 text-center font-semibold">Delete</th>
                  <th className="pl-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredModules.map((mod) => {
                  const flags = activeFlagsMap[mod.key] || {
                    canView: false,
                    canAdd: false,
                    canEdit: false,
                    canDelete: false,
                  }
                  const allOn = flags.canView && flags.canAdd && flags.canEdit && flags.canDelete
                  const hasOverride = scopeMode === "user" && Boolean(userOverrides[mod.key])

                  return (
                    <tr key={mod.key} className="hover:bg-muted/30">
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{mod.label}</p>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {mod.key}
                          </Badge>
                          {!mod.isSystem && (
                            <Badge variant="outline" className="text-[10px]">
                              Custom
                            </Badge>
                          )}
                          {hasOverride && (
                            <Badge variant="default" className="text-[10px]">
                              User Override
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{mod.description}</p>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <Switch
                          checked={flags.canView}
                          onCheckedChange={(v) => toggleFlag(mod.key, "canView", v)}
                          aria-label={`${mod.label} View`}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <Switch
                          checked={flags.canAdd}
                          onCheckedChange={(v) => toggleFlag(mod.key, "canAdd", v)}
                          aria-label={`${mod.label} Add`}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <Switch
                          checked={flags.canEdit}
                          onCheckedChange={(v) => toggleFlag(mod.key, "canEdit", v)}
                          aria-label={`${mod.label} Edit`}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <Switch
                          checked={flags.canDelete}
                          onCheckedChange={(v) => toggleFlag(mod.key, "canDelete", v)}
                          aria-label={`${mod.label} Delete`}
                        />
                      </td>
                      <td className="pl-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleAllForModule(mod.key, !allOn)}
                          >
                            {allOn ? "Clear" : "Grant All"}
                          </Button>
                          {!mod.isSystem && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={deletingKey === mod.key}
                              onClick={() => void handleDeleteModule(mod.key)}
                              aria-label={`Delete ${mod.label}`}
                              className="text-destructive hover:text-destructive"
                            >
                              {deletingKey === mod.key ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

export default function AdminPermissionsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading permissions...</div>}>
      <AdminPermissionsInner />
    </Suspense>
  )
}
