import { db } from "@/lib/db"
import { createOrderNotification } from "@/lib/notifications"
import { sendOrderUpdateEmail } from "@/lib/email"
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
        await sendOrderUpdateEmail({
          to: user.email,
          name: user.name,
          subject: `TailorHub: ${params.title}`,
          title: params.title,
          message: params.message,
          orderUrl: fullOrderUrl,
        }).catch((err) => console.error("[order-notify/email]", err))
      }
    }),
  )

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
