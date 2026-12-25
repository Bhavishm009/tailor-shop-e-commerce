import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

function parseSpecializations(specializations: string | null | undefined) {
  if (!specializations) return []
  return specializations
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("tailor_assignments", "view")
    if (response) return response

    const { id } = await params
    const url = new URL(request.url)
    const craftRole = (url.searchParams.get("craftRole") || "TAILOR").toUpperCase()
    const targetRoles: Array<"TAILOR" | "CUTTER"> =
      craftRole === "CUTTER" ? ["CUTTER"] : craftRole === "ALL" ? ["TAILOR", "CUTTER"] : ["TAILOR"]

    const order = await db.stitchingOrder.findUnique({
      where: { id },
      select: { id: true, orderType: true, serviceKey: true, stitchingService: true },
    })
    if (!order) {
      return NextResponse.json({ error: "Custom order not found" }, { status: 404 })
    }
    if (order.orderType === "FABRIC_ONLY") {
      return NextResponse.json([])
    }

    const staff = await db.user.findMany({
      where: {
        ...roleWhere(targetRoles),
        OR: [{ tailorProfile: { is: { isActive: true } } }, { tailorProfile: { is: null } }],
      },
      include: {
        tailorProfile: true,
        assignments: {
          include: {
            stitchingOrder: {
              select: {
                status: true,
              },
            },
          },
        },
        _count: false,
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    const activeCuttingCounts = await db.stitchingOrder.groupBy({
      by: ["cutterId"],
      where: {
        cutterId: { not: null },
        receivedBackAt: null,
        status: { in: ["PENDING", "ASSIGNED", "STITCHING"] },
      },
      _count: { _all: true },
    })
    const cuttingLoadMap = new Map<string, number>()
    for (const row of activeCuttingCounts) {
      if (row.cutterId) cuttingLoadMap.set(row.cutterId, row._count._all)
    }

    const serviceKey = (order.serviceKey || "").toLowerCase()
    const serviceName = order.stitchingService.toLowerCase()
    const filteredStaff = staff.filter((member) => {
      const roles = normalizeUserRoles(member.role, member.roles)
      if (craftRole === "CUTTER") return roles.includes("CUTTER")
      if (craftRole === "ALL") return roles.includes("TAILOR") || roles.includes("CUTTER")
      return roles.includes("TAILOR")
    })
    const result = filteredStaff.map((member) => {
      const roles = normalizeUserRoles(member.role, member.roles)
      const specs = parseSpecializations(member.tailorProfile?.specializations)
      const stitchingLoad = member.assignments.filter(
        (assignment) =>
          assignment.stitchingOrder.status === "ASSIGNED" ||
          assignment.stitchingOrder.status === "STITCHING",
      ).length
      const cuttingLoad = cuttingLoadMap.get(member.id) || 0
      const activeOrders = craftRole === "CUTTER" ? cuttingLoad : stitchingLoad + cuttingLoad
      const specializationMatch =
        specs.includes(serviceKey) ||
        specs.some((spec) => serviceName.includes(spec) || spec.includes(serviceName))
      return {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        roles,
        specializations: member.tailorProfile?.specializations || "",
        activeOrders,
        specializationMatch,
      }
    })

    result.sort((a, b) => {
      if (a.specializationMatch !== b.specializationMatch) {
        return a.specializationMatch ? -1 : 1
      }
      return a.activeOrders - b.activeOrders
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error("[admin/custom-orders/id/tailors/get]", error)
    return NextResponse.json({ error: "Failed to load eligible tailors" }, { status: 500 })
  }
}
