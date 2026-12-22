"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useParams } from "next/navigation"
import { ChevronLeft, MapPin, Package, ShoppingBag, User } from "lucide-react"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { FeedbackToasts } from "@/components/admin/feedback-toasts"
import { usePermissions } from "@/hooks/use-permissions"
import { getOptimizedImageUrl } from "@/lib/media-url"
import { formatDisplayDateTime } from "@/lib/date-format"

type ReadyMadeOrderDetail = {
  id: string
  orderNumber: string
  status: "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED"
  paymentStatus: "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED"
  totalAmount: number
  notes?: string | null
  createdAt: string
  updatedAt: string
  customer: {
    id: string
    name: string
    email: string
    phone?: string | null
  }
  address?: {
    street: string
    city: string
    state: string
    postalCode: string
    country: string
  } | null
  items: Array<{
    id: string
    quantity: number
    price: number
    size?: string | null
    product: {
      id: string
      name: string
      image?: string | null
      category?: string | null
    }
  }>
}

const readyMadeTransitions: Record<ReadyMadeOrderDetail["status"], ReadyMadeOrderDetail["status"][]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
}

export default function AdminReadyMadeOrderDetailPage() {
  const params = useParams<{ id: string }>()
  const orderId = typeof params?.id === "string" ? params.id : ""
  const { can } = usePermissions()
  const canEdit = can("ready_made_orders", "edit")

  const [order, setOrder] = useState<ReadyMadeOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [updatingStatus, setUpdatingStatus] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({})

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setError("Invalid order ID.")
      setLoading(false)
      return
    }
    try {
      const response = await fetch(`/api/admin/ready-made-orders/${orderId}`, { cache: "no-store" })
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({ error: "Failed to load ready-made order details." }))) as {
          error?: string
        }
        setError(payload.error || "Failed to load ready-made order details.")
        setOrder(null)
        return
      }
      setOrder((await response.json()) as ReadyMadeOrderDetail)
    } catch {
      setError("Failed to load ready-made order details.")
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    void loadOrder()
  }, [loadOrder])

  const nextStatuses = useMemo(
    () => (order ? readyMadeTransitions[order.status] || [] : []),
    [order],
  )

  const itemsSubtotal = useMemo(
    () => (order ? order.items.reduce((sum, item) => sum + item.price * item.quantity, 0) : 0),
    [order],
  )

  const handleStatusUpdate = async (nextStatus: ReadyMadeOrderDetail["status"]) => {
    if (!order) return
    setError("")
    setUpdatingStatus(nextStatus)
    try {
      const response = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "READY_MADE", status: nextStatus }),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({ error: "Failed to update order status." }))) as {
          error?: string
        }
        const msg = payload.error || "Failed to update order status."
        setError(msg)
        toast.error(msg)
        return
      }
      toast.success(`Order status updated to ${nextStatus}.`)
      await loadOrder()
    } catch {
      setError("Failed to update order status.")
      toast.error("Failed to update order status.")
    } finally {
      setUpdatingStatus("")
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 md:p-8">
        <Skeleton className="h-9 w-44" />
        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6 md:p-8">
        <FeedbackToasts error={error} />
        <Button variant="ghost" asChild>
          <Link href="/admin/ready-made-orders">
            <ChevronLeft className="mr-1.5 h-4 w-4" />
            Back to Ready-Made Orders
          </Link>
        </Button>
        <Card className="p-6 text-sm text-destructive">{error || "Ready-made order not found."}</Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" asChild className="-ml-2">
          <Link href="/admin/ready-made-orders">
            <ChevronLeft className="mr-1.5 h-4 w-4" />
            Back to Ready-Made Orders
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={order.status === "CANCELLED" ? "destructive" : "secondary"}>{order.status}</Badge>
          <Badge variant="outline">Payment: {order.paymentStatus}</Badge>
        </div>
      </div>

      <FeedbackToasts error={error} success={success} />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Order #{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Placed on {formatDisplayDateTime(order.createdAt)}
          </p>
        </div>

        {canEdit && nextStatuses.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {nextStatuses.map((status) => (
              <Button
                key={status}
                type="button"
                variant={status === "CANCELLED" ? "destructive" : "default"}
                size="sm"
                disabled={Boolean(updatingStatus)}
                onClick={() => void handleStatusUpdate(status)}
              >
                {updatingStatus === status ? <><Spinner className="mr-1.5 h-3.5 w-3.5" />Updating...</> : `Mark ${status}`}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.45fr_1fr]">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-accent" />
              <h2 className="text-base font-semibold">Order Items ({order.items.length})</h2>
            </div>
            <span className="text-sm font-semibold tabular-nums text-accent dark:text-primary">
              Rs. {order.totalAmount.toFixed(2)}
            </span>
          </div>

          <div className="divide-y divide-border">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
                <div className="flex min-w-0 items-center gap-3">
                  {item.product.image && !brokenImages[item.id] ? (
                    <Image
                      src={getOptimizedImageUrl(item.product.image, "thumb")}
                      alt={item.product.name}
                      width={56}
                      height={56}
                      onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                      className="h-14 w-14 shrink-0 rounded-lg border border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <Link
                      href={`/admin/products/${item.product.id}/edit`}
                      className="line-clamp-1 font-medium hover:text-accent hover:underline"
                    >
                      {item.product.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      Qty: {item.quantity}
                      {item.size ? ` • Size: ${item.size}` : ""}
                      {item.product.category ? ` • ${item.product.category}` : ""}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums">Rs. {(item.price * item.quantity).toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">Rs. {item.price.toFixed(2)} each</p>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-border pt-3 text-sm">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Items subtotal</span>
              <span className="tabular-nums">Rs. {itemsSubtotal.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between font-semibold">
              <span>Total amount</span>
              <span className="tabular-nums text-accent dark:text-primary">Rs. {order.totalAmount.toFixed(2)}</span>
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <User className="h-4 w-4 text-accent" />
              <h2 className="text-base font-semibold">Customer</h2>
            </div>
            <div className="space-y-1 text-sm">
              <Link
                href={`/admin/users/${order.customer.id}`}
                className="font-semibold hover:text-accent hover:underline"
              >
                {order.customer.name}
              </Link>
              <p className="text-muted-foreground">{order.customer.email}</p>
              {order.customer.phone ? <p className="text-muted-foreground">{order.customer.phone}</p> : null}
            </div>
          </Card>

          <Card className="p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <MapPin className="h-4 w-4 text-accent" />
              <h2 className="text-base font-semibold">Shipping Address</h2>
            </div>
            {order.address ? (
              <div className="space-y-0.5 text-sm text-muted-foreground">
                <p className="text-foreground">{order.address.street}</p>
                <p>
                  {order.address.city}, {order.address.state} {order.address.postalCode}
                </p>
                <p>{order.address.country}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No shipping address recorded.</p>
            )}
            {order.notes ? (
              <div className="border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">Order Notes</p>
                <p className="mt-1 text-sm">{order.notes}</p>
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  )
}
