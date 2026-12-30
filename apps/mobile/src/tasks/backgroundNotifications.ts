import { Platform } from "react-native"
import * as BackgroundTask from "expo-background-task"
import * as TaskManager from "expo-task-manager"
import * as SecureStoreNative from "expo-secure-store"
import { resolveProductionApiUrl } from "../config/apiBaseUrl"
import {
  ensureNotificationChannel,
  fetchAppReleaseStatus,
  getCurrentAppVersion,
  syncUserNotifications,
} from "../lib/notificationSync"

export const TAILORHUB_BACKGROUND_NOTIFY_TASK = "TAILORHUB_BACKGROUND_NOTIFY_TASK"

const TOKEN_STORE_KEY = "tailorhub_mobile_token"

if (Platform.OS !== "web" && !TaskManager.isTaskDefined(TAILORHUB_BACKGROUND_NOTIFY_TASK)) {
  TaskManager.defineTask(TAILORHUB_BACKGROUND_NOTIFY_TASK, async () => {
    try {
      await ensureNotificationChannel()
      const apiBaseUrl = resolveProductionApiUrl()
      const { currentVersionName, currentVersionCode } = getCurrentAppVersion()

      // Check for new Android APK releases even if user is signed out
      await fetchAppReleaseStatus(apiBaseUrl, currentVersionCode, { notifyIfNew: true }).catch(
        () => undefined,
      )

      // Check user-specific unread alerts (orders, assignments, chats, broadcasts)
      const token = await SecureStoreNative.getItemAsync(TOKEN_STORE_KEY).catch(() => null)
      if (token) {
        await syncUserNotifications({
          apiBaseUrl,
          token,
          currentVersionCode,
          currentVersionName,
        }).catch(() => undefined)
      }

      return BackgroundTask.BackgroundTaskResult.Success
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed
    }
  })
}

export async function registerTailorHubBackgroundTask() {
  if (Platform.OS === "web") return
  try {
    const status = await BackgroundTask.getStatusAsync()
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return

    const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(
      TAILORHUB_BACKGROUND_NOTIFY_TASK,
    )
    if (!alreadyRegistered) {
      await BackgroundTask.registerTaskAsync(TAILORHUB_BACKGROUND_NOTIFY_TASK, {
        // Android WorkManager enforces a minimum repeat interval of 15 minutes
        minimumInterval: 15,
      })
    }
  } catch {
    // Ignore on unsupported simulators or OS restrictions
  }
}
