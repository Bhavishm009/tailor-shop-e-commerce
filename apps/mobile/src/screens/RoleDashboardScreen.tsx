import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg"
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Download,
  FileText,
  Fingerprint,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  QrCode,
  Ruler,
  Scissors,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Star,
  Store,
  Sun,
  User,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react-native"
import {
  getResolvedRoleNavItems,
  MODULE_LABELS,
  normalizeMobileRoles,
  ROLE_WORKSPACE_TITLES,
  type RoleNavKey,
} from "../config/roles"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useNotificationsAndUpdate } from "../context/NotificationAndUpdateContext"
import { BrandLogoMark } from "../components/BrandLogoMark"
import { AnimatedPressable, FadeSlideView, PulseDot } from "../components/Motion"
import { SwipeableBottomSheet } from "../components/SwipeableBottomSheet"
import { MobileQrScannerModal } from "../components/MobileQrScannerModal"
import {
  FilterChipGroup,
  FilterDatePresetSection,
  MobileFilterSheet,
  MobileFilterTriggerButton,
} from "../components/MobileFilterSheet"
import {
  MobileMessageOutboxSheet,
  OutboxHeaderButton,
  OutboxListContent,
  useMessageOutbox,
} from "../components/MobileMessageOutbox"
import { RoleOrdersPanel } from "../components/role/RoleOrdersPanel"
import { RoleCatalogAndContentPanel } from "../components/role/RoleCatalogAndContentPanel"
import { RolePeopleAndPermissionsPanel } from "../components/role/RolePeopleAndPermissionsPanel"
import { RoleFinanceAndCarePanel } from "../components/role/RoleFinanceAndCarePanel"
import {
  type PendingOrderCustomer,
  type RolePanelContext,
  type TopSubHeaderState,
  TopSubHeaderSetterContext,
} from "../components/role/roleShared"

type MetricCard = {
  label: string
  value: string
  targetKey?: RoleNavKey
}

type TrendPoint = {
  month: string
  revenue: number
  orders: number
}

type PipelineStage = {
  label?: string
  stage?: string
  count: number
  fill?: string
}

type PayoutBreakdownItem = {
  label?: string
  role?: string
  amount: number
}

type TailorMonthlyPoint = {
  month: string
  earnings: number
  orders: number
}

const DRAWER_WIDTH = 276

function getNavIcon(key: RoleNavKey) {
  switch (key) {
    case "dashboard":
      return BarChart3
    case "users":
      return Users
    case "roles":
      return ShieldCheck
    case "permissions":
      return KeyRound
    case "products":
      return Package
    case "product_masters":
      return Layers
    case "blogs":
      return FileText
    case "orders":
      return Package
    case "custom_orders":
      return Scissors
    case "chats":
      return MessageSquare
    case "tailor_accounts":
      return Wallet
    case "earnings":
      return DollarSign
    case "stitching_services":
      return Scissors
    case "fabrics":
      return Layers
    case "reviews":
      return Star
    case "message_outbox":
      return Send
    case "notifications":
      return Bell
    case "settings":
      return Settings
    case "measurements":
      return Ruler
    case "complaints":
      return AlertTriangle
    case "profile":
      return User
  }
}

export function RoleDashboardScreen({
  onViewStorefront,
  onLoggedOut,
}: {
  onViewStorefront: () => void
  onLoggedOut: () => void
}) {
  const insets = useSafeAreaInsets()
  const { tokens, isDark, toggleTheme, refreshAppearance, apiBaseUrl } = useMobileTheme()
  const { user, permissions, can, refreshPermissions, logout, authFetch, biometricSupported, biometricEnabled, toggleBiometrics } = useAuth()
  const {
    availableUpdate,
    showUpdateModal,
    checkForUpdates,
    checkingUpdate,
    currentVersionName,
    updateError,
  } = useNotificationsAndUpdate()

  const [drawerMounted, setDrawerMounted] = useState(false)
  const [profileSheetOpen, setProfileSheetOpen] = useState(false)
  const [outboxSheetOpen, setOutboxSheetOpen] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [topSubHeader, setTopSubHeader] = useState<TopSubHeaderState | null>(null)
  const [activeNavKey, setActiveNavKey] = useState<RoleNavKey>("dashboard")
  const [chatTargetOrderId, setChatTargetOrderId] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [pendingAction, setPendingAction] = useState<"add_customer" | "create_order" | null>(null)
  const [pendingOrderCustomer, setPendingOrderCustomer] = useState<PendingOrderCustomer | null>(null)
  const [toastState, setToastState] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Dashboard 5-Filter Parity State + Extra Charts
  const [dashDateRange, setDashDateRange] = useState("LAST_6_MONTHS")
  const [dashCustomFrom, setDashCustomFrom] = useState("")
  const [dashCustomTo, setDashCustomTo] = useState("")
  const [dashOrderSource, setDashOrderSource] = useState("ALL")
  const [dashOrderStatus, setDashOrderStatus] = useState("ALL")
  const [dashFabricType, setDashFabricType] = useState("ALL")
  const [dashFabricStatus, setDashFabricStatus] = useState("ALL")
  const [dashFilterOpen, setDashFilterOpen] = useState(false)
  const [dashFabricTypesList, setDashFabricTypesList] = useState<string[]>(["ALL"])
  const [orderStatusData, setOrderStatusData] = useState<Array<{ name: string; value: number; fill: string }>>([])
  const [fabricStockData, setFabricStockData] = useState<
    Array<{ fabricId: string; fabricName: string; clothType: string; stockMeters: number; inventoryValue: number }>
  >([])
  const [fabricFinance, setFabricFinance] = useState<{
    realizedRevenue: number
    catalogRevenue: number
    netAdjustment: number
    realizedProfit: number
  } | null>(null)

  const showToast = useCallback((message: string, tone: "success" | "error" | "info" = "success") => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToastState({ message, tone })
    toastTimerRef.current = setTimeout(() => setToastState(null), 3200)
  }, [])

  const sectionCacheRef = useRef<Record<string, unknown>>({})
  const overviewLoadedRef = useRef(false)
  const panelBackHandlerRef = useRef<(() => boolean) | null>(null)
  const registerPanelBackHandler = useCallback((fn: (() => boolean) | null) => {
    panelBackHandlerRef.current = fn
  }, [])

  const [metrics, setMetrics] = useState<MetricCard[]>([])
  const [trendPoints, setTrendPoints] = useState<TrendPoint[]>([])
  const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>([])
  const [payoutBreakdown, setPayoutBreakdown] = useState<PayoutBreakdownItem[]>([])
  const [tailorTrend, setTailorTrend] = useState<TailorMonthlyPoint[]>([])
  const [roleBars, setRoleBars] = useState<Array<{ label: string; value: number; formatted: string }>>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const drawerX = useRef(new Animated.Value(-DRAWER_WIDTH)).current
  const drawerScrim = useRef(new Animated.Value(0)).current

  const openDrawer = useCallback(() => {
    setProfileSheetOpen(false)
    setDrawerMounted(true)
    drawerX.setValue(-DRAWER_WIDTH)
    drawerScrim.setValue(0)
    Animated.parallel([
      Animated.spring(drawerX, {
        toValue: 0,
        damping: 24,
        stiffness: 240,
        mass: 0.9,
        useNativeDriver: true,
      }),
      Animated.timing(drawerScrim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start()
  }, [drawerScrim, drawerX])

  const closeDrawer = useCallback(() => {
    Animated.parallel([
      Animated.timing(drawerX, {
        toValue: -DRAWER_WIDTH,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(drawerScrim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setDrawerMounted(false))
  }, [drawerScrim, drawerX])

  const drawerPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) => gs.dx < -10 && Math.abs(gs.dx) > Math.abs(gs.dy),
      onPanResponderMove: (_, gs) => {
        if (gs.dx < 0) {
          drawerX.setValue(Math.max(-DRAWER_WIDTH, gs.dx))
          drawerScrim.setValue(Math.max(0, 1 + gs.dx / DRAWER_WIDTH))
        }
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dx < -70 || gs.vx < -0.5) {
          closeDrawer()
        } else {
          Animated.parallel([
            Animated.spring(drawerX, { toValue: 0, damping: 24, stiffness: 240, useNativeDriver: true }),
            Animated.timing(drawerScrim, { toValue: 1, duration: 150, useNativeDriver: true }),
          ]).start()
        }
      },
    }),
  ).current

  useEffect(() => {
    if (Platform.OS === "web") return
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (drawerMounted) {
        closeDrawer()
        return true
      }
      if (profileSheetOpen) {
        setProfileSheetOpen(false)
        return true
      }
      if (panelBackHandlerRef.current?.()) {
        return true
      }
      if (activeNavKey !== "dashboard") {
        setChatTargetOrderId(null)
        setActiveNavKey("dashboard")
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [activeNavKey, closeDrawer, drawerMounted, profileSheetOpen])

  const userRoles = useMemo(
    () => (user ? normalizeMobileRoles(user.role, user.roles) : []),
    [user],
  )
  const canViewOutbox = Boolean(
    user && (userRoles.includes("ADMIN") || userRoles.includes("MANAGER") || can("settings", "edit")),
  )
  const outbox = useMessageOutbox(authFetch, canViewOutbox)

  useEffect(() => {
    setTopSubHeader(null)
  }, [activeNavKey])

  const visibleNavItems = useMemo(() => {
    if (!user) return []
    return getResolvedRoleNavItems(user.role, permissions, can, userRoles)
  }, [can, permissions, user, userRoles])

  const activeNav = useMemo(
    () => visibleNavItems.find((item) => item.key === activeNavKey) || visibleNavItems[0],
    [activeNavKey, visibleNavItems],
  )

  const loadOverviewMetrics = useCallback(async (force = false) => {
    if (!user) return
    if (!force && overviewLoadedRef.current) return
    overviewLoadedRef.current = true
    setLoading(true)
    try {
      const nextMetrics: MetricCard[] = []
      let nextTrend: TrendPoint[] = []
      let nextPipeline: PipelineStage[] = []
      let nextPayoutBreakdown: PayoutBreakdownItem[] = []
      let nextTailorTrend: TailorMonthlyPoint[] = []
      const nextRoleBars: Array<{ label: string; value: number; formatted: string }> = []
      if (userRoles.includes("ADMIN") || userRoles.includes("MANAGER") || can("dashboard", "view")) {
        const params = new URLSearchParams({
          dateRange: dashDateRange,
          orderSource: dashOrderSource,
          orderStatus: dashOrderStatus,
          fabricType: dashFabricType,
          fabricStatus: dashFabricStatus,
        })
        if (dashDateRange === "CUSTOM") {
          if (dashCustomFrom.trim()) params.set("customFrom", dashCustomFrom.trim())
          if (dashCustomTo.trim()) params.set("customTo", dashCustomTo.trim())
        }
        const dashRes = await authFetch(`/api/admin/dashboard?${params.toString()}`)
        if (dashRes.ok) {
          const data = (await dashRes.json()) as {
            metrics?: {
              totalRevenue?: number
              totalOrders?: number
              totalUsers?: number
              completionRate?: number
            }
            summary?: {
              activeTailors?: number
              pendingTailorPayout?: number
              cutterPendingPayout?: number
              tailorOnlyPendingPayout?: number
              paidStaffPayout?: number
              activeProducts?: number
              publishedBlogs?: number
              fabricFinance?: {
                realizedRevenue: number
                catalogRevenue: number
                netAdjustment: number
                realizedProfit: number
              }
            }
            charts?: {
              revenueTrend?: TrendPoint[]
              workshopPipeline?: PipelineStage[]
              payoutBreakdown?: PayoutBreakdownItem[]
              orderStatusData?: Array<{ name: string; value: number; fill: string }>
              fabricStockByFabric?: Array<{
                fabricId: string
                fabricName: string
                clothType: string
                stockMeters: number
                inventoryValue: number
              }>
            }
            filterOptions?: {
              fabricTypes?: string[]
            }
          }
          if (Array.isArray(data.charts?.orderStatusData)) {
            setOrderStatusData(data.charts.orderStatusData)
          }
          if (Array.isArray(data.charts?.fabricStockByFabric)) {
            setFabricStockData(data.charts.fabricStockByFabric)
          }
          if (Array.isArray(data.filterOptions?.fabricTypes)) {
            setDashFabricTypesList(data.filterOptions.fabricTypes)
          }
          setFabricFinance(data.summary?.fabricFinance || null)
          const m = data.metrics || {}
          const s = data.summary || {}
          if (typeof m.totalRevenue === "number") {
            nextMetrics.push({ label: "Total Revenue", value: `Rs. ${m.totalRevenue.toLocaleString("en-IN")}`, targetKey: "orders" })
          }
          if (typeof m.totalOrders === "number") {
            nextMetrics.push({ label: "Total Orders", value: String(m.totalOrders), targetKey: "custom_orders" })
          }
          if (typeof m.totalUsers === "number") {
            nextMetrics.push({ label: "Total Users", value: String(m.totalUsers), targetKey: "users" })
          }
          if (typeof m.completionRate === "number") {
            nextMetrics.push({ label: "Completion Rate", value: `${Math.round(m.completionRate)}%`, targetKey: "custom_orders" })
          }
          if (typeof s.activeProducts === "number") {
            nextMetrics.push({ label: "Active Products", value: String(s.activeProducts), targetKey: "products" })
          }
          if (typeof s.pendingTailorPayout === "number") {
            nextMetrics.push({ label: "Pending Payouts", value: `Rs. ${s.pendingTailorPayout.toLocaleString("en-IN")}`, targetKey: "tailor_accounts" })
          }
          if (Array.isArray(data.charts?.revenueTrend)) {
            nextTrend = data.charts.revenueTrend
          }
          if (Array.isArray(data.charts?.workshopPipeline)) {
            nextPipeline = data.charts.workshopPipeline
          }
          if (Array.isArray(data.charts?.payoutBreakdown)) {
            nextPayoutBreakdown = data.charts.payoutBreakdown
          }
        }
      }
      if (nextMetrics.length === 0 && (user.role === "TAILOR" || user.role === "CUTTER")) {
        const [ordRes, earnRes] = await Promise.all([
          authFetch("/api/tailor/orders"),
          authFetch("/api/tailor/earnings").catch(() => null),
        ])
        if (ordRes.ok) {
          const d = (await ordRes.json()) as Array<{ status?: string }> | { orders?: Array<{ status?: string }> }
          const list = Array.isArray(d) ? d : d.orders || []
          nextMetrics.push({ label: "Assigned Orders", value: String(list.length), targetKey: "custom_orders" })
          const activeCount = list.filter((x) => x.status === "ASSIGNED" || x.status === "STITCHING").length
          const completedCount = list.filter((x) => x.status === "COMPLETED" || x.status === "DELIVERED").length
          nextMetrics.push({ label: "In Progress", value: String(activeCount), targetKey: "custom_orders" })
          nextRoleBars.push(
            { label: "In Progress", value: activeCount, formatted: String(activeCount) },
            { label: "Completed", value: completedCount, formatted: String(completedCount) },
          )
        }
        if (earnRes && earnRes.ok) {
          const e = (await earnRes.json()) as {
            totalEarnings?: number
            approvedPending?: number
            paidTotal?: number
            monthlyTrend?: TailorMonthlyPoint[]
          }
          if (typeof e.totalEarnings === "number") {
            nextMetrics.push({ label: "Total Earnings", value: `Rs. ${e.totalEarnings.toLocaleString("en-IN")}`, targetKey: "earnings" })
          }
          if (typeof e.approvedPending === "number") {
            nextMetrics.push({ label: "Pending Payout", value: `Rs. ${e.approvedPending.toLocaleString("en-IN")}`, targetKey: "tailor_accounts" })
          }
          if (Array.isArray(e.monthlyTrend)) {
            nextTailorTrend = e.monthlyTrend
          }
        }
      } else if (user.role === "ACCOUNTANT") {
        const res = await authFetch("/api/accountant/overview")
        if (res.ok) {
          const data = (await res.json()) as {
            pendingPayouts?: number
            paidAmount?: number
            stitchingRevenue?: number
            ecommerceRevenue?: number
            pendingPayoutAmount?: number
            approvedPayoutAmount?: number
            paidPayoutAmount?: number
          }
          if (typeof data.pendingPayouts === "number") {
            nextMetrics.push({ label: "Pending Payouts", value: String(data.pendingPayouts), targetKey: "tailor_accounts" })
          }
          if (typeof data.paidAmount === "number") {
            nextMetrics.push({ label: "Paid Total", value: `Rs. ${data.paidAmount.toLocaleString("en-IN")}`, targetKey: "tailor_accounts" })
          }
          nextRoleBars.push(
            { label: "Custom Stitching", value: data.stitchingRevenue || 0, formatted: `Rs. ${Number(data.stitchingRevenue || 0).toLocaleString("en-IN")}` },
            { label: "Ready-Made", value: data.ecommerceRevenue || 0, formatted: `Rs. ${Number(data.ecommerceRevenue || 0).toLocaleString("en-IN")}` },
            { label: "Approved Pending", value: data.approvedPayoutAmount || 0, formatted: `Rs. ${Number(data.approvedPayoutAmount || 0).toLocaleString("en-IN")}` },
            { label: "Paid Staff", value: data.paidPayoutAmount || data.paidAmount || 0, formatted: `Rs. ${Number(data.paidPayoutAmount || data.paidAmount || 0).toLocaleString("en-IN")}` },
          )
        }
      } else if (user.role === "CUSTOMER_CARE") {
        const res = await authFetch("/api/customer-care/overview")
        if (res.ok) {
          const data = (await res.json()) as {
            openComplaints?: number
            inReviewComplaints?: number
            resolvedComplaints?: number
            activeChats?: number
            totalOrders?: number
          }
          if (typeof data.openComplaints === "number") {
            nextMetrics.push({ label: "Open Complaints", value: String(data.openComplaints), targetKey: "complaints" })
          }
          if (typeof data.totalOrders === "number") {
            nextMetrics.push({ label: "Tracked Orders", value: String(data.totalOrders), targetKey: "custom_orders" })
          }
          nextRoleBars.push(
            { label: "Open Tickets", value: data.openComplaints || 0, formatted: String(data.openComplaints || 0) },
            { label: "In Review", value: data.inReviewComplaints || 0, formatted: String(data.inReviewComplaints || 0) },
            { label: "Resolved", value: data.resolvedComplaints || 0, formatted: String(data.resolvedComplaints || 0) },
            { label: "Active Chats", value: data.activeChats || 0, formatted: String(data.activeChats || 0) },
          )
        }
      }
      setMetrics(nextMetrics)
      setTrendPoints(nextTrend)
      setPipelineStages(nextPipeline)
      setPayoutBreakdown(nextPayoutBreakdown)
      setTailorTrend(nextTailorTrend)
      setRoleBars(nextRoleBars)
    } catch {
      // ignore offline error
    } finally {
      setLoading(false)
    }
  }, [
    authFetch,
    can,
    dashCustomFrom,
    dashCustomTo,
    dashDateRange,
    dashFabricStatus,
    dashFabricType,
    dashOrderSource,
    dashOrderStatus,
    user,
    userRoles,
  ])

  useEffect(() => {
    void loadOverviewMetrics(true)
  }, [
    dashCustomFrom,
    dashCustomTo,
    dashDateRange,
    dashFabricStatus,
    dashFabricType,
    dashOrderSource,
    dashOrderStatus,
    loadOverviewMetrics,
  ])

  const getCache = useCallback(<T,>(key: string): T | undefined => sectionCacheRef.current[key] as T | undefined, [])
  const setCache = useCallback(<T,>(key: string, value: T) => {
    sectionCacheRef.current[key] = value
  }, [])
  const handleOpenChatOrder = useCallback((orderId: string) => {
    setChatTargetOrderId(orderId)
    setActiveNavKey("chats")
  }, [])

  const clearPendingAction = useCallback(() => setPendingAction(null), [])
  const onBookOrderForCustomer = useCallback((customer: PendingOrderCustomer) => {
    setPendingOrderCustomer(customer)
    setPendingAction("create_order")
    setActiveNavKey("custom_orders")
  }, [])
  const onClearPendingOrderCustomer = useCallback(() => setPendingOrderCustomer(null), [])
  const onNavigateSection = useCallback((key: string) => setActiveNavKey(key as RoleNavKey), [])

  const panelCtx = useMemo<RolePanelContext>(
    () => ({
      role: user?.role || "CUSTOMER",
      roles: userRoles,
      userId: user?.id || "",
      can,
      authFetch,
      onOpenChatOrder: handleOpenChatOrder,
      getCache,
      setCache,
      refreshTick,
      registerBackHandler: registerPanelBackHandler,
      showToast,
      pendingAction,
      clearPendingAction,
      pendingOrderCustomer,
      onBookOrderForCustomer,
      onClearPendingOrderCustomer,
      onNavigateSection,
    }),
    [
      authFetch,
      can,
      clearPendingAction,
      getCache,
      handleOpenChatOrder,
      onBookOrderForCustomer,
      onClearPendingOrderCustomer,
      onNavigateSection,
      pendingAction,
      pendingOrderCustomer,
      refreshTick,
      registerPanelBackHandler,
      setCache,
      showToast,
      user?.id,
      user?.role,
      userRoles,
    ],
  )

  if (!user) return null

  const workspaceTitle = ROLE_WORKSPACE_TITLES[user.role] || "Workspace"
  const permissionEntries = Object.entries(permissions)
  const initials = (user.name || "T")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const handleRefresh = async () => {
    setRefreshing(true)
    sectionCacheRef.current = {}
    setRefreshTick((t) => t + 1)
    await Promise.all([refreshPermissions(), refreshAppearance(), loadOverviewMetrics(true)])
    setRefreshing(false)
  }

  const handleLogout = async () => {
    closeDrawer()
    setProfileSheetOpen(false)
    await logout()
    onLoggedOut()
  }

  const renderPermissionsReadOnly = () => (
    <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Lock size={16} color={tokens.accent} />
          <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Active Role Permissions</Text>
        </View>
        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{permissionEntries.length} modules</Text>
      </View>

      <View style={{ gap: 8 }}>
        {permissionEntries.map(([key, flags]) => {
          const label = MODULE_LABELS[key] || key
          const actions: Array<{ label: string; enabled: boolean }> = [
            { label: "View", enabled: flags.canView },
            { label: "Add", enabled: flags.canAdd },
            { label: "Edit", enabled: flags.canEdit },
            { label: "Del", enabled: flags.canDelete },
          ]
          return (
            <View
              key={key}
              style={[
                styles.permRow,
                { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: Math.max(8, tokens.radius - 2) },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground, flex: 1 }} numberOfLines={1}>
                {label}
              </Text>
              <View style={styles.permBadges}>
                {actions.map((act) => (
                  <View
                    key={act.label}
                    style={[
                      styles.permChip,
                      {
                        backgroundColor: act.enabled ? tokens.primary : tokens.secondary,
                        borderColor: act.enabled ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    {act.enabled ? <Check size={10} color={tokens.primaryForeground} /> : <X size={10} color={tokens.mutedForeground} />}
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: "600",
                        color: act.enabled ? tokens.primaryForeground : tokens.mutedForeground,
                      }}
                    >
                      {act.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )
        })}
      </View>
    </View>
  )

  const renderActiveSection = () => {
    const key = activeNav?.key || "dashboard"

    if (key === "orders" || key === "custom_orders") {
      return <RoleOrdersPanel mode={key} ctx={panelCtx} />
    }
    if (
      key === "products" ||
      key === "product_masters" ||
      key === "fabrics" ||
      key === "stitching_services" ||
      key === "blogs" ||
      key === "reviews"
    ) {
      return <RoleCatalogAndContentPanel section={key} ctx={panelCtx} />
    }
    if (key === "users" || key === "roles" || (key === "permissions" && userRoles.includes("ADMIN"))) {
      return <RolePeopleAndPermissionsPanel section={key} ctx={panelCtx} />
    }
    if (key === "permissions") {
      return renderPermissionsReadOnly()
    }
    if (key === "message_outbox") {
      return (
        <View style={{ gap: 14 }}>
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: tokens.foreground }}>Auto-Message Outbox</Text>
            <OutboxListContent
              items={outbox.items}
              loading={outbox.loading}
              retrying={outbox.retrying}
              actingId={outbox.actingId}
              onRetryAll={() => void outbox.retryAll()}
              onSendAndClear={(item) => void outbox.markSentAndDelete(item, true)}
              onDismissItem={(item) => void outbox.markSentAndDelete(item, false)}
            />
          </View>
        </View>
      )
    }
    if (
      key === "chats" ||
      key === "complaints" ||
      key === "tailor_accounts" ||
      key === "earnings" ||
      key === "notifications" ||
      (key === "settings" && userRoles.includes("ADMIN"))
    ) {
      return (
        <View style={{ gap: 14 }}>
          <RoleFinanceAndCarePanel section={key} ctx={panelCtx} initialChatOrderId={chatTargetOrderId} />
          {key === "settings" ? renderPermissionsReadOnly() : null}
        </View>
      )
    }
    if (key === "profile" || key === "settings") {
      return (
        <View style={{ gap: 14 }}>
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={[styles.roleBadge, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border }]}>
              <Shield size={12} color={tokens.sidebarAccentForeground} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                {user.roleLabel}
              </Text>
            </View>
            <Text style={[styles.workspaceTitle, { color: tokens.foreground }]}>{user.name}</Text>
            <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>{user.email}</Text>
            {user.phone ? <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>{user.phone}</Text> : null}
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
              Server: {apiBaseUrl} • v{currentVersionName}
            </Text>

            <View style={styles.actionRow}>
              <AnimatedPressable
                onPress={onViewStorefront}
                style={[styles.actionBtn, { flex: 1, borderColor: tokens.border, backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}
              >
                <Store size={14} color={tokens.foreground} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>View Storefront</Text>
              </AnimatedPressable>

              <AnimatedPressable
                onPress={() => void handleLogout()}
                style={[styles.actionBtn, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}
              >
                <LogOut size={14} color={tokens.destructive} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.destructive }}>Logout</Text>
              </AnimatedPressable>
            </View>
          </View>
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                <Download size={18} color={tokens.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                    {availableUpdate ? `Update Ready: v${availableUpdate.versionName}` : "Android App Updates"}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    {availableUpdate
                      ? "Tap Install Update to download & install the latest TailorHub release."
                      : updateError || `Installed version v${currentVersionName}`}
                  </Text>
                </View>
              </View>
              <AnimatedPressable
                disabled={checkingUpdate}
                onPress={() => (availableUpdate ? showUpdateModal() : void checkForUpdates(true))}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: availableUpdate ? tokens.accent : tokens.secondary,
                    borderColor: availableUpdate ? tokens.accent : tokens.border,
                    borderRadius: tokens.radius,
                    opacity: checkingUpdate ? 0.65 : 1,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: availableUpdate ? tokens.accentForeground : tokens.foreground,
                  }}
                >
                  {availableUpdate ? "Install" : checkingUpdate ? "Checking..." : "Check Update"}
                </Text>
              </AnimatedPressable>
            </View>
          </View>
          {biometricSupported ? (
            <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Fingerprint size={20} color={tokens.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Biometric Sign-In</Text>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                      Unlock your role workspace using device fingerprint / face unlock.
                    </Text>
                  </View>
                </View>
                <Switch
                  value={biometricEnabled}
                  onValueChange={(next) => void toggleBiometrics(next)}
                  trackColor={{ false: tokens.border, true: tokens.accent }}
                  thumbColor={tokens.card}
                />
              </View>
            </View>
          ) : null}
          {renderPermissionsReadOnly()}
        </View>
      )
    }

    // Dashboard overview with KPI cards & Quick Launch workspace grid
    return (
      <View style={{ gap: 16 }}>
        {availableUpdate ? (
          <AnimatedPressable
            onPress={showUpdateModal}
            style={[
              styles.card,
              {
                backgroundColor: tokens.sidebarAccent,
                borderColor: tokens.accent,
                borderRadius: tokens.radius + 2,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              },
            ]}
          >
            <Download size={18} color={tokens.sidebarAccentForeground} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                App Update Ready: v{availableUpdate.versionName}
              </Text>
              <Text style={{ fontSize: 11, color: tokens.foreground }}>
                Tap to download and install the latest TailorHub release.
              </Text>
            </View>
            <ChevronRight size={16} color={tokens.sidebarAccentForeground} />
          </AnimatedPressable>
        ) : null}
        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={[styles.roleBadge, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border }]}>
              <Shield size={12} color={tokens.sidebarAccentForeground} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                {user.roleLabel}
              </Text>
            </View>
            <View style={[styles.liveBadge, { borderColor: tokens.border, flexDirection: "row", alignItems: "center", gap: 5 }]}>
              <PulseDot color="#16A34A" size={6} />
              <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.foreground }}>Live</Text>
            </View>
          </View>

          <Text style={[styles.workspaceTitle, { color: tokens.foreground }]}>{workspaceTitle}</Text>
          <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
            {user.name} • {user.email}
          </Text>

          <View style={styles.actionRow}>
            {can("users", "add") ? (
              <AnimatedPressable
                onPress={() => {
                  setPendingAction("add_customer")
                  setActiveNavKey("users")
                }}
                style={[styles.actionBtn, { flex: 1, backgroundColor: tokens.primary, borderColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <UserPlus size={14} color={tokens.primaryForeground} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>Add Customer</Text>
              </AnimatedPressable>
            ) : null}
            {can("custom_orders", "add") ? (
              <AnimatedPressable
                onPress={() => {
                  setPendingOrderCustomer(null)
                  setPendingAction("create_order")
                  setActiveNavKey("custom_orders")
                }}
                style={[styles.actionBtn, { flex: 1, borderColor: tokens.border, backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}
              >
                <Scissors size={14} color={tokens.foreground} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Book Order</Text>
              </AnimatedPressable>
            ) : null}
            <AnimatedPressable
              onPress={onViewStorefront}
              style={[styles.actionBtn, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}
            >
              <Store size={14} color={tokens.foreground} />
              <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.foreground }}>Store</Text>
            </AnimatedPressable>
          </View>
        </View>

        {userRoles.includes("ADMIN") || userRoles.includes("MANAGER") || can("dashboard", "view") ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.mutedForeground }}>
              Range: {dashDateRange.replace(/_/g, " ")}
            </Text>
            <MobileFilterTriggerButton
              activeCount={
                (dashDateRange !== "LAST_6_MONTHS" ? 1 : 0) +
                (dashOrderSource !== "ALL" ? 1 : 0) +
                (dashOrderStatus !== "ALL" ? 1 : 0) +
                (dashFabricType !== "ALL" ? 1 : 0) +
                (dashFabricStatus !== "ALL" ? 1 : 0)
              }
              onPress={() => setDashFilterOpen(true)}
            />
          </View>
        ) : null}

        {loading && metrics.length === 0 ? (
          <ActivityIndicator color={tokens.accent} />
        ) : metrics.length > 0 ? (
          <View style={styles.metricGrid}>
            {metrics.map((m) => (
              <AnimatedPressable
                key={m.label}
                scaleTo={0.97}
                onPress={() => m.targetKey && setActiveNavKey(m.targetKey)}
                style={[styles.metricCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.mutedForeground }}>{m.label}</Text>
                <Text style={{ fontSize: 20, fontWeight: "700", color: tokens.accent, marginTop: 4 }}>{m.value}</Text>
              </AnimatedPressable>
            ))}
          </View>
        ) : null}

        {trendPoints.length > 0 ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Revenue Trend</Text>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>Last {trendPoints.length} months</Text>
            </View>
            {(() => {
              const chartW = 300
              const chartH = 126
              const maxRev = Math.max(1, ...trendPoints.map((pt) => pt.revenue))
              const barSlot = chartW / Math.max(1, trendPoints.length)
              const barW = Math.min(28, Math.max(12, barSlot * 0.56))
              return (
                <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
                  <Line x1={0} y1={chartH - 22} x2={chartW} y2={chartH - 22} stroke={tokens.border} strokeWidth={1} />
                  {trendPoints.map((pt, i) => {
                    const barH = Math.max(6, Math.round((pt.revenue / maxRev) * (chartH - 42)))
                    const x = i * barSlot + (barSlot - barW) / 2
                    const y = chartH - 22 - barH
                    return (
                      <React.Fragment key={pt.month}>
                        <Rect x={x} y={y} width={barW} height={barH} rx={5} fill={tokens.accent} />
                        <SvgText
                          x={x + barW / 2}
                          y={chartH - 6}
                          fontSize={10}
                          fill={tokens.mutedForeground}
                          textAnchor="middle"
                        >
                          {pt.month}
                        </SvgText>
                      </React.Fragment>
                    )
                  })}
                </Svg>
              )
            })()}
          </View>
        ) : null}

        {pipelineStages.length > 0 ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Custom Production Pipeline</Text>
              <Pressable onPress={() => setActiveNavKey("custom_orders")}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Open Orders</Text>
              </Pressable>
            </View>
            {(() => {
              const maxCount = Math.max(1, ...pipelineStages.map((s) => s.count))
              return (
                <View style={{ gap: 8 }}>
                  {pipelineStages.map((stage, idx) => {
                    const stageLabel = stage.label || stage.stage || `Stage ${idx + 1}`
                    const pct = Math.max(6, Math.round((stage.count / maxCount) * 100))
                    return (
                      <View key={stageLabel} style={{ gap: 3 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.foreground }}>{stageLabel}</Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>{stage.count}</Text>
                        </View>
                        <View style={{ height: 8, borderRadius: 999, backgroundColor: tokens.secondary, overflow: "hidden" }}>
                          <View style={{ width: `${pct}%`, height: "100%", borderRadius: 999, backgroundColor: tokens.primary }} />
                        </View>
                      </View>
                    )
                  })}
                </View>
              )
            })()}
          </View>
        ) : null}

        {payoutBreakdown.length > 0 ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Tailor &amp; Cutter Payouts</Text>
              <Pressable onPress={() => setActiveNavKey("tailor_accounts")}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Settle</Text>
              </Pressable>
            </View>
            {(() => {
              const maxAmt = Math.max(1, ...payoutBreakdown.map((p) => p.amount))
              return (
                <View style={{ gap: 8 }}>
                  {payoutBreakdown.map((p, idx) => {
                    const payoutLabel = p.label || p.role || `Payout ${idx + 1}`
                    const pct = Math.max(6, Math.round((p.amount / maxAmt) * 100))
                    return (
                      <View key={payoutLabel} style={{ gap: 3 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.foreground }}>{payoutLabel}</Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                            Rs. {p.amount.toLocaleString("en-IN")}
                          </Text>
                        </View>
                        <View style={{ height: 8, borderRadius: 999, backgroundColor: tokens.secondary, overflow: "hidden" }}>
                          <View style={{ width: `${pct}%`, height: "100%", borderRadius: 999, backgroundColor: tokens.accent }} />
                        </View>
                      </View>
                    )
                  })}
                </View>
              )
            })()}
          </View>
        ) : null}

        {orderStatusData.some((d) => d.value > 0) ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Order Status Mix</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {orderStatusData.map((d) => (
                <View
                  key={d.name}
                  style={{
                    minWidth: "30%",
                    flexGrow: 1,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    backgroundColor: tokens.background,
                    borderRadius: tokens.radius,
                    padding: 8,
                    gap: 2,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.fill }} />
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{d.name}</Text>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>{d.value}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {fabricStockData.length > 0 ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Fabric Inventory</Text>
              <Pressable onPress={() => setActiveNavKey("fabrics")}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Manage</Text>
              </Pressable>
            </View>
            {fabricFinance ? (
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  borderWidth: 1,
                  borderColor: tokens.border,
                  backgroundColor: tokens.background,
                  borderRadius: tokens.radius,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.mutedForeground }}>
                  Sales: <Text style={{ color: tokens.foreground, fontWeight: "700" }}>Rs. {Math.round(fabricFinance.realizedRevenue).toLocaleString("en-IN")}</Text>
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: fabricFinance.netAdjustment < 0 ? "#D97706" : fabricFinance.netAdjustment > 0 ? "#16A34A" : tokens.mutedForeground,
                  }}
                >
                  Adj: {fabricFinance.netAdjustment >= 0 ? "+" : ""}Rs. {Math.round(fabricFinance.netAdjustment).toLocaleString("en-IN")}
                </Text>
              </View>
            ) : null}
            {(() => {
              const topFabrics = fabricStockData.slice(0, 6)
              const maxMeters = Math.max(1, ...topFabrics.map((f) => f.stockMeters))
              return (
                <View style={{ gap: 8 }}>
                  {topFabrics.map((f) => {
                    const pct = Math.max(6, Math.round((f.stockMeters / maxMeters) * 100))
                    return (
                      <View key={f.fabricId} style={{ gap: 3 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.foreground }} numberOfLines={1}>
                            {f.fabricName} ({f.clothType})
                          </Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                            {f.stockMeters}m
                          </Text>
                        </View>
                        <View style={{ height: 8, borderRadius: 999, backgroundColor: tokens.secondary, overflow: "hidden" }}>
                          <View style={{ width: `${pct}%`, height: "100%", borderRadius: 999, backgroundColor: tokens.primary }} />
                        </View>
                      </View>
                    )
                  })}
                </View>
              )
            })()}
          </View>
        ) : null}

        {tailorTrend.length > 0 ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Monthly Craft Earnings</Text>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>Your payouts only</Text>
            </View>
            {(() => {
              const chartW = 300
              const chartH = 120
              const maxE = Math.max(1, ...tailorTrend.map((pt) => pt.earnings))
              const barSlot = chartW / Math.max(1, tailorTrend.length)
              const barW = Math.min(28, Math.max(12, barSlot * 0.56))
              return (
                <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
                  <Line x1={0} y1={chartH - 22} x2={chartW} y2={chartH - 22} stroke={tokens.border} strokeWidth={1} />
                  {tailorTrend.map((pt, i) => {
                    const barH = Math.max(6, Math.round((pt.earnings / maxE) * (chartH - 40)))
                    const x = i * barSlot + (barSlot - barW) / 2
                    const y = chartH - 22 - barH
                    return (
                      <React.Fragment key={pt.month}>
                        <Rect x={x} y={y} width={barW} height={barH} rx={5} fill={tokens.accent} />
                        <SvgText x={x + barW / 2} y={chartH - 6} fontSize={10} fill={tokens.mutedForeground} textAnchor="middle">
                          {pt.month}
                        </SvgText>
                      </React.Fragment>
                    )
                  })}
                </Svg>
              )
            })()}
          </View>
        ) : null}

        {roleBars.length > 0 ? (
          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 }]}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Workload &amp; Split Overview</Text>
            {(() => {
              const maxVal = Math.max(1, ...roleBars.map((b) => b.value))
              return (
                <View style={{ gap: 8 }}>
                  {roleBars.map((b) => {
                    const pct = Math.max(6, Math.round((b.value / maxVal) * 100))
                    return (
                      <View key={b.label} style={{ gap: 3 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                          <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.foreground }}>{b.label}</Text>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>{b.formatted}</Text>
                        </View>
                        <View style={{ height: 8, borderRadius: 999, backgroundColor: tokens.secondary, overflow: "hidden" }}>
                          <View style={{ width: `${pct}%`, height: "100%", borderRadius: 999, backgroundColor: tokens.primary }} />
                        </View>
                      </View>
                    )
                  })}
                </View>
              )
            })()}
          </View>
        ) : null}
      </View>
    )
  }

  return (
    <TopSubHeaderSetterContext.Provider value={setTopSubHeader}>
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <MobileQrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onUpdated={() => {
          sectionCacheRef.current = {}
          setRefreshTick((t) => t + 1)
          void loadOverviewMetrics(true)
        }}
      />
      <MobileMessageOutboxSheet
        visible={outboxSheetOpen}
        onClose={() => setOutboxSheetOpen(false)}
        items={outbox.items}
        loading={outbox.loading}
        retrying={outbox.retrying}
        actingId={outbox.actingId}
        onRetryAll={() => void outbox.retryAll()}
        onSendAndClear={(item) => void outbox.markSentAndDelete(item, true)}
        onDismissItem={(item) => void outbox.markSentAndDelete(item, false)}
      />
      <MobileFilterSheet
        visible={dashFilterOpen}
        onClose={() => setDashFilterOpen(false)}
        title="Dashboard Overview Filters"
        onReset={() => {
          setDashDateRange("LAST_6_MONTHS")
          setDashCustomFrom("")
          setDashCustomTo("")
          setDashOrderSource("ALL")
          setDashOrderStatus("ALL")
          setDashFabricType("ALL")
          setDashFabricStatus("ALL")
        }}
      >
        <FilterChipGroup
          label="Date Range"
          value={dashDateRange}
          onChange={setDashDateRange}
          options={[
            { value: "LAST_6_MONTHS", label: "Last 6 Months" },
            { value: "TODAY", label: "Today" },
            { value: "THIS_WEEK", label: "This Week" },
            { value: "THIS_MONTH", label: "This Month" },
            { value: "LAST_3_MONTHS", label: "Last 3 Months" },
            { value: "ALL", label: "All Time" },
            { value: "CUSTOM", label: "Custom" },
          ]}
        />
        {dashDateRange === "CUSTOM" ? (
          <FilterDatePresetSection
            datePreset="CUSTOM"
            onDatePresetChange={() => {}}
            customFrom={dashCustomFrom}
            customTo={dashCustomTo}
            onCustomFromChange={setDashCustomFrom}
            onCustomToChange={setDashCustomTo}
          />
        ) : null}
        <FilterChipGroup
          label="Order Source"
          value={dashOrderSource}
          onChange={setDashOrderSource}
          options={[
            { value: "ALL", label: "All" },
            { value: "CUSTOM", label: "Custom Stitching" },
            { value: "READY_MADE", label: "Ready-Made" },
          ]}
        />
        <FilterChipGroup
          label="Order Status"
          value={dashOrderStatus}
          onChange={setDashOrderStatus}
          options={["ALL", "Pending", "Assigned", "Stitching", "Completed", "Delivered", "Cancelled"].map((s) => ({
            value: s,
            label: s === "ALL" ? "All Status" : s,
          }))}
        />
        <FilterChipGroup
          label="Fabric Type"
          value={dashFabricType}
          onChange={setDashFabricType}
          options={dashFabricTypesList.map((ft) => ({ value: ft, label: ft === "ALL" ? "All Types" : ft }))}
        />
        <FilterChipGroup
          label="Fabric Status"
          value={dashFabricStatus}
          onChange={setDashFabricStatus}
          options={[
            { value: "ALL", label: "All" },
            { value: "ACTIVE", label: "Active" },
            { value: "INACTIVE", label: "Inactive" },
          ]}
        />
      </MobileFilterSheet>

      {/* Top Role Header — Option A Compact Unified Top Bar */}
      <View style={[styles.topHeader, { backgroundColor: tokens.background, borderBottomColor: tokens.border }]}>
        {topSubHeader ? (
          <View style={styles.topHeaderLeft}>
            <AnimatedPressable
              onPress={topSubHeader.onBack}
              hitSlop={6}
              style={[styles.headerIconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
              accessibilityLabel="Go back"
            >
              <ChevronLeft size={18} color={tokens.foreground} />
            </AnimatedPressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                {topSubHeader.title}
              </Text>
              {topSubHeader.subtitle ? (
                <Text style={{ fontSize: 10, color: tokens.mutedForeground }} numberOfLines={1}>
                  {topSubHeader.subtitle}
                </Text>
              ) : null}
            </View>
            {topSubHeader.rightAction ? <View>{topSubHeader.rightAction}</View> : null}
          </View>
        ) : (
          <View style={styles.topHeaderLeft}>
            <AnimatedPressable onPress={openDrawer} hitSlop={6} style={styles.menuBtn} accessibilityLabel="Toggle navigation menu">
              <Menu size={20} color={tokens.foreground} />
            </AnimatedPressable>
            <View style={styles.breadcrumbRow}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                {activeNav?.label || "Dashboard"}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.topHeaderRight}>
          {canViewOutbox ? (
            <OutboxHeaderButton
              pendingCount={outbox.pendingCount}
              onPress={() => {
                setOutboxSheetOpen(true)
                void outbox.refresh()
              }}
            />
          ) : null}
          <AnimatedPressable
            onPress={() => setScannerOpen(true)}
            hitSlop={6}
            style={[styles.headerIconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Scan Order QR"
          >
            <QrCode size={17} color={tokens.foreground} />
          </AnimatedPressable>

          <AnimatedPressable
            onPress={toggleTheme}
            hitSlop={6}
            style={[styles.headerIconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Toggle theme"
          >
            {isDark ? <Sun size={17} color={tokens.foreground} /> : <Moon size={17} color={tokens.foreground} />}
          </AnimatedPressable>

          <AnimatedPressable
            onPress={() => setProfileSheetOpen(true)}
            style={[styles.avatarCircle, { backgroundColor: tokens.secondary, borderColor: tokens.border }]}
            accessibilityLabel="Open profile sheet"
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>{initials}</Text>
          </AnimatedPressable>
        </View>
      </View>

      {/* Main Role Workspace Scroll Area with Smooth Switch Animation */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.container, { paddingBottom: Math.max(insets.bottom + 84, 96) }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={tokens.accent} />}
        >
          <FadeSlideView triggerKey={activeNav?.key || "dashboard"} distance={8} duration={210}>
            {renderActiveSection()}
          </FadeSlideView>
        </ScrollView>
      </KeyboardAvoidingView>

      {toastState ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 62,
            left: 14,
            right: 14,
            zIndex: 60,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 11,
            backgroundColor:
              toastState.tone === "error" ? "#DC2626" : toastState.tone === "success" ? "#16A34A" : tokens.primary,
            shadowColor: "#000",
            shadowOpacity: 0.2,
            shadowRadius: 8,
            elevation: 6,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Check size={15} color="#FFFFFF" />
          <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700", flex: 1 }}>{toastState.message}</Text>
        </View>
      ) : null}

      {/* Consistent Staff Bottom Quick Bar */}
      <View
        style={[
          styles.staffBottomBar,
          {
            backgroundColor: tokens.card,
            borderTopColor: tokens.border,
          },
        ]}
      >
        {(
          visibleNavItems.filter((item) =>
            ["dashboard", "custom_orders", "orders", "products", "chats", "profile", "settings"].includes(item.key),
          ).slice(0, 5)
        ).map((item) => {
          const Icon = getNavIcon(item.key)
          const active = activeNav?.key === item.key
          return (
            <Pressable
              key={`bot-${item.key}`}
              onPress={() => {
                if (item.key !== "chats") setChatTargetOrderId(null)
                setActiveNavKey(item.key)
              }}
              style={[
                styles.staffBottomItem,
                active && { backgroundColor: tokens.sidebarAccent, borderRadius: 12 },
              ]}
            >
              <Icon size={17} color={active ? tokens.sidebarAccentForeground : tokens.mutedForeground} />
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: active ? "700" : "500",
                  color: active ? tokens.sidebarAccentForeground : tokens.mutedForeground,
                }}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {/* Profile Quick-Actions Swipeable Bottom Sheet (outside tap OR swipe down closes) */}
      <SwipeableBottomSheet
        visible={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        header={
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View>
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>{user.name}</Text>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                {user.email} • {user.roleLabel}
              </Text>
            </View>
            <Pressable onPress={() => setProfileSheetOpen(false)} style={{ padding: 4 }}>
              <X size={20} color={tokens.foreground} />
            </Pressable>
          </View>
        }
      >
        <View style={{ gap: 8, paddingTop: 6, paddingBottom: 10 }}>
          <AnimatedPressable
            onPress={() => {
              setProfileSheetOpen(false)
              setActiveNavKey("profile")
            }}
            style={[styles.sheetActionRow, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}
          >
            <User size={16} color={tokens.foreground} />
            <Text style={{ fontSize: 14, fontWeight: "600", color: tokens.foreground }}>Profile & Permissions</Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => {
              setProfileSheetOpen(false)
              onViewStorefront()
            }}
            style={[styles.sheetActionRow, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}
          >
            <Store size={16} color={tokens.foreground} />
            <Text style={{ fontSize: 14, fontWeight: "600", color: tokens.foreground }}>Preview Storefront</Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => void handleLogout()}
            style={[styles.sheetActionRow, { borderColor: tokens.destructive, backgroundColor: "rgba(200,40,40,0.08)", borderRadius: tokens.radius }]}
          >
            <LogOut size={16} color={tokens.destructive} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.destructive }}>Logout</Text>
          </AnimatedPressable>
        </View>
      </SwipeableBottomSheet>

      {/* Smooth Animated Slide-Over Drawer (swipe left OR tap outside to close) */}
      {drawerMounted ? (
        <View style={styles.drawerOverlay} pointerEvents="box-none">
          <Animated.View style={[styles.drawerScrimOverlay, { opacity: drawerScrim }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer} />
          </Animated.View>

          <Animated.View
            {...drawerPan.panHandlers}
            style={[
              styles.drawerPanel,
              {
                backgroundColor: tokens.sidebar,
                borderRightColor: tokens.sidebarBorder,
                transform: [{ translateX: drawerX }],
              },
            ]}
          >
            <View style={styles.drawerTop}>
              <View style={styles.drawerBrandRow}>
                <View style={styles.drawerBrandLeft}>
                  <BrandLogoMark size={28} />
                  <Text style={{ fontSize: 17, fontWeight: "700", color: tokens.sidebarForeground }} numberOfLines={1}>
                    {tokens.brandName}
                  </Text>
                </View>
                <Pressable onPress={closeDrawer} style={styles.closeBtn} accessibilityLabel="Close menu">
                  <X size={18} color={tokens.sidebarForeground} />
                </Pressable>
              </View>

              <View
                style={[
                  styles.portalBox,
                  { backgroundColor: tokens.card, borderColor: tokens.sidebarBorder, borderRadius: tokens.radius },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>{workspaceTitle}</Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{user.roleLabel}</Text>
                </View>
                <View style={[styles.liveBadge, { borderColor: tokens.border }]}>
                  <Text style={{ fontSize: 10, fontWeight: "600", color: tokens.foreground }}>Live</Text>
                </View>
              </View>
            </View>

            <ScrollView style={styles.drawerScroll} contentContainerStyle={{ gap: 3, paddingBottom: 8 }}>
              {visibleNavItems.map((item) => {
                const Icon = getNavIcon(item.key)
                const active = activeNav?.key === item.key
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      if (item.key !== "chats") setChatTargetOrderId(null)
                      setActiveNavKey(item.key)
                      closeDrawer()
                    }}
                    style={[
                      styles.drawerNavItem,
                      {
                        backgroundColor: active ? tokens.sidebarAccent : "transparent",
                        borderRadius: Math.min(tokens.radius, 10),
                      },
                    ]}
                  >
                    <Icon size={16} color={active ? tokens.sidebarAccentForeground : tokens.mutedForeground} />
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: active ? "700" : "500",
                        color: active ? tokens.sidebarAccentForeground : tokens.mutedForeground,
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                )
              })}
            </ScrollView>

            <View style={[styles.drawerFooter, { borderTopColor: tokens.sidebarBorder }]}>
              <Pressable
                onPress={() => {
                  closeDrawer()
                  onViewStorefront()
                }}
                style={styles.viewStoreBtn}
              >
                <Store size={16} color={tokens.mutedForeground} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.mutedForeground }}>
                  View Storefront
                </Text>
              </Pressable>

              <View
                style={[
                  styles.drawerUserCard,
                  { backgroundColor: tokens.card, borderColor: tokens.sidebarBorder, borderRadius: tokens.radius },
                ]}
              >
                <View style={[styles.avatarCircle, { backgroundColor: tokens.secondary, borderColor: tokens.border }]}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>{initials}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                    {user.name}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={1}>
                    {user.email}
                  </Text>
                </View>
                <Pressable onPress={() => void handleLogout()} accessibilityLabel="Logout" style={{ padding: 6 }}>
                  <LogOut size={16} color={tokens.destructive} />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
    </TopSubHeaderSetterContext.Provider>
  )
}

const styles = StyleSheet.create({
  staffBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
  },
  staffBottomItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 2,
  },
  topHeader: {
    height: 54,
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  topHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  menuBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  breadcrumbRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flex: 1,
  },
  topHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 28,
  },
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  roleBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  workspaceTitle: {
    fontSize: 21,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  metricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metricCard: {
    flexBasis: "48%",
    flexGrow: 1,
    borderWidth: 1,
    padding: 14,
  },
  quickGrid: {
    gap: 8,
  },
  quickTile: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  quickIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  permRow: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  permBadges: {
    flexDirection: "row",
    gap: 6,
    flexWrap: "wrap",
  },
  permChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sheetActionRow: {
    borderWidth: 1,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  drawerOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
  },
  drawerScrimOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  drawerPanel: {
    width: DRAWER_WIDTH,
    height: "100%",
    borderRightWidth: 1,
    justifyContent: "space-between",
    elevation: 12,
  },
  drawerTop: {
    padding: 14,
    paddingBottom: 10,
    gap: 10,
  },
  drawerBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  drawerBrandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  portalBox: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  liveBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  drawerScroll: {
    flex: 1,
    paddingHorizontal: 10,
  },
  drawerNavItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  drawerFooter: {
    borderTopWidth: 1,
    padding: 12,
    gap: 8,
  },
  viewStoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  drawerUserCard: {
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
})
