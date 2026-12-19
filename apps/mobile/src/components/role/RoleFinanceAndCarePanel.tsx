import React, { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Bell, ChevronRight, DollarSign, MessageSquare, Palette, Send, X } from "lucide-react-native"
import { useMobileTheme } from "../../context/ThemeContext"
import { AnimatedPressable } from "../Motion"
import { SwipeableBottomSheet } from "../SwipeableBottomSheet"
import { UnderlineInput } from "../UnderlineInput"
import { DetailField, RoleEmptyOrLoading, type RolePanelContext, RoleSectionToolbar, StatusPill } from "./roleShared"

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
  const [activePayout, setActivePayout] = useState<(Record<string, unknown> & { id: string }) | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [specText, setSpecText] = useState("")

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

  const load = useCallback(async () => {
    setLoading(true)
    try {
      if (section === "chats") {
        const res = await ctx.authFetch("/api/chats")
        if (res.ok) {
          const list = (await res.json()) as ChatThread[]
          const safeList = Array.isArray(list) ? list : []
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
          setComplaints(Array.isArray(data) ? data : [])
        }
      } else if (section === "earnings") {
        const res = await ctx.authFetch("/api/tailor/earnings")
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown>
          setEarnings(data)
        }
      } else if (section === "tailor_accounts") {
        const isTailor = ctx.role === "TAILOR" || ctx.role === "CUTTER"
        const endpoint = isTailor
          ? "/api/tailor/account"
          : ctx.role === "ACCOUNTANT"
            ? "/api/accountant/payouts"
            : "/api/admin/tailor-accounts"
        const res = await ctx.authFetch(endpoint)
        if (res.ok) {
          const data = (await res.json()) as Record<string, unknown> | Array<Record<string, unknown> & { id: string }>
          if (Array.isArray(data)) {
            setPayoutRows(data)
          } else {
            setEarnings(data)
            const list =
              (data.assignments as Array<Record<string, unknown> & { id: string }> | undefined) ||
              (data.accounts as Array<Record<string, unknown> & { id: string }> | undefined) ||
              (data.tailors as Array<Record<string, unknown> & { id: string }> | undefined) ||
              []
            setPayoutRows(Array.isArray(list) ? list : [])
          }
        }
        if (isTailor) {
          const sRes = await ctx.authFetch("/api/account/specializations").catch(() => null)
          if (sRes && sRes.ok) {
            const sData = (await sRes.json()) as { specializations?: string }
            setSpecText(sData.specializations || "")
          }
        }
      } else if (section === "notifications") {
        const res = await ctx.authFetch("/api/notifications")
        if (res.ok) {
          const data = (await res.json()) as { notifications?: typeof notifs } | typeof notifs
          setNotifs(Array.isArray(data) ? data : data.notifications || [])
        }
      } else if (section === "settings" && ctx.role === "ADMIN") {
        const res = await ctx.authFetch("/api/admin/appearance")
        if (res.ok) {
          const data = (await res.json()) as Record<string, string>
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
    void load()
  }, [load])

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
    const res = await ctx.authFetch(`/api/orders/${orderId}/complaints/${activeComplaint.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adminNote }),
    })
    if (!res.ok) {
      Alert.alert("Update Failed", "Could not update complaint.")
      return
    }
    setActiveComplaint(null)
    await load()
  }

  const submitPayout = async (mode: "admin_pay" | "accountant_status", nextStatus?: "PENDING" | "APPROVED" | "PAID") => {
    if (!activePayout) return
    if (mode === "accountant_status" && nextStatus) {
      const res = await ctx.authFetch("/api/accountant/payouts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId: activePayout.id, payoutStatus: nextStatus }),
      })
      if (!res.ok) {
        Alert.alert("Failed", "Could not update payout status.")
        return
      }
      setActivePayout(null)
      await load()
      return
    }

    const amt = Math.round(Number(payAmount))
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert("Invalid Amount", "Enter a valid whole number payout amount.")
      return
    }
    const payload = activePayout.tailorId
      ? { assignmentId: activePayout.id, amount: amt }
      : { tailorId: activePayout.id, amount: amt }
    const res = await ctx.authFetch("/api/admin/tailor-accounts/payout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = (await res.json()) as { error?: string }
    if (!res.ok) {
      Alert.alert("Payout Failed", json.error || "Could not record payout.")
      return
    }
    Alert.alert("Paid", `Rs. ${amt} payout recorded.`)
    setActivePayout(null)
    await load()
  }

  const saveTailorSpecs = async () => {
    const res = await ctx.authFetch("/api/account/specializations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ specializations: specText }),
    })
    if (res.ok) Alert.alert("Saved", "Your specializations were updated.")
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

        <SwipeableBottomSheet
          visible={Boolean(activeThread)}
          onClose={() => setActiveThread(null)}
          maxHeight="85%"
          header={
            activeThread ? (
              <View style={styles.sheetTop}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>
                    {activeThread.orderCode} • {activeThread.customerName}
                  </Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{activeThread.stitchingService}</Text>
                </View>
                <Pressable onPress={() => setActiveThread(null)} style={{ padding: 4 }}>
                  <X size={20} color={tokens.foreground} />
                </Pressable>
              </View>
            ) : undefined
          }
        >
          {activeThread ? (
            <View style={{ gap: 10 }}>
              <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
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

              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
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
            </View>
          ) : null}
        </SwipeableBottomSheet>
      </View>
    )
  }

  if (section === "complaints") {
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

        <SwipeableBottomSheet
          visible={Boolean(activeComplaint)}
          onClose={() => setActiveComplaint(null)}
          header={
            activeComplaint ? (
              <View style={styles.sheetTop}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground, flex: 1 }}>
                  Complaint Review
                </Text>
                <Pressable onPress={() => setActiveComplaint(null)} style={{ padding: 4 }}>
                  <X size={20} color={tokens.foreground} />
                </Pressable>
              </View>
            ) : undefined
          }
        >
          {activeComplaint ? (
            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
              <View style={[styles.panelBox, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}>
                <DetailField label="Status" value={String(activeComplaint.status || "OPEN")} />
                <DetailField label="Issue" value={String(activeComplaint.message ?? activeComplaint.reason ?? "")} />
              </View>
              <UnderlineInput label="Resolution / Admin Note" value={adminNote} onChangeText={setAdminNote} placeholder="Write resolution details..." multiline />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(["IN_REVIEW", "RESOLVED", "REJECTED"] as const).map((st) => (
                  <AnimatedPressable
                    key={st}
                    onPress={() => void updateComplaint(st)}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: st === "RESOLVED" ? "#16A34A" : st === "REJECTED" ? tokens.destructive : tokens.primary,
                        borderRadius: tokens.radius,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>{st}</Text>
                  </AnimatedPressable>
                ))}
              </View>
            </ScrollView>
          ) : null}
        </SwipeableBottomSheet>
      </View>
    )
  }

  if (section === "earnings" || section === "tailor_accounts") {
    const isTailor = ctx.role === "TAILOR" || ctx.role === "CUTTER"
    const trend = Array.isArray(earnings?.monthlyTrend)
      ? (earnings.monthlyTrend as Array<{ month: string; earnings: number; orders: number }>)
      : []
    const maxTrend = Math.max(1, ...trend.map((t) => t.earnings))

    return (
      <View style={{ gap: 12 }}>
        <RoleSectionToolbar
          title={section === "earnings" ? "My Earnings" : ctx.role === "ACCOUNTANT" ? "Tailor Payouts" : "Tailor Accounts"}
          count={payoutRows.length}
        />

        {loading ? (
          <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
        ) : (
          <>
            {earnings ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {[
                  ["Total Earned", earnings.totalEarnings ?? earnings.totalEarned],
                  ["Paid", earnings.paidEarnings ?? earnings.totalPaid],
                  ["Pending", earnings.approvedPending ?? earnings.totalPending],
                  ["This Month", earnings.thisMonthEarnings],
                ]
                  .filter(([, val]) => typeof val === "number")
                  .map(([lbl, val]) => (
                    <View
                      key={String(lbl)}
                      style={[styles.kpiBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.mutedForeground }}>{String(lbl)}</Text>
                      <Text style={{ fontSize: 18, fontWeight: "700", color: tokens.accent, marginTop: 4 }}>
                        Rs. {Number(val).toLocaleString("en-IN")}
                      </Text>
                    </View>
                  ))}
              </View>
            ) : null}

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
                  label="My Stitching Specializations"
                  value={specText}
                  onChangeText={setSpecText}
                  placeholder="shirt, kurta, blazer"
                />
                <AnimatedPressable
                  onPress={() => void saveTailorSpecs()}
                  style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, alignSelf: "flex-start" }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>Save Specializations</Text>
                </AnimatedPressable>
              </View>
            ) : null}

            {payoutRows.map((row) => {
              const tailorObj = row.tailor as { name?: string } | undefined
              const orderObj = row.stitchingOrder as { stitchingService?: string; status?: string } | undefined
              const title = String(row.name ?? tailorObj?.name ?? orderObj?.stitchingService ?? `Payout #${row.id.slice(-5)}`)
              const amt = Number(row.payoutAmount ?? row.pendingAmount ?? row.totalEarned ?? 0)
              return (
                <AnimatedPressable
                  key={row.id}
                  scaleTo={0.98}
                  onPress={() => {
                    if (!isTailor) {
                      setActivePayout(row)
                      setPayAmount(String(amt > 0 ? Math.round(amt) : ""))
                    }
                  }}
                  style={[styles.cardRow, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={[styles.iconBadge, { backgroundColor: tokens.secondary }]}>
                    <DollarSign size={16} color={tokens.accent} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={{ fontSize: 12, color: tokens.mutedForeground }} numberOfLines={1}>
                      {orderObj?.stitchingService || String(row.email || "Assignment payout")}
                    </Text>
                    {Boolean(row.payoutStatus) ? <StatusPill status={String(row.payoutStatus)} /> : null}
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                    Rs. {amt.toLocaleString("en-IN")}
                  </Text>
                </AnimatedPressable>
              )
            })}
          </>
        )}

        <SwipeableBottomSheet
          visible={Boolean(activePayout)}
          onClose={() => setActivePayout(null)}
          header={
            activePayout ? (
              <View style={styles.sheetTop}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground, flex: 1 }}>
                  Manage Payout
                </Text>
                <Pressable onPress={() => setActivePayout(null)} style={{ padding: 4 }}>
                  <X size={20} color={tokens.foreground} />
                </Pressable>
              </View>
            ) : undefined
          }
        >
          {activePayout ? (
            <View style={{ gap: 14 }}>
              {ctx.role === "ACCOUNTANT" ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["PENDING", "APPROVED", "PAID"] as const).map((st) => (
                    <AnimatedPressable
                      key={st}
                      onPress={() => void submitPayout("accountant_status", st)}
                      style={[styles.chipBtn, { flex: 1, backgroundColor: st === "PAID" ? "#16A34A" : tokens.primary, borderRadius: tokens.radius }]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF", textAlign: "center" }}>{st}</Text>
                    </AnimatedPressable>
                  ))}
                </View>
              ) : (
                <>
                  <UnderlineInput label="Payout Amount (Whole Rs.)" value={payAmount} onChangeText={setPayAmount} keyboardType="numeric" placeholder="500" />
                  <AnimatedPressable
                    onPress={() => void submitPayout("admin_pay")}
                    style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground, textAlign: "center" }}>
                      Record Payout Payment
                    </Text>
                  </AnimatedPressable>
                </>
              )}
            </View>
          ) : null}
        </SwipeableBottomSheet>
      </View>
    )
  }

  if (section === "notifications") {
    return (
      <View style={{ gap: 12 }}>
        <RoleSectionToolbar title="Notifications & Broadcast" count={notifs.length} />
        {ctx.role === "ADMIN" ? (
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
              style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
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
        style={[styles.chipBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
      >
        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground, textAlign: "center" }}>
          {savingSettings ? "Saving & Syncing..." : "Save Appearance & Sync App"}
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
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
  },
})
