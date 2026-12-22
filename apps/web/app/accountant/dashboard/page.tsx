"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ArrowRight, CheckCircle2, Clock, DollarSign, Scissors, ShoppingBag, Wallet } from "lucide-react"
import { formatDisplayDate } from "@/lib/date-format"

type AccountantOverview = {
  ecommerceRevenue: number
  ecommerceCount: number
  stitchingRevenue: number
  stitchingCount: number
  totalRevenue: number
  pendingPayoutAmount: number
  pendingPayoutCount: number
  approvedPayoutAmount: number
  paidPayoutAmount: number
  recentPayments: Array<{
    id: string
    amount: number
    status: string
    notes?: string | null
    createdAt: string
    customer: { name: string; email: string }
  }>
}

export default function AccountantDashboardPage() {
  const [data, setData] = useState<AccountantOverview | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/accountant/overview")
        if (res.ok) {
          setData((await res.json()) as AccountantOverview)
        }
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Finance & Ledger</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Accountant Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track gross revenue, reconcile customer payments, and settle tailor payouts.
          </p>
        </div>
        <Button asChild>
          <Link href="/accountant/payouts">
            <Wallet className="mr-2 h-4 w-4" />
            Manage Tailor Payouts
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
            <div className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Total Gross Revenue</span>
                <DollarSign className="h-4 w-4 opacity-75" />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums text-accent dark:text-primary sm:text-3xl">
                ₹{data.totalRevenue.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.stitchingCount + data.ecommerceCount} total orders
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Bespoke Stitching</span>
                <Scissors className="h-4 w-4 opacity-75" />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">
                ₹{data.stitchingRevenue.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{data.stitchingCount} custom orders</p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Pending Tailor Payouts</span>
                <Clock className="h-4 w-4 text-destructive" />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">
                ₹{data.pendingPayoutAmount.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{data.pendingPayoutCount} assignments pending</p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">Settled Payouts</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">
                ₹{data.paidPayoutAmount.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Approved queue: ₹{data.approvedPayoutAmount.toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-accent" />
                <h2 className="font-display text-xl font-semibold">Recent Customer Payments</h2>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/accountant/payouts">
                  Payout Queue <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
            <div className="space-y-2.5">
              {data.recentPayments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No payment records found.</p>
              ) : (
                data.recentPayments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex flex-col gap-2 rounded-xl border border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium">{payment.customer.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {payment.customer.email} • {payment.notes || "Order payment"} •{" "}
                        {formatDisplayDate(payment.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={payment.status === "COMPLETED" ? "default" : "secondary"}>
                        {payment.status}
                      </Badge>
                      <span className="font-semibold">₹{payment.amount.toLocaleString("en-IN")}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </>
      ) : (
        <Card className="p-6 text-sm text-muted-foreground">Unable to load financial metrics.</Card>
      )}
    </div>
  )
}
