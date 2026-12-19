import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireAuth } from "@/lib/api-auth"

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      token?: string
      platform?: string
      appVersion?: string
    }

    const token = String(body.token || "").trim()
    const platform = String(body.platform || "android").trim().toLowerCase()
    const appVersion = body.appVersion ? String(body.appVersion).trim() : null

    if (!token) {
      return NextResponse.json({ error: "Notification token is required." }, { status: 400 })
    }

    const { session } = await requireAuth()
    const userId = session?.user?.id || null

    await db.mobileDeviceToken.upsert({
      where: { token },
      update: {
        userId,
        platform,
        appVersion,
      },
      create: {
        token,
        userId,
        platform,
        appVersion,
      },
    })

    if (userId) {
      await db.user.update({
        where: { id: userId },
        data: { notifyPush: true },
      }).catch(() => undefined)
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[notifications/mobile-token]", error)
    return NextResponse.json({ error: "Failed to register mobile notification token" }, { status: 500 })
  }
}
