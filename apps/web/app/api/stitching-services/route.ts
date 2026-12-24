import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireAuth } from "@/lib/api-auth"
import { DEFAULT_STITCHING_SERVICES } from "@/lib/stitching-service-defaults"
import { getMeasurementPreset, resolveMeasurementType } from "@/lib/measurement-presets"

async function ensureDefaultsIfEmpty() {
  const count = await db.stitchingService.count()
  if (count > 0) return

  await db.stitchingService.createMany({
    data: DEFAULT_STITCHING_SERVICES,
  })
}

export async function GET() {
  try {
    const { session } = await requireAuth()
    const isStaff =
      session?.user?.role === "ADMIN" ||
      session?.user?.role === "MANAGER" ||
      session?.user?.role === "ACCOUNTANT"

    await ensureDefaultsIfEmpty()
    const services = await db.stitchingService.findMany({
      where: { isActive: true },
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
    })

    return NextResponse.json(
      services.map((service) => {
        const measurementType = service.measurementType || resolveMeasurementType(service.key, service.name)
        const customFields = Array.isArray(service.measurementFields) ? service.measurementFields : []
        return {
          id: service.id,
          key: service.key,
          category: service.category,
          name: service.name,
          customerPrice: service.customerPrice,
          ...(isStaff ? { tailorRate: service.tailorRate, cutterRate: service.cutterRate } : {}),
          measurementType,
          measurementFields: customFields.length > 0 ? customFields : getMeasurementPreset(measurementType).fields,
          image: service.image || null,
          fabricStitchingImage: service.fabricStitchingImage || null,
          fabricOnlyImage: service.fabricOnlyImage || null,
          fabricMetersPerUnit: service.fabricMetersPerUnit ?? 1.5,
          measurementGuideImage: service.measurementGuideImage || null,
        }
      }),
    )
  } catch (error) {
    console.error("[stitching-services/get]", error)
    return NextResponse.json({ error: "Failed to load stitching services" }, { status: 500 })
  }
}
