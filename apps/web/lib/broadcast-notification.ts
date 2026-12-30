import { db } from "@/lib/db"
import { getSiteAppearance } from "@/lib/appearance-server"
import { deleteGuestSubscriptionsByEndpoints, listGuestPushSubscriptions } from "@/lib/guest-push-db"
import { broadcastMobilePush } from "@/lib/mobile-push"
import { sendWebPushNotification } from "@/lib/push"
import { emitToUser } from "@/lib/realtime-server"

export async function broadcastSystemNotification(params: {
  title: string
  message: string
  type: string
  link?: string
}) {
  const title = params.title.trim()
  const message = params.message.trim()
  const link = params.link?.trim() || "/"

  const users = await db.user.findMany({
    select: { id: true },
  })

  let sent = 0
  if (users.length > 0) {
    const created = await db.notification.createMany({
      data: users.map((user) => ({
        userId: user.id,
        title,
        message,
        type: params.type,
        link,
      })),
    })
    sent = created.count

    for (const user of users) {
      emitToUser(user.id, "notification:new", {
        notification: {
          title,
          message,
          type: params.type,
          link,
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      })
    }
  }

  const appearance = await getSiteAppearance().catch(() => ({ logoUrl: "/android-192x192.png" }))
  const iconUrl = appearance.logoUrl || "/android-192x192.png"

  const userPushSubscriptions = await db.pushSubscription
    .findMany({
      select: {
        endpoint: true,
        p256dh: true,
        auth: true,
      },
    })
    .catch(() => [])

  let userPushSent = 0
  const userPushTotal = userPushSubscriptions.length
  if (userPushSubscriptions.length > 0) {
    const userPushResults = await Promise.all(
      userPushSubscriptions.map(async (subscription) => ({
        endpoint: subscription.endpoint,
        result: await sendWebPushNotification(
          {
            endpoint: subscription.endpoint,
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
          {
            title,
            body: message,
            url: link,
            icon: iconUrl,
            badge: iconUrl,
          },
        ),
      })),
    )

    const staleUserEndpoints = userPushResults
      .filter((result) => result.result.removeSubscription)
      .map((result) => result.endpoint)

    if (staleUserEndpoints.length > 0) {
      await db.pushSubscription
        .deleteMany({
          where: {
            endpoint: { in: staleUserEndpoints },
          },
        })
        .catch(() => undefined)
    }

    userPushSent = userPushResults.filter((result) => result.result.success).length
  }

  let guestSent = 0
  let guestTotal = 0
  try {
    const guestSubscriptions = await listGuestPushSubscriptions()
    guestTotal = guestSubscriptions.length
    const guestResults = await Promise.all(
      guestSubscriptions.map(async (subscription) => ({
        endpoint: subscription.endpoint,
        result: await sendWebPushNotification(
          {
            endpoint: subscription.endpoint,
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
          {
            title,
            body: message,
            url: link,
            icon: iconUrl,
            badge: iconUrl,
          },
        ),
      })),
    )

    const staleGuestEndpoints = guestResults
      .filter((result) => result.result.removeSubscription)
      .map((result) => result.endpoint)
    if (staleGuestEndpoints.length > 0) {
      await deleteGuestSubscriptionsByEndpoints(staleGuestEndpoints)
    }

    guestSent = guestResults.filter((result) => result.result.success).length
  } catch (guestError) {
    console.error("[broadcast/guest]", guestError)
  }

  const mobilePushResult = await broadcastMobilePush({
    title,
    body: message,
    data: {
      type: params.type,
      link,
    },
  }).catch(() => ({ sent: 0, totalEligible: 0 }))

  return {
    sent,
    total: users.length,
    userPushSent,
    userPushTotal,
    guestSent,
    guestTotal,
    mobilePushSent: mobilePushResult.sent,
    mobilePushTotal: mobilePushResult.totalEligible,
  }
}
