import { OrderBookingError } from "@/lib/order-booking-error"
import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { createOrderNotification } from "@/lib/notifications"
import { resolveMeasurementType } from "@/lib/measurement-presets"
import { CLOTH_OPTIONS } from "@/lib/cloth-options"
import { enqueueOutboundMessages } from "@/lib/message-queue"
import { buildCustomerOrderReceipt } from "@/lib/receipts"
import { roleWhere } from "@/lib/role-queries"
import { resolveOrderSpecialRequirements } from "@/lib/special-requirements"
import type { ClothType } from "@prisma/client"

const CLOTH_TYPES: ClothType[] = ["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"]

type ItemInput = {
  serviceKey?: string
  measurementId?: string
  measurementName?: string
  measurementData?: Record<string, number | string | null>
  quantity?: number
  fabricMode?: "WITHOUT_FABRIC" | "WITH_OWN_FABRIC" | "WITH_SHOP_FABRIC"
  clothType?: ClothType
  fabricOptionId?: string
  fabricMeters?: number
  fabricImage?: string | null
  specialRequirements?: unknown
  notes?: string
}

async function ensureFabricDefaultsIfEmpty() {
  const count = await db.fabricOption.count()
  if (count > 0) return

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

function asNumber(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export async function GET() {
  try {
    const { session, response } = await requireRole("CUSTOMER")
    if (response || !session) return response

    const orders = await db.stitchingOrder.findMany({
      where: {
        customerId: session.user.id,
      },
      include: {
        assignment: {
          include: {
            tailor: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(orders)
  } catch (error) {
    console.error("[stitching-orders/get]", error)
    return NextResponse.json({ error: "Failed to fetch stitching orders" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole("CUSTOMER")
    if (response || !session) return response

    const body = (await request.json()) as {
      items?: ItemInput[]
      clothType?: ClothType
      clothSource?: "OWN" | "FROM_US"
      clothOptionId?: string
      fabricImage?: string | null
      serviceKey?: string
      measurementId?: string
      measurementName?: string
      measurementData?: Record<string, number | string | null>
      specialRequirements?: unknown
      notes?: string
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

    await ensureFabricDefaultsIfEmpty()

    const normalizedItems: ItemInput[] =
      Array.isArray(body.items) && body.items.length > 0
        ? body.items
        : [
            {
              serviceKey: body.serviceKey,
              measurementId: body.measurementId,
              measurementName: body.measurementName,
              measurementData: body.measurementData,
              quantity: 1,
              fabricMode: body.clothSource === "FROM_US" ? "WITH_SHOP_FABRIC" : "WITH_OWN_FABRIC",
              clothType: body.clothType,
              fabricOptionId: body.clothOptionId,
              fabricImage: body.fabricImage,
              specialRequirements: body.specialRequirements,
              notes: body.notes,
            },
          ]

    if (normalizedItems.length === 0) {
      return NextResponse.json({ error: "At least one item is required." }, { status: 400 })
    }

    const fallbackAddress = await db.address.findFirst({
      where: { userId: session.user.id },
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
              userId: session.user.id,
            },
          })
          if (!existingMeasurement) {
            throw new OrderBookingError("Invalid measurement selected.")
          }
        } else {
          if (!item.measurementData || Object.keys(item.measurementData).length === 0) {
            throw new OrderBookingError("Measurement details are required for each item.")
          }

          const measurement = await tx.measurement.create({
            data: {
              userId: session.user.id,
              name: item.measurementName?.trim() || `${service.name} measurements`,
              notes: item.notes || null,
              measurementType,
              measurementData: item.measurementData,
              chest: asNumber(item.measurementData.chest),
              waist: asNumber(item.measurementData.waist),
              hip: asNumber(item.measurementData.hip),
              shoulder: asNumber(item.measurementData.shoulder),
              sleeveLength: asNumber(item.measurementData.sleeveLength),
              garmentLength: asNumber(item.measurementData.garmentLength),
            },
          })

          measurementId = measurement.id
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
          fabricImage = item.fabricImage?.trim() || null
        }

        const { items: resolvedSpecialReqs, extraTotal: specialReqExtra } = await resolveOrderSpecialRequirements(
          (ids) =>
            tx.specialRequirement.findMany({
              where: { id: { in: ids }, isActive: true },
              select: { id: true, name: true, extraPrice: true },
            }),
          item.specialRequirements,
          { allowCustomPrice: false },
        )

        const stitchingPrice = service.customerPrice + specialReqExtra

        for (let index = 0; index < quantity; index += 1) {
          const order = await tx.stitchingOrder.create({
            data: {
              customerId: session.user.id,
              measurementId: measurementId!,
              clothType,
              clothSource,
              clothName,
              clothPrice,
              stitchingPrice,
              serviceKey: service.key,
              stitchingService: service.name,
              specialRequirements: resolvedSpecialReqs.length > 0 ? resolvedSpecialReqs : undefined,
              price: stitchingPrice + clothPrice,
              notes: item.notes || null,
              fabricImage,
              contactName: body.contactName || session.user.name,
              contactPhone: body.contactPhone || null,
              addressLine1: address?.addressLine1 || null,
              addressCity: address?.addressCity || null,
              addressState: address?.addressState || null,
              addressPostalCode: address?.addressPostalCode || null,
              addressCountry: address?.addressCountry || null,
              addressLatitude: address?.addressLatitude ?? null,
              addressLongitude: address?.addressLongitude ?? null,
            },
          })
          createdOrders.push(order)
        }
      }

      return createdOrders
    }, { timeout: 30000 })

    const admins = await db.user.findMany({
      where: roleWhere("ADMIN"),
      select: { id: true },
    })

    try {
      const firstService = createdOrders[0]?.stitchingService || "Custom"
      const customerRecord = await db.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, email: true, phone: true },
      })
      const siteUrl = new URL(request.url).origin
      const orderCodes = createdOrders.map((o) => `ST-${o.id.slice(-6).toUpperCase()}`)
      const totalAmount = createdOrders.reduce((sum, o) => sum + o.price, 0)
      const customerReceipt = buildCustomerOrderReceipt({
        customerName: body.contactName || customerRecord?.name || session.user.name,
        customerPhone: body.contactPhone || customerRecord?.phone,
        orderCodes,
        services: Array.from(new Set(createdOrders.map((o) => o.stitchingService))),
        totalAmount,
        statusLabel: "Booked & Awaiting Assignment",
        specialRequirements: createdOrders[0]?.specialRequirements,
        fabricImages: createdOrders.map((o) => o.fabricImage),
        trackingUrl: `${siteUrl}/customer/orders`,
        siteUrl,
      })

      await Promise.all([
        ...admins.map((admin) =>
          createOrderNotification({
            userId: admin.id,
            title: "New custom order",
            message: `${createdOrders.length} custom order(s) (${firstService}) are waiting for assignment.`,
            type: "CUSTOM_ORDER_CREATED",
            link: "/admin/custom-orders",
          }),
        ),
        createOrderNotification({
          userId: session.user.id,
          title: "Custom order placed",
          message: `Your ${createdOrders.length} custom order item(s) are created and waiting for assignment.`,
          type: "CUSTOM_ORDER_CREATED",
          link: "/customer/orders",
        }),
        enqueueOutboundMessages([
          ...(body.contactPhone || customerRecord?.phone
            ? [
                {
                  channel: "WHATSAPP" as const,
                  eventType: "CUSTOM_ORDER_CREATED",
                  recipientRole: "CUSTOMER",
                  recipientUserId: session.user.id,
                  recipientName: body.contactName || customerRecord?.name || session.user.name,
                  recipientPhone: body.contactPhone || customerRecord?.phone,
                  subject: customerReceipt.subject,
                  bodyText: customerReceipt.bodyText,
                  mediaUrls: customerReceipt.mediaUrls,
                  whatsappUrl: customerReceipt.whatsappUrl,
                  whatsappMobileUrl: customerReceipt.whatsappMobileUrl,
                },
              ]
            : []),
          ...(customerRecord?.email
            ? [
                {
                  channel: "EMAIL" as const,
                  eventType: "CUSTOM_ORDER_CREATED",
                  recipientRole: "CUSTOMER",
                  recipientUserId: session.user.id,
                  recipientName: customerRecord.name,
                  recipientEmail: customerRecord.email,
                  subject: customerReceipt.subject,
                  bodyText: customerReceipt.bodyText,
                  bodyHtml: customerReceipt.bodyHtml,
                  mediaUrls: customerReceipt.mediaUrls,
                },
              ]
            : []),
        ]),
      ])
    } catch (notifyError) {
      console.error("[stitching-orders/create/notify]", notifyError)
    }

    return NextResponse.json({
      count: createdOrders.length,
      orderIds: createdOrders.map((item) => item.id),
      orders: createdOrders,
    }, { status: 201 })
  } catch (error) {
    if (error instanceof OrderBookingError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error("[stitching-orders/create]", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create stitching order" },
      { status: 500 },
    )
  }
}
