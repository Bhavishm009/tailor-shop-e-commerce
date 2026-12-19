import { NextResponse } from "next/server"
import { getSiteAppearance } from "@/lib/appearance-server"

export async function GET() {
  const appearance = await getSiteAppearance()
  return NextResponse.json(appearance, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  })
}
