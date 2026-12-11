"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertTriangle, CheckCircle2, Clock, MessageSquare, Package, Scissors } from "lucide-react"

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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium uppercase tracking-wider">Open Complaints</span>
              <AlertTriangle className="h-4 w-4 text-destructive" />
            </div>
            <p className="mt-3 font-display text-3xl font-semibold">{data.openComplaints}</p>
            <p className="mt-1 text-xs text-muted-foreground">Needs immediate triage</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium uppercase tracking-wider">In Review</span>
              <Clock className="h-4 w-4 text-accent" />
            </div>
            <p className="mt-3 font-display text-3xl font-semibold">{data.inReviewComplaints}</p>
            <p className="mt-1 text-xs text-muted-foreground">Being coordinated with tailors</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium uppercase tracking-wider">Resolved Cases</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-3 font-display text-3xl font-semibold">{data.resolvedComplaints}</p>
            <p className="mt-1 text-xs text-muted-foreground">Closed with customer sign-off</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium uppercase tracking-wider">Active Order Chats</span>
              <MessageSquare className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-3 font-display text-3xl font-semibold">{data.activeChats}</p>
            <p className="mt-1 text-xs text-muted-foreground">Customer & tailor threads</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium uppercase tracking-wider">Active Stitching Orders</span>
              <Scissors className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-3 font-display text-3xl font-semibold">{data.pendingStitching}</p>
            <p className="mt-1 text-xs text-muted-foreground">Pending, stitching, or QC</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium uppercase tracking-wider">Active Store Orders</span>
              <Package className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-3 font-display text-3xl font-semibold">{data.pendingReadyMade}</p>
            <p className="mt-1 text-xs text-muted-foreground">Awaiting dispatch or delivery</p>
          </Card>
        </div>
      ) : (
        <Card className="p-6 text-sm text-muted-foreground">Unable to load Customer Care metrics.</Card>
      )}
    </div>
  )
}
