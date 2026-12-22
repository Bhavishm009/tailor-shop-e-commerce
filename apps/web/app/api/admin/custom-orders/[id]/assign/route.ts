import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

function parseSpecializations(specializations: string | null | undefined) {
  if (!specializations) return []
  return specializations
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
}

function specializationMatches(specializations: string | null | undefined, serviceKey: string, serviceName: string) {
  if (!specializations) return false
  const specs = parseSpecializations(specializations)
  return (
    specs.includes(serviceKey.toLowerCase()) ||
    specs.some((spec) => serviceName.toLowerCase().includes(spec) || spec.includes(serviceName.toLowerCase()))
  )
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { response } = await requirePermission("tailor_assignments", "edit")
    if (response) return response

    const { id } = await params
    const body = (await request.json()) as { tailorId?: string }

    const order = await db.stitchingOrder.findUnique({
      where: { id },
      include: {
        customer: {
          select: { id: true, name: true },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Custom order not found" }, { status: 404 })
    }

    if (order.status !== "PENDING") {
      return NextResponse.json({ error: "Only pending custom orders can be assigned" }, { status: 400 })
    }

    const service = await db.stitchingService.findFirst({
      where: {
        OR: [{ key: order.serviceKey || "" }, { name: order.stitchingService }],
      },
    })
    if (!service) {
      return NextResponse.json({ error: "Invalid service configuration" }, { status: 400 })
    }

    let selectedTailorId = body.tailorId

    if (!selectedTailorId) {
      const eligibleTailors = await db.user.findMany({
        where: {
          ...roleWhere(["TAILOR", "CUTTER"]),
          tailorProfile: {
            is: {
              isActive: true,
            },
          },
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
        },
      })

      const matchedTailors = eligibleTailors.filter((tailor) =>
        specializationMatches(tailor.tailorProfile?.specializations, service.key, service.name),
      )

      const sourceTailors = matchedTailors.length > 0 ? matchedTailors : eligibleTailors

      const ranked = sourceTailors
        .map((tailor) => {
          const activeLoad = tailor.assignments.filter(
            (assignment) =>
              assignment.stitchingOrder.status === "ASSIGNED" ||
              assignment.stitchingOrder.status === "STITCHING",
          ).length
          return {
            tailorId: tailor.id,
            activeLoad,
          }
        })
        .sort((a, b) => a.activeLoad - b.activeLoad)

      selectedTailorId = ranked[0]?.tailorId
    }

    if (!selectedTailorId) {
      return NextResponse.json({ error: "No active tailor available for this service" }, { status: 400 })
    }

    const tailor = await db.user.findUnique({
      where: { id: selectedTailorId },
      include: { tailorProfile: true },
    })

    const tailorRoles = tailor ? normalizeUserRoles(tailor.role, tailor.roles) : []
    const isTailor = tailorRoles.includes("TAILOR")
    const isCutter = tailorRoles.includes("CUTTER")
    if (!tailor || (!isTailor && !isCutter)) {
      return NextResponse.json({ error: "Tailor or Cutter not found" }, { status: 404 })
    }

    const effectiveCraftRole = isCutter && !isTailor ? "CUTTER" : "TAILOR"
    const payoutRate = effectiveCraftRole === "CUTTER" ? (service.cutterRate || service.tailorRate) : service.tailorRate

    const updated = await db.$transaction(async (tx) => {
      const updatedOrder = await tx.stitchingOrder.update({
        where: { id: order.id },
        data: { status: "ASSIGNED" },
      })

      const assignment = await tx.assignment.upsert({
        where: { stitchingOrderId: order.id },
        create: {
          stitchingOrderId: order.id,
          tailorId: tailor.id,
          tailorProfileId: tailor.tailorProfile?.id,
          payoutRate,
          payoutAmount: payoutRate,
          payoutStatus: "PENDING",
        },
        update: {
          tailorId: tailor.id,
          tailorProfileId: tailor.tailorProfile?.id,
          payoutRate,
          payoutAmount: payoutRate,
          payoutStatus: "PENDING",
          paidAt: null,
          assignedAt: new Date(),
          completedAt: null,
        },
      })

      return { updatedOrder, assignment }
    })

    const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
    const siteUrl = new URL(request.url).origin
    const notifyResult = await notifyOrderLifecycle({
      type: "CUSTOM_ORDER_ASSIGNED",
      title: `Order ${orderCode} assigned to ${effectiveCraftRole === "CUTTER" ? "Cutter" : "Tailor"}`,
      message: `${order.stitchingService} (${orderCode}) for ${order.customer.name} has been assigned to ${tailor.name}.`,
      targetUserIds: [tailor.id, order.customerId],
      includeStaff: true,
      link: "/tailor/orders",
      siteUrl,
    })

    return NextResponse.json({
      ...updated,
      whatsappLinks: notifyResult.whatsappLinks,
    })
  } catch (error) {
    console.error("[admin/custom-orders/assign]", error)
    return NextResponse.json({ error: "Failed to assign tailor" }, { status: 500 })
  }
}
