/**
 * Build-time deployment target baked into the Android JS bundle.
 *
 * scripts/release-android.mjs temporarily overwrites these values before each
 * release build so the Forkrail APK talks to the Forkrail backend and the Vercel
 * APK talks to the Vercel backend. The committed "development" values are used
 * for local Expo runs.
 */
export type AndroidDeployment = "development" | "forkrail" | "vercel"

export const ANDROID_DEPLOYMENT: AndroidDeployment = "development"
export const ANDROID_DEPLOYMENT_API_URL = ""
