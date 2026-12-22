"use client"

import { useEffect, useMemo, useState } from "react"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ArrowRight, Package, Ruler, Scissors, ShoppingBag, Sparkles, TrendingUp } from "lucide-react"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDate } from "@/lib/date-format"

type ReadyMadeOrder = {
  id: string
  orderNumber: string
  status: string
  totalAmount: number
  createdAt: string
}

type CustomOrder = {
  id: string
  stitchingService: string
  status: string
  price: number
  createdAt: string
}

type UnifiedRecentOrder = {
  id: string
  type: "custom" | "ready-made"
  title: string
  amount: number
  status: string
  createdAt: string
}

const activeStatuses = new Set(["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "ASSIGNED", "STITCHING", "QC", "COMPLETED"])

export default function CustomerDashboard() {
  const { data: session } = useSession()
  const { can, loading: permsLoading } = usePermissions()
  const [readyMadeOrders, setReadyMadeOrders] = useState<ReadyMadeOrder[]>([])
  const [customOrders, setCustomOrders] = useState<CustomOrder[]>([])
  const [measurementCount, setMeasurementCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [readyMadeResponse, customResponse, measurementResponse] = await Promise.all([
          fetch("/api/orders", { cache: "no-store" }),
          fetch("/api/stitching-orders", { cache: "no-store" }),
          fetch("/api/measurements", { cache: "no-store" }),
        ])

        if (readyMadeResponse.ok) {
          setReadyMadeOrders((await readyMadeResponse.json()) as ReadyMadeOrder[])
        }
        if (customResponse.ok) {
          setCustomOrders((await customResponse.json()) as CustomOrder[])
        }
        if (measurementResponse.ok) {
          const measurements = (await measurementResponse.json()) as Array<{ id: string }>
          setMeasurementCount(measurements.length)
        }
      } finally {
        setLoading(false)
      }
    }

    void loadDashboard()
  }, [])

  const totalOrders = readyMadeOrders.length + customOrders.length
  const activeOrders =
    readyMadeOrders.filter((order) => activeStatuses.has(order.status)).length +
    customOrders.filter((order) => activeStatuses.has(order.status)).length

  const recentOrders = useMemo<UnifiedRecentOrder[]>(() => {
    const readyMade: UnifiedRecentOrder[] = readyMadeOrders.map((order) => ({
      id: order.id,
      type: "ready-made",
      title: `#${order.orderNumber}`,
      amount: order.totalAmount,
      status: order.status,
      createdAt: order.createdAt,
    }))

    const custom: UnifiedRecentOrder[] = customOrders.map((order) => ({
      id: order.id,
      type: "custom",
      title: order.stitchingService,
      amount: order.price,
      status: order.status,
      createdAt: order.createdAt,
    }))

    return [...readyMade, ...custom]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6)
  }, [readyMadeOrders, customOrders])

  const stats = [
    { label: "Active Orders", value: String(activeOrders), icon: Package, note: "In stitching or transit" },
    { label: "Total Orders", value: String(totalOrders), icon: TrendingUp, note: "Custom & ready-made" },
    { label: "Measurement Profiles", value: String(measurementCount), icon: Ruler, note: "Saved for bespoke fit" },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Client Atelier</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Welcome back, {session?.user?.name || "Client"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your bespoke stitching progress, manage measurements, and shop ready-made fashion.
          </p>
        </div>
        {(permsLoading || can("custom_orders", "add")) && (
          <Button asChild>
            <Link href="/custom-stitching">
              <Sparkles className="mr-2 h-4 w-4" />
              New Custom Order
            </Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stats.map((stat, idx) => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">{stat.label}</span>
                <Icon className="h-4 w-4 opacity-75" />
              </div>
              <p className={`mt-3 text-2xl font-semibold tabular-nums sm:text-3xl ${idx === 0 ? "text-accent dark:text-primary" : ""}`}>
                {loading ? "-" : stat.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
            </div>
          )
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {(permsLoading || can("custom_orders", "view")) && (
          <Card className="flex flex-col justify-between border-border/80 p-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Scissors className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold">Bespoke Custom Stitching</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Select garment style, choose luxury shop fabric or your own cloth, and collaborate with your tailor.
              </p>
            </div>
            {(permsLoading || can("custom_orders", "add")) && (
              <div className="mt-6">
                <Button asChild>
                  <Link href="/customer/orders/custom">
                    Place Custom Order <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            )}
          </Card>
        )}

        {(permsLoading || can("products", "view")) && (
          <Card className="flex flex-col justify-between border-border/80 p-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold">Ready-Made Collection</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Explore tailored shirts, kurtas, blazers, and ethnic sets ready for immediate dispatch.
              </p>
            </div>
            <div className="mt-6">
              <Button asChild variant="outline">
                <Link href="/products">
                  Browse Collection <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </Card>
        )}
      </div>

      {(permsLoading || can("ready_made_orders", "view") || can("custom_orders", "view")) && (
      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Recent Orders</h2>
          <Button variant="outline" size="sm" asChild>
            <Link href="/customer/orders">View All</Link>
          </Button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : recentOrders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet. Start by configuring a custom outfit or browsing the store.</p>
        ) : (
          <div className="space-y-2.5">
            {recentOrders.map((order) => (
              <Link
                key={`${order.type}-${order.id}`}
                href={order.type === "custom" ? `/customer/orders/custom/${order.id}` : `/customer/orders/${order.id}`}
                className="flex items-center justify-between rounded-xl border border-border/70 p-4 transition hover:bg-muted/40"
              >
                <div>
                  <p className="font-medium">{order.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {order.type === "custom" ? "Custom Stitching" : "Ready-Made"} •{" "}
                    {formatDisplayDate(order.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">{order.status}</Badge>
                  <p className="font-semibold">₹{order.amount.toLocaleString("en-IN")}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
      )}
    </div>
  )
}
