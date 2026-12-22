import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { dispatchAppUpdateNotifications, getLatestAppRelease } from "@/lib/app-release"

export async function GET() {
  const { response } = await requirePermission("settings", "view")
  if (response) return response

  const latest = await getLatestAppRelease("android")
  return NextResponse.json(latest)
}

export async function POST(request: Request) {
  try {
    const { response } = await requirePermission("settings", "edit")
    if (response) return response

    const body = (await request.json()) as {
      versionName?: string
      versionCode?: number
      apkUrl?: string
      releaseNotes?: string
      isMandatory?: boolean
      notifyUsers?: boolean
    }

    const versionName = String(body.versionName || "").trim()
    const versionCode = Number(body.versionCode)
    const apkUrl = String(body.apkUrl || "/api/app-release/download").trim()
    const releaseNotes = String(body.releaseNotes || "").trim()
    const isMandatory = Boolean(body.isMandatory)

    if (!versionName || !Number.isInteger(versionCode) || versionCode < 1) {
      return NextResponse.json(
        { error: "Valid versionName (e.g. 1.2.0) and integer versionCode (>= 1) are required." },
        { status: 400 },
      )
    }

    const created = await db.appRelease.create({
      data: {
        platform: "android",
        versionName,
        versionCode,
        apkUrl,
        releaseNotes,
        isMandatory,
        isActive: true,
      },
    })

    let notifiedCount = 0
    if (body.notifyUsers !== false) {
      const dispatch = await dispatchAppUpdateNotifications({
        versionName,
        versionCode,
        releaseNotes,
      })
      notifiedCount = dispatch.notifiedCount
    }

    return NextResponse.json({ release: created, notifiedCount }, { status: 201 })
  } catch (error) {
    console.error("[admin/app-release/post]", error)
    return NextResponse.json({ error: "Failed to publish app release" }, { status: 500 })
  }
}
