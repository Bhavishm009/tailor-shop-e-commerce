"use client"

import { useCallback, useEffect, useState } from "react"
import { MessageCircle, RefreshCw, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { formatTimeAgoOrDate } from "@/lib/date-format"
import { openWhatsAppUrl } from "@/lib/client-whatsapp"
import { toast } from "sonner"

type QueueItem = {
  id: string
  channel: "WHATSAPP" | "EMAIL"
  eventType: string
  recipientRole: string
  recipientName?: string | null
  recipientPhone?: string | null
  recipientEmail?: string | null
  subject?: string | null
  bodyText: string
  whatsappUrl?: string | null
  whatsappMobileUrl?: string | null
  status: string
  attempts: number
  lastError?: string | null
  createdAt: string
}

export function MessageQueueBadge({ userRole }: { userRole?: string }) {
  const isAllowed = userRole === "ADMIN" || userRole === "MANAGER"
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<QueueItem[]>([])
  const [autoWhatsApp, setAutoWhatsApp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [clearingId, setClearingId] = useState<string | null>(null)

  const loadQueue = useCallback(async () => {
    if (!isAllowed) return
    try {
      const res = await fetch("/api/admin/message-queue", { cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as {
        autoWhatsAppConfigured?: boolean
        items?: QueueItem[]
      }
      setAutoWhatsApp(Boolean(data.autoWhatsAppConfigured))
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch {
      // ignore offline
    }
  }, [isAllowed])

  useEffect(() => {
    if (!isAllowed) return
    void loadQueue()
    const timer = setInterval(() => {
      void loadQueue()
    }, 30_000)
    return () => clearInterval(timer)
  }, [isAllowed, loadQueue])

  if (!isAllowed) return null

  const retryAll = async () => {
    setBusy(true)
    try {
      await fetch("/api/admin/message-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RETRY_ALL" }),
      })
      toast.success("Queue flushed")
      await loadQueue()
    } finally {
      setBusy(false)
    }
  }

  const sendWhatsAppAndClear = async (item: QueueItem) => {
    setClearingId(item.id)
    try {
      openWhatsAppUrl(item.whatsappUrl || "", item.whatsappMobileUrl || "")
      await fetch("/api/admin/message-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_SENT_DELETE", id: item.id }),
      }).catch(() => undefined)
      setItems((prev) => prev.filter((x) => x.id !== item.id))
      toast.success("Sent via WhatsApp and removed from queue.")
    } finally {
      setClearingId(null)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={() => {
          setOpen(true)
          void loadQueue()
        }}
        title="Message Delivery Queue (WhatsApp & Email)"
        aria-label="Message Delivery Queue"
        className="relative cursor-pointer"
      >
        <Send className="h-4 w-4" />
        {items.length > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
            {items.length > 9 ? "9+" : items.length}
          </span>
        ) : null}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2">
              <span>Auto-Message Outbox ({items.length})</span>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void retryAll()}>
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                Retry Queue
              </Button>
            </DialogTitle>
            <DialogDescription>
              Messages are auto-retried on failure and removed immediately once sent.{" "}
              {autoWhatsApp
                ? "WhatsApp auto-provider is connected."
                : "WhatsApp API key not set — click Send WhatsApp to dispatch & clear each receipt."}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
            {items.length === 0 ? (
              <p className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
                All queued receipts &amp; alerts have been delivered cleanly.
              </p>
            ) : (
              items.map((item) => (
                <div key={item.id} className="space-y-2 rounded-lg border p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline">{item.channel}</Badge>
                      <Badge variant="secondary">{item.recipientRole}</Badge>
                      <span className="font-semibold text-foreground">
                        {item.recipientName || item.recipientPhone || item.recipientEmail}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">{formatTimeAgoOrDate(item.createdAt)}</span>
                  </div>
                  <p className="line-clamp-3 whitespace-pre-wrap text-muted-foreground">{item.bodyText}</p>
                  {item.lastError ? <p className="text-[11px] text-destructive">Retry note: {item.lastError}</p> : null}
                  {item.channel === "WHATSAPP" && (item.whatsappUrl || item.whatsappMobileUrl) ? (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                        disabled={clearingId === item.id}
                        onClick={() => void sendWhatsAppAndClear(item)}
                      >
                        {clearingId === item.id ? (
                          <Spinner className="mr-1.5 h-3.5 w-3.5" />
                        ) : (
                          <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {clearingId === item.id ? "Clearing..." : "Send WhatsApp & Clear"}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
