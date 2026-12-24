"use client"

import type React from "react"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { uploadFile, isValidImageFile } from "@/lib/file-upload"
import { usePermissions } from "@/hooks/use-permissions"
import { CheckCircle2, Clock, MessageSquare, QrCode, Ruler, Scissors, Search, Sparkles, Upload } from "lucide-react"
import { formatDisplayDate } from "@/lib/date-format"

type TailorOrder = {
  id: string
  assignmentId: string
  staffRole?: "TAILOR" | "CUTTER"
  customerId: string
  customerName: string
  customerEmail: string
  stitchingService: string
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
  clothType: string
  clothSource?: "OWN" | "FROM_US"
  clothName?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  cutterName?: string | null
  status: "ASSIGNED" | "STITCHING" | "QC" | "COMPLETED" | "DELIVERED" | "CANCELLED"
  payoutRate: number
  payoutAmount: number
  payoutStatus: "PENDING" | "APPROVED" | "PAID"
  assignedAt: string
  createdAt: string
  notes?: string | null
  measurement?: {
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
    notes?: string | null
  } | null
}

const STATUS_BADGE: Record<string, string> = {
  ASSIGNED: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
  STITCHING: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  QC: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  DELIVERED: "bg-muted text-muted-foreground border-border",
  CANCELLED: "bg-destructive/10 text-destructive border-destructive/20",
}

export default function TailorOrdersPage() {
  const router = useRouter()
  const { can } = usePermissions()
  const [orders, setOrders] = useState<TailorOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [query, setQuery] = useState("")
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [uploadingCompletedId, setUploadingCompletedId] = useState<string | null>(null)

  const canEditAssignment = can("tailor_assignments", "edit")

  const loadOrders = async () => {
    try {
      const response = await fetch("/api/tailor/orders", { cache: "no-store" })
      if (!response.ok) {
        setOrders([])
        setError("Failed to load assigned orders.")
        return
      }
      const data = (await response.json()) as TailorOrder[]
      setOrders(data)
    } catch {
      setOrders([])
      setError("Failed to load assigned orders.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadOrders()
  }, [])

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return orders
    return orders.filter((o) =>
      [o.id, o.customerName, o.customerEmail, o.stitchingService, o.clothType, o.status].some((val) =>
        val.toLowerCase().includes(q),
      ),
    )
  }, [orders, query])

  const activeOrders = useMemo(
    () => filteredOrders.filter((order) => ["ASSIGNED", "STITCHING", "QC"].includes(order.status)),
    [filteredOrders],
  )
  const completedOrders = useMemo(
    () => filteredOrders.filter((order) => ["COMPLETED", "DELIVERED"].includes(order.status)),
    [filteredOrders],
  )

  const totalPayout = useMemo(
    () => orders.reduce((sum, o) => sum + (o.payoutAmount || 0), 0),
    [orders],
  )

  const updateStatus = async (orderId: string, status: "STITCHING" | "COMPLETED" | "CUTTING_COMPLETED", completedImage?: string) => {
    setUpdatingId(orderId)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`/api/tailor/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, completedImage }),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => ({ error: "Failed to update order status." }))) as {
          error?: string
        }
        setError(data.error || "Failed to update order status.")
        return
      }

      setSuccess(status === "CUTTING_COMPLETED" ? "Cutting marked completed." : `Order marked as ${status}.`)
      await loadOrders()
    } finally {
      setUpdatingId(null)
    }
  }

  const onUploadCompleted = async (event: React.ChangeEvent<HTMLInputElement>, order: TailorOrder) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    if (!isValidImageFile(file)) {
      setError("Completed image must be JPG/PNG/WebP/GIF and less than 10MB.")
      return
    }

    setUploadingCompletedId(order.id)
    try {
      const uploaded = await uploadFile(file, "/tailorhub/custom-orders/completed")
      await updateStatus(order.id, "COMPLETED", uploaded.url)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Failed to upload completed image.")
    } finally {
      setUploadingCompletedId(null)
    }
  }

  const renderOrderCard = (order: TailorOrder) => {
    const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
    const m = order.measurement
    const measurementChips = m
      ? [
          { label: "Chest", val: m.chest },
          { label: "Waist", val: m.waist },
          { label: "Hip", val: m.hip },
          { label: "Shoulder", val: m.shoulder },
          { label: "Sleeve", val: m.sleeveLength },
          { label: "Length", val: m.garmentLength },
        ].filter((item) => item.val != null)
      : []

    return (
      <Card
        key={order.id}
        className="group cursor-pointer border-border/80 p-5 transition hover:border-primary/40 hover:shadow-sm md:p-6"
        onClick={() => router.push(`/tailor/orders/${order.id}`)}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold">{orderCode}</span>
              <h3 className="font-display text-xl font-semibold">{order.stitchingService}</h3>
              <Badge variant="outline" className={STATUS_BADGE[order.status] || ""}>
                {order.status}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                Payout: ₹{(order.payoutAmount || 0).toLocaleString("en-IN")} ({order.payoutStatus})
              </Badge>
            </div>

            <div className="grid gap-1.5 text-sm sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Client:</span>{" "}
                <span className="font-medium">{order.customerName}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Assigned:</span>{" "}
                {formatDisplayDate(order.assignedAt)}
              </p>
              <p>
                <span className="text-muted-foreground">Fabric:</span> {order.clothType} •{" "}
                {order.clothSource === "FROM_US"
                  ? `Atelier Stock${order.clothName ? ` (${order.clothName})` : ""}`
                  : "Client Own Cloth"}
              </p>
              <p>
                <span className="text-muted-foreground">Your {order.staffRole === "CUTTER" ? "Cutting" : "Stitching"} Payout:</span>{" "}
                <strong className="text-foreground">₹{(order.payoutAmount || 0).toLocaleString("en-IN")}</strong> ({order.payoutStatus})
              </p>
            </div>

            {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Special Req:</span>
                {order.specialRequirements.map((sr, idx) => (
                  <Badge key={`${sr.name}-${idx}`} variant="secondary" className="text-[11px]">
                    {sr.name}
                  </Badge>
                ))}
              </div>
            ) : null}
            {order.fabricImage ? (
              <div className="flex items-center gap-3 pt-1" onClick={(e) => e.stopPropagation()}>
                <a href={order.fabricImage} target="_blank" rel="noreferrer" className="shrink-0">
                  <img
                    src={order.fabricImage}
                    alt={`${order.stitchingService} fabric`}
                    className="h-14 w-14 rounded-lg border border-border object-cover"
                  />
                </a>
                <div className="text-xs">
                  <p className="font-semibold text-foreground">Fabric Reference Attached</p>
                  <a href={order.fabricImage} target="_blank" rel="noreferrer" className="text-accent underline">
                    Open full fabric photo
                  </a>
                </div>
              </div>
            ) : null}

            {order.notes ? (
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Atelier Note:</span> {order.notes}
              </p>
            ) : null}

            {measurementChips.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <Ruler className="h-3.5 w-3.5" />
                  Fit:
                </span>
                {measurementChips.map((chip) => (
                  <span
                    key={chip.label}
                    className="rounded-md border border-border/70 bg-background px-2 py-0.5 text-xs"
                  >
                    {chip.label}: <strong>{chip.val}&Prime;</strong>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-4 pt-1 text-xs">
              {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Special Req:</span>
                {order.specialRequirements.map((sr, idx) => (
                  <Badge key={`${sr.name}-${idx}`} variant="secondary" className="text-[11px]">
                    {sr.name}
                  </Badge>
                ))}
              </div>
            ) : null}
            {order.fabricImage ? (
                <a
                  href={order.fabricImage}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-accent underline"
                >
                  View Fabric Reference
                </a>
              ) : null}
              {order.completedImage ? (
                <a
                  href={order.completedImage}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-emerald-600 underline"
                >
                  View Finished Garment
                </a>
              ) : null}
            </div>
          </div>

          <div className="flex w-auto shrink-0 flex-row flex-wrap items-start gap-2 lg:flex-col lg:items-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation()
                router.push(`/tailor/chats?orderId=${order.id}`)
              }}
            >
              <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
              Order Chat
            </Button>

            {canEditAssignment && order.staffRole === "CUTTER" && !order.receivedBackAt ? (
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  void updateStatus(order.id, "CUTTING_COMPLETED")
                }}
                disabled={updatingId === order.id}
              >
                {updatingId === order.id ? (
                  <Spinner className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                {updatingId === order.id ? "Updating..." : "Mark Cutting Done"}
              </Button>
            ) : null}

            {canEditAssignment && order.staffRole !== "CUTTER" && order.status === "ASSIGNED" ? (
              <Button
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  void updateStatus(order.id, "STITCHING")
                }}
                disabled={updatingId === order.id}
              >
                {updatingId === order.id ? (
                  <Spinner className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <Scissors className="mr-1.5 h-3.5 w-3.5" />
                )}
                {updatingId === order.id ? "Updating..." : "Start Stitching"}
              </Button>
            ) : null}

            {canEditAssignment && order.staffRole !== "CUTTER" && order.status === "STITCHING" ? (
              <div
                className="space-y-1.5 rounded-lg border border-dashed border-border p-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <label className="flex cursor-pointer items-center justify-center gap-1.5 text-xs font-medium text-primary">
                  {uploadingCompletedId === order.id ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploadingCompletedId === order.id ? "Uploading..." : "Upload Finished Photo"}
                  <Input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingCompletedId === order.id}
                    onChange={(event) => {
                      void onUploadCompleted(event, order)
                    }}
                  />
                </label>
                <p className="text-center text-[11px] text-muted-foreground">Marks order completed</p>
              </div>
            ) : null}
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Tailor Workbench</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">My Assigned Orders</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Inspect client measurements, update stitching progress, and chat directly with customers.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/tailor/orders/scan">
            <QrCode className="mr-2 h-4 w-4" />
            Scan Garment QR
          </Link>
        </Button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Assigned</span>
            <Scissors className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold">{orders.length}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Active Queue</span>
            <Clock className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold">{activeOrders.length}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold">{completedOrders.length}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Assigned Payout</span>
            <Sparkles className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold">₹{totalPayout.toLocaleString("en-IN")}</p>
        </Card>
      </div>

      <FeedbackToasts error={error} success={success} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order ID, client, service..."
            className="pl-9"
          />
        </div>
      </div>

      <Tabs defaultValue="active" className="space-y-5">
        <TabsList>
          <TabsTrigger value="active">Active ({activeOrders.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completedOrders.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="active">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-36 w-full rounded-xl" />
              ))}
            </div>
          ) : activeOrders.length === 0 ? (
            <Card className="p-0">
              <Empty className="border-0 p-10">
                <EmptyHeader>
                  <EmptyTitle>No active assigned custom orders</EmptyTitle>
                  <EmptyDescription>New assignments from Admin will appear here.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          ) : (
            <div className="space-y-4">{activeOrders.map(renderOrderCard)}</div>
          )}
        </TabsContent>

        <TabsContent value="completed">
          {completedOrders.length === 0 ? (
            <Card className="p-0">
              <Empty className="border-0 p-10">
                <EmptyHeader>
                  <EmptyTitle>No completed custom orders</EmptyTitle>
                  <EmptyDescription>Finished garments will appear here.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          ) : (
            <div className="space-y-4">{completedOrders.map(renderOrderCard)}</div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
