import { OutboundChannel, OutboundStatus, Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import { isSmtpConfigured, sendRawEmail } from "@/lib/email"
import {
  BUSINESS_WHATSAPP_NUMBER,
  buildWhatsAppDeepLink,
  buildWhatsAppMobileLink,
  normalizeWhatsAppNumber,
} from "@/lib/whatsapp"

const RETRY_DELAYS_MS = [
  60_000,        // 1 min
  5 * 60_000,    // 5 min
  15 * 60_000,   // 15 min
  60 * 60_000,   // 1 hour
  4 * 3600_000,  // 4 hours
]

export function isAutoWhatsAppConfigured(): boolean {
  const hasCloudApi = Boolean(
    process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  )
  const hasWebhook = Boolean(process.env.WHATSAPP_FREE_WEBHOOK_URL?.trim())
  return hasCloudApi || hasWebhook
}

async function deliverWhatsAppAuto(params: {
  toPhone: string
  bodyText: string
  mediaUrls: string[]
  eventType: string
  recipientRole: string
  recipientName?: string | null
}): Promise<{ delivered: boolean; skippedUnconfigured?: boolean; error?: string }> {
  const to = normalizeWhatsAppNumber(params.toPhone)
  if (!to) {
    return { delivered: false, error: "Invalid recipient WhatsApp number." }
  }

  const cloudToken = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim()
  const cloudPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()

  if (cloudToken && cloudPhoneId) {
    try {
      const apiUrl = `https://graph.facebook.com/v21.0/${cloudPhoneId}/messages`
      const textRes = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cloudToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: params.bodyText },
        }),
      })
      if (!textRes.ok) {
        const errBody = await textRes.text().catch(() => "")
        return { delivered: false, error: `Meta WhatsApp API ${textRes.status}: ${errBody.slice(0, 180)}` }
      }

      // Send any reference images (fabric / completed garment photos) as media messages
      for (const mediaUrl of params.mediaUrls) {
        if (!/^https?:\/\//i.test(mediaUrl)) continue
        await fetch(apiUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to,
            type: "image",
            image: { link: mediaUrl },
          }),
        }).catch(() => undefined)
      }

      return { delivered: true }
    } catch (error) {
      return {
        delivered: false,
        error: error instanceof Error ? error.message : "WhatsApp Cloud API request failed",
      }
    }
  }

  const webhookUrl = process.env.WHATSAPP_FREE_WEBHOOK_URL?.trim()
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.WHATSAPP_FREE_WEBHOOK_SECRET
            ? { Authorization: `Bearer ${process.env.WHATSAPP_FREE_WEBHOOK_SECRET}` }
            : {}),
        },
        body: JSON.stringify({
          from: normalizeWhatsAppNumber(BUSINESS_WHATSAPP_NUMBER),
          to,
          message: params.bodyText,
          mediaUrls: params.mediaUrls,
          eventType: params.eventType,
          recipientRole: params.recipientRole,
          recipientName: params.recipientName || null,
        }),
      })
      if (res.ok) {
        return { delivered: true }
      }
      const errText = await res.text().catch(() => "")
      return { delivered: false, error: `Webhook ${res.status}: ${errText.slice(0, 180)}` }
    } catch (error) {
      return {
        delivered: false,
        error: error instanceof Error ? error.message : "WhatsApp webhook request failed",
      }
    }
  }

  return { delivered: false, skippedUnconfigured: true }
}

export type EnqueueOutboundInput = {
  channel: "WHATSAPP" | "EMAIL"
  eventType: string
  recipientRole?: string
  recipientUserId?: string | null
  recipientName?: string | null
  recipientPhone?: string | null
  recipientEmail?: string | null
  subject?: string | null
  bodyText: string
  bodyHtml?: string | null
  mediaUrls?: string[]
  whatsappUrl?: string | null
  whatsappMobileUrl?: string | null
}

/**
 * Enqueues critical WhatsApp / Email updates so nothing is lost on network/SMTP failure.
 * Attempts an immediate flush and deletes any successfully delivered rows.
 */
export async function enqueueOutboundMessages(
  items: EnqueueOutboundInput[],
  options: { flushNow?: boolean } = { flushNow: true },
) {
  const validItems = items.filter((item) => {
    if (item.channel === "WHATSAPP") {
      return Boolean(normalizeWhatsAppNumber(item.recipientPhone))
    }
    return Boolean(item.recipientEmail?.trim())
  })

  if (validItems.length === 0) return { queuedIds: [] as string[], sentDeletedCount: 0, pendingCount: 0 }

  const createdRows = await Promise.all(
    validItems.map((item) => {
      const cleanPhone = item.recipientPhone?.trim() || null
      const waWeb =
        item.whatsappUrl ||
        (item.channel === "WHATSAPP" && cleanPhone ? buildWhatsAppDeepLink(cleanPhone, item.bodyText) : null)
      const waMob =
        item.whatsappMobileUrl ||
        (item.channel === "WHATSAPP" && cleanPhone ? buildWhatsAppMobileLink(cleanPhone, item.bodyText) : null)

      return db.outboundMessage.create({
        data: {
          channel: item.channel === "WHATSAPP" ? OutboundChannel.WHATSAPP : OutboundChannel.EMAIL,
          eventType: item.eventType,
          recipientRole: item.recipientRole || "CUSTOMER",
          recipientUserId: item.recipientUserId || null,
          recipientName: item.recipientName || null,
          recipientPhone: cleanPhone,
          recipientEmail: item.recipientEmail?.trim().toLowerCase() || null,
          subject: item.subject || null,
          bodyText: item.bodyText,
          bodyHtml: item.bodyHtml || null,
          mediaUrls: (item.mediaUrls || []).length > 0 ? item.mediaUrls : Prisma.JsonNull,
          whatsappUrl: waWeb,
          whatsappMobileUrl: waMob,
          status: OutboundStatus.PENDING,
          nextRetryAt: new Date(),
        },
        select: { id: true },
      })
    }),
  )

  const queuedIds = createdRows.map((r) => r.id)
  if (options.flushNow === false) {
    return { queuedIds, sentDeletedCount: 0, pendingCount: queuedIds.length }
  }

  const flushRes = await processOutboundMessageQueue({ ids: queuedIds })
  return {
    queuedIds,
    sentDeletedCount: flushRes.deletedCount,
    pendingCount: flushRes.remainingCount,
  }
}

/**
 * Processes due OutboundMessage items.
 * - Deletes queue entries immediately once delivered.
 * - Schedules exponential backoff retries on error.
 * - Preserves WhatsApp manual-fallback entries if WhatsApp API keys aren't configured yet.
 */
export async function processOutboundMessageQueue(params?: { ids?: string[]; limit?: number }) {
  const now = new Date()
  const rows = await db.outboundMessage.findMany({
    where: params?.ids?.length
      ? { id: { in: params.ids } }
      : {
          status: OutboundStatus.PENDING,
          nextRetryAt: { lte: now },
        },
    orderBy: { createdAt: "asc" },
    take: params?.limit || 25,
  })

  let deletedCount = 0
  let retriedCount = 0
  let failedCount = 0
  let awaitingManualCount = 0

  for (const row of rows) {
    const mediaUrls = Array.isArray(row.mediaUrls) ? row.mediaUrls.map(String) : []

    if (row.channel === OutboundChannel.EMAIL) {
      if (!row.recipientEmail) {
        await db.outboundMessage.delete({ where: { id: row.id } }).catch(() => undefined)
        deletedCount += 1
        continue
      }

      if (!isSmtpConfigured()) {
        // Defer cleanly without exhausting retries when SMTP isn't configured in dev/staging
        await db.outboundMessage
          .update({
            where: { id: row.id },
            data: {
              nextRetryAt: new Date(Date.now() + 10 * 60_000),
              lastError: "SMTP not configured; awaiting mail transport.",
            },
          })
          .catch(() => undefined)
        awaitingManualCount += 1
        continue
      }

      try {
        const ok = await sendRawEmail({
          to: row.recipientEmail,
          subject: row.subject || "TailorHub Update",
          text: row.bodyText,
          html: row.bodyHtml || `<pre style="font-family:sans-serif;white-space:pre-wrap;">${row.bodyText}</pre>`,
        })
        if (ok) {
          await db.outboundMessage.delete({ where: { id: row.id } }).catch(() => undefined)
          deletedCount += 1
          continue
        }
        throw new Error("SMTP returned false")
      } catch (err) {
        const nextAttempt = row.attempts + 1
        const exhausted = nextAttempt >= row.maxAttempts
        const backoffMs = RETRY_DELAYS_MS[Math.min(nextAttempt - 1, RETRY_DELAYS_MS.length - 1)]
        await db.outboundMessage
          .update({
            where: { id: row.id },
            data: {
              attempts: nextAttempt,
              status: exhausted ? OutboundStatus.FAILED : OutboundStatus.PENDING,
              nextRetryAt: new Date(Date.now() + backoffMs),
              lastError: err instanceof Error ? err.message : "Email dispatch failed",
            },
          })
          .catch(() => undefined)
        if (exhausted) failedCount += 1
        else retriedCount += 1
        continue
      }
    }

    // WHATSAPP channel
    if (!row.recipientPhone) {
      await db.outboundMessage.delete({ where: { id: row.id } }).catch(() => undefined)
      deletedCount += 1
      continue
    }

    const res = await deliverWhatsAppAuto({
      toPhone: row.recipientPhone,
      bodyText: row.bodyText,
      mediaUrls,
      eventType: row.eventType,
      recipientRole: row.recipientRole,
      recipientName: row.recipientName,
    })

    if (res.delivered) {
      // Auto-sent -> delete entry from queue immediately
      await db.outboundMessage.delete({ where: { id: row.id } }).catch(() => undefined)
      deletedCount += 1
    } else if (res.skippedUnconfigured) {
      // Keep available for 1-tap manual WhatsApp dispatch (or future API key activation)
      await db.outboundMessage
        .update({
          where: { id: row.id },
          data: {
            nextRetryAt: new Date(Date.now() + 15 * 60_000),
          },
        })
        .catch(() => undefined)
      awaitingManualCount += 1
    } else {
      const nextAttempt = row.attempts + 1
      const exhausted = nextAttempt >= row.maxAttempts
      const backoffMs = RETRY_DELAYS_MS[Math.min(nextAttempt - 1, RETRY_DELAYS_MS.length - 1)]
      await db.outboundMessage
        .update({
          where: { id: row.id },
          data: {
            attempts: nextAttempt,
            status: exhausted ? OutboundStatus.FAILED : OutboundStatus.PENDING,
            nextRetryAt: new Date(Date.now() + backoffMs),
            lastError: res.error || "WhatsApp dispatch failed",
          },
        })
        .catch(() => undefined)
      if (exhausted) failedCount += 1
      else retriedCount += 1
    }
  }

  return {
    processed: rows.length,
    deletedCount,
    retriedCount,
    failedCount,
    awaitingManualCount,
    remainingCount: Math.max(0, rows.length - deletedCount),
  }
}

export async function markOutboundMessageSentAndDelete(id: string) {
  await db.outboundMessage.delete({ where: { id } }).catch(() => undefined)
}
