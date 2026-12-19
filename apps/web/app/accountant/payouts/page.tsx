"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { CheckCircle2, Search, Wallet } from "lucide-react"
import { usePermissions } from "@/hooks/use-permissions"

type PayoutRow = {
  id: string
  payoutRate: number
  payoutAmount: number
  payoutStatus: "PENDING" | "APPROVED" | "PAID"
  assignedAt: string
  paidAt?: string | null
  tailor: { id: string; name: string; email: string }
  stitchingOrder: {
    id: string
    stitchingService: string
    status: string
    price: number
  }
}

export default function AccountantPayoutsPage() {
  const { can } = usePermissions()
  const canEdit = can("tailor_payouts", "edit") || can("tailor_payouts", "add")
  const [rows, setRows] = useState<PayoutRow[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [query, setQuery] = useState("")

  const loadPayouts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/accountant/payouts", { cache: "no-store" })
      if (res.ok) {
        setRows((await res.json()) as PayoutRow[])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPayouts()
  }, [loadPayouts])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (statusFilter !== "ALL" && r.payoutStatus !== statusFilter) return false
      if (!q) return true
      return [r.tailor.name, r.tailor.email, r.stitchingOrder.stitchingService, r.stitchingOrder.id].some((v) =>
        v.toLowerCase().includes(q),
      )
    })
  }, [rows, statusFilter, query])

  const updatePayout = async (assignmentId: string, payoutStatus: "APPROVED" | "PAID") => {
    const res = await fetch("/api/accountant/payouts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignmentId, payoutStatus }),
    })
    if (!res.ok) {
      toast.error("Failed to update payout")
      return
    }
    toast.success(`Payout marked ${payoutStatus}`)
    await loadPayouts()
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Settlement Queue</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Tailor Payouts</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tailor or order..."
              className="pl-9"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter payout status">
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="PAID">Paid</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : filtered.length === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">No payout records match this filter.</Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => (
            <Card key={row.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Wallet className="h-4 w-4 text-accent" />
                  <span className="font-medium">{row.tailor.name}</span>
                  <Badge variant="outline" className="font-mono text-xs">
                    ST-{row.stitchingOrder.id.slice(-6).toUpperCase()}
                  </Badge>
                  <Badge variant={row.payoutStatus === "PAID" ? "default" : "secondary"}>{row.payoutStatus}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.stitchingOrder.stitchingService} (Order: {row.stitchingOrder.status}) • Tailor Rate:{" "}
                  {row.payoutRate}% • Payout: <strong>₹{row.payoutAmount.toLocaleString("en-IN")}</strong>
                </p>
              </div>

              {canEdit ? (
                <div className="flex flex-wrap gap-2">
                  {row.payoutStatus === "PENDING" && (
                    <Button size="sm" variant="outline" onClick={() => void updatePayout(row.id, "APPROVED")}>
                      Approve
                    </Button>
                  )}
                  {row.payoutStatus !== "PAID" && (
                    <Button size="sm" onClick={() => void updatePayout(row.id, "PAID")}>
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      Mark Paid
                    </Button>
                  )}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
