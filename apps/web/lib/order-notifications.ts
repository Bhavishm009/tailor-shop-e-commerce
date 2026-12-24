import { db } from "@/lib/db"
import { createOrderNotification } from "@/lib/notifications"
import { enqueueOutboundMessages, type EnqueueOutboundInput } from "@/lib/message-queue"
import { buildOrderWhatsAppLinks } from "@/lib/whatsapp"
import { roleWhere } from "@/lib/role-queries"

export async function notifyOrderLifecycle(params: {
  type: string
  title: string
  message: string
  targetUserIds: string[]
  includeStaff?: boolean
  link?: string
  siteUrl?: string
  mediaUrls?: string[]
}) {
  const staffUsers = params.includeStaff
    ? await db.user.findMany({
        where: roleWhere(["ADMIN", "MANAGER", "CUSTOMER_CARE"]),
        select: { id: true },
      })
    : []

  const uniqueUserIds = Array.from(
    new Set([...params.targetUserIds, ...staffUsers.map((u) => u.id)].filter(Boolean)),
  )

  if (uniqueUserIds.length === 0) {
    return { whatsappLinks: [] }
  }

  const users = await db.user.findMany({
    where: { id: { in: uniqueUserIds } },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      notifyEmail: true,
      notifyOrders: true,
    },
  })

  const fullOrderUrl = params.siteUrl && params.link ? `${params.siteUrl.replace(/\/+$/, "")}${params.link}` : undefined
  const queueBatch: EnqueueOutboundInput[] = []

  await Promise.all(
    users.map(async (user) => {
      if (user.notifyOrders) {
        await createOrderNotification({
          userId: user.id,
          title: params.title,
          message: params.message,
          type: params.type,
          link: params.link,
        }).catch((err) => console.error("[order-notify/in-app]", err))
      }

      if (user.email && user.notifyEmail) {
        queueBatch.push({
          channel: "EMAIL",
          eventType: params.type,
          recipientRole: user.role,
          recipientUserId: user.id,
          recipientName: user.name,
          recipientEmail: user.email,
          subject: `TailorHub: ${params.title}`,
          bodyText: [
            `Hello ${user.name},`,
            "",
            params.title,
            params.message,
            fullOrderUrl ? `Open: ${fullOrderUrl}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
          mediaUrls: params.mediaUrls,
        })
      }

      if (user.phone && params.targetUserIds.includes(user.id)) {
        const waLinks = buildOrderWhatsAppLinks({
          toPhone: user.phone,
          recipientName: user.name,
          title: params.title,
          message: params.message,
          orderUrl: fullOrderUrl,
        })
        if (waLinks) {
          queueBatch.push({
            channel: "WHATSAPP",
            eventType: params.type,
            recipientRole: user.role,
            recipientUserId: user.id,
            recipientName: user.name,
            recipientPhone: user.phone,
            subject: params.title,
            bodyText: waLinks.message,
            mediaUrls: params.mediaUrls,
            whatsappUrl: waLinks.whatsappUrl,
            whatsappMobileUrl: waLinks.whatsappMobileUrl,
          })
        }
      }
    }),
  )

  if (queueBatch.length > 0) {
    await enqueueOutboundMessages(queueBatch, { flushNow: true }).catch((err) =>
      console.error("[order-notify/queue]", err),
    )
  }

  const whatsappLinks = users
    .filter((u) => Boolean(u.phone))
    .map((u) => {
      const links = buildOrderWhatsAppLinks({
        toPhone: u.phone,
        recipientName: u.name,
        title: params.title,
        message: params.message,
        orderUrl: fullOrderUrl,
      })
      return links ? { userId: u.id, name: u.name, role: u.role, ...links } : null
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))

  return { whatsappLinks }
}
