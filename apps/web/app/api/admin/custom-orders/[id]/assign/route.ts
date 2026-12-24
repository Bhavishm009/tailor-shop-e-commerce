import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { notifyOrderLifecycle } from "@/lib/order-notifications"
import { enqueueOutboundMessages, type EnqueueOutboundInput } from "@/lib/message-queue"
import { buildCutterReceipt, buildTailorReceipt } from "@/lib/receipts"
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
    const body = (await request.json().catch(() => ({}))) as {
      tailorId?: string
      cutterId?: string
      assignMode?: "TAILOR" | "CUTTER" | "AUTO"
    }

    const order = await db.stitchingOrder.findUnique({
      where: { id },
      include: {
        customer: {
          select: { id: true, name: true },
        },
        measurement: true,
        assignment: true,
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Custom order not found" }, { status: 404 })
    }

    if (order.status === "CANCELLED" || order.status === "DELIVERED") {
      return NextResponse.json({ error: "Completed or cancelled orders cannot be reassigned." }, { status: 400 })
    }

    const service = await db.stitchingService.findFirst({
      where: {
        OR: [{ key: order.serviceKey || "" }, { name: order.stitchingService }],
      },
    })
    if (!service) {
      return NextResponse.json({ error: "Invalid service configuration" }, { status: 400 })
    }

    let selectedCutterId = body.cutterId?.trim() || ""
    let selectedTailorId = body.tailorId?.trim() || ""

    // Legacy / auto-assign path when neither cutterId nor tailorId is explicitly provided
    if (!selectedCutterId && !selectedTailorId && body.assignMode !== "CUTTER") {
      const eligibleTailors = await db.user.findMany({
        where: {
          ...roleWhere(["TAILOR"]),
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
                select: { status: true },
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
          return { tailorId: tailor.id, activeLoad }
        })
        .sort((a, b) => a.activeLoad - b.activeLoad)

      selectedTailorId = ranked[0]?.tailorId || ""
      if (!selectedTailorId) {
        return NextResponse.json({ error: "No active tailor available for this service" }, { status: 400 })
      }
    }

    const assignedCutter = selectedCutterId
      ? await db.user.findUnique({
          where: { id: selectedCutterId },
          include: { tailorProfile: true },
        })
      : null

    if (selectedCutterId) {
      const cutterRoles = assignedCutter ? normalizeUserRoles(assignedCutter.role, assignedCutter.roles) : []
      if (!assignedCutter || (!cutterRoles.includes("CUTTER") && !cutterRoles.includes("TAILOR"))) {
        return NextResponse.json({ error: "Selected cutter was not found" }, { status: 404 })
      }
    }

    const assignedTailor = selectedTailorId
      ? await db.user.findUnique({
          where: { id: selectedTailorId },
          include: { tailorProfile: true },
        })
      : null

    if (selectedTailorId) {
      const tailorRoles = assignedTailor ? normalizeUserRoles(assignedTailor.role, assignedTailor.roles) : []
      if (!assignedTailor || (!tailorRoles.includes("TAILOR") && !tailorRoles.includes("CUTTER"))) {
        return NextResponse.json({ error: "Selected tailor was not found" }, { status: 404 })
      }
    }

    if (assignedTailor && !assignedCutter && normalizeUserRoles(assignedTailor.role, assignedTailor.roles).every((r) => r !== "TAILOR") && body.assignMode !== "TAILOR") {
      // Respect cutter-only role if someone assigned a cutter without specifying assignMode
      const updatedOrder = await db.stitchingOrder.update({
        where: { id: order.id },
        data: {
          cutterId: assignedTailor.id,
          cutterName: assignedTailor.name,
          cutAt: order.cutAt || new Date(),
          status: order.status === "PENDING" ? "ASSIGNED" : order.status,
        },
      })
      const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
      const siteUrl = new URL(request.url).origin
      const notifyResult = await notifyOrderLifecycle({
        type: "CUSTOM_ORDER_CUTTER_ASSIGNED",
        title: `Order ${orderCode} assigned to Cutter`,
        message: `${order.stitchingService} (${orderCode}) for ${order.customer.name} has been assigned to Cutter ${assignedTailor.name}.`,
        targetUserIds: [assignedTailor.id, order.customerId],
        includeStaff: true,
        link: "/tailor/orders",
        siteUrl,
        mediaUrls: updatedOrder.fabricImage ? [updatedOrder.fabricImage] : undefined,
      })
      return NextResponse.json({ updatedOrder, whatsappLinks: notifyResult.whatsappLinks })
    }

    const tailorPayoutRate = service.tailorRate
    const updated = await db.$transaction(async (tx) => {
      const nextStatus =
        order.status === "PENDING" && (assignedCutter || assignedTailor)
          ? "ASSIGNED"
          : order.status

      const updatedOrder = await tx.stitchingOrder.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          ...(assignedCutter
            ? {
                cutterId: assignedCutter.id,
                cutterName: assignedCutter.name,
                cutAt: order.cutAt || new Date(),
                receivedBackAt: order.cutterId === assignedCutter.id ? order.receivedBackAt : null,
              }
            : {}),
        },
      })

      let assignment = order.assignment
      if (assignedTailor) {
        assignment = await tx.assignment.upsert({
          where: { stitchingOrderId: order.id },
          create: {
            stitchingOrderId: order.id,
            tailorId: assignedTailor.id,
            tailorProfileId: assignedTailor.tailorProfile?.id,
            payoutRate: tailorPayoutRate,
            payoutAmount: tailorPayoutRate,
            payoutStatus: "PENDING",
          },
          update: {
            tailorId: assignedTailor.id,
            tailorProfileId: assignedTailor.tailorProfile?.id,
            payoutRate: tailorPayoutRate,
            payoutAmount: tailorPayoutRate,
            payoutStatus: "PENDING",
            paidAt: null,
            assignedAt: new Date(),
            completedAt: null,
          },
        })
      }

      return { updatedOrder, assignment }
    })

    const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
    const siteUrl = new URL(request.url).origin
    const allWhatsappLinks: Awaited<ReturnType<typeof notifyOrderLifecycle>>["whatsappLinks"] = []
    const queueBatch: EnqueueOutboundInput[] = []

    if (assignedCutter) {
      const cutterReceipt = buildCutterReceipt({
        cutterName: assignedCutter.name,
        cutterPhone: assignedCutter.phone,
        orderCode,
        garmentName: order.stitchingService,
        clothType: order.clothType,
        clothSource: order.clothSource,
        clothName: order.clothName,
        customerName: order.customer.name,
        measurement: order.measurement
          ? {
              name: order.measurement.name,
              chest: order.measurement.chest,
              waist: order.measurement.waist,
              hip: order.measurement.hip,
              shoulder: order.measurement.shoulder,
              sleeveLength: order.measurement.sleeveLength,
              garmentLength: order.measurement.garmentLength,
              measurementData: order.measurement.measurementData as Record<string, unknown> | null,
              notes: order.measurement.notes,
            }
          : null,
        specialRequirements: order.specialRequirements,
        notes: order.notes,
        fabricImage: updated.updatedOrder.fabricImage,
        workshopUrl: `${siteUrl}/tailor/orders`,
        siteUrl,
      })
      if (assignedCutter.phone) {
        queueBatch.push({
          channel: "WHATSAPP",
          eventType: "CUSTOM_ORDER_CUTTER_ASSIGNED",
          recipientRole: "CUTTER",
          recipientUserId: assignedCutter.id,
          recipientName: assignedCutter.name,
          recipientPhone: assignedCutter.phone,
          subject: cutterReceipt.subject,
          bodyText: cutterReceipt.bodyText,
          mediaUrls: cutterReceipt.mediaUrls,
          whatsappUrl: cutterReceipt.whatsappUrl,
          whatsappMobileUrl: cutterReceipt.whatsappMobileUrl,
        })
        allWhatsappLinks.push({
          userId: assignedCutter.id,
          name: assignedCutter.name,
          role: "CUTTER",
          phone: assignedCutter.phone,
          whatsappUrl: cutterReceipt.whatsappUrl,
          whatsappMobileUrl: cutterReceipt.whatsappMobileUrl,
          message: cutterReceipt.bodyText,
        })
      }
      if (assignedCutter.email) {
        queueBatch.push({
          channel: "EMAIL",
          eventType: "CUSTOM_ORDER_CUTTER_ASSIGNED",
          recipientRole: "CUTTER",
          recipientUserId: assignedCutter.id,
          recipientName: assignedCutter.name,
          recipientEmail: assignedCutter.email,
          subject: cutterReceipt.subject,
          bodyText: cutterReceipt.bodyText,
          bodyHtml: cutterReceipt.bodyHtml,
          mediaUrls: cutterReceipt.mediaUrls,
        })
      }
    }

    if (assignedTailor) {
      const tailorReceipt = buildTailorReceipt({
        tailorName: assignedTailor.name,
        tailorPhone: assignedTailor.phone,
        orderCode,
        garmentName: order.stitchingService,
        clothType: order.clothType,
        clothName: order.clothName,
        cutterName: assignedCutter?.name || order.cutterName,
        measurement: order.measurement
          ? {
              name: order.measurement.name,
              chest: order.measurement.chest,
              waist: order.measurement.waist,
              hip: order.measurement.hip,
              shoulder: order.measurement.shoulder,
              sleeveLength: order.measurement.sleeveLength,
              garmentLength: order.measurement.garmentLength,
              measurementData: order.measurement.measurementData as Record<string, unknown> | null,
              notes: order.measurement.notes,
            }
          : null,
        specialRequirements: order.specialRequirements,
        notes: order.notes,
        fabricImage: updated.updatedOrder.fabricImage,
        payoutRate: service.tailorRate,
        workshopUrl: `${siteUrl}/tailor/orders`,
        siteUrl,
      })
      if (assignedTailor.phone) {
        queueBatch.push({
          channel: "WHATSAPP",
          eventType: "CUSTOM_ORDER_ASSIGNED",
          recipientRole: "TAILOR",
          recipientUserId: assignedTailor.id,
          recipientName: assignedTailor.name,
          recipientPhone: assignedTailor.phone,
          subject: tailorReceipt.subject,
          bodyText: tailorReceipt.bodyText,
          mediaUrls: tailorReceipt.mediaUrls,
          whatsappUrl: tailorReceipt.whatsappUrl,
          whatsappMobileUrl: tailorReceipt.whatsappMobileUrl,
        })
        allWhatsappLinks.push({
          userId: assignedTailor.id,
          name: assignedTailor.name,
          role: "TAILOR",
          phone: assignedTailor.phone,
          whatsappUrl: tailorReceipt.whatsappUrl,
          whatsappMobileUrl: tailorReceipt.whatsappMobileUrl,
          message: tailorReceipt.bodyText,
        })
      }
      if (assignedTailor.email) {
        queueBatch.push({
          channel: "EMAIL",
          eventType: "CUSTOM_ORDER_ASSIGNED",
          recipientRole: "TAILOR",
          recipientUserId: assignedTailor.id,
          recipientName: assignedTailor.name,
          recipientEmail: assignedTailor.email,
          subject: tailorReceipt.subject,
          bodyText: tailorReceipt.bodyText,
          bodyHtml: tailorReceipt.bodyHtml,
          mediaUrls: tailorReceipt.mediaUrls,
        })
      }
    }

    if (queueBatch.length > 0) {
      await enqueueOutboundMessages(queueBatch, { flushNow: true }).catch((err) =>
        console.error("[admin/custom-orders/assign/queue]", err),
      )
    }

    await notifyOrderLifecycle({
      type: assignedCutter ? "CUSTOM_ORDER_CUTTER_ASSIGNED" : "CUSTOM_ORDER_ASSIGNED",
      title: `Order ${orderCode} workshop updated`,
      message: `${order.stitchingService} (${orderCode}) updated for ${order.customer.name}.`,
      targetUserIds: [order.customerId],
      includeStaff: true,
      link: "/customer/orders",
      siteUrl,
      mediaUrls: updated.updatedOrder.fabricImage ? [updated.updatedOrder.fabricImage] : undefined,
    })

    return NextResponse.json({
      ...updated,
      whatsappLinks: allWhatsappLinks,
    })
  } catch (error) {
    console.error("[admin/custom-orders/assign]", error)
    return NextResponse.json({ error: "Failed to assign workshop staff" }, { status: 500 })
  }
}
