import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { AppState, Linking, Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import * as Application from "expo-application"
import * as FileSystem from "expo-file-system/legacy"
import * as IntentLauncher from "expo-intent-launcher"
import * as Notifications from "expo-notifications"
import { useMobileTheme } from "./ThemeContext"
import { useAuth } from "./AuthContext"

const SEEN_NOTIFS_KEY = "tailorhub_seen_notification_ids"
const NOTIFIED_UPDATE_VER_KEY = "tailorhub_notified_update_ver"
const DISMISSED_UPDATE_VER_KEY = "tailorhub_dismissed_update_ver"
const DEVICE_TOKEN_KEY = "tailorhub_mobile_device_token"

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

export type MobileNotificationItem = {
  id: string
  title: string
  message: string
  type: string
  link?: string | null
  isRead: boolean
  createdAt: string
}

export type AppReleaseUpdate = {
  platform: string
  versionName: string
  versionCode: number
  apkUrl: string
  releaseNotes: string
  isMandatory: boolean
  updatedAt: string
}

type NotificationAndUpdateContextValue = {
  notifications: MobileNotificationItem[]
  unreadCount: number
  currentVersionName: string
  currentVersionCode: number
  availableUpdate: AppReleaseUpdate | null
  updateModalVisible: boolean
  dismissUpdateModal: () => void
  showUpdateModal: () => void
  checkingUpdate: boolean
  downloadingUpdate: boolean
  downloadProgress: number
  updateError: string
  checkForUpdates: (manual?: boolean) => Promise<void>
  downloadAndInstallUpdate: () => Promise<void>
  refreshNotifications: () => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  sendTestNotification: () => Promise<void>
}

const NotificationAndUpdateContext = createContext<NotificationAndUpdateContextValue | null>(null)

export function NotificationAndUpdateProvider({ children }: { children: React.ReactNode }) {
  const { apiBaseUrl } = useMobileTheme()
  const { user, token, authFetch } = useAuth()

  const currentVersionName = Application.nativeApplicationVersion || "1.1.0"
  const currentVersionCode = Number(Application.nativeBuildVersion || "2") || 2

  const [notifications, setNotifications] = useState<MobileNotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [availableUpdate, setAvailableUpdate] = useState<AppReleaseUpdate | null>(null)
  const [updateModalVisible, setUpdateModalVisible] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [downloadingUpdate, setDownloadingUpdate] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [updateError, setUpdateError] = useState("")
  const seenIdsRef = useRef<Set<string>>(new Set())
  const seenHydratedRef = useRef(false)
  const refreshInFlightRef = useRef(false)
  const updateCheckInFlightRef = useRef(false)
  const lastUpdateCheckAtRef = useRef(0)
  const lastRegisteredTokenKeyRef = useRef("")
  const checkForUpdatesRef = useRef<((manual?: boolean) => Promise<void>) | null>(null)

  const setupNotificationsAndRegister = useCallback(async () => {
    try {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("tailorhub-alerts", {
          name: "TailorHub Orders & Updates",
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
        })
      }

      const { status: existing } = await Notifications.getPermissionsAsync()
      let finalStatus = existing
      if (existing !== "granted") {
        const req = await Notifications.requestPermissionsAsync()
        finalStatus = req.status
      }

      let deviceToken = await AsyncStorage.getItem(DEVICE_TOKEN_KEY)
      if (!deviceToken) {
        deviceToken = `th-${Platform.OS}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
        await AsyncStorage.setItem(DEVICE_TOKEN_KEY, deviceToken)
      }

      if (finalStatus === "granted") {
        try {
          const pushToken = await Notifications.getDevicePushTokenAsync()
          if (pushToken?.data) {
            deviceToken = String(pushToken.data)
          }
        } catch {
          // fallback to generated device identifier when FCM isn't configured
        }
      }

      const regKey = `${apiBaseUrl}:${token || "guest"}:${currentVersionName}`
      if (lastRegisteredTokenKeyRef.current === regKey) return
      lastRegisteredTokenKeyRef.current = regKey

      const headers: Record<string, string> = { "Content-Type": "application/json" }
      if (token) headers.Authorization = `Bearer ${token}`
      await fetch(`${apiBaseUrl}/api/notifications/mobile-token`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          token: deviceToken,
          platform: Platform.OS,
          appVersion: currentVersionName,
        }),
      }).catch(() => undefined)
    } catch {
      // ignore permission errors on unsupported devices
    }
  }, [apiBaseUrl, currentVersionName, token])

  const triggerLocalNotification = useCallback(async (title: string, body: string) => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: true,
        },
        trigger:
          Platform.OS === "android"
            ? { channelId: "tailorhub-alerts" }
            : null,
      })
    } catch {
      // ignore local notification failures
    }
  }, [])

  const refreshNotifications = useCallback(async () => {
    if (!user || !token) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    if (refreshInFlightRef.current) return
    refreshInFlightRef.current = true
    try {
      const res = await authFetch("/api/notifications?limit=30")
      if (!res.ok) return
      const data = (await res.json()) as {
        notifications?: MobileNotificationItem[]
        unreadCount?: number
      }
      const list = Array.isArray(data.notifications) ? data.notifications : []
      setNotifications(list)
      setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : list.filter((n) => !n.isRead).length)

      if (!seenHydratedRef.current) {
        const stored = await AsyncStorage.getItem(SEEN_NOTIFS_KEY)
        if (stored) {
          seenIdsRef.current = new Set(JSON.parse(stored) as string[])
        }
        seenHydratedRef.current = true
      }

      const notifiedUpdateVer = await AsyncStorage.getItem(`${NOTIFIED_UPDATE_VER_KEY}_${apiBaseUrl}`)
      let added = false
      let sawNewUpdateNotice = false
      for (const item of list) {
        if (!item.isRead && !seenIdsRef.current.has(item.id)) {
          seenIdsRef.current.add(item.id)
          added = true
          // Skip firing duplicate OS alert for APP_UPDATE if update checker already notified or version is current/older
          if (item.type === "APP_UPDATE") {
            const codeMatch = Number(item.link?.match(/[?&]v=(\d+)/)?.[1] || "0")
            const verMatch = item.title.match(/v(\d+\.\d+\.\d+)/i)?.[1]
            if (
              (codeMatch > 0 && codeMatch <= currentVersionCode) ||
              verMatch === currentVersionName ||
              (notifiedUpdateVer && codeMatch > 0 && notifiedUpdateVer === `${apiBaseUrl}:${codeMatch}`)
            ) {
              continue
            }
            sawNewUpdateNotice = true
          }
          await triggerLocalNotification(item.title, item.message)
        }
      }
      if (sawNewUpdateNotice) {
        void checkForUpdatesRef.current?.(true)
      }
      if (added) {
        const trimmed = Array.from(seenIdsRef.current).slice(-120)
        seenIdsRef.current = new Set(trimmed)
        await AsyncStorage.setItem(SEEN_NOTIFS_KEY, JSON.stringify(trimmed))
      }
    } catch {
      // ignore offline fetch failures
    } finally {
      refreshInFlightRef.current = false
    }
  }, [authFetch, currentVersionCode, currentVersionName, token, triggerLocalNotification, user])

  const markAllNotificationsRead = useCallback(async () => {
    if (!user || !token) return
    await authFetch("/api/notifications", { method: "PATCH" }).catch(() => undefined)
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setUnreadCount(0)
  }, [authFetch, token, user])

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (updateCheckInFlightRef.current) return
      const now = Date.now()
      if (!manual && now - lastUpdateCheckAtRef.current < 15_000) {
        return
      }
      updateCheckInFlightRef.current = true
      lastUpdateCheckAtRef.current = now
      setCheckingUpdate(true)
      if (manual) setUpdateError("")
      try {
        const res = await fetch(`${apiBaseUrl}/api/app-release?platform=${Platform.OS}`, {
          cache: "no-store",
        })
        if (!res.ok) {
          setUpdateError(
            res.status === 503
              ? "Server deployment is paused or unavailable right now."
              : `Update check returned status ${res.status}.`,
          )
          return
        }
        const release = (await res.json()) as AppReleaseUpdate
        const hostVerPrefix = `${apiBaseUrl}:`
        if (release && Number(release.versionCode) > currentVersionCode) {
          setAvailableUpdate(release)
          setUpdateError("")

          const [dismissedCode, lastNotifiedCode] = await Promise.all([
            AsyncStorage.getItem(`${DISMISSED_UPDATE_VER_KEY}_${apiBaseUrl}`),
            AsyncStorage.getItem(`${NOTIFIED_UPDATE_VER_KEY}_${apiBaseUrl}`),
          ])
          if (manual || release.isMandatory || dismissedCode !== String(release.versionCode)) {
            setUpdateModalVisible(true)
          }

          if (lastNotifiedCode !== `${hostVerPrefix}${release.versionCode}`) {
            await AsyncStorage.setItem(
              `${NOTIFIED_UPDATE_VER_KEY}_${apiBaseUrl}`,
              `${hostVerPrefix}${release.versionCode}`,
            )
            await triggerLocalNotification(
              `TailorHub Update v${release.versionName} Available`,
              release.releaseNotes || "Tap to open TailorHub and install the latest release.",
            )
          }
        } else {
          setAvailableUpdate(null)
          setUpdateModalVisible(false)
          setUpdateError(manual ? `You are on the latest version (v${currentVersionName}).` : "")
        }
      } catch {
        if (manual) setUpdateError("Could not check for updates right now.")
      } finally {
        setCheckingUpdate(false)
        updateCheckInFlightRef.current = false
      }
    },
    [apiBaseUrl, currentVersionCode, currentVersionName, triggerLocalNotification],
  )

  checkForUpdatesRef.current = checkForUpdates

  const downloadAndInstallUpdate = useCallback(async () => {
    if (!availableUpdate) return
    const rawTargetUrl = availableUpdate.apkUrl.startsWith("http")
      ? availableUpdate.apkUrl
      : `${apiBaseUrl}${availableUpdate.apkUrl.startsWith("/") ? "" : "/"}${availableUpdate.apkUrl}`
    const targetUrl = rawTargetUrl.includes("v=")
      ? rawTargetUrl
      : `${rawTargetUrl}${rawTargetUrl.includes("?") ? "&" : "?"}v=${availableUpdate.versionCode}`

    if (Platform.OS !== "android") {
      await Linking.openURL(targetUrl)
      return
    }

    setDownloadingUpdate(true)
    setDownloadProgress(0)
    setUpdateError("")
    try {
      const destUri = `${FileSystem.cacheDirectory}TailorHub-v${availableUpdate.versionName}-${availableUpdate.versionCode}.apk`
      await FileSystem.deleteAsync(destUri, { idempotent: true }).catch(() => undefined)
      const resumable = FileSystem.createDownloadResumable(targetUrl, destUri, {}, (progress) => {
        if (progress.totalBytesExpectedToWrite > 0) {
          setDownloadProgress(
            Math.min(1, progress.totalBytesWritten / progress.totalBytesExpectedToWrite),
          )
        }
      })
      const result = await resumable.downloadAsync()
      if (!result?.uri || (typeof result.status === "number" && (result.status < 200 || result.status >= 300))) {
        throw new Error(`Download failed (status ${result?.status ?? "unknown"}).`)
      }
      const info = await FileSystem.getInfoAsync(result.uri)
      if (!info.exists || ("size" in info && typeof info.size === "number" && info.size < 500_000)) {
        throw new Error("Downloaded APK file appears incomplete.")
      }
      const contentUri = await FileSystem.getContentUriAsync(result.uri)
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: contentUri,
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
        type: "application/vnd.android.package-archive",
      })
    } catch {
      setUpdateError("In-app install failed. Opening browser download instead...")
      await Linking.openURL(targetUrl).catch(() => undefined)
    } finally {
      setDownloadingUpdate(false)
    }
  }, [apiBaseUrl, availableUpdate])

  useEffect(() => {
    void setupNotificationsAndRegister()
    void checkForUpdates(false)
  }, [checkForUpdates, setupNotificationsAndRegister])

  useEffect(() => {
    let lastResumeAt = Date.now()
    const syncOnActive = () => {
      const now = Date.now()
      if (now - lastResumeAt < 10_000) return
      lastResumeAt = now
      void checkForUpdates(false)
      if (user && token) {
        void refreshNotifications()
      }
    }

    if (user && token) {
      void refreshNotifications()
    } else {
      setNotifications([])
      setUnreadCount(0)
    }
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        syncOnActive()
      }
    })
    const pollTimer = setInterval(() => {
      if (AppState.currentState === "active") {
        void checkForUpdates(false)
        if (user && token) {
          void refreshNotifications()
        }
      }
    }, 180_000)
    return () => {
      appSub.remove()
      clearInterval(pollTimer)
    }
  }, [checkForUpdates, refreshNotifications, token, user?.id, user?.role])

  const sendTestNotification = useCallback(async () => {
    await setupNotificationsAndRegister()
    await triggerLocalNotification(
      "TailorHub Notifications Active",
      "You will receive live order tracking and app update alerts here.",
    )
  }, [setupNotificationsAndRegister, triggerLocalNotification])

  return (
    <NotificationAndUpdateContext.Provider
      value={{
        notifications,
        unreadCount,
        currentVersionName,
        currentVersionCode,
        availableUpdate,
        updateModalVisible,
        dismissUpdateModal: () => {
          setUpdateModalVisible(false)
          if (availableUpdate) {
            void AsyncStorage.setItem(`${DISMISSED_UPDATE_VER_KEY}_${apiBaseUrl}`, String(availableUpdate.versionCode))
          }
        },
        showUpdateModal: () => setUpdateModalVisible(true),
        checkingUpdate,
        downloadingUpdate,
        downloadProgress,
        updateError,
        checkForUpdates,
        downloadAndInstallUpdate,
        refreshNotifications,
        markAllNotificationsRead,
        sendTestNotification,
      }}
    >
      {children}
    </NotificationAndUpdateContext.Provider>
  )
}

export function useNotificationsAndUpdate() {
  const ctx = useContext(NotificationAndUpdateContext)
  if (!ctx) {
    throw new Error("useNotificationsAndUpdate must be used inside NotificationAndUpdateProvider")
  }
  return ctx
}
