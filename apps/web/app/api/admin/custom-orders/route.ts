import { type NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requirePermission } from "@/lib/api-auth"
import { createOrderNotification } from "@/lib/notifications"
import { resolveMeasurementType } from "@/lib/measurement-presets"
import { buildCustomOrderWhatsAppLinks } from "@/lib/whatsapp"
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
      status: order.status,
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
      items?: ItemInput[]
      contactName?: string
      contactPhone?: string
      addressLine1?: string
      addressCity?: string
      addressState?: string
      addressPostalCode?: string
      addressCountry?: string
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

    const address =
      body.addressLine1 && body.addressCity && body.addressState && body.addressPostalCode && body.addressCountry
        ? {
            addressLine1: body.addressLine1,
            addressCity: body.addressCity,
            addressState: body.addressState,
            addressPostalCode: body.addressPostalCode,
            addressCountry: body.addressCountry,
          }
        : fallbackAddress
          ? {
              addressLine1: fallbackAddress.street,
              addressCity: fallbackAddress.city,
              addressState: fallbackAddress.state,
              addressPostalCode: fallbackAddress.postalCode,
              addressCountry: fallbackAddress.country,
            }
          : null

    const createdOrders = []

    for (const item of normalizedItems) {
      if (!item.serviceKey) {
        return NextResponse.json({ error: "serviceKey is required for every item." }, { status: 400 })
      }

      const service = await db.stitchingService.findFirst({
        where: {
          key: String(item.serviceKey),
          isActive: true,
        },
      })
      if (!service) {
        return NextResponse.json({ error: `Invalid stitching service for item: ${item.serviceKey}` }, { status: 400 })
      }

      const measurementType = service.measurementType || resolveMeasurementType(service.key, service.name)

      let measurementId = item.measurementId
      if (measurementId) {
        const existingMeasurement = await db.measurement.findFirst({
          where: {
            id: measurementId,
            userId: body.customerId,
          },
        })
        if (!existingMeasurement) {
          return NextResponse.json({ error: "Invalid measurement selected." }, { status: 400 })
        }
      } else {
        return NextResponse.json({ error: "Measurement is required for each item." }, { status: 400 })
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
          return NextResponse.json({ error: "Fabric option is required for items with fabric." }, { status: 400 })
        }
        const fabric = await db.fabricOption.findFirst({
          where: { id: item.fabricOptionId, isActive: true },
        })
        if (!fabric) {
          return NextResponse.json({ error: "Invalid fabric option selected." }, { status: 400 })
        }

        const meters = Number(item.fabricMeters)
        if (!Number.isFinite(meters) || meters <= 0) {
          return NextResponse.json({ error: "Valid fabric meters are required." }, { status: 400 })
        }

        const requiredMeters = meters * quantity
        const stockUpdated = await db.fabricOption.updateMany({
          where: { id: fabric.id, stockMeters: { gte: requiredMeters } },
          data: { stockMeters: { decrement: requiredMeters } },
        })
        if (stockUpdated.count === 0) {
          return NextResponse.json(
            { error: `Insufficient stock for ${fabric.name}. Required ${requiredMeters.toFixed(2)}m.` },
            { status: 400 },
          )
        }

        clothType = fabric.clothType
        clothName = fabric.name
        clothPrice = fabric.sellRatePerMeter * meters
        clothSource = "FROM_US"
        fabricImage = fabric.image || null
      } else if (mode === "WITH_OWN_FABRIC") {
        if (!CLOTH_TYPES.includes(clothType)) {
          return NextResponse.json({ error: "Cloth type is required for own fabric items." }, { status: 400 })
        }
        clothSource = "OWN"
      } else {
        if (!CLOTH_TYPES.includes(clothType)) clothType = "CUSTOM"
        clothSource = "OWN"
        fabricImage = null
      }

      const stitchingPrice = service.customerPrice

      for (let index = 0; index < quantity; index += 1) {
        const order = await db.stitchingOrder.create({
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
            notes: item.notes || null,
            fabricImage,
            contactName: body.contactName || customer.name,
            contactPhone: body.contactPhone || null,
            addressLine1: address?.addressLine1 || null,
            addressCity: address?.addressCity || null,
            addressState: address?.addressState || null,
            addressPostalCode: address?.addressPostalCode || null,
            addressCountry: address?.addressCountry || null,
          },
        })
        createdOrders.push(order)
      }
    }

    try {
      await Promise.all([
        createOrderNotification({
          userId: body.customerId,
          title: "Custom order created by admin",
          message: `Admin has created ${createdOrders.length} custom order item(s) for you.`,
          type: "CUSTOM_ORDER_CREATED",
          link: "/customer/orders",
        }),
      ])
    } catch (notifyError) {
      console.error("[admin/custom-orders/create/notify]", notifyError)
    }

    const siteOrigin = new URL(request.url).origin
    const customerWa = buildCustomOrderWhatsAppLinks({
      toPhone: body.contactPhone || customer.phone,
      customerName: body.contactName || customer.name,
      orderCodes: createdOrders.map((o) => `ST-${o.id.slice(-6).toUpperCase()}`),
      services: Array.from(new Set(createdOrders.map((o) => o.stitchingService))),
      totalAmount: createdOrders.reduce((sum, o) => sum + o.price, 0),
      orderUrl: `${siteOrigin}/customer/orders`,
    })

    return NextResponse.json({
      count: createdOrders.length,
      orderIds: createdOrders.map((item) => item.id),
      orders: createdOrders,
      whatsappLinks: customerWa ? [customerWa] : [],
    }, { status: 201 })
  } catch (error) {
    console.error("[admin/custom-orders/create]", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create stitching order" },
      { status: 500 },
    )
  }
}