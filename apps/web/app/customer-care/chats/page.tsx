"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { OrderChatPanel } from "@/components/order-chat-panel"

type ChatRow = {
  orderId: string
  orderCode: string
  orderStatus: string
  stitchingService: string
  customerName: string
  tailorName: string | null
  lastMessage: null | {
    id: string
    text: string
    type: string
    createdAt: string
    sender: {
      id: string
      name: string
      role: string
    }
  }
}

function CustomerCareChatsInner() {
  const params = useSearchParams()
  const [rows, setRows] = useState<ChatRow[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [selectedOrderId, setSelectedOrderId] = useState("")

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const response = await fetch("/api/chats", { cache: "no-store" })
        if (!response.ok) {
          setRows([])
          return
        }
        const data = (await response.json()) as ChatRow[]
        setRows(data)
        const fromQuery = params?.get("orderId") || ""
        const first = fromQuery && data.some((item) => item.orderId === fromQuery) ? fromQuery : data[0]?.orderId || ""
        setSelectedOrderId(first)
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [params])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((item) =>
      [item.orderCode, item.customerName, item.tailorName || "", item.stitchingService].some((value) =>
        value.toLowerCase().includes(q),
      ),
    )
  }, [rows, query])

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Live Concierge</p>
        <h1 className="font-display text-2xl font-semibold md:text-3xl">Order Conversations</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reply to customers and coordinate alterations with assigned tailors in real time.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Card className="space-y-3 p-4">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order, customer, tailor..." />
          <div className="max-h-[70vh] space-y-2 overflow-y-auto">
            {loading ? <p className="text-sm text-muted-foreground">Loading conversations...</p> : null}
            {!loading && filtered.length === 0 ? <p className="text-sm text-muted-foreground">No chats found.</p> : null}
            {filtered.map((item) => (
              <button
                key={item.orderId}
                onClick={() => setSelectedOrderId(item.orderId)}
                className={`w-full cursor-pointer rounded-lg border p-3 text-left transition ${
                  selectedOrderId === item.orderId ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{item.orderCode}</p>
                  <Badge variant="outline">{item.orderStatus}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.customerName} {item.tailorName ? `• ${item.tailorName}` : ""}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {item.lastMessage ? `${item.lastMessage.sender.name}: ${item.lastMessage.text}` : "No messages yet"}
                </p>
              </button>
            ))}
          </div>
        </Card>
        {selectedOrderId ? (
          <OrderChatPanel orderId={selectedOrderId} role="CUSTOMER_CARE" title="Customer Care Conversation" />
        ) : (
          <Card className="p-6 text-sm text-muted-foreground">Select an order to open its conversation.</Card>
        )}
      </div>
    </div>
  )
}

export default function CustomerCareChatsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading chats...</div>}>
      <CustomerCareChatsInner />
    </Suspense>
  )
}
