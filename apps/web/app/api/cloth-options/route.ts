import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/api-auth"
import { CLOTH_OPTIONS } from "@/lib/cloth-options"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const { session } = await requireAuth()
    const isStaff =
      session?.user?.role === "ADMIN" ||
      session?.user?.role === "MANAGER" ||
      session?.user?.role === "ACCOUNTANT"

    const count = await db.fabricOption.count()
    if (count === 0) {
      await db.fabricOption.createMany({
        data: CLOTH_OPTIONS.map((item) => ({
          id: item.id,
          name: item.name,
          clothType: item.clothType,
          buyRatePerMeter: item.buyRatePerMeter,
          sellRatePerMeter: item.sellRatePerMeter,
          stockMeters: item.stockMeters,
          image: item.image || null,
          description: item.description || null,
          isActive: true,
        })),
        skipDuplicates: true,
      })
    }

    const options = await db.fabricOption.findMany({
      where: { isActive: true },
      orderBy: [{ createdAt: "desc" }, { name: "asc" }],
    })

    return NextResponse.json(
      options.map((opt) => ({
        id: opt.id,
        name: opt.name,
        clothType: opt.clothType,
        sellRatePerMeter: opt.sellRatePerMeter,
        ...(isStaff ? { buyRatePerMeter: opt.buyRatePerMeter } : {}),
        stockMeters: opt.stockMeters,
        image: opt.image,
        description: opt.description,
      })),
    )
  } catch (error) {
    if ((error as { code?: string })?.code === "P2021") {
      return NextResponse.json(
        { error: "Fabric module is not initialized in this database. Run migrations and retry." },
        { status: 503 },
      )
    }
    console.error("[cloth-options/get]", error)
    return NextResponse.json({ error: "Failed to load cloth options" }, { status: 500 })
  }
}
