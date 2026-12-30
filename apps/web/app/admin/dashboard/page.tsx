"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DatePicker } from "@/components/ui/date-picker"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FeedbackToasts } from "@/components/admin/feedback-toasts"
import { ResponsiveFilterModal } from "@/components/ui/responsive-filter-modal"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import { ArrowDownRight, ArrowUpRight, DollarSign, Package, Scissors, SlidersHorizontal, TrendingUp, UserPlus, Users } from "lucide-react"
import { AddCustomerSheet } from "@/components/admin/add-customer-sheet"
import { usePermissions } from "@/hooks/use-permissions"
import { toast } from "sonner"

type DashboardData = {
  metrics: {
    totalRevenue: number
    totalOrders: number
    totalUsers: number
    completionRate: number
    revenueChange: number
    ordersChange: number
    usersChange: number
  }
  summary: {
    activeTailors: number
    pendingTailorPayout: number
    cutterPendingPayout?: number
    tailorOnlyPendingPayout?: number
    paidStaffPayout?: number
    activeProducts: number
    publishedBlogs: number
    approvedReviews: number
    fabricFinance?: {
      realizedRevenue: number
      catalogRevenue: number
      netAdjustment: number
      realizedProfit: number
    }
  }
  charts: {
    revenueTrend: Array<{ month: string; revenue: number; orders: number }>
    orderStatusData: Array<{ name: string; value: number; fill: string }>
    fabricStockByFabric: Array<{ fabricId: string; fabricName: string; clothType: string; stockMeters: number; inventoryValue: number }>
    fabricRateByType: Array<{
      fabricName: string
      clothType: string
      avgBuyRate: number
      avgSellRate: number
      actualSellRate?: number
      soldMeters?: number
      netAdjustment?: number
      marginPercent: number
    }>
    workshopPipeline?: Array<{ stage: string; count: number; fill: string }>
    payoutBreakdown?: Array<{ role: string; amount: number }>
  }
  filters: {
    dateRange: string
    customFrom: string
    customTo: string
    orderSource: string
    orderStatus: string
    fabricType: string
    fabricStatus: string
  }
  filterOptions: {
    orderStatus: string[]
    fabricTypes: string[]
    dateRanges: string[]
  }
}

export default function AdminDashboard() {
  const { can } = usePermissions()
  const canAddCustomer = can("users", "add")
  const canBookCustomOrder = can("custom_orders", "add")
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [dateRangeFilter, setDateRangeFilter] = useState("LAST_6_MONTHS")
  const [customFromDate, setCustomFromDate] = useState("")
  const [customToDate, setCustomToDate] = useState("")
  const [orderSourceFilter, setOrderSourceFilter] = useState("ALL")
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL")
  const [fabricTypeFilter, setFabricTypeFilter] = useState("ALL")
  const [fabricStatusFilter, setFabricStatusFilter] = useState("ALL")
  const [filtersOpen, setFiltersOpen] = useState(false)

  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (dateRangeFilter !== "LAST_6_MONTHS") count += 1
    if (orderSourceFilter !== "ALL") count += 1
    if (orderStatusFilter !== "ALL") count += 1
    if (fabricTypeFilter !== "ALL") count += 1
    if (fabricStatusFilter !== "ALL") count += 1
    return count
  }, [dateRangeFilter, orderSourceFilter, orderStatusFilter, fabricTypeFilter, fabricStatusFilter])

  const resetFilters = () => {
    setDateRangeFilter("LAST_6_MONTHS")
    setCustomFromDate("")
    setCustomToDate("")
    setOrderSourceFilter("ALL")
    setOrderStatusFilter("ALL")
    setFabricTypeFilter("ALL")
    setFabricStatusFilter("ALL")
  }

  useEffect(() => {
    const loadDashboard = async () => {
      setLoading(true)
      setError("")
      try {
        const query = new URLSearchParams()
        query.set("dateRange", dateRangeFilter)
        if (dateRangeFilter === "CUSTOM") {
          if (customFromDate) query.set("customFrom", customFromDate)
          if (customToDate) query.set("customTo", customToDate)
        }
        query.set("orderSource", orderSourceFilter)
        query.set("orderStatus", orderStatusFilter)
        query.set("fabricType", fabricTypeFilter)
        query.set("fabricStatus", fabricStatusFilter)
        const response = await fetch(`/api/admin/dashboard?${query.toString()}`, { cache: "no-store" })
        if (!response.ok) {
          const payload = await response.json().catch(() => ({ error: "Failed to load dashboard data." }))
          setError(payload.error || "Failed to load dashboard data.")
          return
        }
        setData((await response.json()) as DashboardData)
      } catch {
        setError("Failed to load dashboard data.")
      } finally {
        setLoading(false)
      }
    }

    void loadDashboard()
  }, [dateRangeFilter, customFromDate, customToDate, orderSourceFilter, orderStatusFilter, fabricTypeFilter, fabricStatusFilter])

  const metrics = useMemo(() => {
    if (!data) return []
    return [
      {
        label: "Total revenue",
        value: `Rs. ${Math.round(data.metrics.totalRevenue).toLocaleString("en-IN")}`,
        icon: DollarSign,
        delta: data.metrics.revenueChange,
        note: "vs previous period",
        accent: true,
      },
      {
        label: "Total orders",
        value: data.metrics.totalOrders.toLocaleString("en-IN"),
        icon: Package,
        delta: data.metrics.ordersChange,
        note: "vs previous period",
        accent: false,
      },
      {
        label: "Total users",
        value: data.metrics.totalUsers.toLocaleString("en-IN"),
        icon: Users,
        delta: data.metrics.usersChange,
        note: "vs previous period",
        accent: false,
      },
      {
        label: "Completion rate",
        value: `${data.metrics.completionRate.toFixed(1)}%`,
        icon: TrendingUp,
        delta: null as number | null,
        note: "Based on order status",
        accent: false,
      },
    ]
  }, [data])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 md:p-8">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Atelier overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">Account & operations summary across custom stitching and store orders.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAddCustomer ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setAddCustomerOpen(true)}>
              <UserPlus className="mr-1.5 h-4 w-4" />
              Add Customer
            </Button>
          ) : null}
          {canBookCustomOrder ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/custom-orders/create">
                <Scissors className="mr-1.5 h-4 w-4" />
                Book Order
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/ready-made-orders">Store Orders</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/admin/custom-orders">
              <Scissors className="mr-1.5 h-4 w-4" />
              Custom Orders
            </Link>
          </Button>
        </div>
      </div>

      <FeedbackToasts error={error} />

      {/* Compact Toolbar + Collapsible Filter Drawer */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">Account summary</p>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={dateRangeFilter} onValueChange={setDateRangeFilter}>
              <SelectTrigger id="dashboard-date-range" aria-label="Date range" size="sm" className="w-[148px] text-xs">
                <SelectValue placeholder="Date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="TODAY">Today</SelectItem>
                <SelectItem value="YESTERDAY">Yesterday</SelectItem>
                <SelectItem value="THIS_WEEK">This Week</SelectItem>
                <SelectItem value="LAST_WEEK">Last Week</SelectItem>
                <SelectItem value="THIS_MONTH">This Month</SelectItem>
                <SelectItem value="LAST_MONTH">Last Month</SelectItem>
                <SelectItem value="LAST_3_MONTHS">Last 3 Months</SelectItem>
                <SelectItem value="LAST_6_MONTHS">Last 6 Months</SelectItem>
                <SelectItem value="LAST_YEAR">Last Year</SelectItem>
                <SelectItem value="CUSTOM">Custom</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setFiltersOpen((prev) => !prev)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFiltersCount > 0 ? (
                <Badge className="ml-0.5 h-4 min-w-4 px-1 text-[10px]">{activeFiltersCount}</Badge>
              ) : null}
            </Button>

            {activeFiltersCount > 0 ? (
              <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={resetFilters}>
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        <ResponsiveFilterModal
          open={filtersOpen || dateRangeFilter === "CUSTOM"}
          onOpenChange={setFiltersOpen}
          title="Filter Overview"
          footer={
            activeFiltersCount > 0 ? (
              <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                Reset
              </Button>
            ) : null
          }
        >
          {dateRangeFilter === "CUSTOM" ? (
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Custom date range</label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DatePicker value={customFromDate} onChange={setCustomFromDate} placeholder="From date" />
                <DatePicker value={customToDate} onChange={setCustomToDate} placeholder="To date" />
              </div>
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor="dashboard-order-source" className="text-xs font-medium text-muted-foreground">
              Order source
            </label>
            <Select value={orderSourceFilter} onValueChange={setOrderSourceFilter}>
              <SelectTrigger id="dashboard-order-source" size="sm" className="w-full text-sm">
                <SelectValue placeholder="All" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="READY_MADE">Ready-Made</SelectItem>
                <SelectItem value="CUSTOM">Custom Stitching</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="dashboard-order-status" className="text-xs font-medium text-muted-foreground">
              Order status
            </label>
            <Select value={orderStatusFilter} onValueChange={setOrderStatusFilter}>
              <SelectTrigger id="dashboard-order-status" size="sm" className="w-full text-sm">
                <SelectValue placeholder="ALL" />
              </SelectTrigger>
              <SelectContent>
                {(data?.filterOptions.orderStatus || ["ALL"]).map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="dashboard-fabric-type" className="text-xs font-medium text-muted-foreground">
              Fabric type
            </label>
            <Select value={fabricTypeFilter} onValueChange={setFabricTypeFilter}>
              <SelectTrigger id="dashboard-fabric-type" size="sm" className="w-full text-sm">
                <SelectValue placeholder="ALL" />
              </SelectTrigger>
              <SelectContent>
                {(data?.filterOptions.fabricTypes || ["ALL"]).map((fabricType) => (
                  <SelectItem key={fabricType} value={fabricType}>
                    {fabricType}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="dashboard-fabric-status" className="text-xs font-medium text-muted-foreground">
              Fabric status
            </label>
            <Select value={fabricStatusFilter} onValueChange={setFabricStatusFilter}>
              <SelectTrigger id="dashboard-fabric-status" size="sm" className="w-full text-sm">
                <SelectValue placeholder="All" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </ResponsiveFilterModal>
      </div>

      {/* Unified Divided 4-Column Metric Strip */}
      {loading ? (
        <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3 p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
          {metrics.map((metric) => {
            const Icon = metric.icon
            const isPositive = metric.delta !== null && metric.delta >= 0
            return (
              <div key={metric.label} className="p-5 transition-colors hover:bg-muted/20">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-medium">{metric.label}</span>
                  <Icon className="h-4 w-4 opacity-75" />
                </div>
                <p
                  className={`mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl ${
                    metric.accent ? "text-accent dark:text-primary" : "text-foreground"
                  }`}
                >
                  {metric.value}
                </p>
                <div className="mt-2 flex items-center gap-1.5 text-xs">
                  {metric.delta !== null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 font-medium tabular-nums ${
                        isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {isPositive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                      {Math.abs(metric.delta).toFixed(1)}%
                    </span>
                  ) : null}
                  <span className="text-muted-foreground">{metric.note}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Secondary Operational Strip */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-2 h-6 w-20" />
            </Card>
          ))}
        </div>
      ) : data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <div className="rounded-xl border border-border bg-card/70 px-4 py-3.5">
            <p className="text-xs text-muted-foreground">Active tailors</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{data.summary.activeTailors}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-4 py-3.5">
            <p className="text-xs text-muted-foreground">Pending tailor payout</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">Rs. {data.summary.pendingTailorPayout.toFixed(0)}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-4 py-3.5">
            <p className="text-xs text-muted-foreground">Active products</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{data.summary.activeProducts}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-4 py-3.5">
            <p className="text-xs text-muted-foreground">Published blogs</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{data.summary.publishedBlogs}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-4 py-3.5">
            <p className="text-xs text-muted-foreground">Approved reviews</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{data.summary.approvedReviews}</p>
          </div>
        </div>
      ) : null}

      {/* Main Charts Row (Asymmetric Split matching screenshot) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-[1.45fr_1fr]">
          <Card className="space-y-4 p-6">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-[300px] w-full rounded-lg" />
          </Card>
          <Card className="space-y-4 p-6">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-[300px] w-full rounded-lg" />
          </Card>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-[1.45fr_1fr]">
            <Card className="p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Revenue flow</h2>
                  <p className="text-xs text-muted-foreground">Monthly gross order value</p>
                </div>
                <Badge variant="outline" className="text-xs font-medium">
                  Rs. {Math.round(data?.metrics.totalRevenue || 0).toLocaleString("en-IN")}
                </Badge>
              </div>
              <ResponsiveContainer width="100%" height={290}>
                <AreaChart data={data?.charts.revenueTrend || []}>
                  <defs>
                    <linearGradient id="revenueAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--popover-foreground)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revenueAreaFill)"
                    name="Revenue (Rs.)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold">Order status</h2>
                  <p className="text-xs text-muted-foreground">Distribution across stages</p>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie
                    data={data?.charts.orderStatusData || []}
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {(data?.charts.orderStatusData || []).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--popover-foreground)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 flex flex-wrap gap-2">
                {(data?.charts.orderStatusData || [])
                  .filter((item) => item.value > 0)
                  .map((item) => (
                    <Badge key={item.name} variant="outline" className="gap-1.5 text-xs">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.fill }} />
                      {item.name}: {item.value}
                    </Badge>
                  ))}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Custom Production Pipeline</h2>
                  <p className="text-xs text-muted-foreground">Cutter to tailor live stage counts</p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/admin/custom-orders">View Queue</Link>
                </Button>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data?.charts.workshopPipeline || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="stage" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--popover-foreground)",
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Garments">
                    {(data?.charts.workshopPipeline || []).map((entry, idx) => (
                      <Cell key={`pipe-${idx}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Tailor &amp; Cutter Payouts</h2>
                  <p className="text-xs text-muted-foreground">Pending vs settled workshop wages (Rs.)</p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/admin/tailor-accounts">Settle Payouts</Link>
                </Button>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data?.charts.payoutBreakdown || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="role" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--popover-foreground)",
                    }}
                  />
                  <Bar dataKey="amount" fill="var(--chart-1)" radius={[6, 6, 0, 0]} name="Amount (Rs.)" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <Card className="p-5 sm:p-6">
            <h2 className="mb-5 text-base font-semibold">Monthly orders</h2>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data?.charts.revenueTrend || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    borderColor: "var(--border)",
                    borderRadius: "0.75rem",
                    color: "var(--popover-foreground)",
                  }}
                />
                <Legend />
                <Bar dataKey="orders" fill="var(--chart-3)" radius={[6, 6, 0, 0]} name="Orders" />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <h2 className="mb-5 text-base font-semibold">Fabric stock (meters)</h2>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data?.charts.fabricStockByFabric || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="fabricName" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--popover-foreground)",
                    }}
                  />
                  <Legend />
                  <Bar dataKey="stockMeters" fill="var(--chart-1)" radius={[6, 6, 0, 0]} name="Stock (m)" />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Fabric buy vs sell rates</h2>
                {data?.summary.fabricFinance ? (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <Badge variant="outline">
                      Realized: Rs. {Math.round(data.summary.fabricFinance.realizedRevenue).toLocaleString("en-IN")}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={
                        data.summary.fabricFinance.netAdjustment < 0
                          ? "border-amber-500/40 text-amber-700"
                          : data.summary.fabricFinance.netAdjustment > 0
                            ? "border-emerald-500/40 text-emerald-700"
                            : ""
                      }
                    >
                      Admin Adj: {data.summary.fabricFinance.netAdjustment >= 0 ? "+" : ""}
                      Rs. {Math.round(data.summary.fabricFinance.netAdjustment).toLocaleString("en-IN")}
                    </Badge>
                  </div>
                ) : null}
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={data?.charts.fabricRateByType || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="fabricName" stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--popover)",
                      borderColor: "var(--border)",
                      borderRadius: "0.75rem",
                      color: "var(--popover-foreground)",
                    }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="avgBuyRate" stroke="var(--chart-2)" strokeDasharray="4 4" strokeWidth={2} name="Avg Buy Rate" />
                  <Line type="monotone" dataKey="avgSellRate" stroke="var(--chart-3)" strokeWidth={2} name="Catalog Sell Rate" />
                  <Line type="monotone" dataKey="actualSellRate" stroke="var(--chart-1)" strokeWidth={2.5} name="Actual Avg Sell Rate" />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </div>
        </>
      )}

      <AddCustomerSheet
        open={addCustomerOpen}
        onOpenChange={setAddCustomerOpen}
        onCreated={(result) => {
          if (result.action === "save") {
            toast.success(`${result.user.name} added. You can now book an order anytime.`)
          }
        }}
      />
    </div>
  )
}
