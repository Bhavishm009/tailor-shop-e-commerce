"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { CheckCircle2, Home, MessageCircle, QrCode, Store } from "lucide-react"
import { toast } from "sonner"

type ScanOrderSummary = {
  id: string
  orderCode: string
  stitchingService: string
  clothType: string
  status: string
  cutterName?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  deliveryMethod?: string
  deliveredAt?: string | null
  customer?: { name: string; phone?: string | null }
  tailor?: { name: string; role?: string } | null
  measurement?: {
    name?: string | null
    measurementData?: Record<string, unknown> | null
  } | null
  notes?: string | null
}

type ScanApiResponse = {
  error?: string
  message?: string
  stageBlocked?: string
  needsDeliveryChoice?: boolean
  order?: ScanOrderSummary
  whatsappLinks?: Array<{
    userId: string
    name: string
    role: string
    whatsappUrl: string
    whatsappMobileUrl: string
  }>
}

export function GlobalQrScannerButton({ userRole }: { userRole?: string }) {
  const router = useRouter()
  const isAllowed =
    userRole === "ADMIN" ||
    userRole === "MANAGER" ||
    userRole === "TAILOR" ||
    userRole === "CUTTER"

  const [open, setOpen] = useState(false)
  const [codeInput, setCodeInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [cameraError, setCameraError] = useState("")
  const [result, setResult] = useState<ScanApiResponse | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  const submitScan = async (rawCode: string, deliveryAction?: "PICKUP" | "HOME_DELIVERY") => {
    const clean = rawCode.trim()
    if (!clean) return
    setLoading(true)
    try {
      const res = await fetch("/api/orders/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean, deliveryAction }),
      })
      const data = (await res.json().catch(() => ({}))) as ScanApiResponse
      setResult(data)
      if (data.order?.orderCode) {
        setCodeInput(data.order.orderCode)
      }
      if (!res.ok) {
        toast.error(data.error || "Scan failed")
        return
      }
      toast.success(data.message || "Scan processed")
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) {
      stopCamera()
      return
    }
    setCameraError("")
    let cancelled = false

    const startCamera = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera unavailable. Enter or scan code below.")
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        const BarcodeDetectorCtor = (window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>
          }
        }).BarcodeDetector

        if (!BarcodeDetectorCtor) {
          setCameraError("Auto QR detection unsupported in this browser; enter code below.")
          return
        }

        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] })
        const tick = async () => {
          if (cancelled || !streamRef.current || !videoRef.current) return
          try {
            const detected = await detector.detect(videoRef.current)
            const raw = detected[0]?.rawValue?.trim()
            if (raw) {
              stopCamera()
              await submitScan(raw)
              return
            }
          } catch {
            // keep scanning
          }
          if (!cancelled && streamRef.current) {
            requestAnimationFrame(() => void tick())
          }
        }
        requestAnimationFrame(() => void tick())
      } catch {
        if (!cancelled) {
          setCameraError("Camera permission denied or unavailable. Enter code manually below.")
        }
      }
    }

    void startCamera()
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [open])

  if (!isAllowed) return null

  const order = result?.order
  const isMobile =
    typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="gap-1.5"
        onClick={() => {
          setResult(null)
          setCodeInput("")
          setOpen(true)
        }}
      >
        <QrCode className="h-4 w-4" />
        <span className="hidden sm:inline">Scan QR</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-lg max-h-[90dvh] overflow-y-auto bg-background">
          <DialogHeader>
            <DialogTitle>Order QR Scanner</DialogTitle>
            <DialogDescription>
              Sequence: 1. Cutter → 2. Tailor → 3. Admin Receive → 4. Direct Pickup / Home Delivery
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="overflow-hidden rounded-lg border bg-black">
              <video ref={videoRef} className="max-h-56 w-full object-contain" muted playsInline />
            </div>
            {cameraError ? <p className="text-xs text-muted-foreground">{cameraError}</p> : null}

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submitScan(codeInput)
              }}
              className="flex gap-2"
            >
              <Input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Scan or type ST-XXXXXX"
              />
              <Button type="submit" disabled={loading || !codeInput.trim()}>
                {loading ? "Checking..." : "Scan"}
              </Button>
            </form>

            {result?.error ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                {result.error}
              </div>
            ) : null}

            {result?.message && !result.error ? (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{result.message}</span>
              </div>
            ) : null}

            {order ? (
              <div className="rounded-lg border bg-muted/30 p-3 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold">{order.orderCode}</span>
                  <Badge variant="secondary">{order.status}</Badge>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <div className={`rounded border px-2 py-1 ${order.cutAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    1. Cutter: {order.cutAt ? order.cutterName || "Done" : "Pending"}
                  </div>
                  <div className={`rounded border px-2 py-1 ${order.tailor ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    2. Tailor: {order.tailor ? order.tailor.name : "Pending"}
                  </div>
                  <div className={`rounded border px-2 py-1 ${order.receivedBackAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    3. Admin Receive: {order.receivedBackAt ? "Received" : "Pending"}
                  </div>
                  <div className={`rounded border px-2 py-1 ${order.deliveredAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    4. Delivery: {order.deliveredAt ? (order.deliveryMethod === "HOME_DELIVERY" ? "Home Delivery" : "Direct Pickup") : "Pending"}
                  </div>
                </div>

                <p>
                  <span className="text-muted-foreground">Service:</span> {order.stitchingService} ({order.clothType})
                </p>
                <p>
                  <span className="text-muted-foreground">Customer:</span> {order.customer?.name || "-"}
                </p>

                {order.measurement?.measurementData ? (
                  <div className="grid grid-cols-2 gap-1.5 text-xs pt-1">
                    {Object.entries(order.measurement.measurementData).map(([k, v]) => (
                      <div key={k} className="rounded border bg-background px-2 py-1">
                        <span className="capitalize text-muted-foreground">{k.replace(/_/g, " ")}: </span>
                        <span className="font-semibold">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {(userRole === "ADMIN" || userRole === "MANAGER") &&
                order.cutAt &&
                order.tailor &&
                order.status !== "DELIVERED" ? (
                  <div className="flex flex-wrap gap-2 pt-2 border-t">
                    <Button
                      type="button"
                      size="sm"
                      disabled={loading}
                      onClick={() => void submitScan(order.orderCode, "PICKUP")}
                    >
                      <Store className="mr-2 h-4 w-4" />
                      Direct Pickup
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={loading}
                      onClick={() => void submitScan(order.orderCode, "HOME_DELIVERY")}
                    >
                      <Home className="mr-2 h-4 w-4" />
                      Home Delivery
                    </Button>
                  </div>
                ) : null}

                {result?.whatsappLinks && result.whatsappLinks.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {result.whatsappLinks.map((w) => (
                      <Button
                        key={w.userId}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          window.open(isMobile ? w.whatsappMobileUrl : w.whatsappUrl, "_blank", "noopener,noreferrer")
                        }
                      >
                        <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                        WhatsApp {w.name}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
