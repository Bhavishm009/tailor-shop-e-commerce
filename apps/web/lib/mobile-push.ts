import crypto from "crypto"
import { db } from "@/lib/db"

type MobilePushPayload = {
  title: string
  body: string
  data?: Record<string, string>
}

type FcmServiceAccount = {
  projectId: string
  clientEmail: string
  privateKey: string
}

let cachedFcmAccessToken: { token: string; expiresAt: number } | null = null

function parseFcmServiceAccount(): FcmServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string
        client_email?: string
        private_key?: string
      }
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        }
      }
    } catch {
      // ignore malformed FIREBASE_SERVICE_ACCOUNT_JSON
    }
  }

  const projectId = process.env.FCM_PROJECT_ID?.trim()
  const clientEmail = process.env.FCM_CLIENT_EMAIL?.trim()
  const privateKey = process.env.FCM_PRIVATE_KEY?.trim()?.replace(/\\n/g, "\n")
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey }
  }
  return null
}

function base64Url(input: Buffer | string) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "")
}

async function getFcmAccessToken(sa: FcmServiceAccount): Promise<string | null> {
  if (cachedFcmAccessToken && Date.now() < cachedFcmAccessToken.expiresAt - 60_000) {
    return cachedFcmAccessToken.token
  }
  const nowSec = Math.floor(Date.now() / 1000)
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const claim = base64Url(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  )
  const unsigned = `${header}.${claim}`
  const signer = crypto.createSign("RSA-SHA256")
  signer.update(unsigned)
  const signature = base64Url(signer.sign(sa.privateKey))
  const jwt = `${unsigned}.${signature}`

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  })
  if (!res.ok) return null
  const data = (await res.json()) as { access_token?: string; expires_in?: number }
  if (!data.access_token) return null
  cachedFcmAccessToken = {
    token: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3500) * 1000,
  }
  return data.access_token
}

function isExpoPushToken(token: string): boolean {
  return token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[")
}

function isSyntheticFallbackToken(token: string): boolean {
  return token.startsWith("th-")
}

async function sendExpoPushBatch(tokens: string[], payload: MobilePushPayload) {
  let sent = 0
  const staleTokens: string[] = []
  const expoToken = process.env.EXPO_ACCESS_TOKEN?.trim()

  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100)
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    }
    if (expoToken) headers.Authorization = `Bearer ${expoToken}`

    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers,
      body: JSON.stringify(
        chunk.map((to) => ({
          to,
          title: payload.title,
          body: payload.body,
          sound: "default",
          priority: "high",
          channelId: "tailorhub-alerts",
          data: payload.data || {},
        })),
      ),
    }).catch(() => null)

    if (!res?.ok) continue
    const json = (await res.json().catch(() => null)) as {
      data?: Array<{ status?: string; details?: { error?: string } }>
    } | null
    const tickets = Array.isArray(json?.data) ? json.data : []
    tickets.forEach((ticket, idx) => {
      if (ticket.status === "ok") {
        sent += 1
      } else if (ticket.details?.error === "DeviceNotRegistered" && chunk[idx]) {
        staleTokens.push(chunk[idx])
      }
    })
  }

  return { sent, staleTokens }
}

async function sendFcmTokens(tokens: string[], payload: MobilePushPayload) {
  let sent = 0
  const staleTokens: string[] = []

  const sa = parseFcmServiceAccount()
  if (sa) {
    const accessToken = await getFcmAccessToken(sa).catch(() => null)
    if (!accessToken) return { sent, staleTokens }

    const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.projectId}/messages:send`
    await Promise.all(
      tokens.map(async (token) => {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: payload.data || {},
              android: {
                priority: "HIGH",
                notification: {
                  channel_id: "tailorhub-alerts",
                  sound: "default",
                },
              },
            },
          }),
        }).catch(() => null)

        if (!res) return
        if (res.ok) {
          sent += 1
          return
        }
        if (res.status === 404 || res.status === 410) {
          staleTokens.push(token)
        } else if (res.status === 400) {
          const text = await res.text().catch(() => "")
          if (text.includes("UNREGISTERED") || text.includes("INVALID_ARGUMENT")) {
            staleTokens.push(token)
          }
        }
      }),
    )
    return { sent, staleTokens }
  }

  const legacyKey = process.env.FCM_SERVER_KEY?.trim()
  if (legacyKey) {
    const res = await fetch("https://fcm.googleapis.com/fcm/send", {
      method: "POST",
      headers: {
        Authorization: `key=${legacyKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        registration_ids: tokens,
        priority: "high",
        notification: {
          title: payload.title,
          body: payload.body,
          sound: "default",
          android_channel_id: "tailorhub-alerts",
        },
        data: payload.data || {},
      }),
    }).catch(() => null)
    if (res?.ok) {
      sent += tokens.length
    }
  }

  return { sent, staleTokens }
}

export async function sendMobilePushToTokens(
  rawTokens: string[],
  payload: MobilePushPayload,
): Promise<{ sent: number; totalEligible: number }> {
  const uniqueTokens = Array.from(
    new Set(rawTokens.map((t) => String(t || "").trim()).filter((t) => t && !isSyntheticFallbackToken(t))),
  )
  if (uniqueTokens.length === 0) {
    return { sent: 0, totalEligible: 0 }
  }

  const expoTokens = uniqueTokens.filter(isExpoPushToken)
  const fcmTokens = uniqueTokens.filter((t) => !isExpoPushToken(t))

  let sent = 0
  const staleTokens: string[] = []

  if (expoTokens.length > 0) {
    const res = await sendExpoPushBatch(expoTokens, payload)
    sent += res.sent
    staleTokens.push(...res.staleTokens)
  }

  if (fcmTokens.length > 0) {
    const res = await sendFcmTokens(fcmTokens, payload)
    sent += res.sent
    staleTokens.push(...res.staleTokens)
  }

  if (staleTokens.length > 0) {
    await db.mobileDeviceToken
      .deleteMany({ where: { token: { in: staleTokens } } })
      .catch(() => undefined)
  }

  return { sent, totalEligible: uniqueTokens.length }
}

export async function sendMobilePushToUser(userId: string, payload: MobilePushPayload) {
  try {
    const rows = await db.mobileDeviceToken.findMany({
      where: { userId },
      select: { token: true },
    })
    return await sendMobilePushToTokens(
      rows.map((r) => r.token),
      payload,
    )
  } catch {
    return { sent: 0, totalEligible: 0 }
  }
}

export async function broadcastMobilePush(payload: MobilePushPayload) {
  try {
    const rows = await db.mobileDeviceToken.findMany({
      select: { token: true },
    })
    return await sendMobilePushToTokens(
      rows.map((r) => r.token),
      payload,
    )
  } catch {
    return { sent: 0, totalEligible: 0 }
  }
}
