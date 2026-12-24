"use client"

import { useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DatePicker } from "@/components/ui/date-picker"
import { ResponsiveFilterModal } from "@/components/ui/responsive-filter-modal"
import { getStatusRowClass } from "@/lib/status-styles"
import { usePermissions } from "@/hooks/use-permissions"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { History, IndianRupee, MessageCircle, Receipt } from "lucide-react"
import { openWhatsAppUrl, type WhatsAppLinkItem } from "@/lib/client-whatsapp"
import { toast } from "sonner"
import { Spinner } from "@/components/ui/spinner"
import { formatDisplayDate, formatDisplayDateTime, formatDisplayTime } from "@/lib/date-format"

type PaymentEntry = {
  id: string
  amount: number
  method: string
  reference?: string | null
  note?: string | null
  paidByName?: string | null
  createdAt: string
}

type AssignmentRow = {
  id: string
  rowType: "TAILOR_ASSIGNMENT" | "CUTTER_ORDER"
  targetId: string
  tailorId: string
  tailorName: string
  tailorEmail: string
  staffRole: "TAILOR" | "CUTTER"
  orderId: string
  orderCode: string
  service: string
  customerName: string
  orderStatus: string
  totalDue: number
  paidAmount: number
  pendingAmount: number
  payoutStatus: "PENDING" | "APPROVED" | "PAID"
  assignedAt: string
  paidAt?: string | null
  payments: PaymentEntry[]
}

type TailorSummary = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: "TAILOR" | "CUTTER"
  totalAssigned: number
  completed: number
  totalPayout: number
  paid: number
  advancePaid: number
  totalPaidWithAdvance: number
  pending: number
  paymentCount: number
  lastPaidAt?: string | null
}

type PaymentHistoryRow = {
  id: string
  staffId: string
  staffName: string
  staffEmail: string
  staffRole: "TAILOR" | "CUTTER"
  paymentType: "ORDER_PAYOUT" | "ADVANCE"
  targetType: "ASSIGNMENT" | "CUTTER_ORDER" | "ADVANCE"
  targetId: string
  orderId?: string | null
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

type TailorAccountsResponse = {
  tailors: TailorSummary[]
  assignments: AssignmentRow[]
  paymentHistory: PaymentHistoryRow[]
  totals: {
    pendingPayout: number
    paidPayout: number
    totalAdvancePaid: number
    assignmentCount: number
    tailorPending?: number
    cutterPending?: number
    paymentCount?: number
  }
}

type PayDialogTarget =
  | { kind: "ORDER"; row: AssignmentRow }
  | { kind: "ADVANCE"; staff: TailorSummary }

export default function AdminTailorAccountsPage() {
  const { can } = usePermissions()
  const canPay = can("tailor_payouts", "edit") || can("tailor_payouts", "add")
  const [data, setData] = useState<TailorAccountsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TAILOR" | "CUTTER">("ALL")
  const [activeTab, setActiveTab] = useState<"ACCOUNTS" | "HISTORY">("ACCOUNTS")
  const [payoutFilter, setPayoutFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "PAID">("ALL")
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL")
  const [datePreset, setDatePreset] = useState<"ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "CUSTOM">("ALL")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false)
  const [amountInputs, setAmountInputs] = useState<Record<string, string>>({})
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [advanceInputs, setAdvanceInputs] = useState<Record<string, string>>({})

  // Pay Details Modal
  const [payDialogTarget, setPayDialogTarget] = useState<PayDialogTarget | null>(null)
  const [payModalAmount, setPayModalAmount] = useState("")
  const [payModalMethod, setPayModalMethod] = useState("CASH")
  const [payModalRef, setPayModalRef] = useState("")
  const [payModalNote, setPayModalNote] = useState("")

  // Full Payment History Modal (scoped to staff or order)
  const [historyFilter, setHistoryFilter] = useState<{
    title: string
    subtitle: string
    staffId?: string
    rowId?: string
  } | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/tailor-accounts", { cache: "no-store" })
      if (!response.ok) {
        setData(null)
        toast.error("Failed to load tailor accounts.")
        return
      }
      const payload = (await response.json()) as TailorAccountsResponse
      setData(payload)
      setAmountInputs((prev) => {
        const next = { ...prev }
        for (const row of payload.assignments) {
          if (!(row.id in next) || Number(next[row.id] || 0) > row.pendingAmount) {
            next[row.id] = row.pendingAmount > 0 ? String(Math.round(row.pendingAmount)) : ""
          }
        }
        return next
      })
      setAdvanceInputs((prev) => {
        const next = { ...prev }
        for (const tailor of payload.tailors) {
          if (!(tailor.id in next)) next[tailor.id] = ""
        }
        return next
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const uniqueOrderStatuses = useMemo(() => {
    if (!data) return []
    return Array.from(new Set(data.assignments.map((item) => item.orderStatus))).sort()
  }, [data])

  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (query.trim()) count += 1
    if (roleFilter !== "ALL") count += 1
    if (payoutFilter !== "ALL") count += 1
    if (orderStatusFilter !== "ALL") count += 1
    if (datePreset !== "ALL") count += 1
    if (datePreset === "CUSTOM" && (dateFrom || dateTo)) count += 1
    return count
  }, [query, roleFilter, payoutFilter, orderStatusFilter, datePreset, dateFrom, dateTo])

  const dateBounds = useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
    const startOfWeek = new Date(startOfToday)
    const mondayOffset = (startOfWeek.getDay() + 6) % 7
    startOfWeek.setDate(startOfWeek.getDate() - mondayOffset)
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0)
    const customFrom = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null
    const customTo = dateTo ? new Date(`${dateTo}T23:59:59`) : null

    const matchesDates = (dates: Date[]) => {
      if (datePreset === "ALL") return true
      if (datePreset === "TODAY") return dates.some((d) => d >= startOfToday && d <= endOfToday)
      if (datePreset === "THIS_WEEK") return dates.some((d) => d >= startOfWeek)
      if (datePreset === "THIS_MONTH") return dates.some((d) => d >= startOfMonth)
      if (datePreset === "CUSTOM") {
        if (customFrom && !dates.some((d) => d >= customFrom)) return false
        if (customTo && !dates.some((d) => d <= customTo)) return false
      }
      return true
    }

    return matchesDates
  }, [datePreset, dateFrom, dateTo])

  const filteredRows = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.assignments.filter((row) => {
      if (roleFilter !== "ALL" && row.staffRole !== roleFilter) return false
      const qMatch =
        q.length === 0 ||
        row.tailorName.toLowerCase().includes(q) ||
        row.tailorEmail.toLowerCase().includes(q) ||
        row.orderCode.toLowerCase().includes(q) ||
        row.service.toLowerCase().includes(q) ||
        row.customerName.toLowerCase().includes(q)
      const payoutMatch = payoutFilter === "ALL" || row.payoutStatus === payoutFilter
      const statusMatch = orderStatusFilter === "ALL" || row.orderStatus === orderStatusFilter
      const candidateDates = [new Date(row.assignedAt), ...row.payments.map((p) => new Date(p.createdAt))]
      return qMatch && payoutMatch && statusMatch && dateBounds(candidateDates)
    })
  }, [data, query, roleFilter, payoutFilter, orderStatusFilter, dateBounds])

  const filteredTailors = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.tailors.filter((tailor) => {
      if (roleFilter !== "ALL" && tailor.role !== roleFilter) return false
      if (!q) return true
      return (
        tailor.name.toLowerCase().includes(q) ||
        tailor.email.toLowerCase().includes(q) ||
        (tailor.phone || "").toLowerCase().includes(q)
      )
    })
  }, [data, query, roleFilter])

  const filteredHistory = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return (data.paymentHistory || []).filter((tx) => {
      if (roleFilter !== "ALL" && tx.staffRole !== roleFilter) return false
      const qMatch =
        q.length === 0 ||
        tx.staffName.toLowerCase().includes(q) ||
        tx.staffEmail.toLowerCase().includes(q) ||
        (tx.orderCode || "").toLowerCase().includes(q) ||
        (tx.service || "").toLowerCase().includes(q) ||
        (tx.method || "").toLowerCase().includes(q) ||
        (tx.reference || "").toLowerCase().includes(q) ||
        (tx.note || "").toLowerCase().includes(q)
      return qMatch && dateBounds([new Date(tx.createdAt)])
    })
  }, [data, query, roleFilter, dateBounds])

  const modalHistoryItems = useMemo(() => {
    if (!data || !historyFilter) return []
    return (data.paymentHistory || []).filter((tx) => {
      if (historyFilter.staffId) return tx.staffId === historyFilter.staffId
      if (historyFilter.rowId) {
        if (historyFilter.rowId.startsWith("cutter-")) {
          return tx.targetType === "CUTTER_ORDER" && tx.targetId === historyFilter.rowId.slice("cutter-".length)
        }
        return tx.targetType === "ASSIGNMENT" && tx.targetId === historyFilter.rowId
      }
      return true
    })
  }, [data, historyFilter])

  const executePayment = async (opts: {
    assignmentId?: string
    cutterOrderId?: string
    tailorId?: string
    amount: number
    method?: string
    reference?: string
    note?: string
    loadingKey: string
    successLabel: string
    resetInputKey?: { type: "order" | "advance"; id: string }
  }) => {
    if (!Number.isFinite(opts.amount) || opts.amount <= 0 || !Number.isInteger(opts.amount)) {
      toast.error("Enter a valid whole number payout amount.")
      return false
    }

    setActionLoadingId(opts.loadingKey)
    try {
      const response = await fetch("/api/admin/tailor-accounts/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId: opts.assignmentId,
          cutterOrderId: opts.cutterOrderId,
          tailorId: opts.tailorId,
          amount: opts.amount,
          method: opts.method || "CASH",
          reference: opts.reference,
          note: opts.note,
        }),
      })
      const payload = (await response.json().catch(() => ({ error: "Failed to record payout." }))) as {
        error?: string
        paidAmount?: number
        whatsappLinks?: WhatsAppLinkItem[]
      }
      if (!response.ok) {
        toast.error(payload.error || "Failed to record payout.")
        return false
      }
      const waItem = Array.isArray(payload.whatsappLinks) ? payload.whatsappLinks[0] : undefined
      toast.success(`Paid Rs. ${(payload.paidAmount || opts.amount).toFixed(2)} — ${opts.successLabel}.`, {
        duration: 10000,
        action: waItem
          ? {
              label: "Send Receipt on WhatsApp",
              onClick: () => openWhatsAppUrl(waItem.whatsappUrl, waItem.whatsappMobileUrl),
            }
          : undefined,
      })
      if (opts.resetInputKey?.type === "advance") {
        setAdvanceInputs((prev) => ({ ...prev, [opts.resetInputKey!.id]: "" }))
      }
      if (opts.resetInputKey?.type === "order") {
        setAmountInputs((prev) => ({ ...prev, [opts.resetInputKey!.id]: "" }))
      }
      await load()
      return true
    } finally {
      setActionLoadingId(null)
    }
  }

  const payAmount = async (row: AssignmentRow) => {
    const amount = Math.round(Number(amountInputs[row.id] || 0))
    if (amount > row.pendingAmount) {
      toast.error("Pay amount cannot be more than pending amount.")
      return
    }
    await executePayment({
      assignmentId: row.rowType === "TAILOR_ASSIGNMENT" ? row.targetId : undefined,
      cutterOrderId: row.rowType === "CUTTER_ORDER" ? row.targetId : undefined,
      amount,
      loadingKey: row.id,
      successLabel: `${row.tailorName} (${row.orderCode})`,
      resetInputKey: { type: "order", id: row.id },
    })
  }

  const payAdvance = async (tailor: TailorSummary) => {
    const amount = Math.round(Number(advanceInputs[tailor.id] || 0))
    await executePayment({
      tailorId: tailor.id,
      amount,
      loadingKey: `advance-${tailor.id}`,
      successLabel: `Advance to ${tailor.name}`,
      resetInputKey: { type: "advance", id: tailor.id },
    })
  }

  const openPayDetailsDialog = (target: PayDialogTarget) => {
    setPayDialogTarget(target)
    if (target.kind === "ORDER") {
      setPayModalAmount(amountInputs[target.row.id] || String(Math.round(target.row.pendingAmount)))
    } else {
      setPayModalAmount(advanceInputs[target.staff.id] || "")
    }
    setPayModalMethod("UPI")
    setPayModalRef("")
    setPayModalNote("")
  }

  const submitPayDialog = async () => {
    if (!payDialogTarget) return
    const amount = Math.round(Number(payModalAmount || 0))
    if (payDialogTarget.kind === "ORDER") {
      const row = payDialogTarget.row
      if (amount > row.pendingAmount) {
        toast.error("Pay amount cannot be more than pending amount.")
        return
      }
      const ok = await executePayment({
        assignmentId: row.rowType === "TAILOR_ASSIGNMENT" ? row.targetId : undefined,
        cutterOrderId: row.rowType === "CUTTER_ORDER" ? row.targetId : undefined,
        amount,
        method: payModalMethod,
        reference: payModalRef,
        note: payModalNote,
        loadingKey: `modal-${row.id}`,
        successLabel: `${row.tailorName} (${row.orderCode})`,
        resetInputKey: { type: "order", id: row.id },
      })
      if (ok) setPayDialogTarget(null)
    } else {
      const staff = payDialogTarget.staff
      const ok = await executePayment({
        tailorId: staff.id,
        amount,
        method: payModalMethod,
        reference: payModalRef,
        note: payModalNote,
        loadingKey: `modal-adv-${staff.id}`,
        successLabel: `Advance to ${staff.name}`,
        resetInputKey: { type: "advance", id: staff.id },
      })
      if (ok) setPayDialogTarget(null)
    }
  }

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Staff Settlements & Ledger</p>
          <h1 className="text-2xl font-bold md:text-3xl">Tailor &amp; Cutter Accounts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track order payouts, advance payments, and complete payment history for both Tailors and Cutters.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={activeTab === "ACCOUNTS" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab("ACCOUNTS")}
          >
            <IndianRupee className="mr-1.5 h-4 w-4" />
            Balances &amp; Payouts
          </Button>
          <Button
            type="button"
            variant={activeTab === "HISTORY" ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveTab("HISTORY")}
          >
            <History className="mr-1.5 h-4 w-4" />
            Full Payment History ({filteredHistory.length})
          </Button>
        </div>
      </div>

      {loading ? (
        <Card className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-5 w-full" />
          ))}
        </Card>
      ) : null}

      {!loading && !data ? (
        <Card className="p-0">
          <Empty className="border-0 p-10">
            <EmptyHeader>
              <EmptyTitle>No tailor or cutter accounts found</EmptyTitle>
              <EmptyDescription>Once tailors or cutters work on orders, payout accounts will appear here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Pending To Pay</p>
              <p className="mt-1 text-xl font-semibold">Rs. {data.totals.pendingPayout.toFixed(2)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Tailors: Rs. {(data.totals.tailorPending || 0).toFixed(0)} • Cutters: Rs. {(data.totals.cutterPending || 0).toFixed(0)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Total Paid</p>
              <p className="mt-1 text-xl font-semibold">Rs. {data.totals.paidPayout.toFixed(2)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{data.totals.paymentCount || 0} recorded transactions</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Advance Paid</p>
              <p className="mt-1 text-xl font-semibold">Rs. {data.totals.totalAdvancePaid.toFixed(2)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Across Tailors &amp; Cutters</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Total Jobs Tracked</p>
              <p className="mt-1 text-xl font-semibold">{data.totals.assignmentCount}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{data.tailors.length} staff accounts</p>
            </Card>
          </div>

          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["ALL", "TAILOR", "CUTTER"] as const).map((role) => (
                  <Button
                    key={role}
                    type="button"
                    size="sm"
                    variant={roleFilter === role ? "default" : "outline"}
                    onClick={() => setRoleFilter(role)}
                  >
                    {role === "ALL" ? "All Staff" : role === "TAILOR" ? "Tailors" : "Cutters"}
                  </Button>
                ))}
              </div>
              <div className="text-sm text-muted-foreground whitespace-nowrap">
                Showing: <span className="font-medium text-foreground">{activeTab === "HISTORY" ? `${filteredHistory.length} payments` : `${filteredRows.length} jobs`}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tailor, cutter, order code, service, method, note..."
                className="w-full lg:max-w-2xl"
              />
              <Button type="button" variant="outline" onClick={() => setIsFilterModalOpen((prev) => !prev)}>
                Filters
                {activeFiltersCount > 0 ? (
                  <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs text-primary-foreground">
                    {activeFiltersCount}
                  </span>
                ) : null}
              </Button>
              {activeFiltersCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setQuery("")
                    setRoleFilter("ALL")
                    setPayoutFilter("ALL")
                    setOrderStatusFilter("ALL")
                    setDatePreset("ALL")
                    setDateFrom("")
                    setDateTo("")
                  }}
                >
                  Clear
                </Button>
              ) : null}
            </div>

            <ResponsiveFilterModal
              open={isFilterModalOpen}
              onOpenChange={setIsFilterModalOpen}
              title="Tailor & Cutter Account Filters"
              footer={
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRoleFilter("ALL")
                      setPayoutFilter("ALL")
                      setOrderStatusFilter("ALL")
                      setDatePreset("ALL")
                      setDateFrom("")
                      setDateTo("")
                    }}
                  >
                    Clear
                  </Button>
                  <Button type="button" size="sm" onClick={() => setIsFilterModalOpen(false)}>
                    Done
                  </Button>
                </>
              }
            >
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Staff Role</p>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value as "ALL" | "TAILOR" | "CUTTER")}
                >
                  <option value="ALL">All (Tailors &amp; Cutters)</option>
                  <option value="TAILOR">Tailors Only</option>
                  <option value="CUTTER">Cutters Only</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Payout Status</p>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={payoutFilter}
                  onChange={(event) => setPayoutFilter(event.target.value as "ALL" | "PENDING" | "APPROVED" | "PAID")}
                >
                  <option value="ALL">All Payout Status</option>
                  <option value="PENDING">PENDING</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="PAID">PAID</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Order Status</p>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={orderStatusFilter}
                  onChange={(event) => setOrderStatusFilter(event.target.value)}
                >
                  <option value="ALL">All Order Status</option>
                  {uniqueOrderStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Date Filter</p>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={datePreset}
                  onChange={(event) => setDatePreset(event.target.value as "ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "CUSTOM")}
                >
                  <option value="ALL">All Dates</option>
                  <option value="TODAY">Today</option>
                  <option value="THIS_WEEK">This Week</option>
                  <option value="THIS_MONTH">This Month</option>
                  <option value="CUSTOM">Custom Range</option>
                </select>
              </div>
              {datePreset === "CUSTOM" ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Custom Date Range</p>
                  <div className="grid grid-cols-2 gap-2">
                    <DatePicker value={dateFrom} onChange={setDateFrom} placeholder="From date" />
                    <DatePicker value={dateTo} onChange={setDateTo} placeholder="To date" />
                  </div>
                </div>
              ) : null}
            </ResponsiveFilterModal>
          </Card>

          {activeTab === "ACCOUNTS" ? (
            <>
              <Card className="space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">Staff Balances &amp; Advance Payment (Tailors &amp; Cutters)</h2>
                  <p className="text-xs text-muted-foreground">Click History to view every order payout &amp; advance transaction</p>
                </div>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40">
                      <tr>
                        <th className="px-3 py-2 text-left">Staff</th>
                        <th className="px-3 py-2 text-left">Role</th>
                        <th className="px-3 py-2 text-right">Jobs</th>
                        <th className="px-3 py-2 text-right">Earned</th>
                        <th className="px-3 py-2 text-right">Order Paid</th>
                        <th className="px-3 py-2 text-right">Advance</th>
                        <th className="px-3 py-2 text-right">Pending</th>
                        <th className="px-3 py-2 text-left">Pay Advance</th>
                        <th className="px-3 py-2 text-left">History</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTailors.map((tailor) => (
                        <tr key={tailor.id} className="border-t">
                          <td className="px-3 py-2">
                            <p className="font-medium">{tailor.name}</p>
                            <p className="text-xs text-muted-foreground">{tailor.email}</p>
                          </td>
                          <td className="px-3 py-2">
                            <Badge variant={tailor.role === "CUTTER" ? "outline" : "secondary"}>{tailor.role}</Badge>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {tailor.completed}/{tailor.totalAssigned}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">Rs. {tailor.totalPayout.toFixed(2)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">Rs. {tailor.paid.toFixed(2)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">Rs. {tailor.advancePaid.toFixed(2)}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">Rs. {tailor.pending.toFixed(2)}</td>
                          <td className="px-3 py-2">
                            {canPay ? (
                              <div className="flex min-w-[230px] items-center gap-1.5">
                                <Input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={advanceInputs[tailor.id] ?? ""}
                                  onChange={(event) =>
                                    setAdvanceInputs((prev) => ({ ...prev, [tailor.id]: event.target.value }))
                                  }
                                  placeholder="Advance Rs."
                                  className="h-8"
                                />
                                <Button
                                  size="sm"
                                  onClick={() => void payAdvance(tailor)}
                                  disabled={actionLoadingId === `advance-${tailor.id}`}
                                >
                                  {actionLoadingId === `advance-${tailor.id}` ? (
                                    <Spinner className="h-3.5 w-3.5" />
                                  ) : (
                                    "Pay"
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openPayDetailsDialog({ kind: "ADVANCE", staff: tailor })}
                                  title="Pay with method, reference & note"
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">View only</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setHistoryFilter({
                                  title: `${tailor.name} — Payment History`,
                                  subtitle: `${tailor.role} • Total Paid: Rs. ${tailor.totalPaidWithAdvance.toFixed(2)} • Pending: Rs. ${tailor.pending.toFixed(2)}`,
                                  staffId: tailor.id,
                                })
                              }
                            >
                              <History className="mr-1 h-3.5 w-3.5" />
                              {tailor.paymentCount}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="space-y-4 p-4">
                <h2 className="text-lg font-semibold">Order-Wise Payout Management (Tailors &amp; Cutters)</h2>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40">
                      <tr>
                        <th className="px-3 py-2 text-left">Staff</th>
                        <th className="px-3 py-2 text-left">Order</th>
                        <th className="px-3 py-2 text-left">Status</th>
                        <th className="px-3 py-2 text-right">Total Due</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-right">Pending</th>
                        <th className="px-3 py-2 text-left">Pay Amount</th>
                        <th className="px-3 py-2 text-left">Payment History</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                            No payout jobs match your current filters.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row) => {
                          const lastPayment = row.payments[0]
                          return (
                            <tr key={row.id} className={`border-t ${getStatusRowClass(row.payoutStatus)}`}>
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-medium">{row.tailorName}</p>
                                  <Badge variant={row.staffRole === "CUTTER" ? "outline" : "secondary"} className="text-[10px]">
                                    {row.staffRole}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">{row.tailorEmail}</p>
                              </td>
                              <td className="px-3 py-2">
                                <p className="font-mono text-xs font-semibold">{row.orderCode}</p>
                                <p className="text-xs text-muted-foreground">{row.service}</p>
                                <p className="text-[11px] text-muted-foreground">Client: {row.customerName}</p>
                              </td>
                              <td className="px-3 py-2">
                                <Badge variant="secondary">{row.orderStatus}</Badge>
                                <div className="mt-1">
                                  <Badge variant={row.payoutStatus === "PAID" ? "default" : "secondary"}>{row.payoutStatus}</Badge>
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">Rs. {row.totalDue.toFixed(2)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">Rs. {row.paidAmount.toFixed(2)}</td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums">Rs. {row.pendingAmount.toFixed(2)}</td>
                              <td className="px-3 py-2">
                                {canPay ? (
                                  <div className="flex min-w-[230px] items-center gap-1.5">
                                    <Input
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={amountInputs[row.id] ?? ""}
                                      onChange={(event) =>
                                        setAmountInputs((prev) => ({ ...prev, [row.id]: event.target.value }))
                                      }
                                      className="h-8"
                                    />
                                    <Button
                                      size="sm"
                                      disabled={row.pendingAmount <= 0 || actionLoadingId === row.id}
                                      onClick={() => void payAmount(row)}
                                    >
                                      {actionLoadingId === row.id ? <Spinner className="h-3.5 w-3.5" /> : "Pay"}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={row.pendingAmount <= 0}
                                      onClick={() => openPayDetailsDialog({ kind: "ORDER", row })}
                                      title="Pay with method, reference & note"
                                    >
                                      <Receipt className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-muted-foreground">View only</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <div className="flex flex-col items-start gap-1">
                                  {lastPayment ? (
                                    <span className="text-xs text-muted-foreground">
                                      {formatDisplayDate(lastPayment.createdAt)} • Rs. {lastPayment.amount.toFixed(0)} ({lastPayment.method})
                                    </span>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">No payments yet</span>
                                  )}
                                  {row.payments.length > 0 ? (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 px-2 text-xs text-accent dark:text-primary"
                                      onClick={() =>
                                        setHistoryFilter({
                                          title: `${row.orderCode} (${row.staffRole}) — Payment History`,
                                          subtitle: `${row.tailorName} • ${row.service} • Due Rs. ${row.totalDue.toFixed(2)}`,
                                          rowId: row.id,
                                        })
                                      }
                                    >
                                      View all {row.payments.length} payment{row.payments.length > 1 ? "s" : ""}
                                    </Button>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          ) : (
            <Card className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Complete Payment Ledger ({filteredHistory.length})</h2>
                <p className="text-xs text-muted-foreground">Every payout &amp; advance transaction with date, amount, balance &amp; method</p>
              </div>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40">
                    <tr>
                      <th className="px-3 py-2 text-left">Date &amp; Time</th>
                      <th className="px-3 py-2 text-left">Recipient</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Order / Service</th>
                      <th className="px-3 py-2 text-right">Amount Paid</th>
                      <th className="px-3 py-2 text-left">Order Balance After</th>
                      <th className="px-3 py-2 text-left">Method &amp; Ref</th>
                      <th className="px-3 py-2 text-left">Paid By / Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                          No recorded payout transactions yet.
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((tx) => (
                        <tr key={tx.id} className="border-t">
                          <td className="px-3 py-2 text-xs whitespace-nowrap">
                            <p className="font-medium">{formatDisplayDate(tx.createdAt)}</p>
                            <p className="text-muted-foreground">{formatDisplayTime(tx.createdAt)}</p>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium">{tx.staffName}</span>
                              <Badge variant={tx.staffRole === "CUTTER" ? "outline" : "secondary"} className="text-[10px]">
                                {tx.staffRole}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">{tx.staffEmail}</p>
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
                                {tx.customerName ? <p className="text-[11px] text-muted-foreground">Client: {tx.customerName}</p> : null}
                              </>
                            ) : (
                              <span className="text-xs text-muted-foreground">Advance Settlement</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            + Rs. {tx.amount.toFixed(2)}
                          </td>
                          <td className="px-3 py-2 text-xs tabular-nums">
                            {tx.orderTotalDue !== null && tx.orderTotalDue !== undefined ? (
                              <div>
                                <p>Paid: Rs. {(tx.orderPaidAfter || 0).toFixed(0)} / Rs. {tx.orderTotalDue.toFixed(0)}</p>
                                <p className="text-muted-foreground">Remaining: Rs. {(tx.orderPendingAfter || 0).toFixed(0)}</p>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">Advance Balance Credit</span>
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
          )}
        </>
      ) : null}

      {/* Payment Details Modal */}
      <Dialog open={Boolean(payDialogTarget)} onOpenChange={(open) => (!open ? setPayDialogTarget(null) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {payDialogTarget?.kind === "ORDER"
                ? `Record Payout — ${payDialogTarget.row.orderCode}`
                : `Pay Advance — ${payDialogTarget?.staff.name || ""}`}
            </DialogTitle>
            <DialogDescription>
              {payDialogTarget?.kind === "ORDER"
                ? `${payDialogTarget.row.tailorName} (${payDialogTarget.row.staffRole}) • ${payDialogTarget.row.service} • Pending Rs. ${payDialogTarget.row.pendingAmount.toFixed(2)}`
                : `${payDialogTarget?.staff.role || ""} • Current Pending Rs. ${(payDialogTarget?.staff.pending || 0).toFixed(2)}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Amount (Whole Rs.)</label>
              <Input
                type="number"
                min="1"
                step="1"
                value={payModalAmount}
                onChange={(e) => setPayModalAmount(e.target.value)}
                placeholder="Enter amount"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Payment Method</label>
              <select
                value={payModalMethod}
                onChange={(e) => setPayModalMethod(e.target.value)}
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
              <Input
                value={payModalRef}
                onChange={(e) => setPayModalRef(e.target.value)}
                placeholder="UPI Ref / Transaction ID"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Note / Remark (Optional)</label>
              <Input
                value={payModalNote}
                onChange={(e) => setPayModalNote(e.target.value)}
                placeholder="e.g. Weekly settlement or part payment"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPayDialogTarget(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submitPayDialog()} disabled={Boolean(actionLoadingId)}>
              {actionLoadingId ? "Saving..." : "Confirm Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scoped Full Payment History Modal */}
      <Dialog open={Boolean(historyFilter)} onOpenChange={(open) => (!open ? setHistoryFilter(null) : undefined)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{historyFilter?.title}</DialogTitle>
            <DialogDescription>{historyFilter?.subtitle}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60dvh] space-y-2.5 overflow-y-auto py-2">
            {modalHistoryItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              modalHistoryItems.map((tx) => (
                <div key={tx.id} className="rounded-xl border border-border bg-card p-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={tx.paymentType === "ADVANCE" ? "outline" : "default"}>
                        {tx.paymentType === "ADVANCE" ? "Advance" : "Order Payout"}
                      </Badge>
                      {tx.orderCode ? <span className="font-mono text-xs font-semibold">{tx.orderCode}</span> : null}
                      {tx.service ? <span className="text-xs text-muted-foreground">{tx.service}</span> : null}
                    </div>
                    <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      + Rs. {tx.amount.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {formatDisplayDateTime(tx.createdAt)}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {tx.method}
                      </Badge>
                      {tx.reference ? <span className="font-mono">Ref: {tx.reference}</span> : null}
                      {tx.paidByName ? <span>By {tx.paidByName}</span> : null}
                    </div>
                  </div>
                  {tx.orderTotalDue !== null && tx.orderTotalDue !== undefined ? (
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      Order Progress: Paid Rs. {(tx.orderPaidAfter || 0).toFixed(0)} of Rs. {tx.orderTotalDue.toFixed(0)} • Pending: Rs. {(tx.orderPendingAfter || 0).toFixed(0)}
                    </p>
                  ) : null}
                  {tx.note ? <p className="mt-1 text-xs text-foreground/85">Note: {tx.note}</p> : null}
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setHistoryFilter(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
