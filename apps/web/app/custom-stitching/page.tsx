import type { Metadata } from "next"
import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import { CLOTH_OPTIONS } from "@/lib/cloth-options"
import { DEFAULT_STITCHING_SERVICES } from "@/lib/stitching-service-defaults"
import {
  CustomStitchingStudio,
  type StudioFabricOption,
  type StudioServiceOption,
  type StudioSpecialRequirementOption,
} from "@/components/custom-stitching-studio"
import { getMeasurementPreset, resolveMeasurementType } from "@/lib/measurement-presets"

export const metadata: Metadata = {
  title: "Custom Stitching & Bespoke Tailoring | TailorHub",
  description:
    "Choose your garment, select atelier fabric or send your own cloth, add measurements, and book custom tailoring online.",
  keywords: [
    "custom stitching",
    "bespoke tailoring",
    "made to measure",
    "online tailor",
    "custom shirt stitching",
    "custom kurta tailoring",
  ],
  alternates: { canonical: "/custom-stitching" },
  openGraph: {
    title: "Custom Stitching & Bespoke Tailoring | TailorHub",
    description:
      "Choose your garment, select atelier fabric or send your own cloth, add measurements, and book custom tailoring online.",
    url: "/custom-stitching",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "TailorHub Custom Stitching" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Custom Stitching & Bespoke Tailoring | TailorHub",
    description:
      "Choose your garment, select atelier fabric or send your own cloth, add measurements, and book custom tailoring online.",
    images: ["/twitter-image"],
  },
}

const getCachedStudioCatalog = unstable_cache(
  async (): Promise<{
    services: StudioServiceOption[]
    fabrics: StudioFabricOption[]
    specialRequirements: StudioSpecialRequirementOption[]
  }> => {
    const [dbServices, dbFabrics, dbRequirements] = await Promise.all([
      db.stitchingService.findMany({
        where: { isActive: true },
        orderBy: [{ category: "asc" }, { customerPrice: "asc" }, { name: "asc" }],
        select: {
          id: true,
          key: true,
          name: true,
          category: true,
          image: true,
          customerPrice: true,
          measurementType: true,
          measurementFields: true,
          measurementGuideImage: true,
        },
      }),
      db.fabricOption.findMany({
        where: { isActive: true },
        orderBy: [{ name: "asc" }],
        select: {
          id: true,
          name: true,
          clothType: true,
          sellRatePerMeter: true,
          stockMeters: true,
          image: true,
          description: true,
        },
      }),
      db.specialRequirement.findMany({
        where: { isActive: true },
        orderBy: [{ name: "asc" }],
        select: { id: true, name: true, description: true, category: true, extraPrice: true },
      }),
    ])

    const services: StudioServiceOption[] =
      dbServices.length > 0
        ? dbServices.map((s) => {
            const mType = s.measurementType || resolveMeasurementType(s.key, s.name)
            const customFields = Array.isArray(s.measurementFields)
              ? (s.measurementFields as Array<{ key: string; label: string; unit?: string; image?: string | null }>)
              : []
            return {
              id: s.id,
              key: s.key,
              name: s.name,
              category: s.category,
              image: s.image || null,
              customerPrice: s.customerPrice,
              measurementType: mType,
              measurementGuideImage: s.measurementGuideImage || null,
              measurementFields: customFields.length > 0 ? customFields : getMeasurementPreset(mType).fields,
            }
          })
        : DEFAULT_STITCHING_SERVICES.map((s) => ({
            id: s.key,
            key: s.key,
            name: s.name,
            category: s.category,
            image: s.image || null,
            customerPrice: s.customerPrice,
          }))

    const fabrics: StudioFabricOption[] =
      dbFabrics.length > 0
        ? dbFabrics
        : CLOTH_OPTIONS.map((f) => ({
            id: f.id,
            name: f.name,
            clothType: f.clothType,
            sellRatePerMeter: f.sellRatePerMeter,
            stockMeters: f.stockMeters,
            image: f.image || null,
            description: f.description || null,
          }))

    return { services, fabrics, specialRequirements: dbRequirements }
  },
  ["custom-stitching-studio-catalog"],
  { revalidate: 60 },
)

async function getStudioCatalog(): Promise<{
  services: StudioServiceOption[]
  fabrics: StudioFabricOption[]
  specialRequirements: StudioSpecialRequirementOption[]
}> {
  try {
    return await getCachedStudioCatalog()
  } catch {
    return {
      services: DEFAULT_STITCHING_SERVICES.map((s) => ({
        id: s.key,
        key: s.key,
        name: s.name,
        category: s.category,
        image: s.image || null,
        customerPrice: s.customerPrice,
      })),
      fabrics: CLOTH_OPTIONS.map((f) => ({
        id: f.id,
        name: f.name,
        clothType: f.clothType,
        sellRatePerMeter: f.sellRatePerMeter,
        stockMeters: f.stockMeters,
        image: f.image || null,
        description: f.description || null,
      })),
      specialRequirements: [],
    }
  }
}

export default async function CustomStitchingPage() {
  const { services, fabrics, specialRequirements } = await getStudioCatalog()
  return (
    <CustomStitchingStudio
      initialServices={services}
      initialFabrics={fabrics}
      initialSpecialRequirements={specialRequirements}
    />
  )
}
