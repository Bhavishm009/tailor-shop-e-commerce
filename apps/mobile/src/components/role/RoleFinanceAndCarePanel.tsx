import React, { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native"
import { Bell, ChevronRight, DollarSign, History, MessageSquare, Palette, Send } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { type MobileWhatsAppLink, promptWhatsAppShare } from "../../utils/whatsapp"
import { AnimatedPressable } from "../Motion"
import {
  FilterChipGroup,
  FilterDatePresetSection,
  getPresetDateBounds,
  MobileFilterSheet,
  MobileFilterTriggerButton,
} from "../MobileFilterSheet"
import { UnderlineInput } from "../UnderlineInput"
import { formatDisplayDateTime } from "../../utils/dateFormat"
import {
  DetailField,
  RoleEmptyOrLoading,
  type RolePanelContext,
  RoleSectionToolbar,
  RoleSubPageHeader,
  StatusPill,
} from "./roleShared"

type FinanceCareSection = "chats" | "complaints" | "tailor_accounts" | "earnings" | "notifications" | "settings"

type ChatThread = {
  orderId: string
  orderCode: string
  orderStatus: string
  stitchingService: string
  customerName: string
  tailorName?: string | null
  lastMessage?: { text: string; sender?: { name?: string } } | null
}

type ChatMsg = {
  id: string
  message: string
  createdAt: string
  sender?: { id?: string; name?: string; role?: string }
}

export function RoleFinanceAndCarePanel({
  section,
  ctx,
  initialChatOrderId,
}: {
  section: FinanceCareSection
  ctx: RolePanelContext
  initialChatOrderId?: string | null
}) {
  const { tokens, refreshAppearance } = useMobileTheme()
  const [loading, setLoading] = useState(true)

  // Chats
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null)
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [msgDraft, setMsgDraft] = useState("")
  const [sendingMsg, setSendingMsg] = useState(false)

  // Complaints
  const [complaints, setComplaints] = useState<Array<Record<string, unknown> & { id: string }>>([])
  const [activeComplaint, setActiveComplaint] = useState<(Record<string, unknown> & { id: string }) | null>(null)
  const [adminNote, setAdminNote] = useState("")

  // Tailor Earnings / Accounts / Accountant Payouts
  const [earnings, setEarnings] = useState<Record<string, unknown> | null>(null)
  const [payoutRows, setPayoutRows] = useState<Array<Record<string, unknown> & { id: string }>>([])
  const [staffAccounts, setStaffAccounts] = useState<Array<Record<string, unknown> & { id: string }>>([])
  const [paymentHistory, setPaymentHistory] = useState<Array<Record<string, unknown> & { id: string }>>([])
  const [payoutTotals, setPayoutTotals] = useState<Record<string, unknown> | null>(null)
  const [payoutView, setPayoutView] = useState<"STAFF" | "ORDERS" | "HISTORY">("STAFF")
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TAILOR" | "CUTTER">("ALL")
  const [payoutSearch, setPayoutSearch] = useState("")
  const [payoutStatusFilter, setPayoutStatusFilter] = useState("ALL")
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL")
  const [payoutDatePreset, setPayoutDatePreset] = useState("ALL")
  const [payoutCustomFrom, setPayoutCustomFrom] = useState("")
  const [payoutCustomTo, setPayoutCustomTo] = useState("")
  const [payoutFilterOpen, setPayoutFilterOpen] = useState(false)
  const [activePayout, setActivePayout] = useState<(Record<string, unknown> & { id: string }) | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [payMethod, setPayMethod] = useState<"CASH" | "UPI" | "BANK_TRANSFER" | "CHEQUE">("CASH")
  const [payRef, setPayRef] = useState("")
  const [payNote, setPayNote] = useState("")
  const [specText, setSpecText] = useState("")
  const [actingKey, setActingKey] = useState<string | null>(null)
  const isActionBusy = actingKey !== null

  // Notifications & Broadcast
  const [notifs, setNotifs] = useState<Array<{ id: string; title: string; message: string; isRead: boolean; createdAt: string }>>([])
  const [bTitle, setBTitle] = useState("")
  const [bMsg, setBMsg] = useState("")
  const [broadcasting, setBroadcasting] = useState(false)

  // Settings / Appearance
  const [brandName, setBrandName] = useState(tokens.brandName)
  const [tagline, setTagline] = useState(tokens.tagline)
  const [primaryHex, setPrimaryHex] = useState(tokens.primary)
  const [accentHex, setAccentHex] = useState(tokens.accent)
  const [savingSettings, setSavingSettings] = useState(false)

  useEffect(() => {
    ctx.registerBackHandler?.(() => {
      if (activeThread) {
        setActiveThread(null)
        return true
      }
      if (activeComplaint) {
        setActiveComplaint(null)
        return true
      }
      if (activePayout) {
        setActivePayout(null)
        return true
      }
      return false
    })
    return () => {
      ctx.registerBackHandler?.(null)
    }
  }, [activeComplaint, activePayout, activeThread, ctx])

  const openChatThread = useCallback(
    async (thread: ChatThread) => {
      setActiveThread(thread)
      try {
        const res = await ctx.authFetch(`/api/orders/${thread.orderId}/chat`)
        if (res.ok) {
          const json = (await res.json()) as { messages?: ChatMsg[]; conversation?: { messages?: ChatMsg[] } }
          setMessages(json.messages || json.conversation?.messages || [])
        }
      } catch {
        setMessages([])
      }
    },
    [ctx],
  )

  const load = useCallback(async (force = true) => {
    const cacheKey = `finance:${section}:${ctx.role}`
    if (!force) {
      const cached = ctx.getCache<Record<string, unknown>>(cacheKey)
      if (cached) {
        if (section === "chats" && Array.isArray(cached.threads)) {
          setThreads(cached.threads as ChatThread[])
        } else if (section === "complaints" && Array.isArray(cached.complaints)) {
          setComplaints(cached.complaints as Array<Record<string, unknown> & { id: string }>)
        } else if (section === "earnings" && cached.earnings) {
          setEarnings(cached.earnings as Record<string, unknown>)
          if (Array.isArray(cached.paymentHistory)) {
            setPaymentHistory(cached.paymentHistory as Array<Record<string, unknown> & { id: string }>)
          }
        } else if (section === "tailor_accounts") {
          if (cached.earnings) setEarnings(cached.earnings as Record<string, unknown>)
          if (Array.isArray(cached.payoutRows)) setPayoutRows(cached.payoutRows as Array<Record<string, unknown> & { id: string }>)
          if (Array.isArray(cached.staffAccounts)) setStaffAccounts(cached.staffAccounts as Array<Record<string, unknown> & { id: string }>)
          if (Array.isArray(cached.paymentHistory)) setPaymentHistory(cached.paymentHistory as Array<Record<string, unknown> & { id: string }>)
          if (cached.payoutTotals) setPayoutTotals(cached.payoutTotals as Record<string, unknown>)
          if (typeof cached.specText === "string") setSpecText(cached.specText)
        } else if (section === "notifications" && Array.isArray(cached.notifs)) {
          setNotifs(cached.notifs as typeof notifs)
        } else if (section === "settings" && cached.appearance) {
          const ap = cached.appearance as Record<string, string>
          if (ap.brandName) setBrandName(ap.brandName)
          if (ap.tagline) setTagline(ap.tagline)
          if (ap.primaryColor) setPrimaryHex(ap.primaryColor)
          if (ap.accentColor) setAccentHex(ap.accentColor)
        }
        setLoading(false)
        return
      }
    }
    setLoading(true)
    try {
      if (section === "chats") {
        const res = await ctx.authFetch("/api/chats")
        if (res.ok) {
          const list = (await res.json()) as ChatThread[]
          const safeList = Array.isArray(list) ? list : []
          ctx.setCache(cacheKey, { threads: safeList })
          setThreads(safeList)
          if (initialChatOrderId) {
            const match = safeList.find((t) => t.orderId === initialChatOrderId)
            if (match) void openChatThread(match)
          }
        }
      } else if (section === "complaints") {
        const res = await ctx.authFetch("/api/customer-care/complaints")
        if (res.ok) {
          const data = (await res.json()) as Array<Record<string, unknown> & { id: string }>
          const safe = Array.isArray(data) ? data : []
          ctx.setCache(cacheKey, { complaints: safe })
          setComplaints(safe)
        }
      } else if (section === "earnings") {
        const res = await ctx.authFetch("/api/tailor/earnings")
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown>
          const hist = Array.isArray(data.paymentHistory)
            ? (data.paymentHistory as Array<Record<string, unknown> & { id: string }>)
            : []
          ctx.setCache(cacheKey, { earnings: data, paymentHistory: hist })
          setEarnings(data)
          setPaymentHistory(hist)
        }
      } else if (section === "tailor_accounts") {
        const isTailor = ctx.role === "TAILOR" || ctx.role === "CUTTER"
        const endpoint = isTailor ? "/api/tailor/account" : "/api/admin/tailor-accounts"
        let nextEarnings: Record<string, unknown> | null = null
        let nextRows: Array<Record<string, unknown> & { id: string }> = []
        let nextStaff: Array<Record<string, unknown> & { id: string }> = []
        let nextHistory: Array<Record<string, unknown> & { id: string }> = []
        let nextTotals: Record<string, unknown> | null = null
        let nextSpec = ""
        const res = await ctx.authFetch(endpoint)
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown> | Array<Record<string, unknown> & { id: string }>
          if (Array.isArray(data)) {
            nextRows = data
            setPayoutRows(data)
          } else {
            nextEarnings = data
            setEarnings(data)
            const assignmentsList = (data.assignments as Array<Record<string, unknown> & { id: string }> | undefined) || []
            const tailorsList = (data.tailors as Array<Record<string, unknown> & { id: string }> | undefined) || []
            const histList = (data.paymentHistory as Array<Record<string, unknown> & { id: string }> | undefined) || []
            nextRows = Array.isArray(assignmentsList) ? assignmentsList : []
            nextStaff = Array.isArray(tailorsList) ? tailorsList : []
            nextHistory = Array.isArray(histList) ? histList : []
            nextTotals = (data.totals as Record<string, unknown> | undefined) || null
            setPayoutRows(nextRows)
            setStaffAccounts(nextStaff)
            setPaymentHistory(nextHistory)
            setPayoutTotals(nextTotals)
          }
        }
        if (isTailor) {
          const sRes = await ctx.authFetch("/api/account/specializations").catch(() => null)
          if (sRes && sRes.ok) {
            const sData = (await sRes.json()) as { specializations?: string }
            nextSpec = sData.specializations || ""
            setSpecText(nextSpec)
          }
        }
        ctx.setCache(cacheKey, {
          earnings: nextEarnings,
          payoutRows: nextRows,
          staffAccounts: nextStaff,
          paymentHistory: nextHistory,
          payoutTotals: nextTotals,
          specText: nextSpec,
        })
      } else if (section === "notifications") {
        const res = await ctx.authFetch("/api/notifications")
        if (res.ok) {
          const data = (await res.json()) as { notifications?: typeof notifs } | typeof notifs
          const safe = Array.isArray(data) ? data : data.notifications || []
          ctx.setCache(cacheKey, { notifs: safe })
          setNotifs(safe)
        }
      } else if (section === "settings" && ctx.role === "ADMIN") {
        const res = await ctx.authFetch("/api/admin/appearance")
        if (res.ok) {
          const data = (await res.json()) as Record<string, string>
          ctx.setCache(cacheKey, { appearance: data })
          if (data.brandName) setBrandName(data.brandName)
          if (data.tagline) setTagline(data.tagline)
          if (data.primaryColor) setPrimaryHex(data.primaryColor)
          if (data.accentColor) setAccentHex(data.accentColor)
        }
      }
    } finally {
      setLoading(false)
    }
  }, [ctx, initialChatOrderId, openChatThread, section])

  useEffect(() => {
    setActiveThread(null)
    setActiveComplaint(null)
    setActivePayout(null)
    void load(false)
  }, [load, section])

  const sendChatMessage = async () => {
    if (!activeThread || !msgDraft.trim()) return
    setSendingMsg(true)
    try {
      const res = await ctx.authFetch(`/api/orders/${activeThread.orderId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msgDraft.trim() }),
      })
      if (res.ok) {
        setMsgDraft("")
        await openChatThread(activeThread)
      }
    } finally {
      setSendingMsg(false)
    }
  }

  const updateComplaint = async (status: "IN_REVIEW" | "RESOLVED" | "REJECTED") => {
    if (!activeComplaint) return
    const orderId = String((activeComplaint.stitchingOrder as { id?: string } | undefined)?.id ?? activeComplaint.stitchingOrderId ?? "")
    if (!orderId) return
    setActingKey(`complaint:${status}`)
    try {
      const res = await ctx.authFetch(`/api/orders/${orderId}/complaints/${activeComplaint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, adminNote }),
      })
      if (!res.ok) {
        Alert.alert("Update Failed", "Could not update complaint.")
        return
      }
      ctx.showToast?.(`Complaint marked ${status}.`, "success")
      setActiveComplaint(null)
      await load()
    } finally {
      setActingKey(null)
    }
  }

  const submitPayout = async (mode: "admin_pay" | "accountant_status", nextStatus?: "PENDING" | "APPROVED" | "PAID") => {
    if (!activePayout) return
    if (mode === "accountant_status" && nextStatus) {
      setActingKey(`payout:${nextStatus}`)
      try {
        const res = await ctx.authFetch("/api/accountant/payouts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assignmentId: activePayout.id, payoutStatus: nextStatus }),
        })
        if (!res.ok) {
          Alert.alert("Failed", "Could not update payout status.")
          return
        }
        ctx.showToast?.(`Payout status updated to ${nextStatus}.`, "success")
        setActivePayout(null)
        await load()
      } finally {
        setActingKey(null)
      }
      return
    }

    const amt = Math.round(Number(payAmount))
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert("Invalid Amount", "Enter a valid whole number payout amount.")
      return
    }
    const isOrderRow = Boolean(activePayout.orderId || activePayout.rowType)
    const isCutterOrder = activePayout.rowType === "CUTTER_ORDER"
    const payload = isOrderRow
      ? isCutterOrder
        ? {
            cutterOrderId: String(activePayout.targetId || activePayout.orderId || ""),
            amount: amt,
            method: payMethod,
            reference: payRef.trim() || undefined,
            note: payNote.trim() || undefined,
          }
        : {
            assignmentId: String(activePayout.targetId || activePayout.id),
            amount: amt,
            method: payMethod,
            reference: payRef.trim() || undefined,
            note: payNote.trim() || undefined,
          }
      : {
          tailorId: String(activePayout.id),
          amount: amt,
          method: payMethod,
          reference: payRef.trim() || undefined,
          note: payNote.trim() || undefined,
        }
    setActingKey("payout:admin_pay")
    try {
      const res = await ctx.authFetch("/api/admin/tailor-accounts/payout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = (await res.json()) as {
        error?: string
        paidAmount?: number
        whatsappLinks?: MobileWhatsAppLink[]
      }
      if (!res.ok) {
        Alert.alert("Payout Failed", json.error || "Could not record payout.")
        return
      }
      ctx.showToast?.(`Rs. ${json.paidAmount || amt} (${payMethod}) payout recorded.`, "success")
      const waItem = json.whatsappLinks?.[0]
      promptWhatsAppShare({
        title: "Payout Recorded",
        message: `Rs. ${json.paidAmount || amt} (${payMethod}) paid.${waItem ? `\nSend payout receipt to ${waItem.recipientName || waItem.role || "staff"} on WhatsApp?` : ""}`,
        whatsappMobileUrl: waItem?.whatsappMobileUrl,
        whatsappUrl: waItem?.whatsappUrl,
        primaryLabel: "Send Receipt on WhatsApp",
        secondaryLabel: "Done",
      })
      setPayRef("")
      setPayNote("")
      setActivePayout(null)
      await load()
    } finally {
      setActingKey(null)
    }
  }

  const saveTailorSpecs = async () => {
    setActingKey("save_specs")
    try {
      const res = await ctx.authFetch("/api/account/specializations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ specializations: specText }),
      })
      if (res.ok) {
        ctx.showToast?.("Specializations updated.", "success")
        Alert.alert("Saved", "Your specializations were updated.")
      }
    } finally {
      setActingKey(null)
    }
  }

  const sendBroadcast = async () => {
    if (!bTitle.trim() || !bMsg.trim()) {
      Alert.alert("Required", "Title and message are required.")
      return
    }
    setBroadcasting(true)
    try {
      const res = await ctx.authFetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: bTitle.trim(), message: bMsg.trim(), link: "/" }),
      })
      if (!res.ok) {
        Alert.alert("Broadcast Failed", "Could not send notifications.")
        return
      }
      setBTitle("")
      setBMsg("")
      Alert.alert("Sent", "Notification broadcast sent to users.")
      await load()
    } finally {
      setBroadcasting(false)
    }
  }

  const saveAppearance = async () => {
    setSavingSettings(true)
    try {
      const res = await ctx.authFetch("/api/admin/appearance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: brandName.trim(),
          tagline: tagline.trim(),
          primaryColor: primaryHex.trim(),
          accentColor: accentHex.trim(),
        }),
      })
      if (!res.ok) {
        Alert.alert("Save Failed", "Could not save appearance settings.")
        return
      }
      await refreshAppearance()
      Alert.alert("Synced", "Brand & color theme saved and synced to app.")
    } finally {
      setSavingSettings(false)
    }
  }

  if (section === "chats") {
    if (activeThread) {
      return (
        <View style={{ gap: 12 }}>
          <RoleSubPageHeader
            title={`${activeThread.orderCode} • ${activeThread.customerName}`}
            subtitle={activeThread.stitchingService}
            onBack={() => setActiveThread(null)}
            rightAction={<StatusPill status={activeThread.orderStatus} />}
          />

          <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {messages.length === 0 ? (
                <Text style={{ fontSize: 13, color: tokens.mutedForeground, textAlign: "center", paddingVertical: 20 }}>
                  No messages yet.
                </Text>
              ) : (
                messages.map((m) => {
                  const isMine = m.sender?.id === ctx.userId
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.bubble,
                        {
                          alignSelf: isMine ? "flex-end" : "flex-start",
                          backgroundColor: isMine ? tokens.primary : tokens.secondary,
                          borderRadius: tokens.radius,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 10, fontWeight: "700", color: isMine ? tokens.primaryForeground : tokens.accent }}>
                        {m.sender?.name || "User"} ({m.sender?.role || ""})
                      </Text>
                      <Text style={{ fontSize: 13, color: isMine ? tokens.primaryForeground : tokens.foreground, marginTop: 2 }}>
                        {m.message}
                      </Text>
                    </View>
                  )
                })
              )}
            </ScrollView>

            {ctx.can("chats", "add") || ctx.can("chats", "edit") || ctx.role === "ADMIN" ? (
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 6 }}>
                <View style={{ flex: 1 }}>
                  <UnderlineInput value={msgDraft} onChangeText={setMsgDraft} placeholder="Write a message..." />
                </View>
                <AnimatedPressable
                  disabled={sendingMsg}
                  onPress={() => void sendChatMessage()}
                  style={[styles.sendBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                >
                  <Send size={15} color={tokens.primaryForeground} />
                </AnimatedPressable>
              </View>
            ) : null}
          </View>
        </View>
      )
    }

    return (
      <View style={{ gap: 12 }}>
        <RoleSectionToolbar title="Order Chats" count={threads.length} />
        {loading || threads.length === 0 ? (
          <RoleEmptyOrLoading loading={loading} emptyText="No order chat threads yet." />
        ) : (
          <View style={{ gap: 10 }}>
            {threads.map((t) => (
              <AnimatedPressable
                key={t.orderId}
                scaleTo={0.98}
                onPress={() => void openChatThread(t)}
                style={[styles.cardRow, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <View style={[styles.iconBadge, { backgroundColor: tokens.sidebarAccent }]}>
                  <MessageSquare size={16} color={tokens.sidebarAccentForeground} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>{t.orderCode}</Text>
                    <StatusPill status={t.orderStatus} />
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                    {t.stitchingService} • {t.customerName}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
                    {t.lastMessage?.text || "No messages yet — tap to reply"}
                  </Text>
                </View>
                <ChevronRight size={15} color={tokens.mutedForeground} />
              </AnimatedPressable>
            ))}
          </View>
        )}
      </View>
    )
  }

  if (section === "complaints") {
    const canResolveComplaint = ctx.can("complaints", "edit")
    if (activeComplaint) {
      return (
        <View style={{ gap: 14 }}>
          <RoleSubPageHeader
            title={String(activeComplaint.title ?? activeComplaint.reason ?? "Complaint Review")}
            subtitle="Complaints & Returns"
            onBack={() => setActiveComplaint(null)}
            rightAction={<StatusPill status={String(activeComplaint.status || "OPEN")} />}
          />

          <View style={[styles.panelBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <DetailField label="Status" value={String(activeComplaint.status || "OPEN")} />
            <DetailField label="Issue" value={String(activeComplaint.message ?? activeComplaint.reason ?? "")} />
          </View>

          {canResolveComplaint ? (
            <View style={[styles.panelBox, { borderColor: tokens.border, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
              <UnderlineInput label="Resolution / Admin Note" value={adminNote} onChangeText={setAdminNote} placeholder="Write resolution details..." multiline />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(["IN_REVIEW", "RESOLVED", "REJECTED"] as const).map((st) => {
                  const busySt = actingKey === `complaint:${st}`
                  return (
                    <AnimatedPressable
                      key={st}
                      disabled={isActionBusy}
                      onPress={() => void updateComplaint(st)}
                      style={[
                        styles.chipBtn,
                        {
                          flex: 1,
                          alignSelf: "auto",
                          backgroundColor: st === "RESOLVED" ? "#16A34A" : st === "REJECTED" ? tokens.destructive : tokens.primary,
                          borderRadius: tokens.radius,
                          opacity: isActionBusy && !busySt ? 0.6 : 1,
                        },
                      ]}
                    >
                      {busySt ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                        {busySt ? "Updating..." : st}
                      </Text>
                    </AnimatedPressable>
                  )
                })}
              </View>
            </View>
          ) : null}
        </View>
      )
    }

    return (
      <View style={{ gap: 12 }}>
        <RoleSectionToolbar title="Complaints & Returns" count={complaints.length} />
        {loading || complaints.length === 0 ? (
          <RoleEmptyOrLoading loading={loading} emptyText="No open complaints found." />
        ) : (
          <View style={{ gap: 10 }}>
            {complaints.map((c) => {
              const raisedBy = (c.raisedBy as { name?: string } | undefined)?.name || "Customer"
              return (
                <AnimatedPressable
                  key={c.id}
                  scaleTo={0.98}
                  onPress={() => {
                    setActiveComplaint(c)
                    setAdminNote(String(c.adminNote || ""))
                  }}
                  style={[styles.cardRow, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                        {String(c.title ?? c.reason ?? "Return / Fit Issue")}
                      </Text>
                      <StatusPill status={String(c.status || "OPEN")} />
                    </View>
                    <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={2}>
                      Raised by {raisedBy} • {String(c.message ?? "")}
                    </Text>
                  </View>
                  <ChevronRight size={15} color={tokens.mutedForeground} />
                </AnimatedPressable>
              )
            })}
          </View>
        )}
      </View>
    )
  }

  if (section === "earnings" || section === "tailor_accounts") {
    const isTailor = ctx.role === "TAILOR" || ctx.role === "CUTTER"
    const canManagePayout = !isTailor && (ctx.can("tailor_payouts", "edit") || ctx.can("tailor_payouts", "add"))
    const trend = Array.isArray(earnings?.monthlyTrend)
      ? (earnings.monthlyTrend as Array<{ month: string; earnings: number; orders: number }>)
      : []
    const maxTrend = Math.max(1, ...trend.map((t) => t.earnings))

    if (activePayout) {
      const isOrderRow = Boolean(activePayout.orderId || activePayout.rowType || activePayout.stitchingOrder)
      const orderObj = activePayout.stitchingOrder as { id?: string; stitchingService?: string; status?: string } | undefined
      const rowPayments = Array.isArray(activePayout.payments)
        ? (activePayout.payments as Array<Record<string, unknown> & { id: string }>)
        : []
      const scopedHistory = isOrderRow
        ? rowPayments.length > 0
          ? rowPayments
          : paymentHistory.filter((tx) =>
              activePayout.rowType === "CUTTER_ORDER"
                ? tx.targetType === "CUTTER_ORDER" && tx.targetId === activePayout.targetId
                : tx.targetType === "ASSIGNMENT" && tx.targetId === (activePayout.targetId || activePayout.id),
            )
        : paymentHistory.filter((tx) => tx.staffId === activePayout.id)

      const staffRoleLabel = String(activePayout.staffRole || activePayout.role || "TAILOR")
      const headerTitle = isOrderRow
        ? String(activePayout.orderCode || (orderObj?.id ? `ST-${orderObj.id.slice(-6).toUpperCase()}` : "Order Payout"))
        : String(activePayout.name || "Staff Payout")
      const headerSub = isOrderRow
        ? `${String(activePayout.tailorName || ctx.role)} (${staffRoleLabel}) • ${String(activePayout.service || orderObj?.stitchingService || "")}`
        : `${staffRoleLabel} • ${String(activePayout.email || "")}`

      return (
        <View style={{ gap: 14 }}>
          <RoleSubPageHeader
            title={headerTitle}
            subtitle={headerSub}
            onBack={() => setActivePayout(null)}
            rightAction={
              activePayout.payoutStatus ? (
                <StatusPill status={String(activePayout.payoutStatus)} />
              ) : (
                <StatusPill status={staffRoleLabel} />
              )
            }
          />

          <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              <DetailField label={isOrderRow ? "Total Due" : "Total Earned"} value={`Rs. ${Number(activePayout.totalDue ?? activePayout.totalPayout ?? 0).toLocaleString("en-IN")}`} />
              <DetailField label="Order Paid" value={`Rs. ${Number(activePayout.paidAmount ?? activePayout.paid ?? 0).toLocaleString("en-IN")}`} />
              {!isOrderRow ? (
                <DetailField label="Advance Paid" value={`Rs. ${Number(activePayout.advancePaid ?? 0).toLocaleString("en-IN")}`} />
              ) : null}
              <DetailField label="Pending" value={`Rs. ${Number(activePayout.pendingAmount ?? activePayout.pending ?? 0).toLocaleString("en-IN")}`} />
              {activePayout.customerName ? <DetailField label="Client" value={String(activePayout.customerName)} /> : null}
            </View>
          </View>

          {canManagePayout ? (
            <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                {isOrderRow ? "Record Order Payout" : "Record Advance Payout"}
              </Text>
              <UnderlineInput
                label="Payout Amount (Whole Rs.)"
                value={payAmount}
                onChangeText={setPayAmount}
                keyboardType="numeric"
                placeholder="500"
              />
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>PAYMENT METHOD</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE"] as const).map((m) => (
                  <AnimatedPressable
                    key={m}
                    onPress={() => setPayMethod(m)}
                    style={[
                      styles.methodChip,
                      {
                        backgroundColor: payMethod === m ? tokens.primary : tokens.secondary,
                        borderColor: payMethod === m ? tokens.primary : tokens.border,
                        borderRadius: tokens.radius,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: payMethod === m ? tokens.primaryForeground : tokens.foreground }}>
                      {m.replace("_", " ")}
                    </Text>
                  </AnimatedPressable>
                ))}
              </View>
              <UnderlineInput label="Reference / UTR (Optional)" value={payRef} onChangeText={setPayRef} placeholder="UPI / Transaction ID" />
              <UnderlineInput label="Note / Remark (Optional)" value={payNote} onChangeText={setPayNote} placeholder="Settlement note..." />
              <AnimatedPressable
                disabled={isActionBusy}
                onPress={() => void submitPayout("admin_pay")}
                style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: isActionBusy && actingKey !== "payout:admin_pay" ? 0.65 : 1 }]}
              >
                {actingKey === "payout:admin_pay" ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground, textAlign: "center" }}>
                  {actingKey === "payout:admin_pay" ? "Recording..." : "Record Payout Payment"}
                </Text>
              </AnimatedPressable>
              {ctx.role === "ACCOUNTANT" && isOrderRow && activePayout.rowType !== "CUTTER_ORDER" ? (
                <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                  {(["PENDING", "APPROVED", "PAID"] as const).map((st) => {
                    const busyPaySt = actingKey === `payout:${st}`
                    return (
                      <AnimatedPressable
                        key={st}
                        disabled={isActionBusy}
                        onPress={() => void submitPayout("accountant_status", st)}
                        style={[
                          styles.chipBtn,
                          {
                            flex: 1,
                            alignSelf: "auto",
                            backgroundColor: st === "PAID" ? "#16A34A" : tokens.secondary,
                            borderRadius: tokens.radius,
                            opacity: isActionBusy && !busyPaySt ? 0.6 : 1,
                          },
                        ]}
                      >
                        {busyPaySt ? <ActivityIndicator size="small" color={st === "PAID" ? "#FFFFFF" : tokens.foreground} /> : null}
                        <Text style={{ fontSize: 11, fontWeight: "700", color: st === "PAID" ? "#FFFFFF" : tokens.foreground, textAlign: "center" }}>
                          {busyPaySt ? "Updating..." : `Mark ${st}`}
                        </Text>
                      </AnimatedPressable>
                    )
                  })}
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <History size={15} color={tokens.accent} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                Full Payment History ({scopedHistory.length})
              </Text>
            </View>
            {scopedHistory.length === 0 ? (
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>No payments recorded yet.</Text>
            ) : (
              scopedHistory.map((tx) => (
                <View key={tx.id} style={[styles.historyRow, { borderTopColor: tokens.border }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#16A34A" }}>
                      + Rs. {Number(tx.amount || 0).toLocaleString("en-IN")}
                    </Text>
                    <StatusPill status={String(tx.method || "CASH")} />
                  </View>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    {tx.createdAt ? formatDisplayDateTime(String(tx.createdAt)) : "-"}
                    {tx.paymentType === "ADVANCE" ? " • Advance" : tx.orderCode ? ` • ${String(tx.orderCode)}` : ""}
                  </Text>
                  {tx.orderTotalDue != null ? (
                    <Text style={{ fontSize: 11, color: tokens.foreground }}>
                      Order Paid: Rs. {Number(tx.orderPaidAfter || 0).toLocaleString("en-IN")} / Rs. {Number(tx.orderTotalDue).toLocaleString("en-IN")} • Pending: Rs. {Number(tx.orderPendingAfter || 0).toLocaleString("en-IN")}
                    </Text>
                  ) : null}
                  {tx.reference || tx.note || tx.paidByName ? (
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                      {[tx.reference ? `Ref: ${String(tx.reference)}` : "", tx.note ? String(tx.note) : "", tx.paidByName ? `By ${String(tx.paidByName)}` : ""]
                        .filter(Boolean)
                        .join(" • ")}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>
        </View>
      )
    }

    const { from: payoutFrom, to: payoutTo } = getPresetDateBounds(payoutDatePreset, payoutCustomFrom, payoutCustomTo)
    const pq = payoutSearch.trim().toLowerCase()
    const matchPayoutDate = (raw?: unknown) => {
      if (!payoutFrom && !payoutTo) return true
      if (!raw) return false
      const d = new Date(String(raw))
      if (Number.isNaN(d.getTime())) return false
      if (payoutFrom && d < payoutFrom) return false
      if (payoutTo && d > payoutTo) return false
      return true
    }

    const filteredStaff = staffAccounts.filter((s) => {
      if (roleFilter !== "ALL" && String(s.role || "TAILOR") !== roleFilter) return false
      if (payoutStatusFilter === "PENDING" && Number(s.pending || 0) <= 0) return false
      if (payoutStatusFilter === "PAID" && Number(s.pending || 0) > 0) return false
      if (pq && !`${s.name || ""} ${s.email || ""} ${s.role || ""}`.toLowerCase().includes(pq)) return false
      return true
    })
    const filteredOrders = payoutRows.filter((r) => {
      if (roleFilter !== "ALL" && String(r.staffRole || "TAILOR") !== roleFilter) return false
      if (payoutStatusFilter !== "ALL" && String(r.payoutStatus || "PENDING").toUpperCase() !== payoutStatusFilter) return false
      if (orderStatusFilter !== "ALL" && String(r.orderStatus || "").toUpperCase() !== orderStatusFilter) return false
      if (!matchPayoutDate(r.createdAt || r.assignedAt)) return false
      if (pq && !JSON.stringify(r).toLowerCase().includes(pq)) return false
      return true
    })
    const filteredHistory = paymentHistory.filter((h) => {
      if (roleFilter !== "ALL" && String(h.staffRole || "TAILOR") !== roleFilter) return false
      if (!matchPayoutDate(h.createdAt)) return false
      if (pq && !JSON.stringify(h).toLowerCase().includes(pq)) return false
      return true
    })

    const activePayoutFilterCount =
      (roleFilter !== "ALL" ? 1 : 0) +
      (payoutStatusFilter !== "ALL" ? 1 : 0) +
      (orderStatusFilter !== "ALL" ? 1 : 0) +
      (payoutDatePreset !== "ALL" ? 1 : 0)

    const kpis = isTailor
      ? [
          ["Total Earned", earnings?.totalEarnings ?? earnings?.totalPayout],
          ["Order Paid", earnings?.paidEarnings ?? earnings?.paid],
          ["Advance Received", earnings?.advancePaid],
          ["Net Pending", earnings?.approvedPending ?? earnings?.pending],
          ["This Month", earnings?.thisMonthEarnings],
        ]
      : [
          ["Pending To Pay", payoutTotals?.pendingPayout],
          ["Total Paid", payoutTotals?.paidPayout],
          ["Advance Paid", payoutTotals?.totalAdvancePaid],
          ["Transactions", payoutTotals?.paymentCount],
        ]

    return (
      <View style={{ gap: 12 }}>
        <RoleSectionToolbar
          title={
            section === "earnings"
              ? ctx.role === "CUTTER"
                ? "My Cutter Earnings"
                : "My Earnings"
              : isTailor
                ? "Account & Payout History"
                : "Tailor & Cutter Payouts"
          }
          count={isTailor ? payoutRows.length : payoutView === "STAFF" ? filteredStaff.length : payoutView === "ORDERS" ? filteredOrders.length : filteredHistory.length}
          search={!isTailor && section === "tailor_accounts" ? payoutSearch : undefined}
          onSearchChange={!isTailor && section === "tailor_accounts" ? setPayoutSearch : undefined}
          searchPlaceholder="Search staff, order code, service..."
          rightActions={
            !isTailor && section === "tailor_accounts" ? (
              <MobileFilterTriggerButton
                activeCount={activePayoutFilterCount}
                onPress={() => setPayoutFilterOpen(true)}
              />
            ) : undefined
          }
        />

        {!isTailor && section === "tailor_accounts" ? (
          <MobileFilterSheet
            visible={payoutFilterOpen}
            onClose={() => setPayoutFilterOpen(false)}
            title="Filter Tailor & Cutter Payouts"
            onReset={() => {
              setRoleFilter("ALL")
              setPayoutStatusFilter("ALL")
              setOrderStatusFilter("ALL")
              setPayoutDatePreset("ALL")
              setPayoutCustomFrom("")
              setPayoutCustomTo("")
            }}
          >
            <FilterChipGroup
              label="Workshop Role"
              value={roleFilter}
              onChange={(val) => setRoleFilter(val as "ALL" | "TAILOR" | "CUTTER")}
              options={[
                { value: "ALL", label: "All Staff" },
                { value: "TAILOR", label: "Tailors" },
                { value: "CUTTER", label: "Cutters" },
              ]}
            />
            <FilterChipGroup
              label="Payout Status"
              value={payoutStatusFilter}
              onChange={setPayoutStatusFilter}
              options={[
                { value: "ALL", label: "All Payouts" },
                { value: "PENDING", label: "Pending" },
                { value: "PARTIAL", label: "Partial" },
                { value: "APPROVED", label: "Approved" },
                { value: "PAID", label: "Paid" },
              ]}
            />
            <FilterChipGroup
              label="Order Status"
              value={orderStatusFilter}
              onChange={setOrderStatusFilter}
              options={["ALL", "PENDING", "ASSIGNED", "STITCHING", "QC", "COMPLETED", "DELIVERED"].map((st) => ({
                value: st,
                label: st === "ALL" ? "All Orders" : st,
              }))}
            />
            <FilterDatePresetSection
              datePreset={payoutDatePreset}
              onDatePresetChange={setPayoutDatePreset}
              customFrom={payoutCustomFrom}
              customTo={payoutCustomTo}
              onCustomFromChange={setPayoutCustomFrom}
              onCustomToChange={setPayoutCustomTo}
            />
          </MobileFilterSheet>
        ) : null}

        {!isTailor && section === "tailor_accounts" ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {(["STAFF", "ORDERS", "HISTORY"] as const).map((viewKey) => (
                <AnimatedPressable
                  key={viewKey}
                  onPress={() => setPayoutView(viewKey)}
                  style={[
                    styles.methodChip,
                    {
                      flex: 1,
                      alignItems: "center",
                      backgroundColor: payoutView === viewKey ? tokens.primary : tokens.card,
                      borderColor: payoutView === viewKey ? tokens.primary : tokens.border,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: payoutView === viewKey ? tokens.primaryForeground : tokens.foreground }}>
                    {viewKey === "STAFF" ? "Staff" : viewKey === "ORDERS" ? "Order Jobs" : "Full History"}
                  </Text>
                </AnimatedPressable>
              ))}
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {(["ALL", "TAILOR", "CUTTER"] as const).map((rf) => (
                <AnimatedPressable
                  key={rf}
                  onPress={() => setRoleFilter(rf)}
                  style={[
                    styles.methodChip,
                    {
                      backgroundColor: roleFilter === rf ? tokens.sidebarAccent : tokens.card,
                      borderColor: roleFilter === rf ? tokens.accent : tokens.border,
                      borderRadius: 999,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: roleFilter === rf ? tokens.sidebarAccentForeground : tokens.mutedForeground }}>
                    {rf === "ALL" ? "All Staff" : rf === "TAILOR" ? "Tailors" : "Cutters"}
                  </Text>
                </AnimatedPressable>
              ))}
            </View>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {kpis
                .filter(([, val]) => typeof val === "number")
                .map(([lbl, val]) => (
                  <View
                    key={String(lbl)}
                    style={[styles.kpiBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.mutedForeground }}>{String(lbl)}</Text>
                    <Text style={{ fontSize: 17, fontWeight: "700", color: tokens.accent, marginTop: 4 }}>
                      {String(lbl) === "Transactions" ? String(val) : `Rs. ${Number(val).toLocaleString("en-IN")}`}
                    </Text>
                  </View>
                ))}
            </View>

            {trend.length > 0 ? (
              <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>6-Month Earnings Trend</Text>
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 96, paddingTop: 10 }}>
                  {trend.map((pt) => {
                    const h = Math.max(8, Math.round((pt.earnings / maxTrend) * 64))
                    return (
                      <View key={pt.month} style={{ alignItems: "center", gap: 4, flex: 1 }}>
                        <View style={{ width: 16, height: h, borderRadius: 6, backgroundColor: tokens.accent }} />
                        <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{pt.month}</Text>
                      </View>
                    )
                  })}
                </View>
              </View>
            ) : null}

            {isTailor && section === "tailor_accounts" ? (
              <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <UnderlineInput
                  label={ctx.role === "CUTTER" ? "My Cutting Specializations" : "My Stitching Specializations"}
                  value={specText}
                  onChangeText={setSpecText}
                  placeholder="shirt, kurta, blazer"
                />
                <AnimatedPressable
                  disabled={isActionBusy}
                  onPress={() => void saveTailorSpecs()}
                  style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, alignSelf: "flex-start" }]}
                >
                  {actingKey === "save_specs" ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
                    {actingKey === "save_specs" ? "Saving..." : "Save Specializations"}
                  </Text>
                </AnimatedPressable>
              </View>
            ) : null}

            {!isTailor && payoutView === "STAFF" ? (
              filteredStaff.length === 0 ? (
                <RoleEmptyOrLoading loading={false} emptyText="No tailor or cutter accounts found." />
              ) : (
                filteredStaff.map((staff) => (
                  <AnimatedPressable
                    key={staff.id}
                    scaleTo={0.98}
                    onPress={() => {
                      setActivePayout(staff)
                      setPayAmount(Number(staff.pending || 0) > 0 ? String(Math.round(Number(staff.pending))) : "")
                    }}
                    style={[styles.cardRow, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                  >
                    <View style={[styles.iconBadge, { backgroundColor: tokens.secondary }]}>
                      <DollarSign size={16} color={tokens.accent} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                          {String(staff.name || "Staff")}
                        </Text>
                        <StatusPill status={String(staff.role || "TAILOR")} />
                      </View>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={1}>
                        Earned Rs. {Number(staff.totalPayout || 0).toLocaleString("en-IN")} • Paid Rs. {Number(staff.totalPaidWithAdvance || 0).toLocaleString("en-IN")} • {Number(staff.paymentCount || 0)} tx
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                        Rs. {Number(staff.pending || 0).toLocaleString("en-IN")}
                      </Text>
                      <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>Pending</Text>
                    </View>
                  </AnimatedPressable>
                ))
              )
            ) : !isTailor && payoutView === "HISTORY" ? (
              filteredHistory.length === 0 ? (
                <RoleEmptyOrLoading loading={false} emptyText="No payment transactions recorded yet." />
              ) : (
                filteredHistory.map((tx) => (
                  <View
                    key={tx.id}
                    style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                          {String(tx.staffName || "Staff")}
                        </Text>
                        <StatusPill status={String(tx.staffRole || "TAILOR")} />
                      </View>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#16A34A" }}>
                        + Rs. {Number(tx.amount || 0).toLocaleString("en-IN")}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, color: tokens.foreground }}>
                      {tx.paymentType === "ADVANCE"
                        ? "Advance Payout"
                        : `${String(tx.orderCode || "")} • ${String(tx.service || "")}`}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6 }}>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        {tx.createdAt ? formatDisplayDateTime(String(tx.createdAt)) : "-"}
                      </Text>
                      <StatusPill status={String(tx.method || "CASH")} />
                    </View>
                    {tx.orderTotalDue != null ? (
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        Paid Rs. {Number(tx.orderPaidAfter || 0).toLocaleString("en-IN")} / Rs. {Number(tx.orderTotalDue).toLocaleString("en-IN")} • Remaining Rs. {Number(tx.orderPendingAfter || 0).toLocaleString("en-IN")}
                      </Text>
                    ) : null}
                    {tx.reference || tx.note || tx.paidByName ? (
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        {[tx.reference ? `Ref: ${String(tx.reference)}` : "", tx.note ? String(tx.note) : "", tx.paidByName ? `By ${String(tx.paidByName)}` : ""]
                          .filter(Boolean)
                          .join(" • ")}
                      </Text>
                    ) : null}
                  </View>
                ))
              )
            ) : (
              <>
                {(isTailor ? payoutRows : filteredOrders).map((row) => {
                  const tailorObj = row.tailor as { name?: string } | undefined
                  const orderObj = row.stitchingOrder as { id?: string; stitchingService?: string; status?: string } | undefined
                  const orderCode = String(row.orderCode || (orderObj?.id ? `ST-${orderObj.id.slice(-6).toUpperCase()}` : `#${row.id.slice(-5)}`))
                  const title = isTailor
                    ? `${orderCode} • ${String(row.service || orderObj?.stitchingService || "Order")}`
                    : `${String(row.tailorName || tailorObj?.name || "Staff")} • ${orderCode}`
                  const pendingAmt = Number(row.pendingAmount ?? row.payoutAmount ?? row.totalDue ?? 0)
                  const totalAmt = Number(row.totalDue ?? row.payoutAmount ?? 0)
                  const paidAmt = Number(row.paidAmount ?? 0)
                  return (
                    <AnimatedPressable
                      key={row.id}
                      scaleTo={0.98}
                      onPress={() => {
                        setActivePayout(row)
                        setPayAmount(pendingAmt > 0 ? String(Math.round(pendingAmt)) : "")
                      }}
                      style={[styles.cardRow, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                    >
                      <View style={[styles.iconBadge, { backgroundColor: tokens.secondary }]}>
                        <DollarSign size={16} color={tokens.accent} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground, flex: 1 }} numberOfLines={1}>
                            {title}
                          </Text>
                          {row.staffRole ? <StatusPill status={String(row.staffRole)} /> : null}
                        </View>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={1}>
                          {String(row.service || orderObj?.stitchingService || "")} • Due Rs. {totalAmt.toLocaleString("en-IN")} • Paid Rs. {paidAmt.toLocaleString("en-IN")}
                        </Text>
                        {Boolean(row.payoutStatus) ? <StatusPill status={String(row.payoutStatus)} /> : null}
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                          Rs. {pendingAmt.toLocaleString("en-IN")}
                        </Text>
                        <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>Pending</Text>
                      </View>
                    </AnimatedPressable>
                  )
                })}

                {isTailor && paymentHistory.length > 0 ? (
                  <View style={{ gap: 8, marginTop: 6 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <History size={15} color={tokens.accent} />
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                        Full Payment &amp; Advance History ({paymentHistory.length})
                      </Text>
                    </View>
                    {paymentHistory.map((tx) => (
                      <View
                        key={tx.id}
                        style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                      >
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: "#16A34A" }}>
                            + Rs. {Number(tx.amount || 0).toLocaleString("en-IN")}
                          </Text>
                          <StatusPill status={String(tx.method || "CASH")} />
                        </View>
                        <Text style={{ fontSize: 12, color: tokens.foreground }}>
                          {tx.paymentType === "ADVANCE"
                            ? "Advance Payout Credit"
                            : `${String(tx.orderCode || "")} • ${String(tx.service || "")}`}
                        </Text>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          {tx.createdAt ? formatDisplayDateTime(String(tx.createdAt)) : "-"}
                          {tx.reference ? ` • Ref: ${String(tx.reference)}` : ""}
                          {tx.note ? ` • ${String(tx.note)}` : ""}
                          {tx.paidByName ? ` • By ${String(tx.paidByName)}` : ""}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </View>
    )
  }

  if (section === "notifications") {
    const canBroadcast = ctx.can("settings", "add") || ctx.role === "ADMIN"
    return (
      <View style={{ gap: 12 }}>
        <RoleSectionToolbar title="Notifications & Broadcast" count={notifs.length} />
        {canBroadcast ? (
          <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Bell size={15} color={tokens.accent} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Send Global Notification</Text>
            </View>
            <UnderlineInput label="Title" value={bTitle} onChangeText={setBTitle} placeholder="New Atelier Collection Live" />
            <UnderlineInput label="Message" value={bMsg} onChangeText={setBMsg} placeholder="Explore bespoke fabrics and ready-made looks..." multiline />
            <AnimatedPressable
              disabled={broadcasting}
              onPress={() => void sendBroadcast()}
              style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: broadcasting ? 0.7 : 1 }]}
            >
              {broadcasting ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground, textAlign: "center" }}>
                {broadcasting ? "Sending..." : "Broadcast to All Users"}
              </Text>
            </AnimatedPressable>
          </View>
        ) : null}

        {loading || notifs.length === 0 ? (
          <RoleEmptyOrLoading loading={loading} emptyText="No notifications yet." />
        ) : (
          notifs.slice(0, 25).map((n) => (
            <View
              key={n.id}
              style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{n.title}</Text>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{n.message}</Text>
            </View>
          ))
        )}
      </View>
    )
  }

  // settings (Appearance & Branding editor for Admin)
  return (
    <View style={[styles.panelBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Palette size={17} color={tokens.accent} />
        <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Brand & Theme Settings</Text>
      </View>
      <UnderlineInput label="Brand Name" value={brandName} onChangeText={setBrandName} placeholder="TailorHub" />
      <UnderlineInput label="Tagline" value={tagline} onChangeText={setTagline} placeholder="Bespoke Atelier & Ready-Made Fashion" />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <UnderlineInput label="Primary Hex" value={primaryHex} onChangeText={setPrimaryHex} placeholder="#18181B" />
        </View>
        <View style={{ flex: 1 }}>
          <UnderlineInput label="Accent Hex" value={accentHex} onChangeText={setAccentHex} placeholder="#B35B28" />
        </View>
      </View>
      <AnimatedPressable
        disabled={savingSettings}
        onPress={() => void saveAppearance()}
        style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: savingSettings ? 0.7 : 1 }]}
      >
        {savingSettings ? <ActivityIndicator size="small" color={tokens.primaryForeground} /> : null}
        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground, textAlign: "center" }}>
          {savingSettings ? "Saving..." : "Save Appearance"}
        </Text>
      </AnimatedPressable>
    </View>
  )
}

const styles = StyleSheet.create({
  cardRow: {
    borderWidth: 1,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  bubble: {
    maxWidth: "84%",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  panelBox: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  kpiBox: {
    width: "48%",
    borderWidth: 1,
    padding: 12,
  },
  chipBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 7,
    minHeight: 42,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  methodChip: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  historyRow: {
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 3,
  },
})
