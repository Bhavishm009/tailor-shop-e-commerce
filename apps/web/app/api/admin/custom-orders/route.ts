import { OrderBookingError } from "@/lib/order-booking-error"
import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { createOrderNotification } from "@/lib/notifications"
import { resolveMeasurementType } from "@/lib/measurement-presets"
import { enqueueOutboundMessages, type EnqueueOutboundInput } from "@/lib/message-queue"
import { buildCustomerOrderReceipt, buildCutterReceipt, buildTailorReceipt } from "@/lib/receipts"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"
import { resolveOrderSpecialRequirements } from "@/lib/special-requirements"
import type { ClothType, CustomOrderType } from "@prisma/client"

const CLOTH_TYPES: ClothType[] = ["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"]
const ORDER_TYPES: CustomOrderType[] = ["STITCHING_ONLY", "FABRIC_AND_STITCHING", "FABRIC_ONLY"]

type ItemInput = {
  serviceKey?: string
  measurementId?: string | null
  orderType?: CustomOrderType
  quantity?: number
  fabricMode?: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
  clothType?: ClothType
  fabricOptionId?: string | null
  fabricMeters?: number
  fabricConsumptionMode?: "PER_UNIT" | "TOTAL"
  customFabricPrice?: number
  customFabricRatePerMeter?: number
  fabricImage?: string | null
  specialRequirements?: unknown
  notes?: string
}

function asNumber(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export async function GET() {
  try {
    const { response } = await requirePermission("custom_orders", "view")
    if (response) return response

    const orders = await db.stitchingOrder.findMany({
      include: {
        customer: {
          select: {
            name: true,
            email: true,
          },
        },
        payment: {
          select: {
            amount: true,
            status: true,
          },
        },
        assignment: {
          include: {
            tailor: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    const normalizedOrders = orders.map((order) => ({
      id: order.id,
      source: "CUSTOM" as const,
      orderNumber: `ST-${order.id.slice(-6).toUpperCase()}`,
      customerName: order.customer.name,
      customerEmail: order.customer.email,
      serviceKey: order.serviceKey,
      stitchingService: order.stitchingService,
      orderType: order.orderType,
      specialRequirements: order.specialRequirements ?? [],
      clothSource: order.clothSource,
      clothName: order.clothName,
      fabricMeters: order.fabricMeters,
      clothPrice: order.clothPrice,
      stitchingPrice: order.stitchingPrice,
      discount: order.discount,
      additionalCharges: order.additionalCharges,
      deliveryDate: order.deliveryDate ?? null,
      batchKey: order.batchKey ?? null,
      advancePaid: order.payment?.status === "COMPLETED" ? order.payment.amount : 0,
      totalAmount: order.price,
      fabricImage: order.fabricImage ?? null,
      completedImage: order.completedImage ?? null,
      status: order.status,
      cutterId: order.cutterId ?? null,
      cutterName: order.cutterName ?? null,
      cutAt: order.cutAt ?? null,
      receivedBackAt: order.receivedBackAt ?? null,
      assignedTailorId: order.assignment?.tailorId ?? null,
      assignedTailorName: order.assignment?.tailor.name ?? null,
      payoutAmount: order.assignment?.payoutAmount ?? null,
      payoutStatus: order.assignment?.payoutStatus ?? null,
      createdAt: order.createdAt,
    }))

    return NextResponse.json(normalizedOrders)
  } catch (error) {
    console.error("[admin/custom-orders/get]", error)
    return NextResponse.json({ error: "Failed to fetch custom orders" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requirePermission("custom_orders", "add")
    if (response || !session) return response

    const body = (await request.json()) as {
      customerId: string
      cutterId?: string
      tailorId?: string
      items?: ItemInput[]
      deliveryDate?: string | null
      discount?: number
      additionalCharges?: number
      advanceAmount?: number
      contactName?: string
      contactPhone?: string
      addressLine1?: string
      addressCity?: string
      addressState?: string
      addressPostalCode?: string
      addressCountry?: string
      addressLatitude?: number | null
      addressLongitude?: number | null
    }

    let parsedDeliveryDate: Date | null = null
    if (body.deliveryDate && String(body.deliveryDate).trim()) {
      const candidate = new Date(String(body.deliveryDate).trim())
      if (Number.isNaN(candidate.getTime())) {
        return NextResponse.json({ error: "Invalid delivery date." }, { status: 400 })
      }
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const cmp = new Date(candidate)
      cmp.setHours(0, 0, 0, 0)
      if (cmp < today) {
        return NextResponse.json({ error: "Delivery date cannot be in the past." }, { status: 400 })
      }
      parsedDeliveryDate = candidate
    }

    const orderDiscount = body.discount !== undefined ? Number(body.discount) : 0
    const orderAdditionalCharges = body.additionalCharges !== undefined ? Number(body.additionalCharges) : 0
    const orderAdvanceAmount = body.advanceAmount !== undefined ? Number(body.advanceAmount) : 0
    if (!Number.isFinite(orderDiscount) || orderDiscount < 0) {
      return NextResponse.json({ error: "Discount must be zero or positive." }, { status: 400 })
    }
    if (!Number.isFinite(orderAdditionalCharges) || orderAdditionalCharges < 0) {
      return NextResponse.json({ error: "Additional charges must be zero or positive." }, { status: 400 })
    }
    if (!Number.isFinite(orderAdvanceAmount) || orderAdvanceAmount < 0) {
      return NextResponse.json({ error: "Advance payment must be zero or positive." }, { status: 400 })
    }

    if (!body.customerId) {
      return NextResponse.json({ error: "Customer ID is required." }, { status: 400 })
    }

    // Verify customer user exists (supports multi-role customers)
    const customer = await db.user.findUnique({
      where: { id: body.customerId },
      select: { id: true, name: true, email: true, phone: true }
    })

    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 })
    }

    const normalizedItems: ItemInput[] =
      Array.isArray(body.items) && body.items.length > 0
        ? body.items
        : []

    if (normalizedItems.length === 0) {
      return NextResponse.json({ error: "At least one item is required." }, { status: 400 })
    }

    // Get customer's default address or use provided address
    const fallbackAddress = await db.address.findFirst({
      where: { userId: body.customerId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    })

    const rawLat = Number(body.addressLatitude)
    const rawLng = Number(body.addressLongitude)
    const providedLat =
      body.addressLatitude !== null && body.addressLatitude !== undefined && Number.isFinite(rawLat) ? rawLat : null
    const providedLng =
      body.addressLongitude !== null && body.addressLongitude !== undefined && Number.isFinite(rawLng) ? rawLng : null

    const address =
      body.addressLine1 && body.addressCity && body.addressState && body.addressPostalCode && body.addressCountry
        ? {
            addressLine1: body.addressLine1,
            addressCity: body.addressCity,
            addressState: body.addressState,
            addressPostalCode: body.addressPostalCode,
            addressCountry: body.addressCountry,
            addressLatitude: providedLat,
            addressLongitude: providedLng,
          }
        : fallbackAddress
          ? {
              addressLine1: fallbackAddress.street,
              addressCity: fallbackAddress.city,
              addressState: fallbackAddress.state,
              addressPostalCode: fallbackAddress.postalCode,
              addressCountry: fallbackAddress.country,
              addressLatitude: fallbackAddress.latitude ?? null,
              addressLongitude: fallbackAddress.longitude ?? null,
            }
          : null

    const assignedCutter = body.cutterId
      ? await db.user.findFirst({
          where: {
            id: body.cutterId,
            ...roleWhere(["CUTTER", "TAILOR"]),
          },
          select: { id: true, name: true, phone: true, email: true },
        })
      : null

    if (body.cutterId && !assignedCutter) {
      return NextResponse.json({ error: "Selected cutter was not found." }, { status: 400 })
    }

    const assignedTailor = body.tailorId
      ? await db.user.findFirst({
          where: {
            id: body.tailorId,
            ...roleWhere(["TAILOR", "CUTTER"]),
          },
          include: {
            tailorProfile: { select: { id: true } },
          },
        })
      : null

    if (body.tailorId && !assignedTailor) {
      return NextResponse.json({ error: "Selected tailor was not found." }, { status: 400 })
    }

    const batchKey = `BATCH-${Date.now()}`

    const txResult = await db.$transaction(async (tx) => {
      const pendingPiecePayloads: Array<{
        orderType: CustomOrderType
        measurementId: string | null
        clothType: ClothType
        clothSource: "OWN" | "FROM_US"
        fabricId: string | null
        fabricMeters: number
        clothName: string | null
        clothUnitPrice: number
        catalogFabricUnitPrice: number
        fabricPriceAdjustmentUnit: number
        stitchingUnitPrice: number
        serviceKey: string
        serviceName: string
        resolvedSpecialReqs: Array<{ id?: string; name: string; extraPrice?: number }>
        notes: string | null
        fabricImage: string | null
        shouldAssignCraft: boolean
        craftPayoutRate: number
      }> = []

      for (const item of normalizedItems) {
        if (!item.serviceKey) {
          throw new OrderBookingError("serviceKey is required for every item.")
        }

        const service = await tx.stitchingService.findFirst({
          where: {
            key: String(item.serviceKey),
            isActive: true,
          },
        })
        if (!service) {
          throw new OrderBookingError(`Invalid stitching service for item: ${item.serviceKey}`)
        }

        const orderType: CustomOrderType =
          item.orderType && ORDER_TYPES.includes(item.orderType)
            ? item.orderType
            : item.fabricMode === "WITH_SHOP_FABRIC"
              ? "FABRIC_AND_STITCHING"
              : "STITCHING_ONLY"

        const rawQuantity = item.quantity === undefined ? 1 : Number(item.quantity)
        if (!Number.isFinite(rawQuantity) || !Number.isInteger(rawQuantity) || rawQuantity < 1) {
          throw new OrderBookingError(`Quantity must be a positive whole number (minimum 1) for ${service.name}.`)
        }
        const quantity = rawQuantity

        const measurementId: string | null = item.measurementId?.trim() || null
        if (measurementId) {
          const existingMeasurement = await tx.measurement.findFirst({
            where: {
              id: measurementId,
              userId: body.customerId,
            },
          })
          if (!existingMeasurement) {
            throw new OrderBookingError("Invalid measurement selected.")
          }
        } else if (orderType !== "FABRIC_ONLY") {
          throw new OrderBookingError(`Measurement is required for ${service.name}.`)
        }

        const mode = item.fabricMode || (orderType === "STITCHING_ONLY" ? "WITHOUT_FABRIC" : "WITH_SHOP_FABRIC")
        let clothType: ClothType = item.clothType && CLOTH_TYPES.includes(item.clothType) ? item.clothType : "CUSTOM"
        let clothName: string | null = null
        let clothUnitPrice = 0
        let catalogFabricUnitPrice = 0
        let fabricPriceAdjustmentUnit = 0
        let fabricId: string | null = null
        let perPieceMeters = 0
        let clothSource: "OWN" | "FROM_US" = "OWN"
        let fabricImage: string | null = item.fabricImage?.trim() || null

        if (orderType === "FABRIC_AND_STITCHING" || orderType === "FABRIC_ONLY") {
          if (!item.fabricOptionId) {
            throw new OrderBookingError(`Fabric selection is required for ${service.name}.`)
          }
          const fabric = await tx.fabricOption.findFirst({
            where: { id: item.fabricOptionId, isActive: true },
          })
          if (!fabric) {
            throw new OrderBookingError("Invalid fabric option selected.")
          }

          const defaultMetersPerUnit = service.fabricMetersPerUnit && service.fabricMetersPerUnit > 0 ? service.fabricMetersPerUnit : 1.5
          const suppliedMeters = item.fabricMeters !== undefined ? Number(item.fabricMeters) : defaultMetersPerUnit
          if (!Number.isFinite(suppliedMeters) || suppliedMeters <= 0) {
            throw new OrderBookingError(`Valid fabric meters are required for ${fabric.name}.`)
          }

          const totalRequiredMeters =
            item.fabricConsumptionMode === "TOTAL" ? suppliedMeters : suppliedMeters * quantity
          perPieceMeters = totalRequiredMeters / quantity

          const stockUpdated = await tx.fabricOption.updateMany({
            where: { id: fabric.id, stockMeters: { gte: totalRequiredMeters } },
            data: { stockMeters: { decrement: totalRequiredMeters } },
          })
          if (stockUpdated.count === 0) {
            throw new OrderBookingError(`Insufficient stock for ${fabric.name}. Required ${totalRequiredMeters.toFixed(2)}m.`)
          }

          fabricId = fabric.id
          clothType = fabric.clothType
          clothName = fabric.name
          catalogFabricUnitPrice = Math.round(fabric.sellRatePerMeter * perPieceMeters * 100) / 100

          if (item.customFabricPrice !== undefined && item.customFabricPrice !== null) {
            const customTotal = Number(item.customFabricPrice)
            if (!Number.isFinite(customTotal) || customTotal < 0) {
              throw new OrderBookingError(`Custom fabric price must be zero or positive for ${fabric.name}.`)
            }
            clothUnitPrice = Math.round((customTotal / quantity) * 100) / 100
          } else if (item.customFabricRatePerMeter !== undefined && item.customFabricRatePerMeter !== null) {
            const customRate = Number(item.customFabricRatePerMeter)
            if (!Number.isFinite(customRate) || customRate < 0) {
              throw new OrderBookingError(`Custom fabric rate must be zero or positive for ${fabric.name}.`)
            }
            clothUnitPrice = Math.round(customRate * perPieceMeters * 100) / 100
          } else {
            clothUnitPrice = catalogFabricUnitPrice
          }

          fabricPriceAdjustmentUnit = Math.round((clothUnitPrice - catalogFabricUnitPrice) * 100) / 100
          clothSource = "FROM_US"
          fabricImage =
            fabricImage ||
            fabric.image ||
            (orderType === "FABRIC_ONLY" ? service.fabricOnlyImage : service.fabricStitchingImage) ||
            service.image ||
            null
        } else {
          if (mode === "WITH_OWN_FABRIC" && !CLOTH_TYPES.includes(clothType)) {
            throw new OrderBookingError("Cloth type is required for own fabric items.")
          }
          if (!CLOTH_TYPES.includes(clothType)) clothType = "CUSTOM"
          clothSource = "OWN"
          fabricImage = fabricImage || service.image || null
        }

        const isFabricOnly = orderType === "FABRIC_ONLY"
        const { items: resolvedSpecialReqs, extraTotal: specialReqExtra } = isFabricOnly
          ? { items: [], extraTotal: 0 }
          : await resolveOrderSpecialRequirements(
              (ids) =>
                tx.specialRequirement.findMany({
                  where: { id: { in: ids }, isActive: true },
                  select: { id: true, name: true, extraPrice: true },
                }),
              item.specialRequirements,
              { allowCustomPrice: true },
            )

        const stitchingUnitPrice = isFabricOnly ? 0 : service.customerPrice + specialReqExtra
        const tailorRoles = assignedTailor ? normalizeUserRoles(assignedTailor.role, assignedTailor.roles) : []
        const craftPayoutRate =
          tailorRoles.includes("CUTTER") && !tailorRoles.includes("TAILOR")
            ? service.cutterRate || service.tailorRate
            : service.tailorRate

        for (let index = 0; index < quantity; index += 1) {
          pendingPiecePayloads.push({
            orderType,
            measurementId,
            clothType,
            clothSource,
            fabricId,
            fabricMeters: Math.round(perPieceMeters * 100) / 100,
            clothName,
            clothUnitPrice,
            catalogFabricUnitPrice,
            fabricPriceAdjustmentUnit,
            stitchingUnitPrice,
            serviceKey: service.key,
            serviceName: service.name,
            resolvedSpecialReqs,
            notes: item.notes?.trim() || null,
            fabricImage,
            shouldAssignCraft: !isFabricOnly,
            craftPayoutRate,
          })
        }
      }

      const subtotal =
        Math.round(
          pendingPiecePayloads.reduce((sum, p) => sum + p.stitchingUnitPrice + p.clothUnitPrice, 0) * 100,
        ) / 100

      if (orderDiscount > subtotal + orderAdditionalCharges) {
        throw new OrderBookingError("Discount cannot exceed subtotal plus additional charges.")
      }

      const grandTotal = Math.max(0, Math.round((subtotal + orderAdditionalCharges - orderDiscount) * 100) / 100)
      if (orderAdvanceAmount > grandTotal) {
        throw new OrderBookingError("Advance payment cannot exceed grand total.")
      }

      const netAdjustment = Math.round((orderAdditionalCharges - orderDiscount) * 100) / 100
      const createdOrders = []

      const isAdvanceFull = orderAdvanceAmount >= grandTotal && orderAdvanceAmount > 0

      for (let i = 0; i < pendingPiecePayloads.length; i += 1) {
        const piece = pendingPiecePayloads[i]
        const basePiecePrice = piece.stitchingUnitPrice + piece.clothUnitPrice
        const piecePrice =
          i === 0 ? Math.max(0, Math.round((basePiecePrice + netAdjustment) * 100) / 100) : basePiecePrice

        const initialStatus =
          piece.orderType === "FABRIC_ONLY"
            ? isAdvanceFull || piecePrice <= 0
              ? "COMPLETED"
              : "PENDING"
            : piece.shouldAssignCraft && (assignedTailor || assignedCutter)
              ? "ASSIGNED"
              : "PENDING"

        const order = await tx.stitchingOrder.create({
          data: {
            customerId: body.customerId,
            measurementId: piece.measurementId,
            orderType: piece.orderType,
            clothType: piece.clothType,
            clothSource: piece.clothSource,
            fabricId: piece.fabricId,
            fabricMeters: piece.fabricMeters,
            clothName: piece.clothName,
            clothPrice: piece.clothUnitPrice,
            catalogFabricPrice: piece.catalogFabricUnitPrice,
            fabricPriceAdjustment: piece.fabricPriceAdjustmentUnit,
            stitchingPrice: piece.stitchingUnitPrice,
            serviceKey: piece.serviceKey,
            stitchingService: piece.serviceName,
            specialRequirements: piece.resolvedSpecialReqs.length > 0 ? piece.resolvedSpecialReqs : undefined,
            discount: i === 0 ? orderDiscount : 0,
            additionalCharges: i === 0 ? orderAdditionalCharges : 0,
            price: piecePrice,
            batchKey,
            deliveryDate: parsedDeliveryDate,
            status: initialStatus,
            cutterId: piece.shouldAssignCraft ? assignedCutter?.id || null : null,
            cutterName: piece.shouldAssignCraft ? assignedCutter?.name || null : null,
            cutAt: piece.shouldAssignCraft && assignedCutter ? new Date() : null,
            notes: piece.notes,
            fabricImage: piece.fabricImage,
            contactName: body.contactName || customer.name,
            contactPhone: body.contactPhone || null,
            addressLine1: address?.addressLine1 || null,
            addressCity: address?.addressCity || null,
            addressState: address?.addressState || null,
            addressPostalCode: address?.addressPostalCode || null,
            addressCountry: address?.addressCountry || null,
            addressLatitude: address?.addressLatitude ?? null,
            addressLongitude: address?.addressLongitude ?? null,
            ...(piece.shouldAssignCraft && assignedTailor
              ? {
                  assignment: {
                    create: {
                      tailorId: assignedTailor.id,
                      tailorProfileId: assignedTailor.tailorProfile?.id,
                      payoutRate: piece.craftPayoutRate,
                      payoutAmount: piece.craftPayoutRate,
                      payoutStatus: "PENDING",
                    },
                  },
                }
              : {}),
          },
        })
        createdOrders.push(order)
      }

      if (orderAdvanceAmount > 0 && createdOrders[0]) {
        await tx.payment.create({
          data: {
            stitchingOrderId: createdOrders[0].id,
            customerId: body.customerId,
            amount: orderAdvanceAmount,
            status: "COMPLETED",
            notes: `ADVANCE_PAYMENT|BATCH:${batchKey}`,
          },
        })
      }

      return {
        createdOrders,
        subtotal,
        discount: orderDiscount,
        additionalCharges: orderAdditionalCharges,
        grandTotal,
        advanceAmount: orderAdvanceAmount,
        remainingBalance: Math.max(0, Math.round((grandTotal - orderAdvanceAmount) * 100) / 100),
      }
    }, { timeout: 30000 })

    const createdOrders = txResult.createdOrders

    try {
      await Promise.all([
        createOrderNotification({
          userId: body.customerId,
          title: "Custom order created by admin",
          message: `Admin has created ${createdOrders.length} custom order item(s) for you.`,
          type: "CUSTOM_ORDER_CREATED",
          link: "/customer/orders",
        }),
        ...(assignedCutter
          ? [
              createOrderNotification({
                userId: assignedCutter.id,
                title: `${createdOrders.length} new cutting job(s) assigned`,
                message: `Admin booked and assigned ${createdOrders.length} cutting item(s) for ${customer.name}.`,
                type: "CUSTOM_ORDER_CUTTER_ASSIGNED",
                link: "/tailor/orders",
              }),
            ]
          : []),
        ...(assignedTailor
          ? [
              createOrderNotification({
                userId: assignedTailor.id,
                title: `${createdOrders.length} new custom order(s) assigned`,
                message: `Admin booked and assigned ${createdOrders.length} item(s) for ${customer.name}.`,
                type: "CUSTOM_ORDER_ASSIGNED",
                link: "/tailor/orders",
              }),
            ]
          : []),
      ])
    } catch (notifyError) {
      console.error("[admin/custom-orders/create/notify]", notifyError)
    }

    const siteOrigin = new URL(request.url).origin
    const orderCodes = createdOrders.map((o) => `ST-${o.id.slice(-6).toUpperCase()}`)
    const primaryOrder = createdOrders[0]
    const primaryMeasurement = primaryOrder?.measurementId
      ? await db.measurement.findUnique({ where: { id: primaryOrder.measurementId } }).catch(() => null)
      : null

    const customerReceipt = buildCustomerOrderReceipt({
      customerName: body.contactName || customer.name,
      customerPhone: body.contactPhone || customer.phone,
      orderCodes,
      services: Array.from(new Set(createdOrders.map((o) => o.stitchingService))),
      totalAmount: createdOrders.reduce((sum, o) => sum + o.price, 0),
      statusLabel: createdOrders.every((o) => o.status === "COMPLETED")
        ? "Completed (Paid)"
        : assignedCutter
          ? "Assigned to Cutter"
          : assignedTailor
            ? "Assigned to Tailor"
            : "Booked",
      measurement: primaryMeasurement
        ? {
            name: primaryMeasurement.name,
            chest: primaryMeasurement.chest,
            waist: primaryMeasurement.waist,
            hip: primaryMeasurement.hip,
            shoulder: primaryMeasurement.shoulder,
            sleeveLength: primaryMeasurement.sleeveLength,
            garmentLength: primaryMeasurement.garmentLength,
            measurementData: primaryMeasurement.measurementData as Record<string, unknown> | null,
            notes: primaryMeasurement.notes,
          }
        : null,
      specialRequirements: primaryOrder?.specialRequirements,
      fabricImages: createdOrders.map((o) => o.fabricImage),
      trackingUrl: `${siteOrigin}/customer/orders`,
      siteUrl: siteOrigin,
    })

    const cutterReceipt =
      assignedCutter && primaryOrder
        ? buildCutterReceipt({
            cutterName: assignedCutter.name,
            cutterPhone: assignedCutter.phone,
            orderCode: orderCodes.join(", "),
            garmentName: Array.from(new Set(createdOrders.map((o) => o.stitchingService))).join(", "),
            quantityLabel: `${createdOrders.length} pc`,
            clothType: primaryOrder.clothType,
            clothSource: primaryOrder.clothSource,
            clothName: primaryOrder.clothName,
            customerName: customer.name,
            measurement: primaryMeasurement
              ? {
                  name: primaryMeasurement.name,
                  chest: primaryMeasurement.chest,
                  waist: primaryMeasurement.waist,
                  hip: primaryMeasurement.hip,
                  shoulder: primaryMeasurement.shoulder,
                  sleeveLength: primaryMeasurement.sleeveLength,
                  garmentLength: primaryMeasurement.garmentLength,
                  measurementData: primaryMeasurement.measurementData as Record<string, unknown> | null,
                  notes: primaryMeasurement.notes,
                }
              : null,
            specialRequirements: primaryOrder.specialRequirements,
            notes: primaryOrder.notes,
            fabricImage: primaryOrder.fabricImage,
            workshopUrl: `${siteOrigin}/tailor/orders`,
            siteUrl: siteOrigin,
          })
        : null

    const tailorReceipt =
      assignedTailor && primaryOrder
        ? buildTailorReceipt({
            tailorName: assignedTailor.name,
            tailorPhone: assignedTailor.phone,
            orderCode: orderCodes.join(", "),
            garmentName: Array.from(new Set(createdOrders.map((o) => o.stitchingService))).join(", "),
            quantityLabel: `${createdOrders.length} pc`,
            clothType: primaryOrder.clothType,
            clothName: primaryOrder.clothName,
            cutterName: assignedCutter?.name || null,
            measurement: primaryMeasurement
              ? {
                  name: primaryMeasurement.name,
                  chest: primaryMeasurement.chest,
                  waist: primaryMeasurement.waist,
                  hip: primaryMeasurement.hip,
                  shoulder: primaryMeasurement.shoulder,
                  sleeveLength: primaryMeasurement.sleeveLength,
                  garmentLength: primaryMeasurement.garmentLength,
                  measurementData: primaryMeasurement.measurementData as Record<string, unknown> | null,
                  notes: primaryMeasurement.notes,
                }
              : null,
            specialRequirements: primaryOrder.specialRequirements,
            notes: primaryOrder.notes,
            fabricImage: primaryOrder.fabricImage,
            workshopUrl: `${siteOrigin}/tailor/orders`,
            siteUrl: siteOrigin,
          })
        : null

    const queueItems: EnqueueOutboundInput[] = []
    if (body.contactPhone || customer.phone) {
      queueItems.push({
        channel: "WHATSAPP",
        eventType: "CUSTOM_ORDER_CREATED",
        recipientRole: "CUSTOMER",
        recipientUserId: customer.id,
        recipientName: body.contactName || customer.name,
        recipientPhone: body.contactPhone || customer.phone,
        subject: customerReceipt.subject,
        bodyText: customerReceipt.bodyText,
        mediaUrls: customerReceipt.mediaUrls,
        whatsappUrl: customerReceipt.whatsappUrl,
        whatsappMobileUrl: customerReceipt.whatsappMobileUrl,
      })
    }
    if (customer.email) {
      queueItems.push({
        channel: "EMAIL",
        eventType: "CUSTOM_ORDER_CREATED",
        recipientRole: "CUSTOMER",
        recipientUserId: customer.id,
        recipientName: customer.name,
        recipientEmail: customer.email,
        subject: customerReceipt.subject,
        bodyText: customerReceipt.bodyText,
        bodyHtml: customerReceipt.bodyHtml,
        mediaUrls: customerReceipt.mediaUrls,
      })
    }
    if (assignedCutter && cutterReceipt) {
      if (assignedCutter.phone) {
        queueItems.push({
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
      }
      if (assignedCutter.email) {
        queueItems.push({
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
    if (assignedTailor && tailorReceipt) {
      if (assignedTailor.phone) {
        queueItems.push({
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
      }
      if (assignedTailor.email) {
        queueItems.push({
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
    if (queueItems.length > 0) {
      await enqueueOutboundMessages(queueItems, { flushNow: true }).catch((err) =>
        console.error("[admin/custom-orders/queue]", err),
      )
    }

    const whatsappLinks = [
      ...((body.contactPhone || customer.phone) && customerReceipt.whatsappUrl
        ? [
            {
              userId: customer.id,
              phone: body.contactPhone || customer.phone || "",
              recipientName: body.contactName || customer.name,
              role: "CUSTOMER",
              whatsappUrl: customerReceipt.whatsappUrl,
              whatsappMobileUrl: customerReceipt.whatsappMobileUrl,
              message: customerReceipt.bodyText,
            },
          ]
        : []),
      ...(assignedCutter && cutterReceipt?.whatsappUrl
        ? [
            {
              userId: assignedCutter.id,
              phone: assignedCutter.phone || "",
              recipientName: assignedCutter.name,
              name: assignedCutter.name,
              role: "CUTTER",
              whatsappUrl: cutterReceipt.whatsappUrl,
              whatsappMobileUrl: cutterReceipt.whatsappMobileUrl,
              message: cutterReceipt.bodyText,
            },
          ]
        : []),
      ...(assignedTailor && tailorReceipt?.whatsappUrl
        ? [
            {
              userId: assignedTailor.id,
              phone: assignedTailor.phone || "",
              recipientName: assignedTailor.name,
              name: assignedTailor.name,
              role: "TAILOR",
              whatsappUrl: tailorReceipt.whatsappUrl,
              whatsappMobileUrl: tailorReceipt.whatsappMobileUrl,
              message: tailorReceipt.bodyText,
            },
          ]
        : []),
    ]

    return NextResponse.json({
      count: createdOrders.length,
      orderIds: createdOrders.map((item) => item.id),
      orders: createdOrders,
      batchKey,
      summary: {
        subtotal: txResult.subtotal,
        discount: txResult.discount,
        additionalCharges: txResult.additionalCharges,
        grandTotal: txResult.grandTotal,
        advanceAmount: txResult.advanceAmount,
        remainingBalance: txResult.remainingBalance,
      },
      whatsappLinks,
    }, { status: 201 })
  } catch (error) {
    if (error instanceof OrderBookingError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error("[admin/custom-orders/create]", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create stitching order" },
      { status: 500 },
    )
  }
}