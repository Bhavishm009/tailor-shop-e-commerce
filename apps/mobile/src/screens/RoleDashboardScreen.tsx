import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  DollarSign,
  FileText,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  RefreshCw,
  Ruler,
  Scissors,
  Settings,
  Shield,
  ShieldCheck,
  Star,
  Store,
  Sun,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react-native"
import {
  MODULE_LABELS,
  ROLE_NAV_ITEMS,
  ROLE_WORKSPACE_TITLES,
  type RoleNavKey,
} from "../config/roles"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { BrandLogoMark } from "../components/BrandLogoMark"

type MetricCard = {
  label: string
  value: string
}

type GenericRow = {
  id: string
  title: string
  subtitle: string
  meta?: string
}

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
  const { tokens, isDark, toggleTheme, refreshAppearance, apiBaseUrl } = useMobileTheme()
  const { user, permissions, can, refreshPermissions, logout, authFetch } = useAuth()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [activeNavKey, setActiveNavKey] = useState<RoleNavKey>("dashboard")
  const [logoError, setLogoError] = useState(false)

  const [metrics, setMetrics] = useState<MetricCard[]>([])
  const [sectionRows, setSectionRows] = useState<GenericRow[]>([])
  const [sectionLoading, setSectionLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (!drawerOpen) return
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setDrawerOpen(false)
      return true
    })
    return () => sub.remove()
  }, [drawerOpen])

  const visibleNavItems = useMemo(() => {
    if (!user) return []
    const items = ROLE_NAV_ITEMS[user.role] || ROLE_NAV_ITEMS.CUSTOMER
    const permKeys = Object.keys(permissions)
    if (permKeys.length === 0) return items
    return items.filter(
      (item) =>
        !item.permissionModule ||
        (user.role === "ADMIN" && item.permissionModule === "roles_permissions") ||
        can(item.permissionModule, "view"),
    )
  }, [can, permissions, user])

  const activeNav = useMemo(
    () => visibleNavItems.find((item) => item.key === activeNavKey) || visibleNavItems[0],
    [activeNavKey, visibleNavItems],
  )

  const loadOverviewMetrics = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const nextMetrics: MetricCard[] = []
      if (user.role === "ADMIN" || user.role === "MANAGER") {
        const dashRes = await authFetch("/api/admin/dashboard")
        if (dashRes.ok) {
          const data = (await dashRes.json()) as {
            totalUsers?: number
            totalOrders?: number
            totalRevenue?: number
          }
          if (typeof data.totalOrders === "number") nextMetrics.push({ label: "Total Orders", value: String(data.totalOrders) })
          if (typeof data.totalUsers === "number") nextMetrics.push({ label: "Total Users", value: String(data.totalUsers) })
          if (typeof data.totalRevenue === "number") {
            nextMetrics.push({ label: "Revenue", value: `Rs. ${data.totalRevenue.toLocaleString("en-IN")}` })
          }
        }
      } else if (user.role === "TAILOR" || user.role === "CUTTER") {
        const res = await authFetch("/api/tailor/orders")
        if (res.ok) {
          const d = (await res.json()) as unknown[] | { orders?: unknown[] }
          const list = Array.isArray(d) ? d : d.orders || []
          nextMetrics.push({ label: "Assigned Orders", value: String(list.length) })
        }
      } else if (user.role === "ACCOUNTANT") {
        const res = await authFetch("/api/accountant/overview")
        if (res.ok) {
          const data = (await res.json()) as { pendingPayouts?: number; paidAmount?: number }
          if (typeof data.pendingPayouts === "number") {
            nextMetrics.push({ label: "Pending Payouts", value: String(data.pendingPayouts) })
          }
          if (typeof data.paidAmount === "number") {
            nextMetrics.push({ label: "Paid Total", value: `Rs. ${data.paidAmount.toLocaleString("en-IN")}` })
          }
        }
      } else if (user.role === "CUSTOMER_CARE") {
        const res = await authFetch("/api/customer-care/overview")
        if (res.ok) {
          const data = (await res.json()) as { openComplaints?: number; totalOrders?: number }
          if (typeof data.openComplaints === "number") {
            nextMetrics.push({ label: "Open Complaints", value: String(data.openComplaints) })
          }
          if (typeof data.totalOrders === "number") {
            nextMetrics.push({ label: "Tracked Orders", value: String(data.totalOrders) })
          }
        }
      } else {
        const [ordRes, stitchRes, measRes] = await Promise.all([
          authFetch("/api/orders"),
          authFetch("/api/stitching-orders").catch(() => null),
          authFetch("/api/measurements").catch(() => null),
        ])
        if (ordRes.ok) {
          const d = (await ordRes.json()) as unknown[] | { orders?: unknown[] }
          const list = Array.isArray(d) ? d : d.orders || []
          nextMetrics.push({ label: "My Orders", value: String(list.length) })
        }
        if (stitchRes && stitchRes.ok) {
          const d = (await stitchRes.json()) as unknown[] | { orders?: unknown[] }
          const list = Array.isArray(d) ? d : d.orders || []
          nextMetrics.push({ label: "Custom Stitching", value: String(list.length) })
        }
        if (measRes && measRes.ok) {
          const d = (await measRes.json()) as unknown[]
          if (Array.isArray(d)) nextMetrics.push({ label: "Measurements", value: String(d.length) })
        }
      }
      setMetrics(nextMetrics)
    } catch {
      // ignore offline error
    } finally {
      setLoading(false)
    }
  }, [authFetch, user])

  const loadSectionData = useCallback(
    async (key: RoleNavKey) => {
      if (!user || key === "dashboard" || key === "permissions" || key === "profile" || key === "settings") {
        setSectionRows([])
        return
      }
      setSectionLoading(true)
      try {
        let endpoint = ""
        if (key === "users") endpoint = "/api/admin/users"
        else if (key === "roles") endpoint = "/api/admin/roles"
        else if (key === "products") endpoint = "/api/products"
        else if (key === "product_masters") endpoint = "/api/admin/product-masters"
        else if (key === "blogs") endpoint = "/api/blogs"
        else if (key === "orders") {
          endpoint =
            user.role === "CUSTOMER"
              ? "/api/orders"
              : user.role === "CUSTOMER_CARE"
                ? "/api/customer-care/orders"
                : "/api/admin/ready-made-orders"
        } else if (key === "custom_orders") {
          endpoint =
            user.role === "TAILOR" || user.role === "CUTTER"
              ? "/api/tailor/orders"
              : user.role === "CUSTOMER"
                ? "/api/stitching-orders"
                : "/api/admin/custom-orders"
        } else if (key === "chats") endpoint = "/api/chats"
        else if (key === "tailor_accounts") {
          endpoint =
            user.role === "TAILOR" || user.role === "CUTTER"
              ? "/api/tailor/account"
              : user.role === "ACCOUNTANT"
                ? "/api/accountant/payouts"
                : "/api/admin/tailor-accounts"
        } else if (key === "earnings") endpoint = "/api/tailor/earnings"
        else if (key === "stitching_services") endpoint = "/api/admin/stitching-services"
        else if (key === "fabrics") endpoint = "/api/admin/fabrics"
        else if (key === "reviews") endpoint = "/api/admin/reviews"
        else if (key === "notifications") endpoint = "/api/notifications"
        else if (key === "measurements") endpoint = "/api/measurements"
        else if (key === "complaints") endpoint = "/api/customer-care/complaints"

        if (!endpoint) {
          setSectionRows([])
          return
        }

        const res = await authFetch(endpoint)
        if (!res.ok) {
          setSectionRows([])
          return
        }

        const json = (await res.json()) as Record<string, unknown> | Array<Record<string, unknown>>
        let list: Array<Record<string, unknown>> = []
        if (Array.isArray(json)) {
          list = json
        } else {
          const candidate =
            json.items ??
            json.users ??
            json.orders ??
            json.services ??
            json.fabrics ??
            json.blogs ??
            json.posts ??
            json.reviews ??
            json.notifications ??
            json.payouts ??
            json.accounts ??
            json.tailors ??
            json.complaints ??
            json.masters ??
            json.roles
          if (Array.isArray(candidate)) {
            list = candidate as Array<Record<string, unknown>>
          } else if (json && typeof json === "object") {
            list = [json]
          }
        }

        const mapped: GenericRow[] = list.slice(0, 30).map((item, idx) => {
          const id = String(item.id ?? item.orderId ?? `${key}-${idx}`)
          const title = String(
            item.name ??
              item.title ??
              item.stitchingService ??
              item.orderCode ??
              item.customerName ??
              item.email ??
              item.label ??
              `Record #${id.slice(-6).toUpperCase()}`,
          )
          const subtitle = String(
            item.email ??
              item.status ??
              item.orderStatus ??
              item.category ??
              item.message ??
              item.role ??
              item.type ??
              item.measurementType ??
              "",
          )
          const numericAmt = item.totalAmount ?? item.price ?? item.customerPrice ?? item.amount ?? item.balance
          const meta =
            typeof numericAmt === "number"
              ? `Rs. ${numericAmt.toLocaleString("en-IN")}`
              : typeof item.stock === "number"
                ? `Stock: ${item.stock}`
                : item.roleLabel
                  ? String(item.roleLabel)
                  : undefined
          return { id, title, subtitle, meta }
        })
        setSectionRows(mapped)
      } catch {
        setSectionRows([])
      } finally {
        setSectionLoading(false)
      }
    },
    [authFetch, user],
  )

  useEffect(() => {
    void loadOverviewMetrics()
  }, [loadOverviewMetrics])

  useEffect(() => {
    if (activeNav) {
      void loadSectionData(activeNav.key)
    }
  }, [activeNav, loadSectionData])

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
    await Promise.all([
      refreshPermissions(),
      refreshAppearance(),
      loadOverviewMetrics(),
      activeNav ? loadSectionData(activeNav.key) : Promise.resolve(),
    ])
    setRefreshing(false)
  }

  const handleLogout = async () => {
    setDrawerOpen(false)
    setProfileMenuOpen(false)
    await logout()
    onLoggedOut()
  }

  const renderPermissionsMatrix = () => (
    <View
      style={[
        styles.card,
        { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 },
      ]}
    >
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
                {
                  borderColor: tokens.border,
                  backgroundColor: tokens.background,
                  borderRadius: Math.max(8, tokens.radius - 2),
                },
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
                    {act.enabled ? (
                      <Check size={10} color={tokens.primaryForeground} />
                    ) : (
                      <X size={10} color={tokens.mutedForeground} />
                    )}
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

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      {/* RoleShell Top Header matching apps/web/components/role-shell.tsx */}
      <View
        style={[
          styles.topHeader,
          { backgroundColor: tokens.background, borderBottomColor: tokens.border },
        ]}
      >
        <View style={styles.topHeaderLeft}>
          <Pressable
            onPress={() => {
              setProfileMenuOpen(false)
              setDrawerOpen(true)
            }}
            style={styles.menuBtn}
            accessibilityLabel="Toggle navigation menu"
          >
            <Menu size={20} color={tokens.foreground} />
          </Pressable>
          <View style={styles.breadcrumbRow}>
            <Text style={{ fontSize: 13, color: tokens.mutedForeground }} numberOfLines={1}>
              {workspaceTitle}
            </Text>
            <ChevronRight size={14} color={tokens.mutedForeground} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
              {activeNav?.label || "Dashboard"}
            </Text>
          </View>
        </View>

        <View style={styles.topHeaderRight}>
          <Pressable
            onPress={toggleTheme}
            style={[
              styles.headerIconBtn,
              { backgroundColor: tokens.card, borderColor: tokens.border },
            ]}
            accessibilityLabel="Toggle theme"
          >
            {isDark ? <Sun size={17} color={tokens.foreground} /> : <Moon size={17} color={tokens.foreground} />}
          </Pressable>

          <Pressable
            onPress={() => setProfileMenuOpen((p) => !p)}
            style={[
              styles.avatarCircle,
              { backgroundColor: tokens.secondary, borderColor: tokens.border },
            ]}
            accessibilityLabel="Open profile menu"
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>{initials}</Text>
          </Pressable>
        </View>
      </View>

      {/* Quick Profile Dropdown */}
      {profileMenuOpen ? (
        <View
          style={[
            styles.profilePopover,
            { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
          ]}
        >
          <View style={{ paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{user.name}</Text>
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{user.email}</Text>
          </View>
          <Pressable
            onPress={() => {
              setProfileMenuOpen(false)
              setActiveNavKey("profile")
            }}
            style={styles.popoverItem}
          >
            <User size={15} color={tokens.foreground} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Profile</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setProfileMenuOpen(false)
              onViewStorefront()
            }}
            style={styles.popoverItem}
          >
            <Store size={15} color={tokens.foreground} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>View Storefront</Text>
          </Pressable>
          <Pressable onPress={() => void handleLogout()} style={styles.popoverItem}>
            <LogOut size={15} color={tokens.destructive} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.destructive }}>Logout</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Main Role Content Area */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={tokens.accent} />}
      >
        {activeNav?.key === "permissions" ? (
          renderPermissionsMatrix()
        ) : activeNav?.key === "profile" || activeNav?.key === "settings" ? (
          <View style={{ gap: 14 }}>
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 },
              ]}
            >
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
                <Pressable
                  onPress={() => void handleRefresh()}
                  style={[
                    styles.actionBtn,
                    { flex: 1, borderColor: tokens.border, backgroundColor: tokens.secondary, borderRadius: tokens.radius },
                  ]}
                >
                  <RefreshCw size={14} color={tokens.foreground} />
                  <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Sync Roles & Theme</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleLogout()}
                  style={[
                    styles.actionBtn,
                    { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius },
                  ]}
                >
                  <LogOut size={14} color={tokens.destructive} />
                  <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.destructive }}>Logout</Text>
                </Pressable>
              </View>
            </View>
            {renderPermissionsMatrix()}
          </View>
        ) : activeNav && activeNav.key !== "dashboard" ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={[styles.sectionHeading, { color: tokens.foreground }]}>{activeNav.label}</Text>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{sectionRows.length} items</Text>
            </View>

            {sectionLoading ? (
              <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
            ) : sectionRows.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                ]}
              >
                <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
                  No {activeNav.label.toLowerCase()} records found yet. Pull down to refresh.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {sectionRows.map((row) => (
                  <View
                    key={row.id}
                    style={[
                      styles.orderRow,
                      { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                        {row.title}
                      </Text>
                      {row.subtitle ? (
                        <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={2}>
                          {row.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {row.meta ? (
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>{row.meta}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : (
          /* Dashboard Overview */
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 },
              ]}
            >
              <View style={[styles.roleBadge, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border }]}>
                <Shield size={12} color={tokens.sidebarAccentForeground} />
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                  {user.roleLabel}
                </Text>
              </View>
              <Text style={[styles.workspaceTitle, { color: tokens.foreground }]}>{workspaceTitle}</Text>
              <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
                {user.name} • {user.email}
              </Text>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void handleRefresh()}
                  style={[
                    styles.actionBtn,
                    { flex: 1, borderColor: tokens.border, backgroundColor: tokens.secondary, borderRadius: tokens.radius },
                  ]}
                >
                  <RefreshCw size={14} color={tokens.foreground} />
                  <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Sync Roles & Theme</Text>
                </Pressable>
                <Pressable
                  onPress={onViewStorefront}
                  style={[
                    styles.actionBtn,
                    { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius },
                  ]}
                >
                  <Store size={14} color={tokens.foreground} />
                  <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Storefront</Text>
                </Pressable>
              </View>
            </View>

            {loading && metrics.length === 0 ? (
              <ActivityIndicator color={tokens.accent} />
            ) : metrics.length > 0 ? (
              <View style={styles.metricGrid}>
                {metrics.map((m) => (
                  <View
                    key={m.label}
                    style={[
                      styles.metricCard,
                      { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.mutedForeground }}>{m.label}</Text>
                    <Text style={{ fontSize: 22, fontWeight: "700", color: tokens.accent, marginTop: 4 }}>{m.value}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {renderPermissionsMatrix()}
          </>
        )}
      </ScrollView>

      {/* In-Tree Slide-Over Drawer (stays strictly inside SafeAreaView, never overlaps Android notification bar) */}
      {drawerOpen ? (
        <View style={styles.drawerOverlay} pointerEvents="box-none">
          <View
            style={[
              styles.drawerPanel,
              { backgroundColor: tokens.sidebar, borderRightColor: tokens.sidebarBorder },
            ]}
          >
            {/* Brand + Close + Portal Status */}
            <View style={styles.drawerTop}>
              <View style={styles.drawerBrandRow}>
                <View style={styles.drawerBrandLeft}>
                  <BrandLogoMark size={28} />
                  <Text style={{ fontSize: 17, fontWeight: "700", color: tokens.sidebarForeground }} numberOfLines={1}>
                    {tokens.brandName}
                  </Text>
                </View>
                <Pressable onPress={() => setDrawerOpen(false)} style={styles.closeBtn} accessibilityLabel="Close menu">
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

            {/* Drawer Nav Items using exact web --sidebar-accent & --sidebar-accent-foreground */}
            <ScrollView style={styles.drawerScroll} contentContainerStyle={{ gap: 3, paddingBottom: 8 }}>
              {visibleNavItems.map((item) => {
                const Icon = getNavIcon(item.key)
                const active = activeNav?.key === item.key
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      setActiveNavKey(item.key)
                      setDrawerOpen(false)
                    }}
                    style={[
                      styles.drawerNavItem,
                      {
                        backgroundColor: active ? tokens.sidebarAccent : "transparent",
                        borderRadius: Math.min(tokens.radius, 10),
                      },
                    ]}
                  >
                    <Icon
                      size={16}
                      color={active ? tokens.sidebarAccentForeground : tokens.mutedForeground}
                    />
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

            {/* Bottom Storefront + Profile Strip */}
            <View style={[styles.drawerFooter, { borderTopColor: tokens.sidebarBorder }]}>
              <Pressable
                onPress={() => {
                  setDrawerOpen(false)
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
          </View>

          <Pressable style={styles.drawerScrim} onPress={() => setDrawerOpen(false)} />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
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
  profilePopover: {
    position: "absolute",
    top: 58,
    right: 12,
    width: 220,
    borderWidth: 1,
    padding: 12,
    gap: 6,
    zIndex: 50,
    elevation: 6,
  },
  popoverItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 7,
  },
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 28,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: "700",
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
  orderRow: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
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
  drawerOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    flexDirection: "row",
  },
  drawerPanel: {
    width: 272,
    height: "100%",
    borderRightWidth: 1,
    justifyContent: "space-between",
    elevation: 10,
  },
  drawerScrim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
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
  drawerLogoImg: {
    width: 28,
    height: 28,
    borderRadius: 6,
  },
  drawerLogoFallback: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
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
