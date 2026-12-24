import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { Platform } from "react-native"
import * as SecureStoreNative from "expo-secure-store"
import * as LocalAuthentication from "expo-local-authentication"
import AsyncStorage from "@react-native-async-storage/async-storage"

const SecureStore = {
  getItemAsync: async (key: string) =>
    Platform.OS === "web" ? AsyncStorage.getItem(key) : SecureStoreNative.getItemAsync(key),
  setItemAsync: async (key: string, value: string) => {
    if (Platform.OS === "web") {
      await AsyncStorage.setItem(key, value)
      return
    }
    return SecureStoreNative.setItemAsync(key, value)
  },
  deleteItemAsync: async (key: string) => {
    if (Platform.OS === "web") {
      await AsyncStorage.removeItem(key)
      return
    }
    return SecureStoreNative.deleteItemAsync(key)
  },
}
import { ROLE_LABELS, normalizeMobileRoles, type AppRole, type PermissionAction, type PermissionMap } from "../config/roles"
import { useMobileTheme } from "./ThemeContext"

const TOKEN_STORE_KEY = "tailorhub_mobile_token"
const USER_STORE_KEY = "tailorhub_mobile_user"
const PERMS_STORE_KEY = "tailorhub_mobile_permissions"
const BIO_VAULT_KEY = "tailorhub_mobile_bio_vault"
const BIO_OPT_OUT_KEY = "tailorhub_mobile_bio_opt_out"

export type MobileUser = {
  id: string
  email: string
  name: string
  role: AppRole
  roles?: AppRole[]
  roleLabel: string
  roleLabels?: string[]
  dashboardRoute: string
  phone?: string | null
  profileImage?: string | null
  tenantId?: string | null
  tenantName?: string | null
}

type BioVault = {
  token: string
  user: MobileUser
  permissions: PermissionMap
}

type AuthContextValue = {
  user: MobileUser | null
  token: string | null
  permissions: PermissionMap
  hydrating: boolean
  biometricSupported: boolean
  biometricEnabled: boolean
  biometricEmail: string | null
  loginWithPassword: (email: string, password: string) => Promise<void>
  requestLoginOtp: (email: string) => Promise<string>
  loginWithOtp: (email: string, otp: string) => Promise<void>
  requestPasswordResetOtp: (email: string) => Promise<string>
  resetPasswordWithOtp: (email: string, otp: string, newPassword: string) => Promise<string>
  loginWithBiometrics: () => Promise<void>
  toggleBiometrics: (enabled: boolean) => Promise<boolean>
  signupCustomer: (payload: { name: string; email?: string; phone: string; dateOfBirth?: string }) => Promise<{ message: string; autoSignedIn: boolean }>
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
  const [biometricSupported, setBiometricSupported] = useState(false)
  const [biometricEnabled, setBiometricEnabled] = useState(false)
  const [biometricEmail, setBiometricEmail] = useState<string | null>(null)

  const tokenRef = useRef<string | null>(null)
  tokenRef.current = token
  const permsJsonRef = useRef<string>("{}")

  const syncBioState = useCallback(async () => {
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync()
      const isEnrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false
      const supported = hasHw && isEnrolled
      setBiometricSupported(supported)
      if (!supported) {
        setBiometricEnabled(false)
        setBiometricEmail(null)
        return
      }
      const [optOut, rawVault] = await Promise.all([
        AsyncStorage.getItem(BIO_OPT_OUT_KEY),
        SecureStore.getItemAsync(BIO_VAULT_KEY),
      ])
      if (optOut === "1" || !rawVault) {
        setBiometricEnabled(false)
        setBiometricEmail(null)
        return
      }
      const vault = JSON.parse(rawVault) as BioVault
      if (vault?.token && vault?.user?.id) {
        setBiometricEnabled(true)
        setBiometricEmail(vault.user.phone || vault.user.email || vault.user.name || "Saved User")
      } else {
        setBiometricEnabled(false)
        setBiometricEmail(null)
      }
    } catch {
      setBiometricEnabled(false)
      setBiometricEmail(null)
    }
  }, [])

  const saveBioVault = useCallback(async (nextToken: string, nextUser: MobileUser, nextPerms: PermissionMap) => {
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync()
      const isEnrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false
      const optOut = await AsyncStorage.getItem(BIO_OPT_OUT_KEY)
      if (!hasHw || !isEnrolled || optOut === "1") return
      const payload: BioVault = { token: nextToken, user: nextUser, permissions: nextPerms }
      await SecureStore.setItemAsync(BIO_VAULT_KEY, JSON.stringify(payload))
      setBiometricEnabled(true)
      setBiometricEmail(nextUser.phone || nextUser.email || nextUser.name || "Saved User")
    } catch {
      // ignore hardware keystore failure
    }
  }, [])

  const persistSession = useCallback(
    async (nextToken: string, nextUser: MobileUser, nextPerms: PermissionMap) => {
      const nextPermsJson = JSON.stringify(nextPerms || {})
      permsJsonRef.current = nextPermsJson
      tokenRef.current = nextToken
      setToken(nextToken)
      setUser(nextUser)
      setPermissions(nextPerms)
      await Promise.all([
        SecureStore.setItemAsync(TOKEN_STORE_KEY, nextToken),
        AsyncStorage.setItem(USER_STORE_KEY, JSON.stringify(nextUser)),
        AsyncStorage.setItem(PERMS_STORE_KEY, nextPermsJson),
        saveBioVault(nextToken, nextUser, nextPerms),
      ])
    },
    [saveBioVault],
  )

  const logout = useCallback(async () => {
    tokenRef.current = null
    permsJsonRef.current = "{}"
    setToken(null)
    setUser(null)
    setPermissions({})
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_STORE_KEY),
      AsyncStorage.removeItem(USER_STORE_KEY),
      AsyncStorage.removeItem(PERMS_STORE_KEY),
    ])
    await syncBioState()
  }, [syncBioState])

  const authFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const url = path.startsWith("http") ? path : `${apiBaseUrl}${path}`
      const headers = new Headers(init?.headers || {})
      const activeToken = tokenRef.current
      if (activeToken && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${activeToken}`)
      }
      if (!headers.has("Content-Type") && init?.body && typeof init.body === "string") {
        headers.set("Content-Type", "application/json")
      }
      return fetch(url, { ...init, headers })
    },
    [apiBaseUrl],
  )

  const refreshPermissions = useCallback(async () => {
    const activeToken = tokenRef.current
    if (!activeToken) return
    const res = await fetch(`${apiBaseUrl}/api/auth/permissions`, {
      headers: { Authorization: `Bearer ${activeToken}` },
      cache: "no-store",
    })
    if (res.status === 401) {
      await logout()
      return
    }
    if (!res.ok) return
    const data = (await res.json()) as { role?: AppRole; roles?: AppRole[]; permissions?: PermissionMap }
    if (Array.isArray(data.roles) && data.roles.length > 0) {
      const nextRoles = normalizeMobileRoles(data.role || user?.role, data.roles)
      const nextLabel = nextRoles.map((r) => ROLE_LABELS[r] || r).join(" • ")
      setUser((prev) => {
        if (!prev) return prev
        const same = JSON.stringify(prev.roles || [prev.role]) === JSON.stringify(nextRoles)
        if (same) return prev
        const updated: MobileUser = {
          ...prev,
          role: data.role || prev.role,
          roles: nextRoles,
          roleLabel: nextLabel,
          roleLabels: nextRoles.map((r) => ROLE_LABELS[r] || r),
        }
        void AsyncStorage.setItem(USER_STORE_KEY, JSON.stringify(updated))
        return updated
      })
    }
    if (data.permissions) {
      const nextJson = JSON.stringify(data.permissions)
      if (nextJson !== permsJsonRef.current) {
        permsJsonRef.current = nextJson
        setPermissions(data.permissions)
        await AsyncStorage.setItem(PERMS_STORE_KEY, nextJson)
      }
    }
  }, [apiBaseUrl, logout])

  useEffect(() => {
    void (async () => {
      try {
        const [savedToken, savedUser, savedPerms] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_STORE_KEY),
          AsyncStorage.getItem(USER_STORE_KEY),
          AsyncStorage.getItem(PERMS_STORE_KEY),
        ])
        if (savedToken && savedUser) {
          tokenRef.current = savedToken
          setToken(savedToken)
          setUser(JSON.parse(savedUser) as MobileUser)
          if (savedPerms) {
            permsJsonRef.current = savedPerms
            setPermissions(JSON.parse(savedPerms) as PermissionMap)
          }
        }
        await syncBioState()
      } catch {
        // ignore corrupted cache
      } finally {
        setHydrating(false)
      }
    })()
  }, [syncBioState])

  useEffect(() => {
    if (token) {
      void refreshPermissions()
    }
  }, [token, refreshPermissions])

  const loginWithPassword = useCallback(
    async (identifier: string, password: string) => {
      const cleanId = identifier.trim()
      const res = await fetch(`${apiBaseUrl}/api/auth/mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "password", identifier: cleanId, email: cleanId, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Invalid mobile number, email, or password.")
      }
      await persistSession(data.token, data.user, data.permissions || {})
    },
    [apiBaseUrl, persistSession],
  )

  const requestLoginOtp = useCallback(
    async (identifier: string) => {
      const cleanId = identifier.trim()
      const res = await fetch(`${apiBaseUrl}/api/auth/request-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: cleanId, email: cleanId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Failed to send OTP.")
      }
      return data.message || "OTP sent."
    },
    [apiBaseUrl],
  )

  const loginWithOtp = useCallback(
    async (identifier: string, otp: string) => {
      const cleanId = identifier.trim()
      const res = await fetch(`${apiBaseUrl}/api/auth/mobile-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "otp", identifier: cleanId, email: cleanId, otp: otp.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Invalid or expired OTP.")
      }
      await persistSession(data.token, data.user, data.permissions || {})
    },
    [apiBaseUrl, persistSession],
  )

  const requestPasswordResetOtp = useCallback(
    async (identifier: string) => {
      const cleanId = identifier.trim()
      const res = await fetch(`${apiBaseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "request", identifier: cleanId, email: cleanId }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
      if (!res.ok) {
        throw new Error(data.error || "Failed to send reset OTP.")
      }
      return data.message || "Password reset OTP sent."
    },
    [apiBaseUrl],
  )

  const resetPasswordWithOtp = useCallback(
    async (identifier: string, otp: string, newPassword: string) => {
      const cleanId = identifier.trim()
      const res = await fetch(`${apiBaseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "reset",
          identifier: cleanId,
          email: cleanId,
          otp: otp.trim(),
          newPassword,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
      if (!res.ok) {
        throw new Error(data.error || "Failed to reset password.")
      }
      return data.message || "Password reset successfully."
    },
    [apiBaseUrl],
  )

  const loginWithBiometrics = useCallback(async () => {
    const hasHw = await LocalAuthentication.hasHardwareAsync()
    const enrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false
    if (!hasHw || !enrolled) {
      throw new Error("Biometric authentication is not set up on this device.")
    }
    const rawVault = await SecureStore.getItemAsync(BIO_VAULT_KEY)
    if (!rawVault) {
      throw new Error("Sign in once with Password or OTP first to save Biometric Sign-In.")
    }
    const vault = JSON.parse(rawVault) as BioVault
    const bioLabel = vault.user?.phone || vault.user?.email || vault.user?.name || "TailorHub User"
    const authRes = await LocalAuthentication.authenticateAsync({
      promptMessage: `Sign in as ${bioLabel}`,
      cancelLabel: "Cancel",
      fallbackLabel: "Use Device Passcode",
      disableDeviceFallback: false,
    })
    if (!authRes.success) {
      throw new Error(authRes.error === "user_cancel" ? "Biometric sign-in cancelled." : "Biometric verification failed.")
    }

    const refreshRes = await fetch(`${apiBaseUrl}/api/auth/biometric-refresh`, {
      method: "POST",
      headers: { Authorization: `Bearer ${vault.token}` },
      cache: "no-store",
    })
    if (refreshRes.status === 401) {
      await SecureStore.deleteItemAsync(BIO_VAULT_KEY)
      setBiometricEnabled(false)
      setBiometricEmail(null)
      throw new Error("Saved biometric session expired. Please sign in once with Password or OTP.")
    }
    if (refreshRes.ok) {
      const parsed = (await refreshRes.json().catch(() => ({}))) as {
        token?: string
        user?: MobileUser
        permissions?: PermissionMap
      }
      if (parsed.token && parsed.user) {
        await persistSession(parsed.token, parsed.user, parsed.permissions || vault.permissions || {})
        return
      }
    }
    await persistSession(vault.token, vault.user, vault.permissions || {})
  }, [apiBaseUrl, persistSession])

  const toggleBiometrics = useCallback(
    async (enable: boolean): Promise<boolean> => {
      if (!enable) {
        await AsyncStorage.setItem(BIO_OPT_OUT_KEY, "1")
        await SecureStore.deleteItemAsync(BIO_VAULT_KEY)
        setBiometricEnabled(false)
        setBiometricEmail(null)
        return false
      }
      const hasHw = await LocalAuthentication.hasHardwareAsync()
      const enrolled = hasHw ? await LocalAuthentication.isEnrolledAsync() : false
      if (!hasHw || !enrolled) return false

      const verify = await LocalAuthentication.authenticateAsync({
        promptMessage: "Enable Biometric Sign-In for TailorHub",
        cancelLabel: "Cancel",
      })
      if (!verify.success) return false

      await AsyncStorage.removeItem(BIO_OPT_OUT_KEY)
      if (tokenRef.current && user) {
        const payload: BioVault = { token: tokenRef.current, user, permissions }
        await SecureStore.setItemAsync(BIO_VAULT_KEY, JSON.stringify(payload))
        setBiometricEnabled(true)
        setBiometricEmail(user.phone || user.email || user.name || "Saved User")
      }
      return true
    },
    [permissions, user],
  )

  const signupCustomer = useCallback(
    async (payload: { name: string; email?: string; phone: string; dateOfBirth?: string }) => {
      const cleanBody: Record<string, string> = {
        name: payload.name.trim(),
        phone: payload.phone.trim(),
      }
      if (payload.email?.trim()) {
        cleanBody.email = payload.email.trim().toLowerCase()
      }
      if (payload.dateOfBirth?.trim()) {
        cleanBody.dateOfBirth = payload.dateOfBirth.trim()
      }
      const res = await fetch(`${apiBaseUrl}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanBody),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        message?: string
        token?: string | null
        user?: MobileUser
        permissions?: PermissionMap
      }
      if (!res.ok) {
        throw new Error(data.error || "Signup failed.")
      }
      if (data.token && data.user) {
        await persistSession(data.token, data.user, data.permissions || {})
        return { message: data.message || "Account created! Welcome to TailorHub.", autoSignedIn: true }
      }
      return { message: data.message || "Account created! Sign in with your email OTP.", autoSignedIn: false }
    },
    [apiBaseUrl, persistSession],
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
        biometricSupported,
        biometricEnabled,
        biometricEmail,
        loginWithPassword,
        requestLoginOtp,
        loginWithOtp,
        requestPasswordResetOtp,
        resetPasswordWithOtp,
        loginWithBiometrics,
        toggleBiometrics,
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
