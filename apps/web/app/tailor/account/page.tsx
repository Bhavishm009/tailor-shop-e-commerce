"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { DatePicker } from "@/components/ui/date-picker"
import { Button } from "@/components/ui/button"
import { ResponsiveFilterModal } from "@/components/ui/responsive-filter-modal"
import { useIsMobile } from "@/hooks/use-mobile"
import { Skeleton } from "@/components/ui/skeleton"
import { History } from "lucide-react"
import { formatDisplayDate, formatDisplayTime } from "@/lib/date-format"

type PaymentEntry = {
  id: string
  amount: number
  method: string
  reference?: string | null
  note?: string | null
  paidByName?: string | null
  createdAt: string
}

type PaymentHistoryRow = {
  id: string
  staffRole: "TAILOR" | "CUTTER"
  paymentType: "ORDER_PAYOUT" | "ADVANCE"
  orderCode?: string | null
  service?: string | null
  customerName?: string | null
  amount: number
  orderTotalDue?: number | null
  orderPaidAfter?: number | null
  orderPendingAfter?: number | null
  method: string
  reference?: string | null
  note?: string | null
  paidByName?: string | null
  createdAt: string
}

type TailorAccount = {
  id: string
  name: string
  email: string
  role?: "TAILOR" | "CUTTER"
  specializations: string
  totalAssigned: number
  completed: number
  totalPayout: number
  paid: number
  advancePaid?: number
  totalPaidWithAdvance?: number
  pending: number
  assignments: Array<{
    id: string
    rowType?: "TAILOR_ASSIGNMENT" | "CUTTER_ORDER"
    staffRole?: "TAILOR" | "CUTTER"
    totalDue: number
    paidAmount: number
    pendingAmount: number
    payoutStatus: "PENDING" | "APPROVED" | "PAID"
    assignedAt: string
    payments: PaymentEntry[]
    stitchingOrder: {
      id: string
      stitchingService: string
      status: string
      createdAt: string
    }
  }>
  paymentHistory?: PaymentHistoryRow[]
}

export default function TailorAccountPage() {
  const [data, setData] = useState<TailorAccount | null>(null)
  const [loading, setLoading] = useState(true)
  const [payoutFilter, setPayoutFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "PAID">("ALL")
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const isMobile = useIsMobile()

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch("/api/tailor/account", { cache: "no-store" })
        if (!response.ok) return
        setData((await response.json()) as TailorAccount)
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  if (loading) {
    return (
      <div className="space-y-3 p-4 md:p-8">
        <Card className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-5 w-full" />
          ))}
        </Card>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="p-4 md:p-8">
        <Card className="p-4 text-muted-foreground">No account data available.</Card>
      </div>
    )
  }

  const orderStatuses = Array.from(new Set(data.assignments.map((assignment) => assignment.stitchingOrder.status))).sort()
  const filtered = data.assignments.filter((assignment) => {
    const payoutMatch = payoutFilter === "ALL" || assignment.payoutStatus === payoutFilter
    const statusMatch = orderStatusFilter === "ALL" || assignment.stitchingOrder.status === orderStatusFilter
    const assignedDate = new Date(assignment.assignedAt)
    const paymentDates = assignment.payments.map((payment) => new Date(payment.createdAt))
    const candidateDates = [assignedDate, ...paymentDates]
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null
    const to = dateTo ? new Date(`${dateTo}T23:59:59`) : null
    const fromMatch = from ? candidateDates.some((date) => date >= from) : true
    const toMatch = to ? candidateDates.some((date) => date <= to) : true
    return payoutMatch && statusMatch && fromMatch && toMatch
  })

  const paymentHistory = data.paymentHistory || []

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            {data.role === "CUTTER" ? "Master Cutter Account" : "Master Tailor Account"}
          </p>
          <h1 className="text-2xl font-bold md:text-3xl">My Account &amp; Payout History</h1>
        </div>
        <Badge variant="outline">{data.role || "TAILOR"}</Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">{data.role === "CUTTER" ? "Cut Orders" : "Assigned"}</p>
          <p className="mt-1 text-lg font-semibold">{data.totalAssigned}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Completed</p>
          <p className="mt-1 text-lg font-semibold">{data.completed}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Earned</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">Rs. {data.totalPayout.toFixed(2)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Order Paid</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">Rs. {data.paid.toFixed(2)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Advance Received</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">Rs. {(data.advancePaid || 0).toFixed(2)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Net Pending</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-accent dark:text-primary">Rs. {data.pending.toFixed(2)}</p>
        </Card>
      </div>

      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {data.role === "CUTTER" ? "Cutting Work & Payout Breakdown" : "Assigned Work & Payout Tracking"}
          </h2>
          <Button type="button" variant="outline" onClick={() => setIsFilterOpen(true)}>
            Filters
          </Button>
        </div>

        {!isMobile ? (
          <div className="flex flex-wrap gap-2">
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={payoutFilter}
              onChange={(event) => setPayoutFilter(event.target.value as "ALL" | "PENDING" | "APPROVED" | "PAID")}
            >
              <option value="ALL">All Payout Status</option>
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAID">PAID</option>
            </select>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={orderStatusFilter}
              onChange={(event) => setOrderStatusFilter(event.target.value)}
            >
              <option value="ALL">All Order Status</option>
              {orderStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <div className="w-full sm:w-56">
              <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From date" />
            </div>
            <div className="w-full sm:w-56">
              <DatePicker value={dateTo} onChange={setDateTo} placeholder="To date" />
            </div>
          </div>
        ) : null}

        <ResponsiveFilterModal
          open={isFilterOpen}
          onOpenChange={setIsFilterOpen}
          title="Filter Assignments"
          description="Apply payout, order status, and date filters."
          desktopContentClassName="sm:max-w-xl"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPayoutFilter("ALL")
                  setOrderStatusFilter("ALL")
                  setDateFrom("")
                  setDateTo("")
                }}
              >
                Clear
              </Button>
              <Button type="button" onClick={() => setIsFilterOpen(false)}>
                Apply Filters
              </Button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm font-medium">Payout Status</p>
              <select
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={payoutFilter}
                onChange={(event) => setPayoutFilter(event.target.value as "ALL" | "PENDING" | "APPROVED" | "PAID")}
              >
                <option value="ALL">All Payout Status</option>
                <option value="PENDING">PENDING</option>
                <option value="APPROVED">APPROVED</option>
                <option value="PAID">PAID</option>
              </select>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Order Status</p>
              <select
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={orderStatusFilter}
                onChange={(event) => setOrderStatusFilter(event.target.value)}
              >
                <option value="ALL">All Order Status</option>
                {orderStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 md:col-span-2">
              <p className="text-sm font-medium">Custom Date Range</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From date" />
                <DatePicker value={dateTo} onChange={setDateTo} placeholder="To date" />
              </div>
            </div>
          </div>
        </ResponsiveFilterModal>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th className="px-3 py-2 text-left">Order</th>
                <th className="px-3 py-2 text-left">Service</th>
                <th className="px-3 py-2 text-left">Order Status</th>
                <th className="px-3 py-2 text-right">Total Due</th>
                <th className="px-3 py-2 text-right">Paid</th>
                <th className="px-3 py-2 text-right">Pending</th>
                <th className="px-3 py-2 text-left">Payout Status</th>
                <th className="px-3 py-2 text-left">Installments</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-muted-foreground">
                    No matching work orders found.
                  </td>
                </tr>
              ) : (
                filtered.map((assignment) => (
                  <tr key={assignment.id} className="border-t">
                    <td className="px-3 py-2 font-mono text-xs font-semibold">
                      ST-{assignment.stitchingOrder.id.slice(-6).toUpperCase()}
                    </td>
                    <td className="px-3 py-2">{assignment.stitchingOrder.stitchingService}</td>
                    <td className="px-3 py-2">
                      <Badge variant="secondary">{assignment.stitchingOrder.status}</Badge>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">Rs. {assignment.totalDue.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">Rs. {assignment.paidAmount.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">Rs. {assignment.pendingAmount.toFixed(2)}</td>
                    <td className="px-3 py-2">
                      <Badge variant={assignment.payoutStatus === "PAID" ? "default" : "secondary"}>
                        {assignment.payoutStatus}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {assignment.payments.length > 0 ? (
                        <div className="space-y-0.5">
                          {assignment.payments.map((p) => (
                            <p key={p.id}>
                              {formatDisplayDate(p.createdAt)} • Rs. {p.amount.toFixed(0)} ({p.method})
                            </p>
                          ))}
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-accent" />
            <h2 className="text-lg font-semibold">Full Payment &amp; Advance History ({paymentHistory.length})</h2>
          </div>
          <span className="text-xs text-muted-foreground">All installments &amp; advance settlements</span>
        </div>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th className="px-3 py-2 text-left">Date &amp; Time</th>
                <th className="px-3 py-2 text-left">Type</th>
                <th className="px-3 py-2 text-left">Order / Service</th>
                <th className="px-3 py-2 text-right">Amount Received</th>
                <th className="px-3 py-2 text-left">Balance After</th>
                <th className="px-3 py-2 text-left">Method &amp; Ref</th>
                <th className="px-3 py-2 text-left">Paid By / Note</th>
              </tr>
            </thead>
            <tbody>
              {paymentHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No payouts credited yet.
                  </td>
                </tr>
              ) : (
                paymentHistory.map((tx) => (
                  <tr key={tx.id} className="border-t">
                    <td className="px-3 py-2 text-xs whitespace-nowrap">
                      <p className="font-medium">
                        {formatDisplayDate(tx.createdAt)}
                      </p>
                      <p className="text-muted-foreground">
                        {formatDisplayTime(tx.createdAt)}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={tx.paymentType === "ADVANCE" ? "outline" : "default"}>
                        {tx.paymentType === "ADVANCE" ? "Advance" : "Order Payout"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      {tx.orderCode ? (
                        <>
                          <p className="font-mono text-xs font-semibold">{tx.orderCode}</p>
                          <p className="text-xs text-muted-foreground">{tx.service}</p>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">Advance Credit</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      + Rs. {tx.amount.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-xs tabular-nums">
                      {tx.orderTotalDue !== null && tx.orderTotalDue !== undefined ? (
                        <>
                          <p>Paid Rs. {(tx.orderPaidAfter || 0).toFixed(0)} / Rs. {tx.orderTotalDue.toFixed(0)}</p>
                          <p className="text-muted-foreground">Pending: Rs. {(tx.orderPendingAfter || 0).toFixed(0)}</p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Advance Credit</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <Badge variant="outline">{tx.method}</Badge>
                      {tx.reference ? <p className="mt-1 font-mono text-[11px] text-muted-foreground">Ref: {tx.reference}</p> : null}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {tx.paidByName ? <p className="font-medium">By {tx.paidByName}</p> : null}
                      {tx.note ? <p className="text-muted-foreground">{tx.note}</p> : <span className="text-muted-foreground">-</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
