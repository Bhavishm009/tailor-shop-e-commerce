"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import type { PermissionAction, PermissionFlags } from "@/lib/permissions"

const PERM_TTL_MS = 60_000
const memoryCache = new Map<string, { data: Record<string, PermissionFlags>; expiresAt: number }>()

export function usePermissions() {
  const { data: session, status } = useSession()
  const cacheKey = session?.user?.id
    ? `${session.user.id}:${session.user.role}:${session.user.tenantId || "GLOBAL"}`
    : ""

  const [permissions, setPermissions] = useState<Record<string, PermissionFlags>>(() => {
    if (!cacheKey) return {}
    const cached = memoryCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data
    }
    return {}
  })
  const [loading, setLoading] = useState(() => (cacheKey ? !memoryCache.has(cacheKey) : true))

  useEffect(() => {
    if (status !== "authenticated" || !cacheKey) {
      if (status !== "loading") setLoading(false)
      return
    }

    const mem = memoryCache.get(cacheKey)
    if (mem && mem.expiresAt > Date.now()) {
      setPermissions(mem.data)
      setLoading(false)
      return
    }

    let cancelled = false
    void (async () => {
      try {
        const res = await fetch("/api/auth/permissions")
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { permissions?: Record<string, PermissionFlags> }
        if (!cancelled && data.permissions) {
          memoryCache.set(cacheKey, {
            data: data.permissions,
            expiresAt: Date.now() + PERM_TTL_MS,
          })
          setPermissions(data.permissions)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [cacheKey, status])

  const can = (moduleKey: string, action: PermissionAction): boolean => {
    const flags = permissions[moduleKey]
    if (!flags) return false
    if (action === "view") return flags.canView
    if (action === "add") return flags.canAdd
    if (action === "edit") return flags.canEdit
    return flags.canDelete
  }

  return { permissions, loading, can }
}
