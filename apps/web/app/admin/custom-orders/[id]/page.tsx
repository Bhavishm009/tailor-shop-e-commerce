"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import QRCode from "qrcode"
import { downloadSlipAsPdf, type SlipExportConfig } from "@/lib/slip-export"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ChevronLeft, Download, MessageCircle } from "lucide-react"
import { openWhatsAppUrl, type WhatsAppLinkItem } from "@/lib/client-whatsapp"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { OrderChatPanel } from "@/components/order-chat-panel"
import { ContactActions } from "@/components/contact-actions"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/date-format"

type AdminOrderDetail = {
  id: string
  customer: {
    id: string
    name: string
    email: string
    phone?: string | null
  }
  measurement?: {
    name?: string | null
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
    notes?: string | null
    measurementData?: Record<string, string | number | null> | null
  } | null
  assignment?: {
    id?: string
    payoutAmount?: number
    payoutStatus?: "PENDING" | "APPROVED" | "PAID"
    tailor?: {
      id: string
      name: string
      email: string
      phone?: string | null
    } | null
  } | null
  payment?: {
    id: string
    amount: number
    status: "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED"
    createdAt: string
  } | null
  stitchingService: string
  orderType?: "STITCHING_ONLY" | "FABRIC_AND_STITCHING" | "FABRIC_ONLY"
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
  serviceKey?: string | null
  clothType: string
  clothSource?: "OWN" | "FROM_US"
  fabricMeters?: number
  clothName?: string | null
  clothPrice?: number
  stitchingPrice?: number
  discount?: number
  additionalCharges?: number
  deliveryDate?: string | null
  batchKey?: string | null
  status: "PENDING" | "ASSIGNED" | "STITCHING" | "QC" | "COMPLETED" | "DELIVERED" | "CANCELLED"
  price: number
  cutterId?: string | null
  cutterName?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  serviceRates?: { tailorRate: number; cutterRate: number } | null
  contactName?: string | null
  contactPhone?: string | null
  addressLine1?: string | null
  addressCity?: string | null
  addressState?: string | null
  addressPostalCode?: string | null
  addressCountry?: string | null
  notes?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  createdAt: string
}

type EligibleTailor = {
  id: string
  name: string
  email: string
  specializations: string
  activeOrders: number
  specializationMatch: boolean
}

const statusStyles: Record<AdminOrderDetail["status"], string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  ASSIGNED: "bg-blue-100 text-blue-800",
  STITCHING: "bg-purple-100 text-purple-800",
  QC: "bg-indigo-100 text-indigo-800",
  COMPLETED: "bg-green-100 text-green-800",
  DELIVERED: "bg-gray-100 text-gray-800",
  CANCELLED: "bg-red-100 text-red-800",
}

function orderCode(id: string) {
  return `ST-${id.slice(-6).toUpperCase()}`
}

function getMeasurementItems(order: AdminOrderDetail | null) {
  if (!order?.measurement) return []
  const mapped: Array<{ label: string; value: string }> = [
    { label: "Chest", value: order.measurement.chest != null ? String(order.measurement.chest) : "" },
    { label: "Waist", value: order.measurement.waist != null ? String(order.measurement.waist) : "" },
    { label: "Hip", value: order.measurement.hip != null ? String(order.measurement.hip) : "" },
    { label: "Shoulder", value: order.measurement.shoulder != null ? String(order.measurement.shoulder) : "" },
    { label: "Sleeve Length", value: order.measurement.sleeveLength != null ? String(order.measurement.sleeveLength) : "" },
    { label: "Garment Length", value: order.measurement.garmentLength != null ? String(order.measurement.garmentLength) : "" },
  ].filter((item) => item.value !== "")
  if (mapped.length > 0) return mapped

  const raw = order.measurement.measurementData && typeof order.measurement.measurementData === "object"
    ? order.measurement.measurementData
    : {}

  return Object.entries(raw)
    .filter(([, value]) => value != null && String(value).trim() !== "")
    .map(([key, value]) => ({ label: key, value: String(value) }))
}

function formatAddress(order: AdminOrderDetail) {
  return [order.addressLine1, order.addressCity, order.addressState, order.addressPostalCode, order.addressCountry]
    .filter(Boolean)
    .join(", ")
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result)
      else reject(new Error("Unable to convert logo to data URL"))
    }
    reader.onerror = () => reject(new Error("Unable to read logo"))
    reader.readAsDataURL(blob)
  })
}

export default function AdminCustomOrderDetailPage() {
  const { can } = usePermissions()
  const canViewCustomerInvoice = can("slip_customer_invoice", "view")
  const canViewCutterSlip = can("slip_cutter", "view")
  const canViewTailorSlip = can("slip_tailor", "view")
  const canViewAnySlip = canViewCustomerInvoice || canViewCutterSlip || canViewTailorSlip
  const params = useParams<{ id: string }>()
  const orderId = typeof params?.id === "string" ? params.id : ""
  const [order, setOrder] = useState<AdminOrderDetail | null>(null)
  const [tailors, setTailors] = useState<EligibleTailor[]>([])
  const [cutters, setCutters] = useState<EligibleTailor[]>([])
  const [selectedTailor, setSelectedTailor] = useState("")
  const [selectedCutter, setSelectedCutter] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingCutter, setSavingCutter] = useState(false)
  const [collectingPayment, setCollectingPayment] = useState(false)
  const [detailTab, setDetailTab] = useState<"overview" | "assign">("overview")
  const [downloadingSlip, setDownloadingSlip] = useState<"" | "CUSTOMER" | "CUTTER" | "TAILOR">("")
  const [error, setError] = useState("")
  const [qrCodeUrl, setQrCodeUrl] = useState("")
  const [tailorPaidAmount, setTailorPaidAmount] = useState(0)
  const [assignWhatsappLinks, setAssignWhatsappLinks] = useState<WhatsAppLinkItem[]>([])

  const code = useMemo(() => (order ? orderCode(order.id) : ""), [order])
  const tailorSelectOptions = useMemo(
    () =>
      tailors.map((tailor) => ({
        value: tailor.id,
        label: `${tailor.name} (${tailor.activeOrders} active)`,
        searchText: `${tailor.name} ${tailor.email} ${tailor.specializations}`,
      })),
    [tailors],
  )
  const cutterSelectOptions = useMemo(
    () =>
      cutters.map((cutter) => ({
        value: cutter.id,
        label: `${cutter.name} (${cutter.activeOrders} active)`,
        searchText: `${cutter.name} ${cutter.email} ${cutter.specializations}`,
      })),
    [cutters],
  )
  const measurementItems = useMemo(() => getMeasurementItems(order), [order])
  const tailorPayout = Number(order?.assignment?.payoutAmount || 0)
  const payoutPaid = Math.min(tailorPayout, tailorPaidAmount)
  const payoutDue = Math.max(0, tailorPayout - payoutPaid)
  const customerAdvance = order?.payment?.status === "COMPLETED" ? order.payment.amount : 0
  const customerBalance = order ? Math.max(0, order.price - customerAdvance) : 0
  const stitchedAmount = order?.stitchingPrice ?? order?.price ?? 0
  const clothAmount = order?.clothPrice ?? 0

  const loadData = async () => {
    setLoading(true)
    setError("")
    try {
      if (!orderId) {
        setError("Invalid custom order id.")
        return
      }

      const [orderResponse, tailorResponse, cutterResponse] = await Promise.all([
        fetch(`/api/admin/custom-orders/${orderId}`, { cache: "no-store" }),
        fetch(`/api/admin/custom-orders/${orderId}/tailors?craftRole=TAILOR`, { cache: "no-store" }),
        fetch(`/api/admin/custom-orders/${orderId}/tailors?craftRole=CUTTER`, { cache: "no-store" }),
      ])

      if (!orderResponse.ok) {
        const data = (await orderResponse.json().catch(() => ({ error: "Failed to load order details." }))) as { error?: string }
        setError(data.error || "Failed to load order details.")
        return
      }

      const orderData = (await orderResponse.json()) as AdminOrderDetail
      setOrder(orderData)
      if (orderData.assignment?.id) {
        const paymentResponse = await fetch(`/api/admin/tailor-accounts/payout?assignmentId=${orderData.assignment.id}`, {
          cache: "no-store",
        })
        if (paymentResponse.ok) {
          const payments = (await paymentResponse.json()) as Array<{ amount: number }>
          setTailorPaidAmount(payments.reduce((sum, item) => sum + item.amount, 0))
        } else {
          setTailorPaidAmount(0)
        }
      } else {
        setTailorPaidAmount(0)
      }

      if (tailorResponse.ok) {
        const tailorsData = (await tailorResponse.json()) as EligibleTailor[]
        setTailors(tailorsData)
        setSelectedTailor(orderData.assignment?.tailor?.id || tailorsData[0]?.id || "")
      }
      if (cutterResponse.ok) {
        const cuttersData = (await cutterResponse.json()) as EligibleTailor[]
        setCutters(cuttersData)
        setSelectedCutter(orderData.cutterId || cuttersData[0]?.id || "")
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab")
      if (tab === "assign") setDetailTab("assign")
    }
  }, [])

  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId])

  useEffect(() => {
    if (!code) return
    const url = `${window.location.origin}/tailor/orders/scan?code=${encodeURIComponent(code)}`
    void QRCode.toDataURL(url, { margin: 1, width: 192 }).then(setQrCodeUrl).catch(() => setQrCodeUrl(""))
  }, [code])

  const getLogoDataUrl = async () => {
    try {
      const logoResponse = await fetch("/android-192x192.png")
      if (!logoResponse.ok) return ""
      const logoBlob = await logoResponse.blob()
      return await blobToDataUrl(logoBlob)
    } catch {
      return ""
    }
  }

  const getAdminContactBlock = async () => {
    try {
      const [profileResponse, addressResponse] = await Promise.all([
        fetch("/api/account/profile", { cache: "no-store" }),
        fetch("/api/account/addresses", { cache: "no-store" }),
      ])
      const profile = profileResponse.ok
        ? ((await profileResponse.json()) as { name?: string; email?: string; phone?: string | null })
        : null
      const addresses = addressResponse.ok
        ? ((await addressResponse.json()) as Array<{ street: string; city: string; state: string; postalCode: string; country: string; isDefault: boolean }>)
        : []
      const primary = addresses.find((item) => item.isDefault) || addresses[0]
      const addressText = primary
        ? `${primary.street}, ${primary.city}, ${primary.state}, ${primary.postalCode}, ${primary.country}`
        : ""
      return {
        name: profile?.name || "",
        phone: profile?.phone || "",
        email: profile?.email || "",
        address: addressText,
      }
    } catch {
      return { name: "", phone: "", email: "", address: "" }
    }
  }

  const buildSlipConfig = (type: "CUSTOMER" | "CUTTER" | "TAILOR"): SlipExportConfig | null => {
    if (!order) return null
    const orderDate = formatDisplayDate(order.createdAt)
    if (type === "CUSTOMER") {
      return {
        type: "INVOICE",
        orderCode: code,
        qrDataUrl: qrCodeUrl,
        metaLeft: `Invoice No : ${code}`,
        metaMid: `Invoice Date : ${orderDate}`,
        metaRight: `Status : ${order.status}`,
        leftBoxTitle: "BILL TO",
        leftBoxLines: [
          order.contactName || order.customer.name,
          order.contactPhone || order.customer.phone || "-",
          order.customer.email || "-",
        ],
        rightBoxTitle: "DELIVERY / PICKUP",
        rightBoxLines: [
          formatAddress(order) || "Direct Studio Pickup",
        ],
        columns: [
          { label: "QTY", widthRatio: 0.1 },
          { label: "DESCRIPTION", widthRatio: 0.5 },
          { label: "UNIT PRICE", widthRatio: 0.2, align: "right" },
          { label: "TOTAL", widthRatio: 0.2, align: "right" },
        ],
        rows: [
          [
            "1",
            `${order.stitchingService} (Custom Stitching)`,
            `Rs. ${(order.stitchingPrice ?? order.price).toFixed(2)}`,
            `Rs. ${(order.stitchingPrice ?? order.price).toFixed(2)}`,
          ],
          (order.clothPrice ?? 0) > 0
            ? [
                "1",
                `Fabric: ${order.clothName || order.clothType}`,
                `Rs. ${(order.clothPrice ?? 0).toFixed(2)}`,
                `Rs. ${(order.clothPrice ?? 0).toFixed(2)}`,
              ]
            : ["1", `Cloth Type: ${order.clothType} (${order.clothSource})`, "Rs. 0.00", "Rs. 0.00"],
        ],
        footerLeftTitle: "Thank You",
        totals: [
          { label: "SUB TOTAL", value: `Rs. ${order.price.toFixed(2)}` },
          { label: "ADVANCE PAID", value: `Rs. ${customerAdvance.toFixed(2)}` },
          { label: "BALANCE DUE", value: `Rs. ${customerBalance.toFixed(2)}`, bold: true },
        ],
      }
    }

    const measurementRows = measurementItems.map((m, idx) => [
      String(idx + 1),
      m.label,
      String(m.value),
      "in",
    ])

    if (type === "CUTTER") {
      return {
        type: "CUTTER SLIP",
        orderCode: code,
        qrDataUrl: qrCodeUrl,
        metaLeft: `Slip No : ${code}`,
        metaMid: `Date : ${orderDate}`,
        metaRight: `Status : ${order.status}`,
        leftBoxTitle: "GARMENT & FABRIC",
        leftBoxLines: [
          order.stitchingService,
          `Cloth: ${order.clothName || order.clothType} (${order.clothSource})`,
          `Customer Ref: ${order.contactName || order.customer.name}`,
        ],
        rightBoxTitle: "CUTTING INSTRUCTIONS",
        rightBoxLines: [order.measurement?.notes || order.notes || "Standard atelier cutting fit."],
        columns: [
          { label: "SR", widthRatio: 0.1 },
          { label: "MEASUREMENT", widthRatio: 0.5 },
          { label: "VALUE", widthRatio: 0.22, align: "right" },
          { label: "UNIT", widthRatio: 0.18, align: "right" },
        ],
        rows: measurementRows,
        footerLeftSub: "Step 1: Cutter Scan Required First  •  Cutter Sign: __________________",
      }
    }

    return {
      type: "TAILOR SLIP",
      orderCode: code,
      qrDataUrl: qrCodeUrl,
      metaLeft: `Slip No : ${code}`,
      metaMid: `Date : ${orderDate}`,
      metaRight: `Tailor : ${order.assignment?.tailor?.name || "Scan QR"}`,
      leftBoxTitle: "STITCHING JOB",
      leftBoxLines: [
        order.stitchingService,
        `Cloth: ${order.clothName || order.clothType}`,
        `Customer Ref: ${order.contactName || order.customer.name}`,
      ],
      rightBoxTitle: "STITCHING NOTES",
      rightBoxLines: [order.notes || order.measurement?.notes || "Follow standard finishing checklist."],
      columns: [
        { label: "SR", widthRatio: 0.1 },
        { label: "MEASUREMENT", widthRatio: 0.5 },
        { label: "VALUE", widthRatio: 0.22, align: "right" },
        { label: "UNIT", widthRatio: 0.18, align: "right" },
      ],
      rows: measurementRows,
      footerLeftSub: "Step 2: Tailor Scan After Cutter  •  Tailor Sign: __________________",
    }
  }

  const onDownloadSlip = async (type: "CUSTOMER" | "CUTTER" | "TAILOR") => {
    const config = buildSlipConfig(type)
    if (!config) return
    setDownloadingSlip(type)
    try {
      await downloadSlipAsPdf(config, `${type.toLowerCase()}-slip-${code}.pdf`)
      toast.success(`${type.toLowerCase()} slip downloaded.`)
    } catch {
      toast.error("Failed to download slip.")
    } finally {
      setDownloadingSlip("")
    }
  }

  const onAssign = async () => {
    if (!order || !selectedTailor) return
    setSaving(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/custom-orders/${order.id}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tailorId: selectedTailor, assignMode: "TAILOR" }),
      })
      if (!response.ok) {
        const data = (await response.json().catch(() => ({ error: "Failed to assign tailor." }))) as { error?: string }
        const msg = data.error || "Failed to assign tailor."
        setError(msg)
        toast.error(msg)
        return
      }
      const data = (await response.json().catch(() => ({}))) as { whatsappLinks?: WhatsAppLinkItem[] }
      const links = Array.isArray(data.whatsappLinks) ? data.whatsappLinks : []
      setAssignWhatsappLinks(links)
      const primaryCraft = links.find((l) => l.role === "TAILOR") || links[0]
      toast.success("Tailor assigned successfully.", {
        duration: 10000,
        action: primaryCraft
          ? {
              label: "Send on WhatsApp",
              onClick: () => openWhatsAppUrl(primaryCraft.whatsappUrl, primaryCraft.whatsappMobileUrl),
            }
          : undefined,
      })
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const onAssignCutter = async () => {
    if (!order || !selectedCutter) return
    setSavingCutter(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/custom-orders/${order.id}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cutterId: selectedCutter, assignMode: "CUTTER" }),
      })
      if (!response.ok) {
        const data = (await response.json().catch(() => ({ error: "Failed to assign cutter." }))) as { error?: string }
        const msg = data.error || "Failed to assign cutter."
        setError(msg)
        toast.error(msg)
        return
      }
      const data = (await response.json().catch(() => ({}))) as { whatsappLinks?: WhatsAppLinkItem[] }
      const links = Array.isArray(data.whatsappLinks) ? data.whatsappLinks : []
      setAssignWhatsappLinks(links)
      const cutterLink = links.find((l) => l.role === "CUTTER") || links[0]
      toast.success("Cutter assigned successfully.", {
        duration: 10000,
        action: cutterLink
          ? {
              label: "Send on WhatsApp",
              onClick: () => openWhatsAppUrl(cutterLink.whatsappUrl, cutterLink.whatsappMobileUrl),
            }
          : undefined,
      })
      await loadData()
    } finally {
      setSavingCutter(false)
    }
  }

  const onCollectBalancePayment = async () => {
    if (!order || customerBalance <= 0) return
    setCollectingPayment(true)
    setError("")
    try {
      const response = await fetch(`/api/admin/custom-orders/${order.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: customerBalance }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string; autoCompleted?: boolean }
      if (!response.ok) {
        const msg = payload.error || "Failed to record payment."
        setError(msg)
        toast.error(msg)
        return
      }
      toast.success(
        payload.autoCompleted
          ? "Full payment recorded — Fabric Only order automatically marked Completed!"
          : "Balance payment recorded.",
      )
      await loadData()
    } finally {
      setCollectingPayment(false)
    }
  }

  if (loading) {
    return (
      <div className="p-4 md:p-8">
        <Card className="space-y-3 p-6">
          <Skeleton className="h-6 w-52" />
          <Skeleton className="h-5 w-72" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full" />
            ))}
          </div>
        </Card>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="p-4 md:p-8 space-y-4">
        <Button variant="ghost" asChild>
          <Link href="/admin/custom-orders">
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Custom Orders
          </Link>
        </Button>
        <Card className="p-6 text-red-600 border-red-300">{error || "Custom order not found."}</Card>
      </div>
    )
  }

  const isFabricOnly = order.orderType === "FABRIC_ONLY"
  const activeTab = isFabricOnly ? "overview" : detailTab

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" asChild>
          <Link href="/admin/custom-orders">
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Custom Orders
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {canViewCustomerInvoice ? (
            <Button variant="outline" size="sm" onClick={() => void onDownloadSlip("CUSTOMER")} disabled={Boolean(downloadingSlip)}>
              {downloadingSlip === "CUSTOMER" ? <Spinner className="mr-1.5 h-4 w-4" /> : <Download className="mr-1.5 h-4 w-4" />}
              Customer Invoice
            </Button>
          ) : null}
          {!isFabricOnly && canViewCutterSlip ? (
            <Button variant="outline" size="sm" onClick={() => void onDownloadSlip("CUTTER")} disabled={Boolean(downloadingSlip)}>
              {downloadingSlip === "CUTTER" ? <Spinner className="mr-1.5 h-4 w-4" /> : <Download className="mr-1.5 h-4 w-4" />}
              Cutter Slip
            </Button>
          ) : null}
          {!isFabricOnly && canViewTailorSlip ? (
            <Button variant="outline" size="sm" onClick={() => void onDownloadSlip("TAILOR")} disabled={Boolean(downloadingSlip)}>
              {downloadingSlip === "TAILOR" ? <Spinner className="mr-1.5 h-4 w-4" /> : <Download className="mr-1.5 h-4 w-4" />}
              Tailor Slip
            </Button>
          ) : null}
          {canViewAnySlip ? (
            <Button size="sm" asChild>
              <Link href={`/admin/custom-orders/${order.id}/slip`}>Print / Image</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl md:text-3xl font-bold">Order {code}</h1>
              <Badge className={statusStyles[order.status]}>{order.status}</Badge>
              {isFabricOnly ? (
                <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700">
                  Fabric Only
                </Badge>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              {order.stitchingService} • Created {formatDisplayDateTime(order.createdAt)}
            </p>
          </div>

          {!isFabricOnly ? (
            <div className="inline-flex rounded-lg border bg-muted/40 p-1 gap-1 self-start">
              <Button
                type="button"
                size="sm"
                variant={activeTab === "overview" ? "default" : "ghost"}
                onClick={() => setDetailTab("overview")}
              >
                Overview &amp; Billing
              </Button>
              <Button
                type="button"
                size="sm"
                variant={activeTab === "assign" ? "default" : "ghost"}
                onClick={() => setDetailTab("assign")}
              >
                Workshop Assign
              </Button>
            </div>
          ) : null}
        </div>
      </Card>

      {isFabricOnly ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
              Fabric-Only Order — No Cutter or Tailor Required
            </p>
            <p className="text-xs text-muted-foreground">
              Workshop assignment is skipped for pure fabric purchases. Recording full payment automatically marks this order as Completed.
            </p>
          </div>
          {customerBalance > 0 && order.status !== "CANCELLED" ? (
            <Button type="button" size="sm" onClick={() => void onCollectBalancePayment()} disabled={collectingPayment}>
              {collectingPayment ? <><Spinner className="mr-2 h-4 w-4" />Recording...</> : `Collect Balance (Rs. ${customerBalance.toFixed(0)})`}
            </Button>
          ) : null}
        </div>
      ) : null}

      {activeTab === "assign" && !isFabricOnly ? (
        <Card className="p-5 md:p-6 space-y-5 max-w-3xl">
          <div>
            <h2 className="text-lg font-semibold">Workshop Assignment (Cutter &amp; Tailor)</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Clean assignment view for <strong>{order.stitchingService}</strong> ({code}). Select cutter and/or tailor directly.
            </p>
          </div>

          {/* Cutter Stage */}
          <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                1. Master Cutter Stage
              </p>
              {order.receivedBackAt ? (
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30">
                  Cutting Completed
                </Badge>
              ) : order.cutterId ? (
                <Badge variant="outline">In Cutting</Badge>
              ) : (
                <Badge variant="secondary">Not Assigned</Badge>
              )}
            </div>
            <p className="text-sm">
              <span className="text-muted-foreground">Assigned Cutter:</span>{" "}
              <strong className="text-foreground">{order.cutterName || "Not assigned"}</strong>
              {order.serviceRates?.cutterRate ? (
                <span className="ml-2 text-xs text-muted-foreground">
                  (Rate: Rs. {order.serviceRates.cutterRate.toFixed(0)})
                </span>
              ) : null}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <SearchableSelect
                  id="custom-order-assign-cutter"
                  value={selectedCutter}
                  onValueChange={setSelectedCutter}
                  options={cutterSelectOptions}
                  placeholder="Select cutter"
                  searchPlaceholder="Search cutters..."
                  emptyLabel="No cutter found."
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={onAssignCutter}
                disabled={!selectedCutter || savingCutter || order.status === "DELIVERED" || order.status === "CANCELLED"}
              >
                {savingCutter ? <><Spinner className="mr-2 h-4 w-4" />Assigning...</> : order.cutterId ? "Reassign Cutter" : "Assign Cutter"}
              </Button>
            </div>
          </div>

          {/* Tailor Stage */}
          <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                2. Master Tailor Stage
              </p>
              {order.assignment?.tailor ? (
                <Badge variant="outline">{order.status}</Badge>
              ) : (
                <Badge variant="secondary">Awaiting Tailor</Badge>
              )}
            </div>
            <p className="text-sm">
              <span className="text-muted-foreground">Assigned Tailor:</span>{" "}
              <strong className="text-foreground">
                {order.assignment?.tailor?.name
                  ? `${order.assignment.tailor.name} (${order.assignment.tailor.email})`
                  : "Not assigned"}
              </strong>
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <SearchableSelect
                  id="custom-order-assign-tailor"
                  value={selectedTailor}
                  onValueChange={setSelectedTailor}
                  options={tailorSelectOptions}
                  placeholder="Select tailor"
                  searchPlaceholder="Search tailors..."
                  emptyLabel="No tailor found."
                />
              </div>
              <Button
                type="button"
                onClick={onAssign}
                disabled={!selectedTailor || saving || order.status === "DELIVERED" || order.status === "CANCELLED"}
              >
                {saving ? <><Spinner className="mr-2 h-4 w-4" />Assigning...</> : order.assignment?.tailor ? "Reassign Tailor" : "Assign Tailor"}
              </Button>
            </div>
          </div>

          {assignWhatsappLinks.length > 0 ? (
            <div className="space-y-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3">
              <p className="text-xs font-semibold text-foreground">Share Assignment on WhatsApp:</p>
              <div className="flex flex-wrap gap-2">
                {assignWhatsappLinks.map((item, idx) => (
                  <Button
                    key={`${item.userId || idx}-${item.role || ""}`}
                    type="button"
                    size="sm"
                    className="bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                    onClick={() => openWhatsAppUrl(item.whatsappUrl, item.whatsappMobileUrl)}
                  >
                    <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                    WhatsApp {item.name || item.role || "Recipient"} ({item.role || "User"})
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      ) : (
        <>
          <Card className="p-5 md:p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Customer</p>
                <p className="font-semibold mt-1">{order.customer.name}</p>
                <p className="text-xs text-muted-foreground">{order.customer.email}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Service</p>
                <p className="font-semibold mt-1">{order.stitchingService}</p>
                <p className="text-xs text-muted-foreground">
                  Type:{" "}
                  {order.orderType === "FABRIC_ONLY"
                    ? "Fabric Only"
                    : order.orderType === "FABRIC_AND_STITCHING"
                      ? "Fabric + Stitching"
                      : "Stitching Only"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Cloth: {order.clothType}
                  {order.fabricMeters && order.fabricMeters > 0 ? ` (${order.fabricMeters}m)` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  Source: {order.clothSource === "FROM_US" ? `From TailorHub${order.clothName ? ` (${order.clothName})` : ""}` : "Own Cloth"}
                </p>
                {order.deliveryDate ? (
                  <p className="text-xs text-muted-foreground">
                    Delivery: {formatDisplayDate(order.deliveryDate)}
                  </p>
                ) : null}
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Amount</p>
                <p className="font-semibold mt-1">Rs. {order.price.toFixed(2)}</p>
                {order.orderType !== "FABRIC_ONLY" ? (
                  <p className="text-xs text-muted-foreground">Stitching: Rs. {stitchedAmount.toFixed(2)}</p>
                ) : null}
                <p className="text-xs text-muted-foreground">Cloth: Rs. {clothAmount.toFixed(2)}</p>
                {order.additionalCharges && order.additionalCharges > 0 ? (
                  <p className="text-xs text-muted-foreground">Additional: +Rs. {order.additionalCharges.toFixed(2)}</p>
                ) : null}
                {order.discount && order.discount > 0 ? (
                  <p className="text-xs text-muted-foreground">Discount: -Rs. {order.discount.toFixed(2)}</p>
                ) : null}
                {order.payment?.amount && order.payment.amount > 0 ? (
                  <p className="text-xs text-emerald-700 font-medium">
                    Advance Paid: Rs. {order.payment.amount.toFixed(2)} ({order.payment.status})
                  </p>
                ) : null}
                {customerBalance > 0 && order.status !== "CANCELLED" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-2 h-7 text-xs"
                    disabled={collectingPayment}
                    onClick={() => void onCollectBalancePayment()}
                  >
                    {collectingPayment ? "Recording..." : `Record Payment (Rs. ${customerBalance.toFixed(0)})`}
                  </Button>
                ) : null}
              </Card>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">QR + Fabric &amp; Payment Summary</h2>
              <div className="flex flex-wrap gap-2">
                {!isFabricOnly ? (
                  <Button type="button" size="sm" variant="secondary" onClick={() => setDetailTab("assign")}>
                    Open Workshop Assign
                  </Button>
                ) : null}
                {canViewAnySlip ? (
                  <Button type="button" size="sm" variant="outline" asChild>
                    <Link href={`/admin/custom-orders/${order.id}/slip`}>Print PDF Slip (QR)</Link>
                  </Button>
                ) : null}
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              {isFabricOnly
                ? "Advance & balance receipts for this fabric order."
                : "Advance is customer payment received. Cutter & Tailor payouts are settled in Tailor Accounts."}
            </p>
            <div className="flex flex-wrap items-start gap-4">
              {qrCodeUrl ? <img src={qrCodeUrl} alt="Order scan QR" className="h-36 w-36 border rounded-md p-1.5" /> : null}
              {order.fabricImage ? (
                <a href={order.fabricImage} target="_blank" rel="noreferrer" className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Fabric Photo</p>
                  <img src={order.fabricImage} alt="Order fabric" className="h-36 w-44 rounded-md border object-cover" />
                </a>
              ) : null}
              {order.completedImage ? (
                <a href={order.completedImage} target="_blank" rel="noreferrer" className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Completed Garment</p>
                  <img src={order.completedImage} alt="Completed garment" className="h-36 w-44 rounded-md border object-cover" />
                </a>
              ) : null}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-muted-foreground">Customer Paid</p>
                <p className="font-semibold">Rs. {customerAdvance.toFixed(2)}</p>
              </div>
              {!isFabricOnly ? (
                <>
                  <div>
                    <p className="text-muted-foreground">Tailor Payout</p>
                    <p className="font-semibold">Rs. {tailorPayout.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Tailor Due</p>
                    <p className="font-semibold">Rs. {payoutDue.toFixed(2)}</p>
                  </div>
                </>
              ) : (
                <div>
                  <p className="text-muted-foreground">Remaining Balance</p>
                  <p className="font-semibold">Rs. {customerBalance.toFixed(2)}</p>
                </div>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <h2 className="text-lg font-semibold">Contact & Address</h2>
              <p className="text-sm"><span className="text-muted-foreground">Contact Name:</span> {order.contactName || "-"}</p>
              <p className="text-sm"><span className="text-muted-foreground">Contact Phone:</span> {order.contactPhone || "-"}</p>
              <ContactActions
                phone={order.contactPhone || order.customer.phone}
                name={order.contactName || order.customer.name}
                whatsappMessage={`Hello ${order.contactName || order.customer.name}, regarding order ${code}.`}
              />
              <p className="text-sm"><span className="text-muted-foreground">Address:</span> {formatAddress(order) || "-"}</p>
              {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Special Requirements:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {order.specialRequirements.map((sr, idx) => (
                      <Badge key={`${sr.name}-${idx}`} variant="secondary">
                        {sr.name}
                        {sr.extraPrice && sr.extraPrice > 0 ? ` (+Rs. ${sr.extraPrice})` : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
              {order.notes ? <p className="text-sm"><span className="text-muted-foreground">Notes:</span> {order.notes}</p> : null}
            </Card>

            {!isFabricOnly ? (
              <Card className="p-5 space-y-3">
                <h2 className="text-lg font-semibold">Measurements</h2>
                {measurementItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No measurement data available.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {measurementItems.map((item) => (
                      <p key={item.label}>
                        <span className="text-muted-foreground">{item.label}:</span> {item.value}
                      </p>
                    ))}
                  </div>
                )}
                {order.measurement?.notes ? <p className="text-sm">{order.measurement.notes}</p> : null}
              </Card>
            ) : null}
          </div>

          <OrderChatPanel orderId={order.id} role="ADMIN" />
        </>
      )}
    </div>
  )
}
