import { Platform } from "react-native"
import { ANDROID_DEPLOYMENT_API_URL } from "./deployment"

export function normalizeApiUrl(raw?: string | null): string {
  return (raw || "").trim().replace(/\/+$/, "")
}

export function resolveProductionApiUrl(): string {
  // Release APKs get their deployment URL baked in by scripts/release-android.mjs.
  const releaseApiUrl = normalizeApiUrl(ANDROID_DEPLOYMENT_API_URL)
  if (releaseApiUrl) return releaseApiUrl

  const envApiUrl = normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL)
  if (envApiUrl) return envApiUrl

  // Local Expo runs: `yarn dev` sets EXPO_PUBLIC_API_URL to the LAN address.
  // These defaults cover a plain `expo start` on an emulator/simulator.
  return Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000"
}
