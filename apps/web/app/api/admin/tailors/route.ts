import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

export async function GET(request: Request) {
  try {
    const { response } = await requirePermission("tailor_assignments", "view")
    if (response) return response

    const url = new URL(request.url)
    const craftRole = (url.searchParams.get("craftRole") || "TAILOR").toUpperCase()
    const targetRoles: Array<"TAILOR" | "CUTTER"> =
      craftRole === "CUTTER" ? ["CUTTER"] : craftRole === "ALL" ? ["TAILOR", "CUTTER"] : ["TAILOR"]

    const tailors = await db.user.findMany({
      where: roleWhere(targetRoles),
      include: {
        tailorProfile: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    const normalizedCraft = craftRole === "CUTTER" ? "CUTTER" : craftRole === "ALL" ? "ALL" : "TAILOR"
    const filteredTailors = tailors.filter((tailor) => {
      const roles = normalizeUserRoles(tailor.role, tailor.roles)
      if (normalizedCraft === "CUTTER") return roles.includes("CUTTER")
      if (normalizedCraft === "ALL") return roles.includes("TAILOR") || roles.includes("CUTTER")
      return roles.includes("TAILOR")
    })

    return NextResponse.json(
      filteredTailors.map((tailor) => ({
        id: tailor.id,
        name: tailor.name,
        email: tailor.email,
        role: tailor.role,
        roles: normalizeUserRoles(tailor.role, tailor.roles),
        createdAt: tailor.createdAt,
        specializations: tailor.tailorProfile?.specializations || "",
        yearsExperience: tailor.tailorProfile?.yearsExperience || 0,
        averageRating: tailor.tailorProfile?.averageRating || 0,
        totalOrders: tailor.tailorProfile?.totalOrders || 0,
        isActive: tailor.tailorProfile?.isActive ?? true,
      })),
    )
  } catch (error) {
    console.error("[admin/tailors/get]", error)
    return NextResponse.json({ error: "Failed to fetch tailors" }, { status: 500 })
  }
}
