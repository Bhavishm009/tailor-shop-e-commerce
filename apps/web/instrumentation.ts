export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  if (process.env.NEXT_PHASE === "phase-production-build") return
  if (!process.env.DATABASE_URL) return

  try {
    const { syncReleaseManifestAndNotify } = await import("@/lib/app-release")
    await syncReleaseManifestAndNotify()
  } catch (err) {
    console.error("[instrumentation/register]", err)
  }
}
