import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { AppState, Linking, Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import * as FileSystem from "expo-file-system/legacy"
import * as IntentLauncher from "expo-intent-launcher"
import * as Notifications from "expo-notifications"
import {
  DEVICE_TOKEN_KEY,
  DISMISSED_UPDATE_VER_KEY,
  SEEN_NOTIFS_KEY,
  ensureNotificationChannel,
  fetchAppReleaseStatus,
  getCurrentAppVersion,
  syncUserNotifications,
  triggerLocalNotification,
  type SyncedAppReleaseUpdate,
  type SyncedMobileNotification,
} from "../lib/notificationSync"
import { registerTailorHubBackgroundTask } from "../tasks/backgroundNotifications"
import { useMobileTheme } from "./ThemeContext"
import { useAuth } from "./AuthContext"

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

export type MobileNotificationItem = SyncedMobileNotification
export type AppReleaseUpdate = SyncedAppReleaseUpdate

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

  const { currentVersionName, currentVersionCode } = getCurrentAppVersion()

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
      await ensureNotificationChannel()

      const { status: existing } = await Notifications.getPermissionsAsync()
      let finalStatus = existing
      if (existing !== "granted") {
        const req = await Notifications.requestPermissionsAsync()
        finalStatus = req.status
      }

      if (finalStatus === "granted") {
        await registerTailorHubBackgroundTask()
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
          // fallback to generated device identifier when FCM isn't configured; WorkManager task still polls
        }
      }

      const regKey = `${apiBaseUrl}:${token || "guest"}:${currentVersionName}:${deviceToken}`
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

  const refreshNotifications = useCallback(async () => {
    if (!user || !token) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    if (refreshInFlightRef.current) return
    refreshInFlightRef.current = true
    try {
      if (!seenHydratedRef.current) {
        const stored = await AsyncStorage.getItem(SEEN_NOTIFS_KEY)
        if (stored) {
          seenIdsRef.current = new Set(JSON.parse(stored) as string[])
        }
        seenHydratedRef.current = true
      }

      const result = await syncUserNotifications({
        apiBaseUrl,
        token,
        currentVersionCode,
        currentVersionName,
        seenIds: seenIdsRef.current,
      })

      if (!result.ok) return
      setNotifications(result.notifications)
      setUnreadCount(result.unreadCount)

      if (result.sawNewUpdateNotice) {
        void checkForUpdatesRef.current?.(true)
      }
    } catch {
      // ignore offline fetch failures
    } finally {
      refreshInFlightRef.current = false
    }
  }, [apiBaseUrl, currentVersionCode, currentVersionName, token, user])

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
        const { ok, status, release, hasUpdate } = await fetchAppReleaseStatus(
          apiBaseUrl,
          currentVersionCode,
          { notifyIfNew: true },
        )
        if (!ok) {
          setUpdateError(
            status === 503
              ? "Server deployment is paused or unavailable right now."
              : `Update check returned status ${status}.`,
          )
          return
        }

        if (hasUpdate && release) {
          setAvailableUpdate(release)
          setUpdateError("")

          const dismissedCode = await AsyncStorage.getItem(`${DISMISSED_UPDATE_VER_KEY}_${apiBaseUrl}`)
          if (manual || release.isMandatory || dismissedCode !== String(release.versionCode)) {
            setUpdateModalVisible(true)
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
    [apiBaseUrl, currentVersionCode, currentVersionName],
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

    const handleNotificationResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return
      const data = response.notification.request.content.data as Record<string, unknown> | undefined
      const title = response.notification.request.content.title || ""
      if (data?.type === "APP_UPDATE" || /update/i.test(title)) {
        void checkForUpdatesRef.current?.(true)
      }
    }

    if (Platform.OS !== "web") {
      void Notifications.getLastNotificationResponseAsync()
        .then(handleNotificationResponse)
        .catch(() => undefined)
    }
    const responseSub = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse)

    return () => {
      responseSub.remove()
    }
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
      "You will receive live order tracking, background alerts, and app update notifications.",
    )
  }, [setupNotificationsAndRegister])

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
