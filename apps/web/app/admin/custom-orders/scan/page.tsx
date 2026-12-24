"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { Camera, ChevronLeft, ExternalLink, Home, MessageCircle, Scissors, StopCircle, Store, UserCheck } from "lucide-react"

type ScanOrderSummary = {
  id: string
  orderCode: string
  stitchingService: string
  clothType: string
  clothSource?: string
  clothName?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  status: string
  cutterId?: string | null
  cutterName?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  deliveryMethod?: string
  deliveredAt?: string | null
  customer?: { id?: string; name: string; phone?: string | null }
  tailor?: { id?: string; name: string; role?: string } | null
  notes?: string | null
}

type StaffCandidate = {
  id: string
  name: string
  specializations?: string
  activeOrders: number
}

type AdminScanResponse = {
  error?: string
  message?: string
  order?: ScanOrderSummary
  availableCutters?: StaffCandidate[]
  availableTailors?: StaffCandidate[]
  whatsappLinks?: Array<{
    userId: string
    name: string
    role: string
    whatsappUrl: string
    whatsappMobileUrl: string
  }>
}

export default function AdminCustomOrderScanPage() {
  const [codeInput, setCodeInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [loadingAction, setLoadingAction] = useState<string | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [result, setResult] = useState<AdminScanResponse | null>(null)
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setCameraActive(false)
  }

  useEffect(() => () => stopCamera(), [])

  const runAction = async (
    rawCode: string,
    opts?: {
      action?:
        | "LOOKUP"
        | "ASSIGN_CUTTER"
        | "CUTTING_COMPLETED"
        | "ASSIGN_TAILOR"
        | "RECEIVE_BACK"
        | "PICKUP"
        | "HOME_DELIVERY"
      cutterId?: string
      tailorId?: string
    },
  ) => {
    const clean = rawCode.trim().toUpperCase()
    if (!clean) return
    setLoading(true)
    setLoadingAction(opts?.action || "LOOKUP")
    setError("")
    setSuccess("")
    try {
      const res = await fetch("/api/orders/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: clean,
          action: opts?.action || "LOOKUP",
          cutterId: opts?.cutterId,
          tailorId: opts?.tailorId,
        }),
        cache: "no-store",
      })
      const data = (await res.json().catch(() => ({}))) as AdminScanResponse
      setResult(data)
      if (!res.ok) {
        setError(data.error || "Failed to scan order.")
        return
      }
      if (data.order?.orderCode) setCodeInput(data.order.orderCode)
      if (data.order?.cutterId) setSelectedCutterId(data.order.cutterId)
      else if (data.availableCutters?.[0] && !selectedCutterId) setSelectedCutterId(data.availableCutters[0].id)
      if (data.order?.tailor?.id) setSelectedTailorId(data.order.tailor.id)
      else if (data.availableTailors?.[0] && !selectedTailorId) setSelectedTailorId(data.availableTailors[0].id)
      if (data.message) setSuccess(data.message)
    } finally {
      setLoading(false)
      setLoadingAction(null)
    }
  }

  const startCamera = async () => {
    setError("")
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera unavailable. Use manual or USB QR input below.")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      streamRef.current = stream
      setCameraActive(true)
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
        setError("Live QR decoding not supported in this browser; enter code manually.")
        return
      }

      const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] })
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return
        try {
          const codes = await detector.detect(videoRef.current)
          const raw = codes[0]?.rawValue?.trim()
          if (raw) {
            stopCamera()
            await runAction(raw, { action: "LOOKUP" })
            return
          }
        } catch {
          // continue
        }
        if (streamRef.current) {
          requestAnimationFrame(() => void tick())
        }
      }
      requestAnimationFrame(() => void tick())
    } catch {
      setError("Unable to access camera.")
      stopCamera()
    }
  }

  const isMobile =
    typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)

  const order = result?.order
  const cutters = result?.availableCutters || []
  const tailors = result?.availableTailors || []

  return (
    <div className="p-4 md:p-8 space-y-6">
      <FeedbackToasts error={error} success={success} />

      <Button variant="ghost" asChild>
        <Link href="/admin/custom-orders">
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to Custom Orders
        </Link>
      </Button>

      <Card className="p-5 md:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Workshop QR Scanner</h1>
            <p className="text-sm text-muted-foreground">
              Scan any job slip QR to assign a Cutter, receive cut fabric back and assign a Tailor, or record final completion &amp; delivery.
            </p>
          </div>
          {!cameraActive ? (
            <Button type="button" variant="outline" onClick={startCamera}>
              <Camera className="mr-2 h-4 w-4" />
              Scan with Camera
            </Button>
          ) : (
            <Button type="button" variant="destructive" onClick={stopCamera}>
              <StopCircle className="mr-2 h-4 w-4" />
              Stop Camera
            </Button>
          )}
        </div>

        {cameraActive ? (
          <div className="overflow-hidden rounded-lg border bg-black">
            <video ref={videoRef} className="max-h-72 w-full object-contain" muted playsInline />
          </div>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void runAction(codeInput, { action: "LOOKUP" })
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <Input
            value={codeInput}
            onChange={(event) => setCodeInput(event.target.value)}
            placeholder="Scan or enter ST-XXXXXX"
          />
          <Button type="submit" disabled={loading || !codeInput.trim()}>
            {loading && loadingAction === "LOOKUP" ? (
              <>
                <Spinner className="mr-1.5 h-4 w-4" />
                Scanning...
              </>
            ) : (
              "Lookup QR"
            )}
          </Button>
        </form>

        {order ? (
          <div className="border-t pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-lg font-semibold font-mono">{order.orderCode}</p>
                <Badge>{order.status}</Badge>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/admin/custom-orders/${order.id}`}>
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                  Open Order Details
                </Link>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className={`rounded border px-2.5 py-2 ${order.cutAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                1. Cutter: {order.cutAt ? order.cutterName || "Done" : "Pending"}
              </div>
              <div className={`rounded border px-2.5 py-2 ${order.receivedBackAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                2. Cut Return: {order.receivedBackAt ? "Returned" : "Pending"}
              </div>
              <div className={`rounded border px-2.5 py-2 ${order.tailor ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                3. Tailor: {order.tailor ? order.tailor.name : "Pending"}
              </div>
              <div className={`rounded border px-2.5 py-2 ${order.deliveredAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                4. Delivery: {order.deliveredAt ? order.deliveryMethod : "Pending"}
              </div>
            </div>

            <div className="space-y-1 text-sm">
              <p>Service: <span className="font-medium">{order.stitchingService}</span> ({order.clothType})</p>
              <p>Customer: <span className="font-medium">{order.customer?.name || "-"}</span></p>
              {order.notes ? <p className="text-muted-foreground">Notes: {order.notes}</p> : null}
            </div>

            {order.fabricImage || order.completedImage ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {order.fabricImage ? (
                  <a href={order.fabricImage} target="_blank" rel="noreferrer" className="rounded-lg border p-2 space-y-1 hover:border-accent">
                    <p className="text-xs font-medium text-muted-foreground">Shared Fabric Photo</p>
                    <img src={order.fabricImage} alt="Shared fabric" className="h-36 w-full rounded object-cover" />
                  </a>
                ) : null}
                {order.completedImage ? (
                  <a href={order.completedImage} target="_blank" rel="noreferrer" className="rounded-lg border p-2 space-y-1 hover:border-accent">
                    <p className="text-xs font-medium text-muted-foreground">Completed Garment Photo</p>
                    <img src={order.completedImage} alt="Completed garment" className="h-36 w-full rounded object-cover" />
                  </a>
                ) : null}
              </div>
            ) : null}

            {order.status !== "DELIVERED" && order.status !== "CANCELLED" ? (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      1. Assign Master Cutter
                    </p>
                    <div className="flex gap-2">
                      <Select value={selectedCutterId} onValueChange={setSelectedCutterId}>
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Choose cutter" />
                        </SelectTrigger>
                        <SelectContent>
                          {cutters.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} ({c.activeOrders} active)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        disabled={loading || !selectedCutterId}
                        onClick={() => void runAction(order.orderCode, { action: "ASSIGN_CUTTER", cutterId: selectedCutterId })}
                      >
                        {loadingAction === "ASSIGN_CUTTER" ? (
                          <Spinner className="mr-1.5 h-4 w-4" />
                        ) : (
                          <Scissors className="mr-1.5 h-4 w-4" />
                        )}
                        {loadingAction === "ASSIGN_CUTTER" ? "Assigning..." : "Assign Cutter"}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      2. On Getting Back — Assign Master Tailor
                    </p>
                    <div className="flex gap-2">
                      <Select value={selectedTailorId} onValueChange={setSelectedTailorId}>
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Choose tailor" />
                        </SelectTrigger>
                        <SelectContent>
                          {tailors.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name} ({t.activeOrders} active)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        disabled={loading || !selectedTailorId}
                        onClick={() => void runAction(order.orderCode, { action: "ASSIGN_TAILOR", tailorId: selectedTailorId })}
                      >
                        {loadingAction === "ASSIGN_TAILOR" ? (
                          <Spinner className="mr-1.5 h-4 w-4" />
                        ) : (
                          <UserCheck className="mr-1.5 h-4 w-4" />
                        )}
                        {loadingAction === "ASSIGN_TAILOR" ? "Assigning..." : "Assign Tailor"}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  {!order.receivedBackAt ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading}
                      onClick={() => void runAction(order.orderCode, { action: "CUTTING_COMPLETED" })}
                    >
                      {loadingAction === "CUTTING_COMPLETED" ? <Spinner className="mr-1.5 h-4 w-4" /> : null}
                      {loadingAction === "CUTTING_COMPLETED" ? "Updating..." : "Mark Cut Returned"}
                    </Button>
                  ) : null}
                  {order.status !== "COMPLETED" ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading}
                      onClick={() => void runAction(order.orderCode, { action: "RECEIVE_BACK" })}
                    >
                      {loadingAction === "RECEIVE_BACK" ? <Spinner className="mr-1.5 h-4 w-4" /> : null}
                      {loadingAction === "RECEIVE_BACK" ? "Updating..." : "Mark Finished & Receive"}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    disabled={loading}
                    onClick={() => void runAction(order.orderCode, { action: "PICKUP" })}
                  >
                    {loadingAction === "PICKUP" ? (
                      <Spinner className="mr-1.5 h-4 w-4" />
                    ) : (
                      <Store className="mr-1.5 h-4 w-4" />
                    )}
                    {loadingAction === "PICKUP" ? "Updating..." : "Direct Pickup"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={loading}
                    onClick={() => void runAction(order.orderCode, { action: "HOME_DELIVERY" })}
                  >
                    {loadingAction === "HOME_DELIVERY" ? (
                      <Spinner className="mr-1.5 h-4 w-4" />
                    ) : (
                      <Home className="mr-1.5 h-4 w-4" />
                    )}
                    {loadingAction === "HOME_DELIVERY" ? "Updating..." : "Home Delivery"}
                  </Button>
                </div>
              </div>
            ) : null}

            {result?.whatsappLinks && result.whatsappLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {result.whatsappLinks.map((w) => (
                  <Button
                    key={`${w.userId}-${w.role}`}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      window.open(isMobile ? w.whatsappMobileUrl : w.whatsappUrl, "_blank", "noopener,noreferrer")
                    }
                  >
                    <MessageCircle className="mr-2 h-4 w-4" />
                    WhatsApp {w.name} ({w.role})
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  )
}
