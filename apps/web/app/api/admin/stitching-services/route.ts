import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { DEFAULT_STITCHING_SERVICES } from "@/lib/stitching-service-defaults"

const MEASUREMENT_TYPES = ["SHIRT", "PANT", "KURTA", "BLOUSE", "SALWAR", "CUSTOM"] as const

type MeasurementFieldInput = {
  key?: string
  label?: string
  unit?: string
  image?: string | null
}

async function ensureDefaultsIfEmpty() {
  const count = await db.stitchingService.count()
  if (count > 0) return
  await db.stitchingService.createMany({ data: DEFAULT_STITCHING_SERVICES })
}

function normalizeKey(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
}

function normalizeFieldKey(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
}

function normalizeMeasurementFields(fields: MeasurementFieldInput[] | undefined) {
  const normalized = (fields || [])
    .map((field) => {
      const label = field.label?.trim() || ""
      if (!label) return null
      const key = normalizeFieldKey(field.key?.trim() || label)
      if (!key) return null
      return {
        key,
        label,
        unit: field.unit?.trim() || "in",
        image: typeof field.image === "string" ? field.image.trim() || null : null,
      }
    })
    .filter((item): item is { key: string; label: string; unit: string; image: string | null } => Boolean(item))

  return normalized
}

export async function GET() {
  try {
    const { response } = await requirePermission("stitching_services", "view")
    if (response) return response

    await ensureDefaultsIfEmpty()
    const services = await db.stitchingService.findMany({
      orderBy: [{ category: "asc" }, { name: "asc" }],
    })

    return NextResponse.json(services)
  } catch (error) {
    console.error("[admin/stitching-services/get]", error)
    return NextResponse.json({ error: "Failed to load stitching services" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { response } = await requirePermission("stitching_services", "add")
    if (response) return response

    const body = (await request.json()) as {
      name?: string
      category?: string
      key?: string
      measurementType?: string
      image?: string | null
      fabricStitchingImage?: string | null
      fabricOnlyImage?: string | null
      fabricMetersPerUnit?: number
      measurementGuideImage?: string | null
      measurementFields?: MeasurementFieldInput[]
      customerPrice?: number
      tailorRate?: number
      cutterRate?: number
      isActive?: boolean
    }

    const name = body.name?.trim()
    const category = body.category?.trim()
    const baseKey = normalizeKey(body.key?.trim() || name || "service") || "service"
    let key = baseKey
    let suffix = 2
    while (await db.stitchingService.findUnique({ where: { key }, select: { id: true } })) {
      key = `${baseKey}-${suffix}`
      suffix += 1
    }
    const customerPrice = Number(body.customerPrice)
    const tailorRate = Number(body.tailorRate)
    const cutterRate = Number.isFinite(Number(body.cutterRate)) ? Number(body.cutterRate) : 0
    const fabricMetersPerUnit =
      Number.isFinite(Number(body.fabricMetersPerUnit)) && Number(body.fabricMetersPerUnit) > 0
        ? Number(body.fabricMetersPerUnit)
        : 1.5
    const measurementType = body.measurementType && MEASUREMENT_TYPES.includes(body.measurementType as (typeof MEASUREMENT_TYPES)[number])
      ? body.measurementType
      : "CUSTOM"
    const measurementFields = normalizeMeasurementFields(body.measurementFields)

    if (!name || !category || Number.isNaN(customerPrice) || Number.isNaN(tailorRate)) {
      return NextResponse.json({ error: "Category, service name, customer price, and tailor rate are required." }, { status: 400 })
    }

    const created = await db.stitchingService.create({
      data: {
        name,
        category,
        key,
        measurementType,
        image: typeof body.image === "string" ? body.image.trim() || null : null,
        fabricStitchingImage:
          typeof body.fabricStitchingImage === "string" ? body.fabricStitchingImage.trim() || null : null,
        fabricOnlyImage:
          typeof body.fabricOnlyImage === "string" ? body.fabricOnlyImage.trim() || null : null,
        fabricMetersPerUnit,
        measurementGuideImage: body.measurementGuideImage || null,
        measurementFields,
        customerPrice,
        tailorRate,
        cutterRate,
        isActive: typeof body.isActive === "boolean" ? body.isActive : true,
      },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error("[admin/stitching-services/post]", error)
    return NextResponse.json({ error: "Failed to create stitching service" }, { status: 500 })
  }
}
