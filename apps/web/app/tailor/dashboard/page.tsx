"use client"

import { useEffect, useMemo, useState } from "react"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowRight, CheckCircle2, Clock, DollarSign, MessageSquare, Package, Scissors, Wallet } from "lucide-react"

type TailorAccount = {
  role?: "TAILOR" | "CUTTER"
  totalAssigned: number
  completed: number
  totalPayout: number
  paid: number
  advancePaid?: number
  totalPaidWithAdvance?: number
  pending: number
  assignments: Array<{
    id: string
    totalDue: number
    paidAmount: number
    pendingAmount: number
    payoutStatus: "PENDING" | "APPROVED" | "PAID"
    stitchingOrder: {
      id: string
      stitchingService: string
      status: string
      createdAt: string
    }
  }>
}

export default function TailorDashboard() {
  const { data: session } = useSession()
  const [data, setData] = useState<TailorAccount | null>(null)

  useEffect(() => {
    const load = async () => {
      const response = await fetch("/api/tailor/account", { cache: "no-store" })
      if (!response.ok) return
      setData((await response.json()) as TailorAccount)
    }
    void load()
  }, [])

  const activeAssignments = useMemo(
    () =>
      data
        ? data.assignments.filter((item) => ["ASSIGNED", "STITCHING", "QC"].includes(item.stitchingOrder.status))
        : [],
    [data],
  )

  const isCutter = (data?.role || session?.user?.role) === "CUTTER"

  const stats = [
    { label: "Active Queue", value: String(activeAssignments.length), icon: Clock, note: isCutter ? "Assigned or in cutting" : "Assigned or in stitching" },
    { label: "Completed", value: String(data?.completed || 0), icon: CheckCircle2, note: "Finished garments" },
    {
      label: "Total Earnings",
      value: `₹${(data?.totalPayout || 0).toLocaleString("en-IN")}`,
      icon: DollarSign,
      note: `Received ₹${(data?.totalPaidWithAdvance ?? data?.paid ?? 0).toLocaleString("en-IN")}`,
    },
    { label: "Pending Payout", value: `₹${(data?.pending || 0).toLocaleString("en-IN")}`, icon: Wallet, note: "Awaiting settlement" },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            {isCutter ? "Master Cutter Studio" : "Master Tailor Studio"}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Welcome, {session?.user?.name || (isCutter ? "Cutter" : "Tailor")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isCutter
              ? "View your scanned cutting jobs, inspect measurements, and track your payout history."
              : "View your assigned bespoke orders, inspect measurements, and track your earnings."}
          </p>
        </div>
        <Button asChild>
          <Link href="/tailor/orders">
            <Scissors className="mr-2 h-4 w-4" />
            Open Assigned Orders
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
        {stats.map((stat, idx) => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="p-5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs font-medium">{stat.label}</span>
                <Icon className="h-4 w-4 opacity-75" />
              </div>
              <p className={`mt-3 text-2xl font-semibold tabular-nums sm:text-3xl ${idx === 2 ? "text-accent dark:text-primary" : ""}`}>
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.note}</p>
            </div>
          )
        })}
      </div>

      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Active Assigned Orders</h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/tailor/orders">
              View All <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        </div>

        {activeAssignments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active orders assigned right now.</p>
        ) : (
          <div className="space-y-3">
            {activeAssignments.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-xl border border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                      ST-{item.stitchingOrder.id.slice(-6).toUpperCase()}
                    </span>
                    <p className="font-medium">{item.stitchingOrder.stitchingService}</p>
                    <Badge variant="outline">{item.stitchingOrder.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Payout: ₹{item.totalDue.toLocaleString("en-IN")} • {item.payoutStatus}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/tailor/chats?orderId=${item.stitchingOrder.id}`}>
                      <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                      Chat
                    </Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href={`/tailor/orders/${item.stitchingOrder.id}`}>Inspect Fit</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-6">
          <Package className="mb-3 h-6 w-6 text-accent" />
          <h3 className="font-display text-lg font-semibold">Assigned Orders</h3>
          <p className="mt-1 text-sm text-muted-foreground">Check measurements, fabric specs, and upload finished photos.</p>
          <Button asChild className="mt-4" size="sm">
            <Link href="/tailor/orders">View Orders</Link>
          </Button>
        </Card>

        <Card className="p-6">
          <DollarSign className="mb-3 h-6 w-6 text-accent" />
          <h3 className="font-display text-lg font-semibold">Earnings Report</h3>
          <p className="mt-1 text-sm text-muted-foreground">Track your completed garments and monthly income.</p>
          <Button asChild variant="outline" className="mt-4" size="sm">
            <Link href="/tailor/earnings">View Earnings</Link>
          </Button>
        </Card>

        <Card className="p-6">
          <Wallet className="mb-3 h-6 w-6 text-accent" />
          <h3 className="font-display text-lg font-semibold">Account Panel</h3>
          <p className="mt-1 text-sm text-muted-foreground">Review payout settlements and assignment breakdowns.</p>
          <Button asChild variant="outline" className="mt-4" size="sm">
            <Link href="/tailor/account">Open Panel</Link>
          </Button>
        </Card>
      </div>
    </div>
  )
}
