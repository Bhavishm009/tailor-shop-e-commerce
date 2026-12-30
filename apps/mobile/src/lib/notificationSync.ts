import { Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import * as Application from "expo-application"
import * as Notifications from "expo-notifications"
import { AndroidImportance } from "expo-notifications/build/NotificationChannelManager.types"

export const SEEN_NOTIFS_KEY = "tailorhub_seen_notification_ids"
export const NOTIFIED_UPDATE_VER_KEY = "tailorhub_notified_update_ver"
export const DISMISSED_UPDATE_VER_KEY = "tailorhub_dismissed_update_ver"
export const DEVICE_TOKEN_KEY = "tailorhub_mobile_device_token"
export const TAILORHUB_ALERT_CHANNEL_ID = "tailorhub-alerts"

export type SyncedMobileNotification = {
  id: string
  title: string
  message: string
  type: string
  link?: string | null
  isRead: boolean
  createdAt: string
}

export type SyncedAppReleaseUpdate = {
  platform: string
  versionName: string
  versionCode: number
  apkUrl: string
  releaseNotes: string
  isMandatory: boolean
  updatedAt: string
}

export function getCurrentAppVersion() {
  const currentVersionName = Application.nativeApplicationVersion || "1.1.0"
  const currentVersionCode = Number(Application.nativeBuildVersion || "2") || 2
  return { currentVersionName, currentVersionCode }
}

export async function ensureNotificationChannel() {
  if (Platform.OS !== "android") return
  try {
    await Notifications.setNotificationChannelAsync(TAILORHUB_ALERT_CHANNEL_ID, {
      name: "TailorHub Orders & Updates",
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      sound: "default",
      enableVibrate: true,
      showBadge: true,
    })
  } catch {
    // ignore channel setup errors on unsupported environments
  }
}

export async function triggerLocalNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
) {
  if (Platform.OS === "web") return
  try {
    await ensureNotificationChannel()
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        ...(data ? { data } : {}),
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: TAILORHUB_ALERT_CHANNEL_ID }
          : null,
    })
  } catch {
    // ignore local notification failures
  }
}

export async function fetchAppReleaseStatus(
  apiBaseUrl: string,
  currentVersionCode: number,
  options?: { notifyIfNew?: boolean },
): Promise<{
  ok: boolean
  status: number
  release: SyncedAppReleaseUpdate | null
  hasUpdate: boolean
}> {
  const res = await fetch(`${apiBaseUrl}/api/app-release?platform=${Platform.OS}`, {
    cache: "no-store",
  })
  if (!res.ok) {
    return { ok: false, status: res.status, release: null, hasUpdate: false }
  }

  const release = (await res.json()) as SyncedAppReleaseUpdate
  const hasUpdate = Boolean(release && Number(release.versionCode) > currentVersionCode)

  if (hasUpdate && release && options?.notifyIfNew !== false) {
    const hostVerPrefix = `${apiBaseUrl}:`
    const notifiedKey = `${NOTIFIED_UPDATE_VER_KEY}_${apiBaseUrl}`
    const lastNotifiedCode = await AsyncStorage.getItem(notifiedKey)
    if (lastNotifiedCode !== `${hostVerPrefix}${release.versionCode}`) {
      await AsyncStorage.setItem(notifiedKey, `${hostVerPrefix}${release.versionCode}`)
      await triggerLocalNotification(
        `TailorHub Update v${release.versionName} Available`,
        release.releaseNotes || "Tap to open TailorHub and install the latest release.",
        {
          type: "APP_UPDATE",
          versionCode: release.versionCode,
          versionName: release.versionName,
          apkUrl: release.apkUrl,
        },
      )
    }
  }

  return { ok: true, status: res.status, release, hasUpdate }
}

export async function syncUserNotifications(params: {
  apiBaseUrl: string
  token: string
  currentVersionCode: number
  currentVersionName: string
  seenIds?: Set<string>
}): Promise<{
  ok: boolean
  notifications: SyncedMobileNotification[]
  unreadCount: number
  sawNewUpdateNotice: boolean
  seenIds: Set<string>
}> {
  const res = await fetch(`${params.apiBaseUrl}/api/notifications?limit=30`, {
    headers: {
      Authorization: `Bearer ${params.token}`,
    },
    cache: "no-store",
  })

  const activeSeen = params.seenIds || new Set<string>()
  if (!params.seenIds) {
    const stored = await AsyncStorage.getItem(SEEN_NOTIFS_KEY)
    if (stored) {
      try {
        for (const id of JSON.parse(stored) as string[]) {
          activeSeen.add(id)
        }
      } catch {
        // ignore corrupt cache
      }
    }
  }

  if (!res.ok) {
    return {
      ok: false,
      notifications: [],
      unreadCount: 0,
      sawNewUpdateNotice: false,
      seenIds: activeSeen,
    }
  }

  const data = (await res.json()) as {
    notifications?: SyncedMobileNotification[]
    unreadCount?: number
  }
  const list = Array.isArray(data.notifications) ? data.notifications : []
  const unreadCount =
    typeof data.unreadCount === "number"
      ? data.unreadCount
      : list.filter((n) => !n.isRead).length

  const notifiedUpdateVer = await AsyncStorage.getItem(
    `${NOTIFIED_UPDATE_VER_KEY}_${params.apiBaseUrl}`,
  )

  let added = false
  let sawNewUpdateNotice = false

  for (const item of list) {
    if (!item.isRead && !activeSeen.has(item.id)) {
      activeSeen.add(item.id)
      added = true

      if (item.type === "APP_UPDATE") {
        const codeMatch = Number(item.link?.match(/[?&]v=(\d+)/)?.[1] || "0")
        const verMatch = item.title.match(/v(\d+\.\d+\.\d+)/i)?.[1]
        if (
          (codeMatch > 0 && codeMatch <= params.currentVersionCode) ||
          verMatch === params.currentVersionName ||
          (notifiedUpdateVer &&
            codeMatch > 0 &&
            notifiedUpdateVer === `${params.apiBaseUrl}:${codeMatch}`)
        ) {
          continue
        }
        sawNewUpdateNotice = true
      }

      await triggerLocalNotification(item.title, item.message, {
        type: item.type,
        link: item.link || "",
        notificationId: item.id,
      })
    }
  }

  if (added) {
    const trimmed = Array.from(activeSeen).slice(-120)
    activeSeen.clear()
    for (const id of trimmed) activeSeen.add(id)
    await AsyncStorage.setItem(SEEN_NOTIFS_KEY, JSON.stringify(trimmed))
  }

  return {
    ok: true,
    notifications: list,
    unreadCount,
    sawNewUpdateNotice,
    seenIds: activeSeen,
  }
}
