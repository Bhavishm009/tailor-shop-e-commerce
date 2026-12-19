function getRequestOrigin(request?: Request): string | null {
  if (!request) return null

  const originHeader = request.headers.get("origin")?.trim()
  if (originHeader) {
    try {
      return new URL(originHeader).origin
    } catch {
      // fall through
    }
  }

  const forwardedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim()
  if (forwardedHost) {
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
    const isLocal =
      forwardedHost.startsWith("localhost") ||
      forwardedHost.startsWith("127.0.0.1") ||
      forwardedHost.startsWith("[::1]")
    const proto = forwardedProto || (isLocal ? "http" : "https")
    return `${proto}://${forwardedHost}`
  }

  try {
    return new URL(request.url).origin
  } catch {
    return null
  }
}

export function getRpId(request?: Request) {
  const explicit = process.env.PASSKEY_RP_ID || process.env.NEXT_PUBLIC_PASSKEY_RP_ID
  if (explicit) return explicit

  const reqOrigin = getRequestOrigin(request)
  if (reqOrigin) {
    try {
      return new URL(reqOrigin).hostname
    } catch {
      // fall through
    }
  }

  const fromUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL
  if (fromUrl) {
    try {
      return new URL(fromUrl).hostname
    } catch {
      // fall back to localhost below
    }
  }

  return "localhost"
}

export function getRpName() {
  return process.env.PASSKEY_RP_NAME || "TailorHub"
}

export function getExpectedOrigins(request?: Request) {
  const reqOrigin = getRequestOrigin(request)
  const origins = [
    reqOrigin,
    process.env.PASSKEY_ORIGIN,
    process.env.NEXTAUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ].filter(Boolean) as string[]

  return Array.from(new Set(origins))
}
