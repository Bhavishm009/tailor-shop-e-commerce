import { NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const items = await db.specialRequirement.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }],
    })
    return NextResponse.json(items)
  } catch (error) {
    console.error("[special-requirements/get]", error)
    return NextResponse.json({ error: "Failed to load special requirements" }, { status: 500 })
  }
}
