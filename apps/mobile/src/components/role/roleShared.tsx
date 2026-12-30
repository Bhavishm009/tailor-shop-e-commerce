import React, { useContext, useEffect } from "react"
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native"
import { ChevronLeft, Plus, Search } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"

export type TopSubHeaderState = {
  title: string
  subtitle?: string
  onBack: () => void
  rightAction?: React.ReactNode
}

export const TopSubHeaderSetterContext = React.createContext<
  ((state: TopSubHeaderState | null) => void) | null
>(null)

export type PendingOrderCustomer = {
  id: string
  name: string
  email?: string
  phone?: string | null
  measurementId?: string
}

export type RolePanelContext = {
  role: string
  roles: string[]
  userId: string
  can: (moduleKey: string, action: "view" | "add" | "edit" | "delete") => boolean
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onOpenChatOrder?: (orderId: string) => void
  getCache: <T>(key: string) => T | undefined
  setCache: <T>(key: string, value: T) => void
  refreshTick: number
  registerBackHandler?: (fn: (() => boolean) | null) => void
  showToast?: (message: string, tone?: "success" | "error" | "info") => void
  pendingAction?: "add_customer" | "create_order" | null
  clearPendingAction?: () => void
  pendingOrderCustomer?: PendingOrderCustomer | null
  onBookOrderForCustomer?: (customer: PendingOrderCustomer) => void
  onClearPendingOrderCustomer?: () => void
  onNavigateSection?: (key: string) => void
}

export function RoleSubPageHeader({
  title,
  subtitle,
  onBack,
  rightAction,
}: {
  title: string
  subtitle?: string
  onBack: () => void
  rightAction?: React.ReactNode
}) {
  const { tokens } = useMobileTheme()
  const setTopSubHeader = useContext(TopSubHeaderSetterContext)

  useEffect(() => {
    if (!setTopSubHeader) return
    setTopSubHeader({ title, subtitle, onBack, rightAction })
    return () => {
      setTopSubHeader(null)
    }
  }, [onBack, rightAction, setTopSubHeader, subtitle, title])

  // Option A Unified Top Bar handles Back + Title/Subtitle cleanly in the single top header
  if (setTopSubHeader) {
    return null
  }

  return (
    <View style={[styles.subPageHeader, { borderBottomColor: tokens.border }]}>
      <AnimatedPressable
        onPress={onBack}
        style={[
          styles.backBtn,
          { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
        ]}
        accessibilityLabel="Go back"
      >
        <ChevronLeft size={16} color={tokens.foreground} />
        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Back</Text>
      </AnimatedPressable>

      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightAction ? <View>{rightAction}</View> : null}
    </View>
  )
}

export function StatusPill({ status }: { status?: string | null }) {
  const { tokens } = useMobileTheme()
  const raw = (status || "").toUpperCase()
  let bg = tokens.secondary
  let fg = tokens.foreground
  if (["COMPLETED", "DELIVERED", "PAID", "APPROVED", "RESOLVED", "ACTIVE", "PUBLISHED"].includes(raw)) {
    bg = "rgba(22,163,74,0.14)"
    fg = "#16A34A"
  } else if (["PENDING", "OPEN", "IN_REVIEW", "ASSIGNED", "PROCESSING"].includes(raw)) {
    bg = "rgba(217,119,6,0.14)"
    fg = "#D97706"
  } else if (["STITCHING", "SHIPPED"].includes(raw)) {
    bg = tokens.sidebarAccent
    fg = tokens.sidebarAccentForeground
  } else if (["CANCELLED", "REJECTED", "INACTIVE", "DRAFT"].includes(raw)) {
    bg = "rgba(200,40,40,0.12)"
    fg = tokens.destructive
  }

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={{ fontSize: 10, fontWeight: "700", color: fg }}>{status || "N/A"}</Text>
    </View>
  )
}

export function RoleSectionToolbar({
  title,
  count,
  search,
  onSearchChange,
  searchPlaceholder = "Search...",
  canAdd,
  addLabel = "Add",
  onAdd,
  rightActions,
  filters,
  activeFilter,
  onSelectFilter,
}: {
  title: string
  count: number
  search?: string
  onSearchChange?: (text: string) => void
  searchPlaceholder?: string
  canAdd?: boolean
  addLabel?: string
  onAdd?: () => void
  rightActions?: React.ReactNode
  filters?: string[]
  activeFilter?: string
  onSelectFilter?: (value: string) => void
}) {
  const { tokens } = useMobileTheme()

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.titleRow}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flex: 1 }}>
          <Text style={[styles.heading, { color: tokens.foreground }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>({count})</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {rightActions}
          {canAdd && onAdd ? (
            <AnimatedPressable
              onPress={onAdd}
              style={[styles.addBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Plus size={14} color={tokens.primaryForeground} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>{addLabel}</Text>
            </AnimatedPressable>
          ) : null}
        </View>
      </View>

      {onSearchChange !== undefined ? (
        <View style={[styles.searchBox, { borderBottomColor: tokens.input }]}>
          <Search size={15} color={tokens.mutedForeground} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder={searchPlaceholder}
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.searchInput, { color: tokens.foreground }]}
          />
        </View>
      ) : null}

      {filters && filters.length > 0 && onSelectFilter ? (
        <View style={styles.filterWrap}>
          {filters.map((f) => {
            const active = activeFilter === f
            return (
              <Pressable
                key={f}
                onPress={() => onSelectFilter(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? tokens.primary : tokens.card,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: active ? "700" : "500",
                    color: active ? tokens.primaryForeground : tokens.mutedForeground,
                  }}
                >
                  {f}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </View>
  )
}

export function RoleEmptyOrLoading({ loading, emptyText }: { loading: boolean; emptyText: string }) {
  const { tokens } = useMobileTheme()
  if (loading) return <ActivityIndicator color={tokens.accent} style={{ marginVertical: 24 }} />
  return (
    <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
      <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>{emptyText}</Text>
    </View>
  )
}

export function DetailField({ label, value }: { label: string; value?: string | number | null }) {
  const { tokens } = useMobileTheme()
  if (value === undefined || value === null || value === "") return null
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground, letterSpacing: 0.6 }}>
        {label.toUpperCase()}
      </Text>
      <Text style={{ fontSize: 13, fontWeight: "500", color: tokens.foreground }}>{String(value)}</Text>
    </View>
  )
}

export function SummaryCalcRow({
  label,
  value,
  bold,
  accent,
  note,
}: {
  label: string
  value: string
  bold?: boolean
  accent?: boolean
  note?: string
}) {
  const { tokens } = useMobileTheme()
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontSize: bold ? 14 : 12,
            fontWeight: bold ? "700" : "500",
            color: bold ? tokens.foreground : tokens.mutedForeground,
          }}
        >
          {label}
        </Text>
        {note ? (
          <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{note}</Text>
        ) : null}
      </View>
      <Text
        style={{
          fontSize: bold ? 15 : 13,
          fontWeight: bold ? "700" : "600",
          color: accent ? tokens.accent : tokens.foreground,
          textAlign: "right",
        }}
      >
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  subPageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 4,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heading: {
    fontSize: 19,
    fontWeight: "700",
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1.25,
    paddingVertical: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  filterWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  pill: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  emptyCard: {
    borderWidth: 1,
    padding: 16,
  },
})
