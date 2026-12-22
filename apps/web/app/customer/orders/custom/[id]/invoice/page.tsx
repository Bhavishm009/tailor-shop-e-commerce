"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import QRCode from "qrcode"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { downloadSlipAsImage, downloadSlipAsPdf, type SlipExportConfig } from "@/lib/slip-export"
import { ChevronLeft, Download, FileImage, Printer, Scissors } from "lucide-react"
import { formatDisplayDate } from "@/lib/date-format"

type CustomerInvoiceOrder = {
  id: string
  stitchingService: string
  clothType: string
  clothSource?: "OWN" | "FROM_US"
  clothName?: string | null
  clothPrice?: number
  stitchingPrice?: number
  price: number
  status: "PENDING" | "ASSIGNED" | "STITCHING" | "QC" | "COMPLETED" | "DELIVERED" | "CANCELLED"
  contactName?: string | null
  contactPhone?: string | null
  addressLine1?: string | null
  addressCity?: string | null
  addressState?: string | null
  addressPostalCode?: string | null
  addressCountry?: string | null
  deliveryMethod?: string
  createdAt: string
  payment?: {
    amount: number
    status: string
  } | null
}

export default function CustomerCustomOrderInvoicePage() {
  const params = useParams<{ id: string }>()
  const id = params?.id || ""
  const [order, setOrder] = useState<CustomerInvoiceOrder | null>(null)
  const [qrUrl, setQrUrl] = useState("")
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState<"" | "pdf" | "img">("")

  useEffect(() => {
    if (!id) return
    void (async () => {
      try {
        const res = await fetch(`/api/customer/custom-orders/${id}`, { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as CustomerInvoiceOrder
        setOrder(data)
        const orderCode = `ST-${data.id.slice(-6).toUpperCase()}`
        setQrUrl(await QRCode.toDataURL(orderCode, { width: 240, margin: 1 }))
      } finally {
        setLoading(false)
      }
    })()
  }, [id])

  if (loading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading invoice...</div>
  }

  if (!order) {
    return <div className="p-8 text-sm text-destructive">Order not found.</div>
  }

  if (order.status === "PENDING" || order.status === "CANCELLED") {
    return (
      <div className="mx-auto max-w-2xl p-4 md:p-8 space-y-4">
        <Button variant="ghost" asChild>
          <Link href={`/customer/orders/custom/${order.id}`}>
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Order
          </Link>
        </Button>
        <Card className="p-6 space-y-2">
          <h1 className="text-lg font-semibold">Invoice Pending</h1>
          <p className="text-sm text-muted-foreground">
            Your invoice will be generated automatically once your order is accepted by the atelier.
          </p>
        </Card>
      </div>
    )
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

  const rows: string[][] = [
    [
      "1",
      `${order.stitchingService} (Custom Stitching)`,
      `Rs. ${(order.stitchingPrice || order.price).toFixed(2)}`,
      `Rs. ${(order.stitchingPrice || order.price).toFixed(2)}`,
    ],
    (order.clothPrice || 0) > 0
      ? [
          "1",
          `Fabric: ${order.clothName || order.clothType}`,
          `Rs. ${(order.clothPrice || 0).toFixed(2)}`,
          `Rs. ${(order.clothPrice || 0).toFixed(2)}`,
        ]
      : ["1", `Cloth Type: ${order.clothType} (${order.clothSource || "OWN"})`, "Rs. 0.00", "Rs. 0.00"],
  ]

  const paddedRows = Array.from({ length: Math.max(10, rows.length) }, (_, i) => rows[i] || ["", "", "", ""])

  const exportConfig: SlipExportConfig = {
    type: "INVOICE",
    orderCode,
    qrDataUrl: qrUrl,
    metaLeft: `Invoice No : ${orderCode}`,
    metaMid: `Invoice Date : ${orderDate}`,
    metaRight: `Status : ${order.status}`,
    leftBoxTitle: "BILL TO",
    leftBoxLines: [order.contactName || "Customer", order.contactPhone || "-"],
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
    rows,
    footerLeftTitle: "Thank You",
    totals: [
      { label: "SUB TOTAL", value: `Rs. ${order.price.toFixed(2)}` },
      { label: "ADVANCE PAID", value: `Rs. ${advancePaid.toFixed(2)}` },
      { label: "BALANCE DUE", value: `Rs. ${balanceDue.toFixed(2)}`, bold: true },
    ],
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button variant="ghost" asChild>
          <Link href={`/customer/orders/custom/${order.id}`}>
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Order
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting !== ""}
            onClick={async () => {
              setExporting("img")
              try {
                await downloadSlipAsImage(exportConfig, `invoice-${orderCode}.png`)
              } finally {
                setExporting("")
              }
            }}
          >
            <FileImage className="mr-1.5 h-4 w-4" />
            {exporting === "img" ? "Saving..." : "Download Image"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting !== ""}
            onClick={async () => {
              setExporting("pdf")
              try {
                await downloadSlipAsPdf(exportConfig, `invoice-${orderCode}.pdf`)
              } finally {
                setExporting("")
              }
            }}
          >
            <Download className="mr-1.5 h-4 w-4" />
            {exporting === "pdf" ? "Saving..." : "Download PDF"}
          </Button>
          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Print
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-neutral-300 bg-white p-6 md:p-10 text-neutral-900 shadow-sm print:border-0 print:shadow-none">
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
                INVOICE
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
              <p className="font-semibold text-sm">{order.contactName || "Customer"}</p>
              <p>{order.contactPhone || "-"}</p>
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
              {paddedRows.map((row, idx) => {
                const isLast = idx === paddedRows.length - 1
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
    </div>
  )
}
