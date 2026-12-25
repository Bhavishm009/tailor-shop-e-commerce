import React, { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Mail, MessageCircle, RefreshCw, Send, Trash2, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { openWhatsAppUrl } from "../utils/whatsapp"
import { AnimatedPressable } from "./Motion"
import { SwipeableBottomSheet } from "./SwipeableBottomSheet"

export type MobileQueuedMessage = {
  id: string
  channel: "WHATSAPP" | "EMAIL"
  status: string
  recipientName?: string | null
  recipientRole?: string | null
  recipientPhone?: string | null
  recipientEmail?: string | null
  subject?: string | null
  bodyText: string
  whatsappUrl?: string | null
  whatsappMobileUrl?: string | null
  attempts: number
  lastError?: string | null
  createdAt: string
}

export function useMessageOutbox(
  authFetch: (path: string, init?: RequestInit) => Promise<Response>,
  enabled: boolean,
) {
  const [items, setItems] = useState<MobileQueuedMessage[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [actingId, setActingId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!enabled) return
    setLoading(true)
    try {
      const res = await authFetch("/api/admin/message-queue")
      if (!res.ok) return
      const data = (await res.json()) as { pendingCount?: number; items?: MobileQueuedMessage[] }
      setPendingCount(data.pendingCount || 0)
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch {
      // keep silent when offline
    } finally {
      setLoading(false)
    }
  }, [authFetch, enabled])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const retryAll = useCallback(async () => {
    setRetrying(true)
    try {
      await authFetch("/api/admin/message-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RETRY_QUEUE" }),
      })
      await refresh()
    } finally {
      setRetrying(false)
    }
  }, [authFetch, refresh])

  const markSentAndDelete = useCallback(
    async (item: MobileQueuedMessage, openWa = true) => {
      if (openWa && (item.whatsappUrl || item.whatsappMobileUrl)) {
        await openWhatsAppUrl(item.whatsappUrl, item.whatsappMobileUrl, () =>
          Alert.alert("WhatsApp", "WhatsApp is not installed or unavailable on this device."),
        )
      }
      setActingId(item.id)
      try {
        await authFetch("/api/admin/message-queue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "MARK_SENT_DELETE", id: item.id }),
        })
        await refresh()
      } finally {
        setActingId(null)
      }
    },
    [authFetch, refresh],
  )

  return { items, pendingCount, loading, retrying, actingId, refresh, retryAll, markSentAndDelete }
}

export function OutboxHeaderButton({
  pendingCount,
  onPress,
}: {
  pendingCount: number
  onPress: () => void
}) {
  const { tokens } = useMobileTheme()
  return (
    <AnimatedPressable
      onPress={onPress}
      hitSlop={6}
      style={[
        styles.headerBtn,
        {
          backgroundColor: pendingCount > 0 ? "rgba(217,119,6,0.14)" : tokens.card,
          borderColor: pendingCount > 0 ? "#D97706" : tokens.border,
        },
      ]}
      accessibilityLabel="Auto-Message Outbox"
    >
      <Send size={15} color={pendingCount > 0 ? "#D97706" : tokens.foreground} />
      {pendingCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeTxt}>{pendingCount > 99 ? "99+" : pendingCount}</Text>
        </View>
      ) : null}
    </AnimatedPressable>
  )
}

export function OutboxListContent({
  items,
  loading,
  retrying,
  actingId,
  onRetryAll,
  onSendAndClear,
  onDismissItem,
}: {
  items: MobileQueuedMessage[]
  loading: boolean
  retrying: boolean
  actingId: string | null
  onRetryAll: () => void
  onSendAndClear: (item: MobileQueuedMessage) => void
  onDismissItem: (item: MobileQueuedMessage) => void
}) {
  const { tokens } = useMobileTheme()

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <Text style={{ fontSize: 12, color: tokens.mutedForeground, flex: 1 }}>
          Failed notifications &amp; pending WhatsApp receipts ready to send.
        </Text>
        <AnimatedPressable
          disabled={retrying}
          onPress={onRetryAll}
          style={[
            styles.retryBtn,
            {
              borderColor: tokens.border,
              backgroundColor: tokens.background,
              borderRadius: tokens.radius,
              opacity: retrying ? 0.65 : 1,
            },
          ]}
        >
          {retrying ? <ActivityIndicator size="small" color={tokens.accent} /> : <RefreshCw size={12} color={tokens.foreground} />}
          <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>
            {retrying ? "Retrying..." : "Retry Queue"}
          </Text>
        </AnimatedPressable>
      </View>

      {loading && items.length === 0 ? (
        <ActivityIndicator color={tokens.accent} style={{ marginVertical: 20 }} />
      ) : items.length === 0 ? (
        <View style={[styles.emptyCard, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Outbox Empty</Text>
          <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
            All WhatsApp &amp; Email updates were delivered cleanly.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {items.map((item) => {
            const busy = actingId === item.id
            return (
              <View
                key={item.id}
                style={[styles.itemCard, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {item.recipientName || item.recipientPhone || item.recipientEmail || "Recipient"}
                    </Text>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={1}>
                      {item.recipientPhone || item.recipientEmail || item.subject || item.channel}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 5 }}>
                    <View style={[styles.pill, { backgroundColor: tokens.secondary }]}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.foreground }}>{item.channel}</Text>
                    </View>
                    {item.recipientRole ? (
                      <View style={[styles.pill, { borderWidth: 1, borderColor: tokens.border }]}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground }}>
                          {item.recipientRole}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={3}>
                  {item.bodyText}
                </Text>

                {item.lastError ? (
                  <Text style={{ fontSize: 10, color: tokens.destructive }}>
                    Retry ({item.attempts}): {item.lastError}
                  </Text>
                ) : null}

                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 4 }}>
                  <Pressable
                    disabled={busy}
                    onPress={() => onDismissItem(item)}
                    style={[styles.dismissBtn, { borderColor: tokens.border, borderRadius: tokens.radius - 2 }]}
                  >
                    <Trash2 size={12} color={tokens.mutedForeground} />
                    <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.mutedForeground }}>Dismiss</Text>
                  </Pressable>

                  <AnimatedPressable
                    disabled={busy}
                    onPress={() => onSendAndClear(item)}
                    style={[
                      styles.sendBtn,
                      {
                        backgroundColor: item.channel === "WHATSAPP" ? "#16A34A" : tokens.primary,
                        borderRadius: tokens.radius - 2,
                        opacity: busy ? 0.65 : 1,
                      },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : item.channel === "WHATSAPP" ? (
                      <MessageCircle size={13} color="#FFFFFF" />
                    ) : (
                      <Mail size={13} color={tokens.primaryForeground} />
                    )}
                    <Text style={{ fontSize: 11, fontWeight: "700", color: item.channel === "WHATSAPP" ? "#FFFFFF" : tokens.primaryForeground }}>
                      {busy ? "Clearing..." : item.channel === "WHATSAPP" ? "Send WhatsApp" : "Mark Sent"}
                    </Text>
                  </AnimatedPressable>
                </View>
              </View>
            )
          })}
        </View>
      )}
    </View>
  )
}

export function MobileMessageOutboxSheet({
  visible,
  onClose,
  items,
  loading,
  retrying,
  actingId,
  onRetryAll,
  onSendAndClear,
  onDismissItem,
}: {
  visible: boolean
  onClose: () => void
  items: MobileQueuedMessage[]
  loading: boolean
  retrying: boolean
  actingId: string | null
  onRetryAll: () => void
  onSendAndClear: (item: MobileQueuedMessage) => void
  onDismissItem: (item: MobileQueuedMessage) => void
}) {
  const { tokens } = useMobileTheme()

  return (
    <SwipeableBottomSheet
      visible={visible}
      onClose={onClose}
      maxHeight="82%"
      header={
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Send size={16} color={tokens.accent} />
            <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>
              Auto-Message Outbox ({items.length})
            </Text>
          </View>
          <Pressable onPress={onClose} style={{ padding: 4 }}>
            <X size={18} color={tokens.mutedForeground} />
          </Pressable>
        </View>
      }
    >
      <ScrollView nestedScrollEnabled style={{ maxHeight: 430 }} contentContainerStyle={{ paddingBottom: 18 }}>
        <OutboxListContent
          items={items}
          loading={loading}
          retrying={retrying}
          actingId={actingId}
          onRetryAll={onRetryAll}
          onSendAndClear={onSendAndClear}
          onDismissItem={onDismissItem}
        />
      </ScrollView>
    </SwipeableBottomSheet>
  )
}

const styles = StyleSheet.create({
  headerBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#D97706",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeTxt: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  emptyCard: {
    borderWidth: 1,
    padding: 16,
    alignItems: "center",
    gap: 4,
  },
  itemCard: {
    borderWidth: 1,
    padding: 11,
    gap: 6,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dismissBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  sendBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
})
