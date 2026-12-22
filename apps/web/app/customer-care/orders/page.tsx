"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MessageSquare, Search } from "lucide-react"
import { formatDisplayDate, formatTimeAgoOrDate } from "@/lib/date-format"

type OrdersPayload = {
  customOrders: Array<{
    id: string
    stitchingService: string
    status: string
    price: number
    createdAt: string
    customer: { name: string; email: string; phone?: string | null }
    assignment?: { tailor?: { name: string } | null } | null
  }>
  readyMadeOrders: Array<{
    id: string
    status: string
    totalAmount: number
    createdAt: string
    customer: { name: string; email: string; phone?: string | null }
    items: Array<{ product: { name: string } }>
  }>
}

export default function CustomerCareOrdersPage() {
  const [data, setData] = useState<OrdersPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/customer-care/orders", { cache: "no-store" })
        if (res.ok) {
          setData((await res.json()) as OrdersPayload)
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const q = query.trim().toLowerCase()

  const customFiltered = useMemo(() => {
    if (!data) return []
    if (!q) return data.customOrders
    return data.customOrders.filter((o) =>
      [o.id, o.stitchingService, o.status, o.customer.name, o.customer.email].some((v) => v.toLowerCase().includes(q)),
    )
  }, [data, q])

  const readyFiltered = useMemo(() => {
    if (!data) return []
    if (!q) return data.readyMadeOrders
    return data.readyMadeOrders.filter((o) =>
      [o.id, o.status, o.customer.name, o.customer.email].some((v) => v.toLowerCase().includes(q)),
    )
  }, [data, q])

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Order Lookup</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Customer Orders</h1>
        </div>
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order ID, customer, status..." className="pl-9" />
        </div>
      </div>

      {loading ? (
        <Card className="p-6 text-sm text-muted-foreground">Loading orders...</Card>
      ) : (
        <Tabs defaultValue="custom" className="space-y-4">
          <TabsList>
            <TabsTrigger value="custom">Custom Stitching ({customFiltered.length})</TabsTrigger>
            <TabsTrigger value="ready">Ready-Made ({readyFiltered.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="custom" className="space-y-3">
            {customFiltered.map((order) => (
              <Card key={order.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">ST-{order.id.slice(-6).toUpperCase()}</span>
                    <Badge variant="outline">{order.status}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {order.stitchingService} • ₹{order.price.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {order.customer.name} ({order.customer.email})
                    {order.assignment?.tailor?.name ? ` • Tailor: ${order.assignment.tailor.name}` : " • Unassigned"}
                  </p>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/customer-care/chats?orderId=${order.id}`}>
                    <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                    Order Chat
                  </Link>
                </Button>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="ready" className="space-y-3">
            {readyFiltered.map((order) => (
              <Card key={order.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">ORD-{order.id.slice(-6).toUpperCase()}</span>
                    <Badge variant="outline">{order.status}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {order.items.map((i) => i.product.name).join(", ") || "Ready-made order"} • ₹
                    {order.totalAmount.toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {order.customer.name} ({order.customer.email})
                  </p>
                </div>
                <span className="text-xs text-muted-foreground" title={formatDisplayDate(order.createdAt)}>
                  {formatDisplayDate(order.createdAt)} • {formatTimeAgoOrDate(order.createdAt)}
                </span>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
