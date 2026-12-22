"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { CheckCircle2, History, IndianRupee, Search, Wallet } from "lucide-react"
import { usePermissions } from "@/hooks/use-permissions"
import { formatDisplayDateTime } from "@/lib/date-format"

type PaymentEntry = {
  id: string
  amount: number
  method: string
  reference?: string | null
  note?: string | null
  paidByName?: string | null
  createdAt: string
}

type PayoutRow = {
  id: string
  rowType?: "TAILOR_ASSIGNMENT" | "CUTTER_ORDER"
  targetId?: string
  staffRole?: "TAILOR" | "CUTTER"
  payoutRate: number
  payoutAmount: number
  paidAmount?: number
  pendingAmount?: number
  payoutStatus: "PENDING" | "APPROVED" | "PAID"
  assignedAt: string
  paidAt?: string | null
  payments?: PaymentEntry[]
  tailor: { id: string; name: string; email: string; role?: "TAILOR" | "CUTTER" }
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
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TAILOR" | "CUTTER">("ALL")
  const [query, setQuery] = useState("")
  const [historyRow, setHistoryRow] = useState<PayoutRow | null>(null)
  const [payRow, setPayRow] = useState<PayoutRow | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER")
  const [payRef, setPayRef] = useState("")
  const [payNote, setPayNote] = useState("")
  const [submitting, setSubmitting] = useState(false)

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
      const role = r.staffRole || r.tailor.role || "TAILOR"
      if (roleFilter !== "ALL" && role !== roleFilter) return false
      if (statusFilter !== "ALL" && r.payoutStatus !== statusFilter) return false
      if (!q) return true
      return [r.tailor.name, r.tailor.email, r.stitchingOrder.stitchingService, r.stitchingOrder.id, role].some((v) =>
        v.toLowerCase().includes(q),
      )
    })
  }, [rows, statusFilter, roleFilter, query])

  const updatePayout = async (assignmentId: string, payoutStatus: "APPROVED" | "PAID") => {
    const res = await fetch("/api/accountant/payouts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignmentId, payoutStatus }),
    })
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      toast.error(payload.error || "Failed to update payout")
      return
    }
    toast.success(`Payout marked ${payoutStatus}`)
    await loadPayouts()
  }

  const recordPayment = async () => {
    if (!payRow) return
    const amount = Math.round(Number(payAmount || 0))
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid whole number amount.")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/admin/tailor-accounts/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId: payRow.rowType === "CUTTER_ORDER" ? undefined : payRow.targetId || payRow.id,
          cutterOrderId: payRow.rowType === "CUTTER_ORDER" ? payRow.targetId : undefined,
          amount,
          method: payMethod,
          reference: payRef,
          note: payNote,
        }),
      })
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(payload.error || "Failed to record payout")
        return
      }
      toast.success(`Paid Rs. ${amount} to ${payRow.tailor.name}`)
      setPayRow(null)
      await loadPayouts()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Settlement Queue</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Tailor &amp; Cutter Payouts</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tailor, cutter, or order..."
              className="pl-9"
            />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as "ALL" | "TAILOR" | "CUTTER")} aria-label="Filter role">
            <option value="ALL">Tailors &amp; Cutters</option>
            <option value="TAILOR">Tailors Only</option>
            <option value="CUTTER">Cutters Only</option>
          </select>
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
          {filtered.map((row) => {
            const role = row.staffRole || row.tailor.role || "TAILOR"
            const paid = row.paidAmount ?? 0
            const pending = row.pendingAmount ?? Math.max(0, row.payoutAmount - paid)
            const payments = row.payments || []
            return (
              <Card key={row.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Wallet className="h-4 w-4 text-accent" />
                    <span className="font-medium">{row.tailor.name}</span>
                    <Badge variant={role === "CUTTER" ? "outline" : "secondary"}>{role}</Badge>
                    <Badge variant="outline" className="font-mono text-xs">
                      ST-{row.stitchingOrder.id.slice(-6).toUpperCase()}
                    </Badge>
                    <Badge variant={row.payoutStatus === "PAID" ? "default" : "secondary"}>{row.payoutStatus}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.stitchingOrder.stitchingService} (Order: {row.stitchingOrder.status}) • Due:{" "}
                    <strong>Rs. {row.payoutAmount.toLocaleString("en-IN")}</strong> • Paid:{" "}
                    <strong>Rs. {paid.toLocaleString("en-IN")}</strong> • Pending:{" "}
                    <strong>Rs. {pending.toLocaleString("en-IN")}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {payments.length > 0 ? (
                    <Button size="sm" variant="outline" onClick={() => setHistoryRow(row)}>
                      <History className="mr-1.5 h-3.5 w-3.5" />
                      History ({payments.length})
                    </Button>
                  ) : null}
                  {canEdit && pending > 0 ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setPayRow(row)
                        setPayAmount(String(Math.round(pending)))
                        setPayMethod("BANK_TRANSFER")
                        setPayRef("")
                        setPayNote("")
                      }}
                    >
                      <IndianRupee className="mr-1 h-3.5 w-3.5" />
                      Record Payout
                    </Button>
                  ) : null}
                  {canEdit && row.rowType !== "CUTTER_ORDER" && row.payoutStatus === "PENDING" && (
                    <Button size="sm" variant="outline" onClick={() => void updatePayout(row.id, "APPROVED")}>
                      Approve
                    </Button>
                  )}
                  {canEdit && row.rowType !== "CUTTER_ORDER" && row.payoutStatus !== "PAID" && pending === 0 && (
                    <Button size="sm" variant="outline" onClick={() => void updatePayout(row.id, "PAID")}>
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      Mark Paid
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={Boolean(payRow)} onOpenChange={(open) => (!open ? setPayRow(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment — {payRow?.tailor.name}</DialogTitle>
            <DialogDescription>
              {payRow?.staffRole || "TAILOR"} • ST-{payRow?.stitchingOrder.id.slice(-6).toUpperCase()} • {payRow?.stitchingOrder.stitchingService}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Amount (Whole Rs.)</label>
              <Input type="number" min="1" step="1" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Payment Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Reference / UTR (Optional)</label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Transaction reference" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Note (Optional)</label>
              <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Settlement note" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPayRow(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void recordPayment()} disabled={submitting}>
              {submitting ? "Saving..." : "Confirm Payout"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(historyRow)} onOpenChange={(open) => (!open ? setHistoryRow(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Payment History — ST-{historyRow?.stitchingOrder.id.slice(-6).toUpperCase()}</DialogTitle>
            <DialogDescription>
              {historyRow?.tailor.name} ({historyRow?.staffRole || "TAILOR"}) • {historyRow?.stitchingOrder.stitchingService}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60dvh] space-y-2 overflow-y-auto py-2">
            {(historyRow?.payments || []).map((p) => (
              <div key={p.id} className="rounded-lg border p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">+ Rs. {p.amount.toFixed(2)}</span>
                  <Badge variant="outline">{p.method}</Badge>
                </div>
                <p className="mt-1 text-muted-foreground">{formatDisplayDateTime(p.createdAt)}</p>
                {p.reference ? <p className="mt-0.5 font-mono">Ref: {p.reference}</p> : null}
                {p.paidByName ? <p className="mt-0.5">Paid by: {p.paidByName}</p> : null}
                {p.note ? <p className="mt-0.5 text-muted-foreground">Note: {p.note}</p> : null}
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setHistoryRow(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
