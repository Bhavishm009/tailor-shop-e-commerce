import type { AppRole } from "@/lib/role-routes"

export type MobileTokenPayload = {
  id: string
  email?: string | null
  phone?: string | null
  name: string
  role: AppRole
  roles?: AppRole[]
  tenantId: string | null
  image: string | null
  exp: number
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder()
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  )
}

export async function signMobileToken(
  payload: Omit<MobileTokenPayload, "exp">,
  secret: string,
  ttlSeconds = 60 * 60 * 24 * 30,
): Promise<string> {
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })))
  const bodyObj: MobileTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  }
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(bodyObj)))
  const signingInput = `${header}.${body}`
  const key = await importHmacKey(secret)
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput))
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`
}

export async function verifyMobileToken(token: string, secret: string): Promise<MobileTokenPayload | null> {
  if (!token || !secret) return null
  const parts = token.split(".")
  if (parts.length !== 3) return null

  try {
    const [header, body, sig] = parts
    const key = await importHmacKey(secret)
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sig) as unknown as BufferSource,
      new TextEncoder().encode(`${header}.${body}`),
    )
    if (!ok) return null

    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as MobileTokenPayload
    if (!decoded?.id || !decoded?.role || typeof decoded.exp !== "number") return null
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null
    return decoded
  } catch {
    return null
  }
}

export function extractBearerToken(authorizationHeader: string | null | undefined): string | null {
  if (!authorizationHeader) return null
  const trimmed = authorizationHeader.trim()
  if (!trimmed.toLowerCase().startsWith("bearer ")) return null
  return trimmed.slice(7).trim() || null
}
