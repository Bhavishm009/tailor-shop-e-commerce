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
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  DollarSign,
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
  Ruler,
  Scissors,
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
import { BrandLogoMark } from "../components/BrandLogoMark"
import { AnimatedPressable, FadeSlideView, PulseDot } from "../components/Motion"
import { SwipeableBottomSheet } from "../components/SwipeableBottomSheet"
import { RoleOrdersPanel } from "../components/role/RoleOrdersPanel"
import { RoleCatalogAndContentPanel } from "../components/role/RoleCatalogAndContentPanel"
import { RolePeopleAndPermissionsPanel } from "../components/role/RolePeopleAndPermissionsPanel"
import { RoleFinanceAndCarePanel } from "../components/role/RoleFinanceAndCarePanel"
import type { PendingOrderCustomer, RolePanelContext } from "../components/role/roleShared"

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

  const [drawerMounted, setDrawerMounted] = useState(false)
  const [profileSheetOpen, setProfileSheetOpen] = useState(false)
  const [activeNavKey, setActiveNavKey] = useState<RoleNavKey>("dashboard")
  const [chatTargetOrderId, setChatTargetOrderId] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const [pendingAction, setPendingAction] = useState<"add_customer" | "create_order" | null>(null)
  const [pendingOrderCustomer, setPendingOrderCustomer] = useState<PendingOrderCustomer | null>(null)
  const [toastState, setToastState] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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
      if (userRoles.includes("ADMIN") || userRoles.includes("MANAGER") || can("dashboard", "view")) {
        const dashRes = await authFetch("/api/admin/dashboard")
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
              activeProducts?: number
              publishedBlogs?: number
            }
            charts?: {
              revenueTrend?: TrendPoint[]
            }
          }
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
          nextMetrics.push({ label: "In Progress", value: String(activeCount), targetKey: "custom_orders" })
        }
        if (earnRes && earnRes.ok) {
          const e = (await earnRes.json()) as { totalEarnings?: number; approvedPending?: number }
          if (typeof e.totalEarnings === "number") {
            nextMetrics.push({ label: "Total Earnings", value: `Rs. ${e.totalEarnings.toLocaleString("en-IN")}`, targetKey: "earnings" })
          }
          if (typeof e.approvedPending === "number") {
            nextMetrics.push({ label: "Pending Payout", value: `Rs. ${e.approvedPending.toLocaleString("en-IN")}`, targetKey: "tailor_accounts" })
          }
        }
      } else if (user.role === "ACCOUNTANT") {
        const res = await authFetch("/api/accountant/overview")
        if (res.ok) {
          const data = (await res.json()) as { pendingPayouts?: number; paidAmount?: number }
          if (typeof data.pendingPayouts === "number") {
            nextMetrics.push({ label: "Pending Payouts", value: String(data.pendingPayouts), targetKey: "tailor_accounts" })
          }
          if (typeof data.paidAmount === "number") {
            nextMetrics.push({ label: "Paid Total", value: `Rs. ${data.paidAmount.toLocaleString("en-IN")}`, targetKey: "tailor_accounts" })
          }
        }
      } else if (user.role === "CUSTOMER_CARE") {
        const res = await authFetch("/api/customer-care/overview")
        if (res.ok) {
          const data = (await res.json()) as { openComplaints?: number; totalOrders?: number }
          if (typeof data.openComplaints === "number") {
            nextMetrics.push({ label: "Open Complaints", value: String(data.openComplaints), targetKey: "complaints" })
          }
          if (typeof data.totalOrders === "number") {
            nextMetrics.push({ label: "Tracked Orders", value: String(data.totalOrders), targetKey: "custom_orders" })
          }
        }
      }
      setMetrics(nextMetrics)
      setTrendPoints(nextTrend)
    } catch {
      // ignore offline error
    } finally {
      setLoading(false)
    }
  }, [authFetch, user])

  useEffect(() => {
    void loadOverviewMetrics(false)
  }, [loadOverviewMetrics])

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
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>Server: {apiBaseUrl}</Text>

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
            <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 92, paddingTop: 10 }}>
              {(() => {
                const maxRev = Math.max(1, ...trendPoints.map((pt) => pt.revenue))
                return trendPoints.map((pt) => {
                  const h = Math.max(8, Math.round((pt.revenue / maxRev) * 60))
                  return (
                    <View key={pt.month} style={{ alignItems: "center", gap: 4, flex: 1 }}>
                      <View style={{ width: 16, height: h, borderRadius: 6, backgroundColor: tokens.accent }} />
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{pt.month}</Text>
                    </View>
                  )
                })
              })()}
            </View>
          </View>
        ) : null}

        {/* Quick Workspace Grid showing all role features right on home */}
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.mutedForeground, letterSpacing: 0.6 }}>
            ALL WORKSPACE MODULES ({visibleNavItems.filter((i) => i.key !== "dashboard").length})
          </Text>
          <View style={styles.quickGrid}>
            {visibleNavItems
              .filter((item) => item.key !== "dashboard")
              .map((item) => {
                const Icon = getNavIcon(item.key)
                return (
                  <AnimatedPressable
                    key={item.key}
                    scaleTo={0.96}
                    onPress={() => setActiveNavKey(item.key)}
                    style={[styles.quickTile, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                  >
                    <View style={[styles.quickIcon, { backgroundColor: tokens.sidebarAccent }]}>
                      <Icon size={16} color={tokens.sidebarAccentForeground} />
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {item.label}
                    </Text>
                    <ChevronRight size={13} color={tokens.mutedForeground} />
                  </AnimatedPressable>
                )
              })}
          </View>
        </View>

        {renderPermissionsReadOnly()}
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      {/* Top Role Header */}
      <View style={[styles.topHeader, { backgroundColor: tokens.background, borderBottomColor: tokens.border }]}>
        <View style={styles.topHeaderLeft}>
          <AnimatedPressable onPress={openDrawer} style={styles.menuBtn} accessibilityLabel="Toggle navigation menu">
            <Menu size={20} color={tokens.foreground} />
          </AnimatedPressable>
          <View style={styles.breadcrumbRow}>
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
              {workspaceTitle}
            </Text>
            <ChevronRight size={14} color={tokens.mutedForeground} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
              {activeNav?.label || "Dashboard"}
            </Text>
          </View>
        </View>

        <View style={styles.topHeaderRight}>
          <AnimatedPressable
            onPress={toggleTheme}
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
