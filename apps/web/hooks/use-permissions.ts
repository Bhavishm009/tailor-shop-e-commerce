"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { io, type Socket } from "socket.io-client"
import type { PermissionAction, PermissionFlags } from "@/lib/permissions"

const PERM_TTL_MS = 60_000
const FOCUS_THROTTLE_MS = 2_000
const memoryCache = new Map<string, { data: Record<string, PermissionFlags>; expiresAt: number }>()
const PERMS_UPDATED_EVENT = "tailorhub:permissions-updated"
const PERMS_STORAGE_KEY = "tailorhub:permissions-version"

let sharedSocket: Socket | null = null
let sharedSocketUserId = ""
let socketBootPromise: Promise<void> | null = null
let lastFocusCheckAt = 0

export function invalidatePermissionsCache() {
  memoryCache.clear()
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PERMS_UPDATED_EVENT))
    try {
      window.localStorage.setItem(PERMS_STORAGE_KEY, String(Date.now()))
    } catch {
      // Ignore storage quota errors
    }
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const ch = new BroadcastChannel("tailorhub:permissions")
        ch.postMessage({ type: "updated", ts: Date.now() })
        ch.close()
      } catch {
        // Ignore BroadcastChannel errors
      }
    }
  }
}

export function usePermissions() {
  const { data: session, status } = useSession()
  const userId = session?.user?.id || ""
  const userRole = session?.user?.role || ""
  const userRolesKey = Array.isArray(session?.user?.roles) && session.user.roles.length > 0
    ? session.user.roles.join(",")
    : userRole
  const cacheKey = userId ? `${userId}:${userRolesKey}:${session?.user?.tenantId || "GLOBAL"}` : ""

  const [permissions, setPermissions] = useState<Record<string, PermissionFlags>>(() => {
    if (!cacheKey) return {}
    const cached = memoryCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data
    }
    return {}
  })
  const [loading, setLoading] = useState(() => (cacheKey ? !memoryCache.has(cacheKey) : true))

  const fetchPermissions = useCallback(
    async (force = false) => {
      if (status !== "authenticated" || !cacheKey) {
        if (status !== "loading") setLoading(false)
        return
      }

      if (!force) {
        const mem = memoryCache.get(cacheKey)
        if (mem && mem.expiresAt > Date.now()) {
          setPermissions(mem.data)
          setLoading(false)
          return
        }
      }

      try {
        const res = await fetch("/api/auth/permissions", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as { permissions?: Record<string, PermissionFlags> }
        if (data.permissions) {
          memoryCache.set(cacheKey, {
            data: data.permissions,
            expiresAt: Date.now() + PERM_TTL_MS,
          })
          setPermissions(data.permissions)
        }
      } finally {
        setLoading(false)
      }
    },
    [cacheKey, status],
  )

  useEffect(() => {
    void fetchPermissions(false)
  }, [fetchPermissions])

  useEffect(() => {
    if (status !== "authenticated" || !cacheKey || !userId) return

    const triggerRefresh = () => {
      memoryCache.clear()
      void fetchPermissions(true)
    }

    const onUpdated = () => triggerRefresh()
    const onStorage = (e: StorageEvent) => {
      if (e.key === PERMS_STORAGE_KEY) triggerRefresh()
    }
    const onFocusOrVisible = () => {
      if (document.visibilityState !== "visible") return
      const now = Date.now()
      if (now - lastFocusCheckAt < FOCUS_THROTTLE_MS) return
      lastFocusCheckAt = now
      void fetchPermissions(true)
    }

    window.addEventListener(PERMS_UPDATED_EVENT, onUpdated)
    window.addEventListener("storage", onStorage)
    window.addEventListener("focus", onFocusOrVisible)
    document.addEventListener("visibilitychange", onFocusOrVisible)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("tailorhub:permissions")
        channel.onmessage = () => triggerRefresh()
      } catch {
        channel = null
      }
    }

    // Event-driven Socket.IO listener: refreshes immediately when Admin changes a role or user permission
    let cancelled = false
    const onSocketPermUpdate = (payload?: { scope?: string; role?: string; userId?: string }) => {
      const userRolesSet = new Set<string>(
        Array.isArray(session?.user?.roles) && session.user.roles.length > 0
          ? session.user.roles
          : userRole
            ? [userRole]
            : [],
      )
      const applies =
        !payload ||
        payload.scope === "all" ||
        (payload.scope === "role" && (!payload.role || userRolesSet.has(payload.role))) ||
        (payload.scope === "user" && payload.userId === userId)

      if (applies) {
        triggerRefresh()
        window.dispatchEvent(new CustomEvent("tailorhub:permissions-remote-sync"))
      }
    }

    const connectSocket = async () => {
      try {
        if (!socketBootPromise) {
          socketBootPromise = fetch("/api/socket/init", { cache: "no-store" })
            .then(() => undefined)
            .catch(() => {
              socketBootPromise = null
            })
        }
        await socketBootPromise
        if (cancelled) return

        if (!sharedSocket || sharedSocketUserId !== userId) {
          sharedSocket?.disconnect()
          sharedSocket = io({
            path: "/api/socket/io",
            addTrailingSlash: false,
            transports: ["websocket", "polling"],
            reconnection: true,
          })
          sharedSocketUserId = userId
          sharedSocket.on("connect", () => {
            sharedSocket?.emit("user:join", { userId })
          })
        }
        sharedSocket.on("permissions:updated", onSocketPermUpdate)
      } catch {
        // Ignore socket fallback errors; BroadcastChannel and focus revalidation still work
      }
    }

    void connectSocket()

    return () => {
      cancelled = true
      window.removeEventListener(PERMS_UPDATED_EVENT, onUpdated)
      window.removeEventListener("storage", onStorage)
      window.removeEventListener("focus", onFocusOrVisible)
      document.removeEventListener("visibilitychange", onFocusOrVisible)
      channel?.close()
      sharedSocket?.off("permissions:updated", onSocketPermUpdate)
    }
  }, [cacheKey, fetchPermissions, status, userId, userRole])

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
