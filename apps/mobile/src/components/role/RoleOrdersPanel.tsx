import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native"
import { ChevronRight, MessageSquare, QrCode, UserCheck } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"
import { UnderlineInput } from "../UnderlineInput"
import {
  DetailField,
  RoleEmptyOrLoading,
  type RolePanelContext,
  RoleSectionToolbar,
  RoleSubPageHeader,
  StatusPill,
} from "./roleShared"

type OrderRecord = {
  id: string
  orderNumber?: string
  orderCode?: string
  status?: string
  totalAmount?: number
  price?: number
  stitchingPrice?: number
  clothPrice?: number
  stitchingService?: string
  clothType?: string
  clothSource?: string
  clothName?: string
  contactName?: string
  contactPhone?: string
  addressLine1?: string
  addressCity?: string
  addressState?: string
  addressPostalCode?: string
  notes?: string
  createdAt?: string
  customer?: { id?: string; name?: string; email?: string; phone?: string }
  address?: {
    street?: string
    city?: string
    state?: string
    postalCode?: string
    country?: string
  }
  measurement?: {
    measurementType?: string
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    shirtLength?: number | null
    neck?: number | null
    inseam?: number | null
    outseam?: number | null
    notes?: string | null
    customData?: Record<string, unknown> | null
  } | null
  assignment?: {
    id?: string
    tailorId?: string
    payoutAmount?: number
    payoutStatus?: string
    tailor?: { id?: string; name?: string; email?: string; phone?: string }
  } | null
  items?: Array<{
    id?: string
    quantity: number
    price: number
    size?: string | null
    color?: string | null
    product?: { id: string; name: string; category?: string }
  }>
}

type EligibleTailor = {
  id: string
  name: string
  email: string
  specializations?: string
  activeOrders: number
  specializationMatch: boolean
}

const READY_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]
const CUSTOM_STATUSES = ["PENDING", "ASSIGNED", "STITCHING", "COMPLETED", "DELIVERED"]

export function RoleOrdersPanel({
  mode,
  ctx,
}: {
  mode: "orders" | "custom_orders"
  ctx: RolePanelContext
}) {
  const { tokens } = useMobileTheme()
  const isCustom = mode === "custom_orders"
  const isTailor = ctx.role === "TAILOR" || ctx.role === "CUTTER"

  const canEditOrder = isCustom ? ctx.can("custom_orders", "edit") : ctx.can("ready_made_orders", "edit")
  const canEditTailorQueue = isTailor && (ctx.can("tailor_assignments", "edit") || ctx.role === "TAILOR" || ctx.role === "CUTTER")

  const [rows, setRows] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [scanCode, setScanCode] = useState("")
  const [scanning, setScanning] = useState(false)

  const [selected, setSelected] = useState<OrderRecord | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [tailors, setTailors] = useState<EligibleTailor[]>([])
  const [acting, setActing] = useState(false)

  useEffect(() => {
    ctx.registerBackHandler?.(() => {
      if (selected) {
        setSelected(null)
        return true
      }
      return false
    })
    return () => {
      ctx.registerBackHandler?.(null)
    }
  }, [ctx, selected])

  const loadList = useCallback(async (force = true) => {
    const cacheKey = `orders:${mode}:${ctx.role}`
    if (!force) {
      const cached = ctx.getCache<OrderRecord[]>(cacheKey)
      if (cached) {
        setRows(cached)
        setLoading(false)
        return
      }
    }
    setLoading(true)
    try {
      const endpoint = isCustom
        ? isTailor
          ? "/api/tailor/orders"
          : ctx.role === "CUSTOMER"
            ? "/api/stitching-orders"
            : "/api/admin/custom-orders"
        : ctx.role === "CUSTOMER_CARE"
          ? "/api/customer-care/orders"
          : ctx.role === "CUSTOMER"
            ? "/api/orders"
            : "/api/admin/ready-made-orders"

      const res = await ctx.authFetch(endpoint)
      if (!res.ok) {
        setRows([])
        return
      }
      const data = (await res.json()) as OrderRecord[] | { orders?: OrderRecord[]; items?: OrderRecord[] }
      const list = Array.isArray(data) ? data : data.orders || data.items || []
      ctx.setCache(cacheKey, list)
      setRows(list)
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [ctx, isCustom, isTailor, mode])

  useEffect(() => {
    setSelected(null)
    void loadList(false)
  }, [loadList, mode])

  const openOrderDetail = async (row: OrderRecord) => {
    setSelected(row)
    setTailors([])
    setDetailLoading(true)
    try {
      const detailUrl = isCustom
        ? isTailor
          ? `/api/tailor/orders/${row.id}`
          : `/api/admin/custom-orders/${row.id}`
        : `/api/admin/ready-made-orders/${row.id}`
      const res = await ctx.authFetch(detailUrl)
      if (res.ok) {
        const detailed = (await res.json()) as OrderRecord
        setSelected(detailed)
      }
      if (isCustom && canEditOrder && !isTailor && row.status === "PENDING") {
        const tRes = await ctx.authFetch(`/api/admin/custom-orders/${row.id}/tailors`)
        if (tRes.ok) {
          const list = (await tRes.json()) as EligibleTailor[]
          setTailors(Array.isArray(list) ? list : [])
        }
      }
    } catch {
      // keep shallow row
    } finally {
      setDetailLoading(false)
    }
  }

  const handleScanLookup = async () => {
    const clean = scanCode.trim()
    if (!clean) return
    setScanning(true)
    try {
      const url = isTailor
        ? `/api/tailor/orders/scan/${encodeURIComponent(clean)}`
        : `/api/admin/custom-orders/scan/${encodeURIComponent(clean)}`
      const res = await ctx.authFetch(url)
      const data = (await res.json()) as OrderRecord & { error?: string }
      if (!res.ok) {
        Alert.alert("Lookup Failed", data.error || "Order code not found.")
        return
      }
      setScanCode("")
      await openOrderDetail(data)
    } finally {
      setScanning(false)
    }
  }

  const handleClaimByScan = async (orderId: string) => {
    const code = `ST-${orderId.slice(-6).toUpperCase()}`
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/tailor/orders/scan/${encodeURIComponent(code)}`, { method: "POST" })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        Alert.alert("Claim Failed", data.error || "Could not claim this order.")
        return
      }
      Alert.alert("Order Claimed", `${code} is now assigned to you.`)
      await loadList()
      setSelected(null)
    } finally {
      setActing(false)
    }
  }

  const handleReadyStatusChange = async (orderId: string, nextStatus: string) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        Alert.alert("Update Failed", data.error || "Failed to update order status.")
        return
      }
      setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const handleAdminCustomStatusChange = async (orderId: string, nextStatus: string) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "CUSTOM", status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        Alert.alert("Update Failed", data.error || "Failed to update custom order status.")
        return
      }
      setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const handleAssignTailor = async (orderId: string, tailorId?: string) => {
    if (!canEditOrder) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/admin/custom-orders/${orderId}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tailorId ? { tailorId } : {}),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        Alert.alert("Assign Failed", data.error || "Could not assign tailor.")
        return
      }
      Alert.alert("Assigned", "Custom order has been assigned cleanly.")
      await loadList()
      setSelected(null)
    } finally {
      setActing(false)
    }
  }

  const handleTailorProgress = async (orderId: string, nextStatus: "STITCHING" | "COMPLETED") => {
    if (!canEditTailorQueue) return
    setActing(true)
    try {
      const res = await ctx.authFetch(`/api/tailor/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        Alert.alert("Update Failed", data.error || "Failed to update stitching status.")
        return
      }
      setSelected((prev) => (prev ? { ...prev, status: nextStatus } : null))
      await loadList()
    } finally {
      setActing(false)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (statusFilter !== "ALL" && (r.status || "").toUpperCase() !== statusFilter) return false
      if (!q) return true
      const hay = [
        r.id,
        r.orderNumber,
        r.orderCode,
        r.stitchingService,
        r.customer?.name,
        r.customer?.email,
        r.contactName,
        r.assignment?.tailor?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rows, search, statusFilter])

  const filterList = ["ALL", ...(isCustom ? CUSTOM_STATUSES : READY_STATUSES)]

  // Separate Order Detail Sub-Page
  if (selected) {
    const code =
      selected.orderCode ||
      selected.orderNumber ||
      (isCustom ? `ST-${selected.id.slice(-6).toUpperCase()}` : `Order #${selected.id.slice(-6).toUpperCase()}`)

    return (
      <View style={{ gap: 14 }}>
        <RoleSubPageHeader
          title={code}
          subtitle={selected.stitchingService || selected.customer?.name || "Order Details"}
          onBack={() => setSelected(null)}
          rightAction={<StatusPill status={selected.status} />}
        />

        {detailLoading ? <ActivityIndicator color={tokens.accent} /> : null}

        <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
          <DetailField label="Service / Type" value={selected.stitchingService || "Ready-Made Order"} />
          <DetailField label="Customer" value={selected.customer?.name || selected.contactName} />
          <DetailField
            label="Phone / Email"
            value={[selected.contactPhone || selected.customer?.phone, selected.customer?.email].filter(Boolean).join(" • ")}
          />
          <DetailField
            label="Address"
            value={
              selected.addressLine1
                ? [selected.addressLine1, selected.addressCity, selected.addressState, selected.addressPostalCode]
                    .filter(Boolean)
                    .join(", ")
                : selected.address
                  ? [selected.address.street, selected.address.city, selected.address.state, selected.address.postalCode]
                      .filter(Boolean)
                      .join(", ")
                  : undefined
            }
          />
          <DetailField
            label="Amount"
            value={`Rs. ${Number(selected.totalAmount ?? selected.price ?? 0).toLocaleString("en-IN")}`}
          />
          {selected.clothSource || selected.clothType ? (
            <DetailField
              label="Cloth & Fabric"
              value={[selected.clothSource, selected.clothType, selected.clothName].filter(Boolean).join(" • ")}
            />
          ) : null}
          {selected.notes ? <DetailField label="Notes" value={selected.notes} /> : null}
        </View>

        {selected.items && selected.items.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>ORDER ITEMS ({selected.items.length})</Text>
            {selected.items.map((item, idx) => (
              <View
                key={item.id || idx}
                style={[styles.lineRow, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius - 2 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    {item.product?.name || "Product"}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    {[item.size ? `Size ${item.size}` : null, item.color, `Qty: ${item.quantity}`].filter(Boolean).join(" • ")}
                  </Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                  Rs. {item.price.toLocaleString("en-IN")}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {selected.measurement ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={styles.subLabel(tokens)}>
              MEASUREMENTS ({selected.measurement.measurementType || "CUSTOM"})
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {[
                ["Chest", selected.measurement.chest],
                ["Waist", selected.measurement.waist],
                ["Hip", selected.measurement.hip],
                ["Shoulder", selected.measurement.shoulder],
                ["Sleeve", selected.measurement.sleeveLength],
                ["Length", selected.measurement.shirtLength],
                ["Neck", selected.measurement.neck],
                ["Inseam", selected.measurement.inseam],
                ["Outseam", selected.measurement.outseam],
              ]
                .filter(([, val]) => typeof val === "number")
                .map(([k, val]) => (
                  <View key={String(k)} style={[styles.measChip, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
                    <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{k}</Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{val}&quot;</Text>
                  </View>
                ))}
              {selected.measurement.customData
                ? Object.entries(selected.measurement.customData).map(([k, v]) => (
                    <View key={k} style={[styles.measChip, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{k}</Text>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{String(v)}</Text>
                    </View>
                  ))
                : null}
            </View>
          </View>
        ) : null}

        {selected.assignment?.tailor ? (
          <View style={[styles.detailBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <DetailField label="Assigned Tailor" value={selected.assignment.tailor.name} />
            {typeof selected.assignment.payoutAmount === "number" ? (
              <DetailField
                label="Tailor Payout"
                value={`Rs. ${selected.assignment.payoutAmount.toLocaleString("en-IN")} (${selected.assignment.payoutStatus || "PENDING"})`}
              />
            ) : null}
          </View>
        ) : null}

        {!isCustom && canEditOrder ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>UPDATE STATUS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {READY_STATUSES.map((st) => {
                const active = selected.status === st
                return (
                  <Pressable
                    key={st}
                    disabled={acting || active}
                    onPress={() => void handleReadyStatusChange(selected.id, st)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {st}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {isCustom && !isTailor && canEditOrder && selected.status === "PENDING" ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>ASSIGN TAILOR</Text>
            <AnimatedPressable
              disabled={acting}
              onPress={() => void handleAssignTailor(selected.id)}
              style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <UserCheck size={15} color={tokens.primaryForeground} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                Auto-Assign Best Tailor
              </Text>
            </AnimatedPressable>
            {tailors.map((t) => (
              <Pressable
                key={t.id}
                disabled={acting}
                onPress={() => void handleAssignTailor(selected.id, t.id)}
                style={[styles.lineRow, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius - 2 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    {t.name} {t.specializationMatch ? "• Match" : ""}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    Active: {t.activeOrders} {t.specializations ? `• ${t.specializations}` : ""}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Assign</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {isCustom && ctx.role === "ADMIN" && selected.status !== "PENDING" ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.subLabel(tokens)}>UPDATE CUSTOM ORDER STATUS</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {["STITCHING", "QC", "COMPLETED", "DELIVERED", "CANCELLED"].map((st) => {
                const active = selected.status === st
                return (
                  <Pressable
                    key={st}
                    disabled={acting || active}
                    onPress={() => void handleAdminCustomStatusChange(selected.id, st)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: active ? tokens.primary : tokens.card,
                        borderColor: active ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                      {st}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {isCustom && canEditTailorQueue ? (
          <View style={{ gap: 8 }}>
            {selected.status === "PENDING" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleClaimByScan(selected.id)}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  Claim Order to My Queue
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.status === "ASSIGNED" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "STITCHING")}
                style={[styles.fullBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                  Start Stitching
                </Text>
              </AnimatedPressable>
            ) : null}
            {selected.status === "STITCHING" ? (
              <AnimatedPressable
                disabled={acting}
                onPress={() => void handleTailorProgress(selected.id, "COMPLETED")}
                style={[styles.fullBtn, { backgroundColor: "#16A34A", borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                  Mark Stitching Completed
                </Text>
              </AnimatedPressable>
            ) : null}
          </View>
        ) : null}

        {isCustom && ctx.onOpenChatOrder && ctx.can("chats", "view") ? (
          <AnimatedPressable
            onPress={() => {
              const id = selected.id
              setSelected(null)
              ctx.onOpenChatOrder?.(id)
            }}
            style={[styles.fullBtn, { backgroundColor: tokens.secondary, borderColor: tokens.border, borderWidth: 1, borderRadius: tokens.radius }]}
          >
            <MessageSquare size={15} color={tokens.foreground} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>Open Order Chat</Text>
          </AnimatedPressable>
        ) : null}
      </View>
    )
  }

  return (
    <View style={{ gap: 12 }}>
      <RoleSectionToolbar
        title={isCustom ? (isTailor ? "Assigned Orders" : "Custom Orders") : "Ready-Made Orders"}
        count={filtered.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by code, customer, tailor, service..."
        filters={filterList}
        activeFilter={statusFilter}
        onSelectFilter={setStatusFilter}
      />

      {isCustom ? (
        <View style={[styles.scanBar, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          <QrCode size={16} color={tokens.accent} />
          <View style={{ flex: 1 }}>
            <UnderlineInput
              value={scanCode}
              onChangeText={setScanCode}
              placeholder="Scan / Enter Order Code (e.g. ST-A1B2C3)"
              autoCapitalize="characters"
            />
          </View>
          <AnimatedPressable
            disabled={scanning}
            onPress={() => void handleScanLookup()}
            style={[styles.scanBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius - 2 }]}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
              {scanning ? "..." : "Lookup"}
            </Text>
          </AnimatedPressable>
        </View>
      ) : null}

      {loading || filtered.length === 0 ? (
        <RoleEmptyOrLoading loading={loading} emptyText="No matching orders found." />
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((row) => {
            const code = row.orderCode || row.orderNumber || (isCustom ? `ST-${row.id.slice(-6).toUpperCase()}` : `#${row.id.slice(-6).toUpperCase()}`)
            const amount = row.totalAmount ?? row.price ?? 0
            return (
              <AnimatedPressable
                key={row.id}
                scaleTo={0.98}
                onPress={() => void openOrderDetail(row)}
                style={[styles.rowCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>{code}</Text>
                    <StatusPill status={row.status} />
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                    {row.stitchingService || row.customer?.name || row.contactName || "Ready-Made Order"}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
                    {[row.customer?.name || row.contactName, row.assignment?.tailor?.name ? `Tailor: ${row.assignment.tailor.name}` : null]
                      .filter(Boolean)
                      .join(" • ")}
                  </Text>
                </View>

                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    Rs. {Number(amount).toLocaleString("en-IN")}
                  </Text>
                  <ChevronRight size={15} color={tokens.mutedForeground} />
                </View>
              </AnimatedPressable>
            )
          })}
        </View>
      )}
    </View>
  )
}

const styles = {
  ...StyleSheet.create({
    scanBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    scanBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    rowCard: {
      borderWidth: 1,
      padding: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    detailBox: {
      borderWidth: 1,
      padding: 14,
      gap: 10,
    },
    lineRow: {
      borderWidth: 1,
      padding: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    measChip: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      minWidth: 74,
    },
    actionChip: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    fullBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
  }),
  subLabel: (tokens: { mutedForeground: string }) => ({
    fontSize: 11,
    fontWeight: "700" as const,
    color: tokens.mutedForeground,
    letterSpacing: 0.6,
  }),
}
