import type { Metadata } from "next"
import { unstable_cache } from "next/cache"
import { db } from "@/lib/db"
import { CLOTH_OPTIONS } from "@/lib/cloth-options"
import { DEFAULT_STITCHING_SERVICES } from "@/lib/stitching-service-defaults"
import {
  CustomStitchingStudio,
  type StudioFabricOption,
  type StudioServiceOption,
} from "@/components/custom-stitching-studio"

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
  async (): Promise<{ services: StudioServiceOption[]; fabrics: StudioFabricOption[] }> => {
    const [dbServices, dbFabrics] = await Promise.all([
      db.stitchingService.findMany({
        where: { isActive: true },
        orderBy: [{ category: "asc" }, { customerPrice: "asc" }, { name: "asc" }],
        select: { id: true, key: true, name: true, category: true, image: true, customerPrice: true },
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
    ])

    const services: StudioServiceOption[] =
      dbServices.length > 0
        ? dbServices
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

    return { services, fabrics }
  },
  ["custom-stitching-studio-catalog"],
  { revalidate: 60 },
)

async function getStudioCatalog(): Promise<{ services: StudioServiceOption[]; fabrics: StudioFabricOption[] }> {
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
    }
  }
}

export default async function CustomStitchingPage() {
  const { services, fabrics } = await getStudioCatalog()
  return <CustomStitchingStudio initialServices={services} initialFabrics={fabrics} />
}
