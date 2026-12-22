"use client"

import { useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { formatDisplayDateTime } from "@/lib/date-format"

type EarningsResponse = {
  role?: "TAILOR" | "CUTTER"
  totalAssignments: number
  completedAssignments: number
  totalEarnings: number
  paidEarnings: number
  advancePaid?: number
  totalPaidWithAdvance?: number
  approvedPending: number
  thisMonthEarnings: number
  thisMonthOrders: number
  monthlyTrend: Array<{ month: string; earnings: number; orders: number }>
  paymentHistory?: Array<{
    id: string
    paymentType: "ORDER_PAYOUT" | "ADVANCE"
    orderCode?: string | null
    service?: string | null
    amount: number
    method: string
    reference?: string | null
    note?: string | null
    paidByName?: string | null
    createdAt: string
  }>
}

export default function EarningsPage() {
  const [data, setData] = useState<EarningsResponse | null>(null)

  useEffect(() => {
    const load = async () => {
      const response = await fetch("/api/tailor/earnings", { cache: "no-store" })
      if (!response.ok) return
      const json = (await response.json()) as EarningsResponse
      setData(json)
    }

    void load()
  }, [])

  const averagePerOrder = useMemo(() => {
    if (!data || data.completedAssignments === 0) return 0
    return data.totalEarnings / data.completedAssignments
  }, [data])

  const paymentHistory = data?.paymentHistory || []

  return (
    <div className="p-4 md:p-8">
      <div className="max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold md:text-3xl">
            {data?.role === "CUTTER" ? "Cutter Earnings & Settlements" : "Earnings & Settlements"}
          </h1>
          {data?.role ? <Badge variant="outline">{data.role}</Badge> : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 md:gap-6">
          <Card className="p-6">
            <p className="text-sm text-muted-foreground">This Month</p>
            <p className="mt-2 text-2xl font-bold md:text-3xl">Rs. {(data?.thisMonthEarnings || 0).toFixed(2)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{data?.thisMonthOrders || 0} completed orders</p>
          </Card>
          <Card className="p-6">
            <p className="text-sm text-muted-foreground">Total Earnings</p>
            <p className="mt-2 text-2xl font-bold md:text-3xl">Rs. {(data?.totalEarnings || 0).toFixed(2)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{data?.completedAssignments || 0} completed orders</p>
          </Card>
          <Card className="p-6">
            <p className="text-sm text-muted-foreground">Total Received</p>
            <p className="mt-2 text-2xl font-bold md:text-3xl">
              Rs. {(data?.totalPaidWithAdvance ?? data?.paidEarnings ?? 0).toFixed(2)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Orders: Rs. {(data?.paidEarnings || 0).toFixed(0)} • Advance: Rs. {(data?.advancePaid || 0).toFixed(0)} • Pending: Rs.{" "}
              {(data?.approvedPending || 0).toFixed(0)}
            </p>
          </Card>
          <Card className="p-6">
            <p className="text-sm text-muted-foreground">Average Order</p>
            <p className="mt-2 text-2xl font-bold md:text-3xl">Rs. {averagePerOrder.toFixed(2)}</p>
            <p className="mt-1 text-xs text-muted-foreground">per completed order</p>
          </Card>
        </div>

        <Card className="p-6">
          <h2 className="mb-6 text-lg font-bold">Monthly Earnings</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data?.monthlyTrend || []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="earnings" fill="#3b82f6" name="Earnings (Rs.)" />
              <Bar dataKey="orders" fill="#10b981" name="Orders" />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent Payment History ({paymentHistory.length})</h2>
          </div>
          {paymentHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payout payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Type</th>
                    <th className="px-3 py-2 text-left">Order / Service</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-left">Method</th>
                    <th className="px-3 py-2 text-left">Note / Ref</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentHistory.map((tx) => (
                    <tr key={tx.id} className="border-t">
                      <td className="px-3 py-2 text-xs whitespace-nowrap">
                        {formatDisplayDateTime(tx.createdAt)}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={tx.paymentType === "ADVANCE" ? "outline" : "default"}>
                          {tx.paymentType === "ADVANCE" ? "Advance" : "Order Payout"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {tx.orderCode ? `${tx.orderCode} • ${tx.service || ""}` : "Advance Settlement"}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        + Rs. {tx.amount.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        <Badge variant="outline">{tx.method}</Badge>
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {[tx.reference ? `Ref: ${tx.reference}` : "", tx.note || "", tx.paidByName ? `By ${tx.paidByName}` : ""]
                          .filter(Boolean)
                          .join(" • ") || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
