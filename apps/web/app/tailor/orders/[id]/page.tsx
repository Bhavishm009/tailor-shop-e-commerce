"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { OrderChatPanel } from "@/components/order-chat-panel"
import { ChevronLeft, Download, FileImage } from "lucide-react"
import { useSession } from "next-auth/react"
import QRCode from "qrcode"
import { downloadSlipAsImage, downloadSlipAsPdf, type SlipExportConfig } from "@/lib/slip-export"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/date-format"

type TailorOrderDetail = {
  id: string
  orderCode: string
  staffRole?: "TAILOR" | "CUTTER"
  customer: {
    id: string
    name: string
  }
  stitchingService: string
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
  clothType: string
  clothSource?: "OWN" | "FROM_US"
  clothName?: string | null
  payoutRate?: number
  payoutAmount?: number
  payoutStatus?: "PENDING" | "APPROVED" | "PAID"
  status: "ASSIGNED" | "STITCHING" | "QC" | "COMPLETED" | "DELIVERED" | "CANCELLED" | "PENDING"
  cutAt?: string | null
  receivedBackAt?: string | null
  cutterName?: string | null
  notes?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  createdAt: string
  assignedAt: string
  measurement?: {
    name?: string | null
    notes?: string | null
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
    measurementData?: Record<string, string | number | null> | null
  } | null
}

const statusColors: Record<TailorOrderDetail["status"], string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  ASSIGNED: "bg-blue-100 text-blue-800",
  STITCHING: "bg-purple-100 text-purple-800",
  QC: "bg-indigo-100 text-indigo-800",
  COMPLETED: "bg-green-100 text-green-800",
  DELIVERED: "bg-gray-100 text-gray-800",
  CANCELLED: "bg-red-100 text-red-800",
}

function getMeasurements(order: TailorOrderDetail | null) {
  if (!order?.measurement) return []
  const mapped = [
    ["Chest", order.measurement.chest],
    ["Waist", order.measurement.waist],
    ["Hip", order.measurement.hip],
    ["Shoulder", order.measurement.shoulder],
    ["Sleeve Length", order.measurement.sleeveLength],
    ["Garment Length", order.measurement.garmentLength],
  ]
    .filter(([, value]) => value != null)
    .map(([label, value]) => ({ label, value: String(value) }))

  if (mapped.length > 0) return mapped

  const raw = order.measurement.measurementData && typeof order.measurement.measurementData === "object"
    ? order.measurement.measurementData
    : {}

  return Object.entries(raw)
    .filter(([, value]) => value != null && String(value).trim() !== "")
    .map(([label, value]) => ({ label, value: String(value) }))
}

export default function TailorOrderDetailPage() {
  const { data: session } = useSession()
  const { can } = usePermissions()
  const userRole = session?.user?.role
  const isCutter = userRole === "CUTTER"
  const canViewMySlip = isCutter ? can("slip_cutter", "view") : can("slip_tailor", "view")
  const params = useParams<{ id: string }>()
  const orderId = typeof params?.id === "string" ? params.id : ""
  const [order, setOrder] = useState<TailorOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [downloadingSlip, setDownloadingSlip] = useState<"PDF" | "IMAGE" | null>(null)

  useEffect(() => {
    const loadOrder = async () => {
      try {
        if (!orderId) {
          setError("Invalid order id.")
          return
        }
        const response = await fetch(`/api/tailor/orders/${orderId}`, { cache: "no-store" })
        if (!response.ok) {
          const data = (await response.json().catch(() => ({ error: "Failed to load order details." }))) as { error?: string }
          setError(data.error || "Failed to load order details.")
          return
        }
        setOrder((await response.json()) as TailorOrderDetail)
      } finally {
        setLoading(false)
      }
    }
    void loadOrder()
  }, [orderId])

  const measurements = useMemo(() => getMeasurements(order), [order])

  if (loading) {
    return (
      <div className="p-4 md:p-8">
        <Card className="p-6 text-muted-foreground">Loading order...</Card>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="p-4 md:p-8 space-y-4">
        <FeedbackToasts error={error} />
        <Button variant="ghost" asChild>
          <Link href="/tailor/orders">
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>
        <Card className="p-6 text-red-600 border-red-300">{error || "Order not found."}</Card>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      <Button variant="ghost" asChild>
        <Link href="/tailor/orders">
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to Orders
        </Link>
      </Button>

      <Card className="p-5 md:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">{order.orderCode}</h1>
            <p className="text-sm text-muted-foreground mt-1">Assigned {formatDisplayDateTime(order.assignedAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canViewMySlip ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(downloadingSlip)}
                  onClick={async () => {
                    setDownloadingSlip("PDF")
                    try {
                      const qrDataUrl = await QRCode.toDataURL(order.orderCode, { width: 220, margin: 1 })
                      const config: SlipExportConfig = {
                        type: isCutter ? "CUTTER SLIP" : "TAILOR SLIP",
                        orderCode: order.orderCode,
                        qrDataUrl,
                        metaLeft: `Slip No : ${order.orderCode}`,
                        metaMid: `Date : ${formatDisplayDate(order.createdAt)}`,
                        metaRight: `${isCutter ? "Cutter" : "Tailor"} : ${session?.user?.name || "Assigned"}`,
                        leftBoxTitle: isCutter ? "GARMENT & FABRIC" : "STITCHING JOB",
                        leftBoxLines: [
                          order.stitchingService,
                          `Cloth: ${order.clothName || order.clothType}`,
                          `Customer Ref: ${order.customer.name}`,
                        ],
                        rightBoxTitle: isCutter ? "CUTTING INSTRUCTIONS" : "STITCHING NOTES",
                        rightBoxLines: [
                          Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0
                            ? `Special Req: ${order.specialRequirements.map((r) => r.name).join(", ")}`
                            : "",
                          order.notes || order.measurement?.notes || "Standard atelier fit.",
                        ].filter(Boolean),
                        columns: [
                          { label: "SR", widthRatio: 0.1 },
                          { label: "MEASUREMENT", widthRatio: 0.5 },
                          { label: "VALUE", widthRatio: 0.22, align: "right" },
                          { label: "UNIT", widthRatio: 0.18, align: "right" },
                        ],
                        rows: measurements.map((m, idx) => [String(idx + 1), String(m.label || ""), String(m.value), "in"]),
                        footerLeftSub: `${isCutter ? "Cutter" : "Tailor"} Sign: __________________`,
                      }
                      await downloadSlipAsPdf(config, `${isCutter ? "cutter" : "tailor"}-slip-${order.orderCode}.pdf`)
                    } finally {
                      setDownloadingSlip(null)
                    }
                  }}
                >
                  {downloadingSlip === "PDF" ? <Spinner className="mr-1.5 h-4 w-4" /> : <Download className="mr-1.5 h-4 w-4" />}
                  {downloadingSlip === "PDF" ? "Generating..." : "My Slip (PDF)"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(downloadingSlip)}
                  onClick={async () => {
                    setDownloadingSlip("IMAGE")
                    try {
                      const qrDataUrl = await QRCode.toDataURL(order.orderCode, { width: 220, margin: 1 })
                      const config: SlipExportConfig = {
                        type: isCutter ? "CUTTER SLIP" : "TAILOR SLIP",
                        orderCode: order.orderCode,
                        qrDataUrl,
                        metaLeft: `Slip No : ${order.orderCode}`,
                        metaMid: `Date : ${formatDisplayDate(order.createdAt)}`,
                        metaRight: `${isCutter ? "Cutter" : "Tailor"} : ${session?.user?.name || "Assigned"}`,
                        leftBoxTitle: isCutter ? "GARMENT & FABRIC" : "STITCHING JOB",
                        leftBoxLines: [
                          order.stitchingService,
                          `Cloth: ${order.clothName || order.clothType}`,
                          `Customer Ref: ${order.customer.name}`,
                        ],
                        rightBoxTitle: isCutter ? "CUTTING INSTRUCTIONS" : "STITCHING NOTES",
                        rightBoxLines: [
                          Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0
                            ? `Special Req: ${order.specialRequirements.map((r) => r.name).join(", ")}`
                            : "",
                          order.notes || order.measurement?.notes || "Standard atelier fit.",
                        ].filter(Boolean),
                        columns: [
                          { label: "SR", widthRatio: 0.1 },
                          { label: "MEASUREMENT", widthRatio: 0.5 },
                          { label: "VALUE", widthRatio: 0.22, align: "right" },
                          { label: "UNIT", widthRatio: 0.18, align: "right" },
                        ],
                        rows: measurements.map((m, idx) => [String(idx + 1), String(m.label || ""), String(m.value), "in"]),
                        footerLeftSub: `${isCutter ? "Cutter" : "Tailor"} Sign: __________________`,
                      }
                      await downloadSlipAsImage(config, `${isCutter ? "cutter" : "tailor"}-slip-${order.orderCode}.png`)
                    } finally {
                      setDownloadingSlip(null)
                    }
                  }}
                >
                  {downloadingSlip === "IMAGE" ? <Spinner className="mr-1.5 h-4 w-4" /> : <FileImage className="mr-1.5 h-4 w-4" />}
                  {downloadingSlip === "IMAGE" ? "Generating..." : "Image"}
                </Button>
              </>
            ) : null}
            <Badge className={statusColors[order.status]}>{order.status}</Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Customer</p>
            <p className="font-semibold mt-1">{order.customer.name}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Service</p>
            <p className="font-semibold mt-1">{order.stitchingService}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Cloth Type</p>
            <p className="font-semibold mt-1">{order.clothType}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">Cloth Source</p>
            <p className="font-semibold mt-1">
              {order.clothSource === "FROM_US" ? `From TailorHub${order.clothName ? ` (${order.clothName})` : ""}` : "Own Cloth"}
            </p>
          </Card>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="text-lg font-semibold">Measurements</h2>
          {measurements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No measurement data available.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-sm">
              {measurements.map((item) => (
                <p key={item.label}>
                  <span className="text-muted-foreground">{item.label}:</span> {item.value}
                </p>
              ))}
            </div>
          )}
          {order.measurement?.notes ? <p className="text-sm">{order.measurement.notes}</p> : null}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-lg font-semibold">Craft Payout &amp; Fabric Reference</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            <p>
              <span className="text-muted-foreground">Your Craft Payout:</span>{" "}
              <strong className="text-foreground">Rs. {(order.payoutAmount ?? order.payoutRate ?? 0).toFixed(2)}</strong>
            </p>
            <p>
              <span className="text-muted-foreground">Payout Status:</span>{" "}
              <Badge variant="outline">{order.payoutStatus || "PENDING"}</Badge>
            </p>
          </div>
          {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Special Requirements:</p>
              <div className="flex flex-wrap gap-1.5">
                {order.specialRequirements.map((sr, idx) => (
                  <Badge key={`${sr.name}-${idx}`} variant="secondary">
                    {sr.name}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
          {order.notes ? <p className="text-sm"><span className="text-muted-foreground">Notes:</span> {order.notes}</p> : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {order.fabricImage ? (
              <a className="space-y-1.5 rounded-lg border p-2 hover:border-accent" href={order.fabricImage} target="_blank" rel="noreferrer">
                <p className="text-xs font-medium text-muted-foreground">Fabric Photo</p>
                <img src={order.fabricImage} alt="Fabric reference" className="h-32 w-full rounded object-cover" />
              </a>
            ) : null}
            {order.completedImage ? (
              <a className="space-y-1.5 rounded-lg border p-2 hover:border-accent" href={order.completedImage} target="_blank" rel="noreferrer">
                <p className="text-xs font-medium text-muted-foreground">Completed Garment</p>
                <img src={order.completedImage} alt="Completed garment" className="h-32 w-full rounded object-cover" />
              </a>
            ) : null}
          </div>
        </Card>
      </div>

      <OrderChatPanel orderId={order.id} role="TAILOR" />
    </div>
  )
}
