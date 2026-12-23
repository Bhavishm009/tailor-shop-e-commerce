"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertTriangle, CheckCircle2, Clock, MessageSquare, Package, Scissors } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

type CareOverview = {
  openComplaints: number
  inReviewComplaints: number
  resolvedComplaints: number
  activeChats: number
  pendingStitching: number
  pendingReadyMade: number
}

export default function CustomerCareDashboardPage() {
  const [data, setData] = useState<CareOverview | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/customer-care/overview", { cache: "no-store" })
        if (res.ok) {
          setData((await res.json()) as CareOverview)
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
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Client Concierge</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Customer Care Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor live custom-stitching chats, resolve fit complaints, and track customer deliveries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/customer-care/complaints">
              <AlertTriangle className="mr-2 h-4 w-4" />
              Complaints Queue
            </Link>
          </Button>
          <Button asChild>
            <Link href="/customer-care/chats">
              <MessageSquare className="mr-2 h-4 w-4" />
              Open Live Chats
            </Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
        <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-3">
          <div className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Open Complaints</span>
              <AlertTriangle className="h-4 w-4 text-destructive" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-accent dark:text-primary sm:text-3xl">{data.openComplaints}</p>
            <p className="mt-1 text-xs text-muted-foreground">Needs immediate triage</p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">In Review</span>
              <Clock className="h-4 w-4 text-accent" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">{data.inReviewComplaints}</p>
            <p className="mt-1 text-xs text-muted-foreground">Being coordinated with tailors</p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Resolved Cases</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">{data.resolvedComplaints}</p>
            <p className="mt-1 text-xs text-muted-foreground">Closed with customer sign-off</p>
          </div>

          <div className="border-t border-border p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Active Order Chats</span>
              <MessageSquare className="h-4 w-4 opacity-75" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">{data.activeChats}</p>
            <p className="mt-1 text-xs text-muted-foreground">Customer & tailor threads</p>
          </div>

          <div className="border-t border-border p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Active Stitching Orders</span>
              <Scissors className="h-4 w-4 opacity-75" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">{data.pendingStitching}</p>
            <p className="mt-1 text-xs text-muted-foreground">Pending, stitching, or QC</p>
          </div>

          <div className="border-t border-border p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">Active Store Orders</span>
              <Package className="h-4 w-4 opacity-75" />
            </div>
            <p className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">{data.pendingReadyMade}</p>
            <p className="mt-1 text-xs text-muted-foreground">Awaiting dispatch or delivery</p>
          </div>
        </div>

        <Card className="p-5 sm:p-6">
          <h2 className="mb-1 text-base font-semibold">Support &amp; Active Orders Overview</h2>
          <p className="mb-4 text-xs text-muted-foreground">Live complaint queue and tracked order volume</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart
              data={[
                { metric: "Open Complaints", value: data.openComplaints, fill: "#ef4444" },
                { metric: "In Review", value: data.inReviewComplaints, fill: "#f59e0b" },
                { metric: "Resolved", value: data.resolvedComplaints, fill: "#10b981" },
                { metric: "Active Chats", value: data.activeChats, fill: "#3b82f6" },
                { metric: "Stitching Active", value: data.pendingStitching, fill: "#8b5cf6" },
                { metric: "Store Active", value: data.pendingReadyMade, fill: "#0ea5e9" },
              ]}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis dataKey="metric" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--popover)",
                  borderColor: "var(--border)",
                  borderRadius: "0.75rem",
                  color: "var(--popover-foreground)",
                }}
              />
              <Bar dataKey="value" radius={[6, 6, 0, 0]} name="Count">
                {["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#0ea5e9"].map((color, idx) => (
                  <Cell key={`care-${idx}`} fill={color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        </div>
      ) : (
        <Card className="p-6 text-sm text-muted-foreground">Unable to load Customer Care metrics.</Card>
      )}
    </div>
  )
}
