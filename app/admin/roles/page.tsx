"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { ALL_ROLES, ROLE_LABELS, type AppRole } from "@/lib/role-routes"
import { usePermissions } from "@/hooks/use-permissions"
import { toast } from "sonner"
import { KeyRound, Plus, Search, ShieldCheck } from "lucide-react"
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
  createdAt: string
}

export default function AdminRolesPage() {
  const { can } = usePermissions()
  const canAdd = can("roles_permissions", "add")
  const canEdit = can("roles_permissions", "edit")
  const [users, setUsers] = useState<StaffUser[]>([])
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState<string>("ALL")
  const [query, setQuery] = useState("")
  const [creating, setCreating] = useState(false)
  const [createModalOpen, setCreateModalOpen] = useState(false)

  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newPhone, setNewPhone] = useState("")
  const [newRole, setNewRole] = useState<AppRole>("CUSTOMER_CARE")
  const [newPassword, setNewPassword] = useState("")

  const [passwordUpdates, setPasswordUpdates] = useState<Record<string, string>>({})

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (roleFilter !== "ALL") params.set("role", roleFilter)
      if (query.trim()) params.set("q", query.trim())
      const res = await fetch(`/api/admin/roles?${params.toString()}`, { cache: "no-store" })
      if (res.ok) {
        setUsers((await res.json()) as StaffUser[])
      }
    } finally {
      setLoading(false)
    }
  }, [query, roleFilter])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          phone: newPhone,
          role: newRole,
          password: newPassword,
        }),
      })
      const payload = (await res.json()) as { error?: string }
      if (!res.ok) {
        toast.error(payload.error || "Failed to create account")
        return
      }
      toast.success("Account created with assigned role")
      setNewName("")
      setNewEmail("")
      setNewPhone("")
      setNewPassword("")
      setCreateModalOpen(false)
      await loadUsers()
    } finally {
      setCreating(false)
    }
  }

  const handleRoleChange = async (userId: string, role: AppRole) => {
    const res = await fetch(`/api/admin/roles/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    })
    const payload = (await res.json()) as { error?: string }
    if (!res.ok) {
      toast.error(payload.error || "Failed to update role")
      return
    }
    toast.success(`Role updated to ${ROLE_LABELS[role]}`)
    await loadUsers()
  }

  const handlePasswordReset = async (userId: string) => {
    const pwd = (passwordUpdates[userId] || "").trim()
    if (pwd.length < 6) {
      toast.error("Password must be at least 6 characters")
      return
    }
    const res = await fetch(`/api/admin/roles/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pwd }),
    })
    const payload = (await res.json()) as { error?: string }
    if (!res.ok) {
      toast.error(payload.error || "Failed to reset password")
      return
    }
    toast.success("Password updated")
    setPasswordUpdates((prev) => ({ ...prev, [userId]: "" }))
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Access Control</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Role & Staff Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Provision Admins, Accountants, Customer Care agents, Tailors, and Customers with password credentials.
          </p>
        </div>
        {canAdd ? (
          <Button onClick={() => setCreateModalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Create Staff / User
          </Button>
        ) : null}
      </div>

      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Staff / User Account</DialogTitle>
            <DialogDescription>Add a new staff member or customer account with a role and password.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-name">Full Name</Label>
                <Input id="new-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Aarav Sharma" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-email">Email</Label>
                <Input id="new-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="staff@tailorhub.com" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-phone">Phone (optional)</Label>
                <Input id="new-phone" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+9198..." />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-role">Role</Label>
                <select
                  id="new-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as AppRole)}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {ALL_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 6 chars"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Saving..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Card className="p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, or phone..."
              className="pl-9"
            />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
            <option value="ALL">All Roles</option>
            {ALL_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading accounts...</p>
          ) : users.length === 0 ? (
            <p className="text-sm text-muted-foreground">No accounts match this filter.</p>
          ) : (
            users.map((user) => (
              <div
                key={user.id}
                className="flex flex-col gap-3 rounded-xl border border-border/70 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                    <p className="font-medium truncate">{user.name}</p>
                    <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {user.email} {user.phone ? `• ${user.phone}` : ""}
                  </p>
                </div>

                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={user.role}
                      onChange={(e) => void handleRoleChange(user.id, e.target.value as AppRole)}
                      aria-label={`Change role for ${user.name}`}
                    >
                      {ALL_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5">
                      <Input
                        type="password"
                        value={passwordUpdates[user.id] || ""}
                        onChange={(e) =>
                          setPasswordUpdates((prev) => ({
                            ...prev,
                            [user.id]: e.target.value,
                          }))
                        }
                        placeholder="New password"
                        className="w-36 h-10"
                      />
                      <Button variant="outline" size="sm" onClick={() => void handlePasswordReset(user.id)}>
                        <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                        Set
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  )
}
