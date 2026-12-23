import { OrderBookingError } from "@/lib/order-booking-error"
import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { createOrderNotification } from "@/lib/notifications"
import { resolveMeasurementType } from "@/lib/measurement-presets"
import { buildCustomOrderWhatsAppLinks, buildOrderWhatsAppLinks } from "@/lib/whatsapp"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"
import type { ClothType } from "@prisma/client"

const CLOTH_TYPES: ClothType[] = ["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"]

type ItemInput = {
  serviceKey?: string
  measurementId?: string
  quantity?: number
  fabricMode?: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
  clothType?: ClothType
  fabricOptionId?: string
  fabricMeters?: number
  fabricImage?: string | null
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
      clothSource: order.clothSource,
      clothName: order.clothName,
      clothPrice: order.clothPrice,
      stitchingPrice: order.stitchingPrice,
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
          select: { id: true, name: true, phone: true },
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

    const createdOrders = await db.$transaction(async (tx) => {
      const createdOrders = []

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

        const measurementType = service.measurementType || resolveMeasurementType(service.key, service.name)

        let measurementId = item.measurementId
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
        } else {
          throw new OrderBookingError("Measurement is required for each item.")
        }

        const mode = item.fabricMode || "WITHOUT_FABRIC"
        const quantity = Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0 ? Math.floor(Number(item.quantity)) : 1

        let clothType: ClothType = item.clothType && CLOTH_TYPES.includes(item.clothType) ? item.clothType : "CUSTOM"
        let clothName: string | null = null
        let clothPrice = 0
        let clothSource: "OWN" | "FROM_US" = "OWN"
        let fabricImage: string | null = item.fabricImage || null

        if (mode === "WITH_SHOP_FABRIC") {
          if (!item.fabricOptionId) {
            throw new OrderBookingError("Fabric option is required for items with fabric.")
          }
          const fabric = await tx.fabricOption.findFirst({
            where: { id: item.fabricOptionId, isActive: true },
          })
          if (!fabric) {
            throw new OrderBookingError("Invalid fabric option selected.")
          }

          const meters = Number(item.fabricMeters)
          if (!Number.isFinite(meters) || meters <= 0) {
            throw new OrderBookingError("Valid fabric meters are required.")
          }

          const requiredMeters = meters * quantity
          const stockUpdated = await tx.fabricOption.updateMany({
            where: { id: fabric.id, stockMeters: { gte: requiredMeters } },
            data: { stockMeters: { decrement: requiredMeters } },
          })
          if (stockUpdated.count === 0) {
            throw new OrderBookingError(`Insufficient stock for ${fabric.name}. Required ${requiredMeters.toFixed(2)}m.`)
          }

          clothType = fabric.clothType
          clothName = fabric.name
          clothPrice = fabric.sellRatePerMeter * meters
          clothSource = "FROM_US"
          fabricImage = item.fabricImage || fabric.image || null
          if (!fabricImage) {
            throw new OrderBookingError(`Please upload a fabric photo for ${fabric.name}.`)
          }
        } else if (mode === "WITH_OWN_FABRIC") {
          if (!CLOTH_TYPES.includes(clothType)) {
            throw new OrderBookingError("Cloth type is required for own fabric items.")
          }
          if (!item.fabricImage) {
            throw new OrderBookingError("Please upload customer cloth photo when bringing own fabric.")
          }
          clothSource = "OWN"
        } else {
          if (!CLOTH_TYPES.includes(clothType)) clothType = "CUSTOM"
          clothSource = "OWN"
          fabricImage = null
        }

        const stitchingPrice = service.customerPrice
        const tailorRoles = assignedTailor ? normalizeUserRoles(assignedTailor.role, assignedTailor.roles) : []
        const craftPayoutRate =
          tailorRoles.includes("CUTTER") && !tailorRoles.includes("TAILOR")
            ? service.cutterRate || service.tailorRate
            : service.tailorRate

        for (let index = 0; index < quantity; index += 1) {
          const order = await tx.stitchingOrder.create({
            data: {
              customerId: body.customerId,
              measurementId: measurementId!,
              clothType,
              clothSource,
              clothName,
              clothPrice,
              stitchingPrice,
              serviceKey: service.key,
              stitchingService: service.name,
              price: stitchingPrice + clothPrice,
              status: assignedTailor || assignedCutter ? "ASSIGNED" : "PENDING",
              cutterId: assignedCutter?.id || null,
              cutterName: assignedCutter?.name || null,
              cutAt: assignedCutter ? new Date() : null,
              notes: item.notes || null,
              fabricImage,
              contactName: body.contactName || customer.name,
              contactPhone: body.contactPhone || null,
              addressLine1: address?.addressLine1 || null,
              addressCity: address?.addressCity || null,
              addressState: address?.addressState || null,
              addressPostalCode: address?.addressPostalCode || null,
              addressCountry: address?.addressCountry || null,
              addressLatitude: address?.addressLatitude ?? null,
              addressLongitude: address?.addressLongitude ?? null,
              ...(assignedTailor
                ? {
                    assignment: {
                      create: {
                        tailorId: assignedTailor.id,
                        tailorProfileId: assignedTailor.tailorProfile?.id,
                        payoutRate: craftPayoutRate,
                        payoutAmount: craftPayoutRate,
                        payoutStatus: "PENDING",
                      },
                    },
                  }
                : {}),
            },
          })
          createdOrders.push(order)
        }
      }

      return createdOrders
    }, { timeout: 30000 })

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
    const customerWa = buildCustomOrderWhatsAppLinks({
      toPhone: body.contactPhone || customer.phone,
      customerName: body.contactName || customer.name,
      orderCodes,
      services: Array.from(new Set(createdOrders.map((o) => o.stitchingService))),
      totalAmount: createdOrders.reduce((sum, o) => sum + o.price, 0),
      orderUrl: `${siteOrigin}/customer/orders`,
    })
    const cutterWa =
      assignedCutter && assignedCutter.phone
        ? buildOrderWhatsAppLinks({
            toPhone: assignedCutter.phone,
            recipientName: assignedCutter.name,
            title: `${createdOrders.length} Cutting Job(s) Assigned`,
            message: `Orders: ${orderCodes.join(", ")} for ${customer.name} (${Array.from(new Set(createdOrders.map((o) => o.stitchingService))).join(", ")}).`,
            orderUrl: `${siteOrigin}/tailor/orders`,
          })
        : null
    const tailorWa =
      assignedTailor && assignedTailor.phone
        ? buildOrderWhatsAppLinks({
            toPhone: assignedTailor.phone,
            recipientName: assignedTailor.name,
            title: `${createdOrders.length} Custom Order(s) Assigned`,
            message: `Orders: ${orderCodes.join(", ")} for ${customer.name} (${Array.from(new Set(createdOrders.map((o) => o.stitchingService))).join(", ")}).`,
            orderUrl: `${siteOrigin}/tailor/orders`,
          })
        : null

    return NextResponse.json({
      count: createdOrders.length,
      orderIds: createdOrders.map((item) => item.id),
      orders: createdOrders,
      whatsappLinks: [
        ...(customerWa ? [customerWa] : []),
        ...(cutterWa ? [{ userId: assignedCutter?.id, name: assignedCutter?.name, role: "CUTTER", ...cutterWa }] : []),
        ...(tailorWa ? [{ userId: assignedTailor?.id, name: assignedTailor?.name, role: "TAILOR", ...tailorWa }] : []),
      ],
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