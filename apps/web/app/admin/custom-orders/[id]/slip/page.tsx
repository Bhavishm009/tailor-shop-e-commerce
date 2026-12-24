"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import QRCode from "qrcode"
import { Button } from "@/components/ui/button"
import { downloadSlipAsImage, downloadSlipAsPdf, type SlipExportConfig } from "@/lib/slip-export"
import { usePermissions } from "@/hooks/use-permissions"
import { ChevronLeft, Download, FileImage, Printer, Scissors } from "lucide-react"
import { formatDisplayDate } from "@/lib/date-format"

type SlipTab = "CUSTOMER" | "CUTTER" | "TAILOR" | "ALL"

type SlipOrder = {
  id: string
  stitchingService: string
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
  clothType: string
  clothSource: string
  clothName?: string | null
  clothPrice: number
  stitchingPrice: number
  price: number
  status: string
  notes?: string | null
  contactName?: string | null
  contactPhone?: string | null
  addressLine1?: string | null
  addressCity?: string | null
  addressState?: string | null
  addressPostalCode?: string | null
  addressCountry?: string | null
  cutterName?: string | null
  deliveryMethod?: string
  createdAt: string
  customer: {
    name: string
    email?: string | null
    phone?: string | null
  }
  payment?: {
    amount: number
    status: string
  } | null
  assignment?: {
    tailor?: {
      name: string
    } | null
  } | null
  measurement?: {
    name?: string | null
    notes?: string | null
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
    measurementData?: Record<string, unknown> | null
  } | null
}

function SlipHeader({
  title,
  orderCode,
  qrUrl,
}: {
  title: string
  orderCode: string
  qrUrl: string
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-900 pb-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-900 text-white">
            <Scissors className="h-5 w-5" />
          </span>
          <div>
            <p className="text-lg font-bold tracking-tight text-neutral-900">TailorHub</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              Custom Stitching &amp; Atelier
            </p>
          </div>
        </div>
        <div className="pt-1 text-xs text-neutral-600 leading-relaxed">
          <p>TailorHub Studio</p>
          <p>Phone: +91 9970538195</p>
        </div>
      </div>

      <div className="flex items-center gap-4 ml-auto">
        <div className="text-right">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-neutral-900 uppercase">
            {title}
          </h2>
          <p className="mt-1 font-mono text-xs font-semibold text-neutral-600">{orderCode}</p>
        </div>
        {qrUrl ? (
          <div className="flex flex-col items-center rounded border border-neutral-300 bg-white p-1.5">
            <img src={qrUrl} alt={`QR ${orderCode}`} className="h-32 w-32" />
            <span className="font-mono text-xs font-bold text-neutral-900">{orderCode}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function CustomOrderPrintSlipPage() {
  const { can, loading: permsLoading } = usePermissions()
  const canViewCustomer = can("slip_customer_invoice", "view")
  const canViewCutter = can("slip_cutter", "view")
  const canViewTailor = can("slip_tailor", "view")
  const canViewAll = canViewCustomer && canViewCutter && canViewTailor

  const params = useParams<{ id: string }>()
  const id = params?.id || ""
  const [order, setOrder] = useState<SlipOrder | null>(null)
  const [qrUrl, setQrUrl] = useState("")
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<SlipTab>("CUSTOMER")
  const [exporting, setExporting] = useState<"" | "pdf" | "img">("")

  useEffect(() => {
    if (permsLoading) return
    if (tab === "CUSTOMER" && !canViewCustomer) {
      if (canViewCutter) setTab("CUTTER")
      else if (canViewTailor) setTab("TAILOR")
    } else if (tab === "CUTTER" && !canViewCutter) {
      if (canViewCustomer) setTab("CUSTOMER")
      else if (canViewTailor) setTab("TAILOR")
    } else if (tab === "TAILOR" && !canViewTailor) {
      if (canViewCustomer) setTab("CUSTOMER")
      else if (canViewCutter) setTab("CUTTER")
    } else if (tab === "ALL" && !canViewAll) {
      if (canViewCustomer) setTab("CUSTOMER")
      else if (canViewCutter) setTab("CUTTER")
      else if (canViewTailor) setTab("TAILOR")
    }
  }, [permsLoading, canViewCustomer, canViewCutter, canViewTailor, canViewAll, tab])

  useEffect(() => {
    if (!id) return
    void (async () => {
      try {
        const res = await fetch(`/api/admin/custom-orders/${id}`, { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as SlipOrder
        setOrder(data)
        const orderCode = `ST-${data.id.slice(-6).toUpperCase()}`
        const qrDataUrl = await QRCode.toDataURL(orderCode, { width: 240, margin: 1 })
        setQrUrl(qrDataUrl)
      } finally {
        setLoading(false)
      }
    })()
  }, [id])

  const measurementItems = useMemo(() => {
    if (!order?.measurement) return []
    const items: Array<{ label: string; value: string; unit: string }> = []
    const m = order.measurement
    if (m.measurementData && typeof m.measurementData === "object") {
      for (const [key, val] of Object.entries(m.measurementData)) {
        if (val === null || val === undefined || val === "") continue
        items.push({ label: key.replace(/_/g, " "), value: String(val), unit: "in" })
      }
    }
    const basePairs: Array<[string, number | null | undefined]> = [
      ["Chest", m.chest],
      ["Waist", m.waist],
      ["Hip", m.hip],
      ["Shoulder", m.shoulder],
      ["Sleeve Length", m.sleeveLength],
      ["Garment Length", m.garmentLength],
    ]
    for (const [label, val] of basePairs) {
      if (typeof val === "number" && !items.some((i) => i.label.toLowerCase() === label.toLowerCase())) {
        items.push({ label, value: String(val), unit: "in" })
      }
    }
    return items
  }, [order])

  if (loading || permsLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading slip...</div>
  }

  if (!canViewCustomer && !canViewCutter && !canViewTailor) {
    return (
      <div className="mx-auto max-w-xl p-8 space-y-3">
        <h1 className="text-xl font-bold">Access Restricted</h1>
        <p className="text-sm text-muted-foreground">
          You do not have permission to view slips or invoices for this order. Contact your administrator to grant slip permissions.
        </p>
        <Button variant="outline" asChild>
          <Link href={`/admin/custom-orders/${id}`}>Back to Order</Link>
        </Button>
      </div>
    )
  }

  if (!order) {
    return <div className="p-8 text-sm text-destructive">Order not found.</div>
  }

  const orderCode = `ST-${order.id.slice(-6).toUpperCase()}`
  const orderDate = formatDisplayDate(order.createdAt)
  const advancePaid = order.payment?.amount || 0
  const balanceDue = Math.max(0, order.price - advancePaid)
  const fullAddress = [
    order.addressLine1,
    order.addressCity,
    order.addressState,
    order.addressPostalCode,
    order.addressCountry,
  ]
    .filter(Boolean)
    .join(", ")

  const srLine = Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0
    ? `Special Req: ${order.specialRequirements.map((r) => r.name).join(", ")}`
    : ""

  const customerRows: string[][] = [
    [
      "1",
      `${order.stitchingService} (Custom Stitching)${srLine ? ` — ${srLine}` : ""}`,
      `Rs. ${(order.stitchingPrice || order.price).toFixed(2)}`,
      `Rs. ${(order.stitchingPrice || order.price).toFixed(2)}`,
    ],
    order.clothPrice > 0
      ? [
          "1",
          `Fabric: ${order.clothName || order.clothType}`,
          `Rs. ${order.clothPrice.toFixed(2)}`,
          `Rs. ${order.clothPrice.toFixed(2)}`,
        ]
      : ["1", `Cloth Type: ${order.clothType} (${order.clothSource})`, "Rs. 0.00", "Rs. 0.00"],
  ]

  const measurementRows: string[][] = measurementItems.map((m, idx) => [
    String(idx + 1),
    m.label,
    m.value,
    m.unit,
  ])

  const getExportConfig = (target: "CUSTOMER" | "CUTTER" | "TAILOR"): SlipExportConfig => {
    if (target === "CUSTOMER") {
      return {
        type: "INVOICE",
        orderCode,
        qrDataUrl: qrUrl,
        metaLeft: `Invoice No : ${orderCode}`,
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
          order.deliveryMethod === "HOME_DELIVERY" ? "Home Delivery" : "Direct Studio Pickup",
          fullAddress || "TailorHub Studio Pickup",
        ],
        columns: [
          { label: "QTY", widthRatio: 0.1 },
          { label: "DESCRIPTION", widthRatio: 0.5 },
          { label: "UNIT PRICE", widthRatio: 0.2, align: "right" },
          { label: "TOTAL", widthRatio: 0.2, align: "right" },
        ],
        rows: customerRows,
        footerLeftTitle: "Thank You",
        totals: [
          { label: "SUB TOTAL", value: `Rs. ${order.price.toFixed(2)}` },
          { label: "ADVANCE PAID", value: `Rs. ${advancePaid.toFixed(2)}` },
          { label: "BALANCE DUE", value: `Rs. ${balanceDue.toFixed(2)}`, bold: true },
        ],
      }
    }

    if (target === "CUTTER") {
      return {
        type: "CUTTER SLIP",
        orderCode,
        qrDataUrl: qrUrl,
        metaLeft: `Slip No : ${orderCode}`,
        metaMid: `Date : ${orderDate}`,
        metaRight: `Cutter : ${order.cutterName || "Scan QR"}`,
        leftBoxTitle: "GARMENT & FABRIC",
        leftBoxLines: [
          order.stitchingService,
          `Cloth: ${order.clothName || order.clothType} (${order.clothSource})`,
          `Customer Ref: ${order.contactName || order.customer.name}`,
        ],
        rightBoxTitle: "CUTTING INSTRUCTIONS",
        rightBoxLines: [
          srLine,
          order.measurement?.notes || order.notes || "Standard atelier cutting fit.",
        ].filter(Boolean),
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
      orderCode,
      qrDataUrl: qrUrl,
      metaLeft: `Slip No : ${orderCode}`,
      metaMid: `Cutter : ${order.cutterName || "Pending"}`,
      metaRight: `Tailor : ${order.assignment?.tailor?.name || "Scan QR"}`,
      leftBoxTitle: "STITCHING JOB",
      leftBoxLines: [
        order.stitchingService,
        `Cloth: ${order.clothName || order.clothType}`,
        `Customer Ref: ${order.contactName || order.customer.name}`,
      ],
      rightBoxTitle: "STITCHING NOTES",
      rightBoxLines: [
        srLine,
        order.notes || order.measurement?.notes || "Follow standard finishing checklist.",
      ].filter(Boolean),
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

  const handleDownloadPdf = async () => {
    setExporting("pdf")
    try {
      const target = tab === "ALL" ? "CUSTOMER" : tab
      await downloadSlipAsPdf(
        getExportConfig(target),
        `${target.toLowerCase()}-${orderCode}.pdf`,
      )
    } finally {
      setExporting("")
    }
  }

  const handleDownloadImage = async () => {
    setExporting("img")
    try {
      const target = tab === "ALL" ? "CUSTOMER" : tab
      await downloadSlipAsImage(
        getExportConfig(target),
        `${target.toLowerCase()}-${orderCode}.png`,
      )
    } finally {
      setExporting("")
    }
  }

  const showCustomer = (tab === "CUSTOMER" || tab === "ALL") && canViewCustomer
  const showCutter = (tab === "CUTTER" || tab === "ALL") && canViewCutter
  const showTailor = (tab === "TAILOR" || tab === "ALL") && canViewTailor
  const paddedCustomerRows = Array.from({ length: Math.max(10, customerRows.length) }, (_, i) => customerRows[i] || ["", "", "", ""])
  const paddedMeasurementRows = Array.from({ length: Math.max(10, measurementRows.length) }, (_, i) => measurementRows[i] || ["", "", "", ""])

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button variant="ghost" asChild>
          <Link href={`/admin/custom-orders/${order.id}`}>
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Order
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border bg-muted/40 p-1 text-xs">
            {(
              [
                ...(canViewCustomer ? ([["CUSTOMER", "Customer Invoice"]] as const) : []),
                ...(canViewCutter ? ([["CUTTER", "Cutter Slip"]] as const) : []),
                ...(canViewTailor ? ([["TAILOR", "Tailor Slip"]] as const) : []),
                ...(canViewAll ? ([["ALL", "All 3"]] as const) : []),
              ]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  tab === key
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleDownloadImage} disabled={exporting !== ""}>
            <FileImage className="mr-1.5 h-4 w-4" />
            {exporting === "img" ? "Saving..." : "Download Image"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleDownloadPdf} disabled={exporting !== ""}>
            <Download className="mr-1.5 h-4 w-4" />
            {exporting === "pdf" ? "Saving..." : "Download PDF"}
          </Button>
          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      {/* 1. CUSTOMER INVOICE */}
      {showCustomer ? (
        <div className="rounded-lg border border-neutral-300 bg-white p-6 md:p-10 text-neutral-900 shadow-sm print:border-0 print:shadow-none print:break-after-page">
          <SlipHeader title="INVOICE" orderCode={orderCode} qrUrl={qrUrl} />

          <div className="grid grid-cols-1 gap-2 py-3 text-xs sm:grid-cols-3 border-b-2 border-neutral-900">
            <p><span className="font-semibold">Invoice No :</span> {orderCode}</p>
            <p><span className="font-semibold">Invoice Date :</span> {orderDate}</p>
            <p><span className="font-semibold">Status :</span> {order.status}</p>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 border-b-2 border-neutral-900 pb-4 gap-4">
            <div>
              <div className="bg-neutral-200 border-b-2 border-neutral-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                BILL TO
              </div>
              <div className="px-3 pt-2 text-xs space-y-0.5 leading-relaxed">
                <p className="font-semibold text-sm">{order.contactName || order.customer.name}</p>
                <p>{order.contactPhone || order.customer.phone || "-"}</p>
                <p>{order.customer.email || "-"}</p>
              </div>
            </div>
            <div>
              <div className="bg-neutral-200 border-b-2 border-neutral-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                DELIVERY / PICKUP
              </div>
              <div className="px-3 pt-2 text-xs space-y-0.5 leading-relaxed">
                <p className="font-semibold text-sm">
                  {order.deliveryMethod === "HOME_DELIVERY" ? "Home Delivery" : "Direct Studio Pickup"}
                </p>
                <p>{fullAddress || "TailorHub Studio Pickup"}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-200 text-neutral-900">
                  <th className="border-y-2 border-neutral-900 px-3 py-2 text-left w-16">QTY</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-left">DESCRIPTION</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-right w-28">UNIT PRICE</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-right w-28">TOTAL</th>
                </tr>
              </thead>
              <tbody>
                {paddedCustomerRows.map((row, idx) => {
                  const isLast = idx === paddedCustomerRows.length - 1
                  const borderBottom = isLast ? "border-b-2 border-neutral-900" : "border-b border-neutral-400"
                  return (
                    <tr key={idx}>
                      <td className={`${borderBottom} px-3 py-2.5 h-9`}>{row[0]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 font-medium`}>{row[1]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 text-right`}>{row[2]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 text-right`}>{row[3]}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
            <p className="font-serif text-3xl italic font-bold text-neutral-900">Thank You</p>

            <table className="w-64 border-collapse text-xs">
              <tbody>
                <tr>
                  <td className="border-y-2 border-neutral-900 bg-neutral-200 px-3 py-1.5 font-bold">SUB TOTAL</td>
                  <td className="border-y-2 border-l border-neutral-900 px-3 py-1.5 text-right font-medium">
                    Rs. {order.price.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="border-b border-neutral-900 bg-neutral-200 px-3 py-1.5 font-bold">ADVANCE PAID</td>
                  <td className="border-b border-l border-neutral-900 px-3 py-1.5 text-right font-medium">
                    Rs. {advancePaid.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="border-b-2 border-neutral-900 bg-neutral-200 px-3 py-1.5 font-bold">BALANCE DUE</td>
                  <td className="border-b-2 border-l border-neutral-900 px-3 py-1.5 text-right font-bold">
                    Rs. {balanceDue.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* 2. CUTTER SLIP (NO PRICES) */}
      {showCutter ? (
        <div className="rounded-lg border border-neutral-300 bg-white p-6 md:p-10 text-neutral-900 shadow-sm print:border-0 print:shadow-none print:break-after-page">
          <SlipHeader title="CUTTER SLIP" orderCode={orderCode} qrUrl={qrUrl} />

          <div className="grid grid-cols-1 gap-2 py-3 text-xs sm:grid-cols-3 border-b-2 border-neutral-900">
            <p><span className="font-semibold">Slip No :</span> {orderCode}</p>
            <p><span className="font-semibold">Order Date :</span> {orderDate}</p>
            <p><span className="font-semibold">Cutter :</span> {order.cutterName || "Scan QR to Assign"}</p>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 border-b-2 border-neutral-900 pb-4 gap-4">
            <div>
              <div className="bg-neutral-200 border-b-2 border-neutral-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                GARMENT &amp; FABRIC
              </div>
              <div className="px-3 pt-2 text-xs space-y-0.5 leading-relaxed">
                <p className="font-semibold text-sm">{order.stitchingService}</p>
                <p>Cloth: {order.clothName || order.clothType} ({order.clothSource})</p>
                <p>Customer Ref: {order.contactName || order.customer.name}</p>
              </div>
            </div>
            <div>
              <div className="bg-neutral-200 border-b-2 border-neutral-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                CUTTING INSTRUCTIONS
              </div>
              <div className="px-3 pt-2 text-xs space-y-0.5 leading-relaxed">
                <p>{order.measurement?.notes || order.notes || "Standard atelier cutting fit."}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-200 text-neutral-900">
                  <th className="border-y-2 border-neutral-900 px-3 py-2 text-left w-14">SR</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-left">MEASUREMENT</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-right w-28">VALUE</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-right w-20">UNIT</th>
                </tr>
              </thead>
              <tbody>
                {paddedMeasurementRows.map((row, idx) => {
                  const isLast = idx === paddedMeasurementRows.length - 1
                  const borderBottom = isLast ? "border-b-2 border-neutral-900" : "border-b border-neutral-400"
                  return (
                    <tr key={idx}>
                      <td className={`${borderBottom} px-3 py-2.5 h-9`}>{row[0]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 capitalize font-medium`}>{row[1]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 text-right font-semibold`}>{row[2]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 text-right`}>{row[3]}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-300 pt-3">
            <div className="text-xs text-neutral-600">
              <p className="font-semibold text-neutral-900">Step 1: Cutter Scan Required First</p>
              <p>Scan QR code before handing fabric to Tailor.</p>
            </div>
            <p className="text-xs font-semibold text-neutral-700">Cutter Sign: ______________________</p>
          </div>
        </div>
      ) : null}

      {/* 3. TAILOR SLIP (NO PRICES) */}
      {showTailor ? (
        <div className="rounded-lg border border-neutral-300 bg-white p-6 md:p-10 text-neutral-900 shadow-sm print:border-0 print:shadow-none">
          <SlipHeader title="TAILOR SLIP" orderCode={orderCode} qrUrl={qrUrl} />

          <div className="grid grid-cols-1 gap-2 py-3 text-xs sm:grid-cols-3 border-b-2 border-neutral-900">
            <p><span className="font-semibold">Slip No :</span> {orderCode}</p>
            <p><span className="font-semibold">Cutter :</span> {order.cutterName || "Pending Cutter"}</p>
            <p><span className="font-semibold">Tailor :</span> {order.assignment?.tailor?.name || "Scan QR to Assign"}</p>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 border-b-2 border-neutral-900 pb-4 gap-4">
            <div>
              <div className="bg-neutral-200 border-b-2 border-neutral-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                STITCHING JOB
              </div>
              <div className="px-3 pt-2 text-xs space-y-0.5 leading-relaxed">
                <p className="font-semibold text-sm">{order.stitchingService}</p>
                <p>Cloth: {order.clothName || order.clothType}</p>
                <p>Customer Ref: {order.contactName || order.customer.name}</p>
              </div>
            </div>
            <div>
              <div className="bg-neutral-200 border-b-2 border-neutral-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider">
                STITCHING NOTES
              </div>
              <div className="px-3 pt-2 text-xs space-y-0.5 leading-relaxed">
                <p>{order.notes || order.measurement?.notes || "Follow standard finishing checklist."}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-200 text-neutral-900">
                  <th className="border-y-2 border-neutral-900 px-3 py-2 text-left w-14">SR</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-left">MEASUREMENT</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-right w-28">VALUE</th>
                  <th className="border-y-2 border-l border-neutral-900 px-3 py-2 text-right w-20">UNIT</th>
                </tr>
              </thead>
              <tbody>
                {paddedMeasurementRows.map((row, idx) => {
                  const isLast = idx === paddedMeasurementRows.length - 1
                  const borderBottom = isLast ? "border-b-2 border-neutral-900" : "border-b border-neutral-400"
                  return (
                    <tr key={idx}>
                      <td className={`${borderBottom} px-3 py-2.5 h-9`}>{row[0]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 capitalize font-medium`}>{row[1]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 text-right font-semibold`}>{row[2]}</td>
                      <td className={`${borderBottom} border-l border-neutral-500 px-3 py-2.5 text-right`}>{row[3]}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-300 pt-3">
            <div className="text-xs text-neutral-600">
              <p className="font-semibold text-neutral-900">Step 2: Tailor Scan After Cutter</p>
              <p>Return finished garment to Admin desk for Step 3 scan.</p>
            </div>
            <p className="text-xs font-semibold text-neutral-700">Tailor Sign: ______________________</p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
