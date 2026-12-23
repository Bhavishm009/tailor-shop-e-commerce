import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireAuth } from "@/lib/api-auth"

export async function GET() {
  try {
    const { session, response } = await requireAuth()
    if (response || !session) return response

    const addresses = await db.address.findMany({
      where: { userId: session.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    })

    return NextResponse.json(addresses)
  } catch (error) {
    console.error("[account/addresses/get]", error)
    return NextResponse.json({ error: "Failed to load addresses" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { session, response } = await requireAuth()
    if (response || !session) return response

    const body = (await request.json()) as {
      label?: string
      street?: string
      city?: string
      state?: string
      postalCode?: string
      country?: string
      latitude?: number | null
      longitude?: number | null
      isDefault?: boolean
    }

    if (!body.street || !body.city || !body.state || !body.postalCode || !body.country) {
      return NextResponse.json({ error: "All address fields are required" }, { status: 400 })
    }
    const label = body.label?.trim() || null
    const street = body.street.trim()
    const city = body.city.trim()
    const state = body.state.trim()
    const postalCode = body.postalCode.trim()
    const country = body.country.trim()
    const latNum = Number(body.latitude)
    const lngNum = Number(body.longitude)
    const latitude = body.latitude !== null && body.latitude !== undefined && Number.isFinite(latNum) ? latNum : null
    const longitude = body.longitude !== null && body.longitude !== undefined && Number.isFinite(lngNum) ? lngNum : null

    const created = await db.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.address.updateMany({
          where: { userId: session.user.id, isDefault: true },
          data: { isDefault: false },
        })
      }

      return tx.address.create({
        data: {
          userId: session.user.id,
          label,
          street,
          city,
          state,
          postalCode,
          country,
          latitude,
          longitude,
          isDefault: Boolean(body.isDefault),
        },
      })
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error("[account/addresses/post]", error)
    return NextResponse.json({ error: "Failed to create address" }, { status: 500 })
  }
}
