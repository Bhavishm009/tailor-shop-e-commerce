import React, { createContext, useCallback, useContext, useEffect, useState } from "react"
import * as SecureStore from "expo-secure-store"
import AsyncStorage from "@react-native-async-storage/async-storage"
import type { AppRole, PermissionAction, PermissionMap } from "../config/roles"
import { useMobileTheme } from "./ThemeContext"

const TOKEN_STORE_KEY = "tailorhub_mobile_token"
const USER_STORE_KEY = "tailorhub_mobile_user"
const PERMS_STORE_KEY = "tailorhub_mobile_permissions"

export type MobileUser = {
  id: string
  email: string
  name: string
  role: AppRole
  roleLabel: string
  dashboardRoute: string
  phone?: string | null
  profileImage?: string | null
  tenantId?: string | null
  tenantName?: string | null
}

type AuthContextValue = {
  user: MobileUser | null
  token: string | null
  permissions: PermissionMap
  hydrating: boolean
  loginWithPassword: (email: string, password: string) => Promise<void>
  requestLoginOtp: (email: string) => Promise<string>
  loginWithOtp: (email: string, otp: string) => Promise<void>
  signupCustomer: (payload: { name: string; email: string; phone: string; dateOfBirth: string }) => Promise<string>
  refreshPermissions: () => Promise<void>
  logout: () => Promise<void>
  can: (moduleKey: string, action?: PermissionAction) => boolean
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { apiBaseUrl } = useMobileTheme()
  const [user, setUser] = useState<MobileUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [permissions, setPermissions] = useState<PermissionMap>({})
  const [hydrating, setHydrating] = useState(true)

  const persistSession = useCallback(async (nextToken: string, nextUser: MobileUser, nextPerms: PermissionMap) => {
    setToken(nextToken)
    setUser(nextUser)
    setPermissions(nextPerms)
    await Promise.all([
      SecureStore.setItemAsync(TOKEN_STORE_KEY, nextToken),
      AsyncStorage.setItem(USER_STORE_KEY, JSON.stringify(nextUser)),
      AsyncStorage.setItem(PERMS_STORE_KEY, JSON.stringify(nextPerms)),
    ])
  }, [])

  const logout = useCallback(async () => {
    setToken(null)
    setUser(null)
    setPermissions({})
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_STORE_KEY),
      AsyncStorage.removeItem(USER_STORE_KEY),
      AsyncStorage.removeItem(PERMS_STORE_KEY),
    ])
  }, [])

  const authFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const url = path.startsWith("http") ? path : `${apiBaseUrl}${path}`
      const headers = new Headers(init?.headers || {})
      if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`)
      }
      if (!headers.has("Content-Type") && init?.body && typeof init.body === "string") {
        headers.set("Content-Type", "application/json")
      }
      return fetch(url, { ...init, headers })
    },
    [apiBaseUrl, token],
  )

  const refreshPermissions = useCallback(async () => {
    if (!token) return
    const res = await fetch(`${apiBaseUrl}/api/auth/permissions`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
    if (res.status === 401) {
      await logout()
      return
    }
    if (!res.ok) return
    const data = (await res.json()) as { permissions?: PermissionMap }
    if (data.permissions) {
      setPermissions(data.permissions)
      await AsyncStorage.setItem(PERMS_STORE_KEY, JSON.stringify(data.permissions))
    }
  }, [apiBaseUrl, logout, token])

  useEffect(() => {
    void (async () => {
      try {
        const [savedToken, savedUser, savedPerms] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_STORE_KEY),
          AsyncStorage.getItem(USER_STORE_KEY),
          AsyncStorage.getItem(PERMS_STORE_KEY),
        ])
        if (savedToken && savedUser) {
          setToken(savedToken)
          setUser(JSON.parse(savedUser) as MobileUser)
          if (savedPerms) {
            setPermissions(JSON.parse(savedPerms) as PermissionMap)
          }
        }
      } catch {
        // ignore corrupted cache
      } finally {
        setHydrating(false)
      }
    })()
  }, [])

  useEffect(() => {
    if (token) {
      void refreshPermissions()
    }
  }, [token, refreshPermissions])

  const loginWithPassword = useCallback(
    async (email: string, password: string) => {
      const res = await fetch(`${apiBaseUrl}/api/auth/mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "password", email: email.trim(), password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Invalid email or password.")
      }
      await persistSession(data.token, data.user, data.permissions || {})
    },
    [apiBaseUrl, persistSession],
  )

  const requestLoginOtp = useCallback(
    async (email: string) => {
      const res = await fetch(`${apiBaseUrl}/api/auth/request-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Failed to send OTP.")
      }
      return data.message || "OTP sent to your email."
    },
    [apiBaseUrl],
  )

  const loginWithOtp = useCallback(
    async (email: string, otp: string) => {
      const res = await fetch(`${apiBaseUrl}/api/auth/mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "otp", email: email.trim(), otp: otp.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Invalid or expired OTP.")
      }
      await persistSession(data.token, data.user, data.permissions || {})
    },
    [apiBaseUrl, persistSession],
  )

  const signupCustomer = useCallback(
    async (payload: { name: string; email: string; phone: string; dateOfBirth: string }) => {
      const res = await fetch(`${apiBaseUrl}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Signup failed.")
      }
      return data.message || "Account created! Sign in with your email OTP."
    },
    [apiBaseUrl],
  )

  const can = useCallback(
    (moduleKey: string, action: PermissionAction = "view") => {
      if (user?.role === "ADMIN" && (moduleKey === "roles_permissions" || moduleKey === "dashboard")) {
        return true
      }
      const flags = permissions[moduleKey]
      if (!flags) return user?.role === "ADMIN"
      if (action === "view") return flags.canView
      if (action === "add") return flags.canAdd
      if (action === "edit") return flags.canEdit
      return flags.canDelete
    },
    [permissions, user?.role],
  )

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        permissions,
        hydrating,
        loginWithPassword,
        requestLoginOtp,
        loginWithOtp,
        signupCustomer,
        refreshPermissions,
        logout,
        can,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider")
  return ctx
}
