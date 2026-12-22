import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { resolveMeasurementType } from "@/lib/measurement-presets"

function asNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requirePermission("custom_orders", "view")
    if (response || !session) return response

    const { id: customerId } = await params

    // Verify user exists (supports multi-role customers)
    const customer = await db.user.findUnique({
      where: { id: customerId },
      select: { id: true },
    })

    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 })
    }

    const measurements = await db.measurement.findMany({
      where: { userId: customerId },
      select: {
        id: true,
        name: true,
        isVerified: true,
      },
      orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }],
    })

    return NextResponse.json(measurements)
  } catch (error) {
    console.error("[admin/users/id/measurements/get]", error)
    return NextResponse.json({ error: "Failed to fetch measurements" }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requirePermission("custom_orders", "add")
    if (response || !session) return response

    const { id: customerId } = await params
    const customer = await db.user.findUnique({
      where: { id: customerId },
      select: { id: true },
    })
    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      serviceKey?: string
      name?: string
      notes?: string
      measurementType?: string
      measurementData?: Record<string, number | string | null>
      chest?: number | null
      waist?: number | null
      hip?: number | null
      shoulder?: number | null
      sleeveLength?: number | null
      garmentLength?: number | null
    }

    const name = body.name?.trim()
    if (!name) {
      return NextResponse.json({ error: "Measurement profile name is required." }, { status: 400 })
    }

    const service = body.serviceKey
      ? await db.stitchingService.findUnique({
          where: { key: body.serviceKey },
          select: { key: true, category: true, measurementType: true },
        })
      : null

    const resolvedType =
      body.measurementType?.trim() ||
      service?.measurementType ||
      (service ? resolveMeasurementType(service.key, service.category) : null)

    const measurementData = body.measurementData || {}

    const created = await db.measurement.create({
      data: {
        userId: customerId,
        name,
        notes: body.notes?.trim() || "Added and verified by admin",
        isVerified: true,
        source: "ADMIN",
        verifiedByAdminId: session.user.id,
        verifiedAt: new Date(),
        measurementType: resolvedType,
        measurementData,
        chest: asNumber(body.chest ?? measurementData.chest),
        waist: asNumber(body.waist ?? measurementData.waist),
        hip: asNumber(body.hip ?? measurementData.hip),
        shoulder: asNumber(body.shoulder ?? measurementData.shoulder),
        sleeveLength: asNumber(body.sleeveLength ?? measurementData.sleeveLength),
        garmentLength: asNumber(body.garmentLength ?? measurementData.garmentLength),
      },
      select: {
        id: true,
        name: true,
        isVerified: true,
        measurementType: true,
      },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error("[admin/users/id/measurements/post]", error)
    return NextResponse.json({ error: "Failed to add measurement" }, { status: 500 })
  }
}