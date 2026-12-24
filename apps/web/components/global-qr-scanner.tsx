"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { CheckCircle2, ExternalLink, Home, MessageCircle, QrCode, Scissors, Store, UserCheck } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"

type ScanOrderSummary = {
  id: string
  orderCode: string
  stitchingService: string
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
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
  measurement?: {
    name?: string | null
    measurementData?: Record<string, unknown> | null
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
  } | null
  notes?: string | null
}

type StaffCandidate = {
  id: string
  name: string
  specializations?: string
  activeOrders: number
}

type ScanApiResponse = {
  error?: string
  message?: string
  stageBlocked?: string
  needsDeliveryChoice?: boolean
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

export function GlobalQrScannerButton({ userRole }: { userRole?: string }) {
  const router = useRouter()
  const isAllowed =
    userRole === "ADMIN" ||
    userRole === "MANAGER" ||
    userRole === "CUTTER" ||
    userRole === "TAILOR"
  const isAdminOrManager = userRole === "ADMIN" || userRole === "MANAGER"
  const isCutter = userRole === "CUTTER"
  const isTailor = userRole === "TAILOR"
  const isCustomer = userRole === "CUSTOMER"

  const [open, setOpen] = useState(false)
  const [codeInput, setCodeInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [loadingAction, setLoadingAction] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState("")
  const [result, setResult] = useState<ScanApiResponse | null>(null)
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  const runScanAction = async (
    rawCode: string,
    opts?: {
      action?:
        | "LOOKUP"
        | "ASSIGN_CUTTER"
        | "CUTTING_COMPLETED"
        | "ASSIGN_TAILOR"
        | "START_STITCHING"
        | "COMPLETE_STITCHING"
        | "RECEIVE_BACK"
        | "PICKUP"
        | "HOME_DELIVERY"
      cutterId?: string
      tailorId?: string
    },
  ) => {
    const clean = rawCode.trim()
    if (!clean) return
    setLoading(true)
    setLoadingAction(opts?.action || "SCAN")
    try {
      const res = await fetch("/api/orders/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: clean,
          action: opts?.action,
          cutterId: opts?.cutterId,
          tailorId: opts?.tailorId,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as ScanApiResponse
      setResult(data)
      if (data.order?.orderCode) {
        setCodeInput(data.order.orderCode)
      }
      if (data.order?.cutterId) {
        setSelectedCutterId(data.order.cutterId)
      } else if (data.availableCutters?.[0] && !selectedCutterId) {
        setSelectedCutterId(data.availableCutters[0].id)
      }
      if (data.order?.tailor?.id) {
        setSelectedTailorId(data.order.tailor.id)
      } else if (data.availableTailors?.[0] && !selectedTailorId) {
        setSelectedTailorId(data.availableTailors[0].id)
      }
      if (!res.ok) {
        toast.error(data.error || "Scan failed")
        return
      }
      if (data.message) toast.success(data.message)
      router.refresh()
    } finally {
      setLoading(false)
      setLoadingAction(null)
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
              await runScanAction(raw, { action: isAdminOrManager ? "LOOKUP" : undefined })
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
  }, [open, isAdminOrManager])

  if (!isAllowed) return null

  const order = result?.order
  const cutters = result?.availableCutters || []
  const tailors = result?.availableTailors || []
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
          setSelectedCutterId("")
          setSelectedTailorId("")
          setOpen(true)
        }}
      >
        <QrCode className="h-4 w-4" />
        <span className="hidden sm:inline">Scan QR</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-xl max-h-[90dvh] overflow-y-auto bg-background">
          <DialogHeader>
            <DialogTitle>Order QR Scanner</DialogTitle>
            <DialogDescription>
              {isAdminOrManager
                ? "Scan any custom order QR to inspect cloth photos, assign a Cutter, receive cut fabric back, assign a Tailor, or record delivery."
                : isCutter
                  ? "Scan to claim cutting work or mark cutting returned."
                  : isTailor
                    ? "Scan to claim stitching work, view shared cloth photos & measurements, and mark completion."
                    : "Scan your garment QR tag to view live status, progress, and shared cloth/garment photos."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="overflow-hidden rounded-lg border bg-black">
              <video ref={videoRef} className="max-h-52 w-full object-contain" muted playsInline />
            </div>
            {cameraError ? <p className="text-xs text-muted-foreground">{cameraError}</p> : null}

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void runScanAction(codeInput, { action: isAdminOrManager ? "LOOKUP" : undefined })
              }}
              className="flex gap-2"
            >
              <Input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Scan or type ST-XXXXXX"
              />
              <Button type="submit" disabled={loading || !codeInput.trim()}>
                {loading && (loadingAction === "SCAN" || loadingAction === "LOOKUP") ? (
                  <>
                    <Spinner className="mr-1.5 h-3.5 w-3.5" />
                    Scanning...
                  </>
                ) : (
                  "Scan"
                )}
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
              <div className="rounded-lg border bg-muted/25 p-3.5 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-base">{order.orderCode}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{order.status}</Badge>
                    <Button type="button" size="sm" variant="ghost" asChild className="h-7 px-2 text-xs">
                      <Link
                        href={
                          isCustomer
                            ? `/customer/orders/custom/${order.id}`
                            : isCutter || isTailor
                              ? `/tailor/orders/${order.id}`
                              : `/admin/custom-orders/${order.id}`
                        }
                        onClick={() => setOpen(false)}
                      >
                        <ExternalLink className="mr-1 h-3.5 w-3.5" />
                        Details
                      </Link>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <div className={`rounded border px-2 py-1.5 ${order.cutAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    1. Cutter: {order.cutAt ? order.cutterName || "Assigned" : "Pending"}
                  </div>
                  <div className={`rounded border px-2 py-1.5 ${order.receivedBackAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    2. Cut Return: {order.receivedBackAt ? "Returned" : "Pending"}
                  </div>
                  <div className={`rounded border px-2 py-1.5 ${order.tailor ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    3. Tailor: {order.tailor ? order.tailor.name : "Pending"}
                  </div>
                  <div className={`rounded border px-2 py-1.5 ${order.deliveredAt ? "border-emerald-500/40 bg-emerald-500/10" : ""}`}>
                    4. Delivery: {order.deliveredAt ? (order.deliveryMethod === "HOME_DELIVERY" ? "Home Delivery" : "Direct Pickup") : "Pending"}
                  </div>
                </div>

                <div className="space-y-1 text-xs sm:text-sm">
                  <p>
                    <span className="text-muted-foreground">Garment:</span>{" "}
                    <span className="font-medium">{order.stitchingService}</span> ({order.clothType})
                  </p>
                  <p>
                    <span className="text-muted-foreground">Customer:</span>{" "}
                    <span className="font-medium">{order.customer?.name || "-"}</span>
                  </p>
                  {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
                    <p>
                      <span className="text-muted-foreground">Special Req:</span>{" "}
                      <span className="font-medium">{order.specialRequirements.map((r) => r.name).join(", ")}</span>
                    </p>
                  ) : null}
                  {order.notes ? (
                    <p>
                      <span className="text-muted-foreground">Notes:</span> {order.notes}
                    </p>
                  ) : null}
                </div>

                {/* Shared Fabric & Completed Photos for Admin, Cutter, Tailor & Customer */}
                {order.fabricImage || order.completedImage ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                    {order.fabricImage ? (
                      <a
                        href={order.fabricImage}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border bg-background p-2 space-y-1 hover:border-accent"
                      >
                        <p className="text-[11px] font-medium text-muted-foreground">Shared Fabric Photo</p>
                        <img
                          src={order.fabricImage}
                          alt="Shared fabric reference"
                          className="h-28 w-full rounded object-cover"
                        />
                      </a>
                    ) : null}
                    {order.completedImage ? (
                      <a
                        href={order.completedImage}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border bg-background p-2 space-y-1 hover:border-accent"
                      >
                        <p className="text-[11px] font-medium text-muted-foreground">Completed Garment Photo</p>
                        <img
                          src={order.completedImage}
                          alt="Completed garment"
                          className="h-28 w-full rounded object-cover"
                        />
                      </a>
                    ) : null}
                  </div>
                ) : null}

                {order.measurement?.measurementData ? (
                  <div className="grid grid-cols-2 gap-1.5 text-xs pt-1 sm:grid-cols-3">
                    {Object.entries(order.measurement.measurementData).map(([k, v]) => (
                      <div key={k} className="rounded border bg-background px-2 py-1">
                        <span className="capitalize text-muted-foreground">{k.replace(/_/g, " ")}: </span>
                        <span className="font-semibold">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Admin / Manager Scan-to-Assign Cutter & Tailor Controls */}
                {isAdminOrManager && order.status !== "DELIVERED" && order.status !== "CANCELLED" ? (
                  <div className="space-y-3 border-t pt-3">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Assign Cutter on Scan
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Select value={selectedCutterId} onValueChange={setSelectedCutterId}>
                          <SelectTrigger className="w-full sm:flex-1">
                            <SelectValue placeholder="Choose active cutter" />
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
                          size="sm"
                          disabled={loading || !selectedCutterId}
                          onClick={() =>
                            void runScanAction(order.orderCode, {
                              action: "ASSIGN_CUTTER",
                              cutterId: selectedCutterId,
                            })
                          }
                        >
                          {loadingAction === "ASSIGN_CUTTER" ? (
                            <Spinner className="mr-1.5 h-3.5 w-3.5" />
                          ) : (
                            <Scissors className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          {loadingAction === "ASSIGN_CUTTER"
                            ? "Assigning..."
                            : order.cutterId
                              ? "Reassign Cutter"
                              : "Assign Cutter"}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        On Getting Back — Assign Tailor
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Select value={selectedTailorId} onValueChange={setSelectedTailorId}>
                          <SelectTrigger className="w-full sm:flex-1">
                            <SelectValue placeholder="Choose active tailor" />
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
                          size="sm"
                          disabled={loading || !selectedTailorId}
                          onClick={() =>
                            void runScanAction(order.orderCode, {
                              action: "ASSIGN_TAILOR",
                              tailorId: selectedTailorId,
                            })
                          }
                        >
                          {loadingAction === "ASSIGN_TAILOR" ? (
                            <Spinner className="mr-1.5 h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          {loadingAction === "ASSIGN_TAILOR"
                            ? "Assigning..."
                            : order.tailor
                              ? "Reassign Tailor"
                              : "Assign Tailor"}
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {!order.receivedBackAt ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          onClick={() => void runScanAction(order.orderCode, { action: "CUTTING_COMPLETED" })}
                        >
                          {loadingAction === "CUTTING_COMPLETED" ? <Spinner className="mr-1.5 h-3.5 w-3.5" /> : null}
                          {loadingAction === "CUTTING_COMPLETED" ? "Updating..." : "Mark Cut Returned"}
                        </Button>
                      ) : null}
                      {order.status !== "COMPLETED" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          onClick={() => void runScanAction(order.orderCode, { action: "RECEIVE_BACK" })}
                        >
                          {loadingAction === "RECEIVE_BACK" ? <Spinner className="mr-1.5 h-3.5 w-3.5" /> : null}
                          {loadingAction === "RECEIVE_BACK" ? "Updating..." : "Mark Finished & Receive"}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        disabled={loading}
                        onClick={() => void runScanAction(order.orderCode, { action: "PICKUP" })}
                      >
                        {loadingAction === "PICKUP" ? (
                          <Spinner className="mr-1.5 h-3.5 w-3.5" />
                        ) : (
                          <Store className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {loadingAction === "PICKUP" ? "Updating..." : "Direct Pickup"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() => void runScanAction(order.orderCode, { action: "HOME_DELIVERY" })}
                      >
                        {loadingAction === "HOME_DELIVERY" ? (
                          <Spinner className="mr-1.5 h-3.5 w-3.5" />
                        ) : (
                          <Home className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {loadingAction === "HOME_DELIVERY" ? "Updating..." : "Home Delivery"}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* Cutter Quick Actions */}
                {isCutter && !isAdminOrManager && !order.receivedBackAt ? (
                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    <Button
                      type="button"
                      size="sm"
                      disabled={loading}
                      onClick={() => void runScanAction(order.orderCode, { action: "CUTTING_COMPLETED" })}
                    >
                      {loadingAction === "CUTTING_COMPLETED" ? (
                        <Spinner className="mr-1.5 h-3.5 w-3.5" />
                      ) : (
                        <Scissors className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {loadingAction === "CUTTING_COMPLETED" ? "Updating..." : "Mark Cutting Done (Return)"}
                    </Button>
                  </div>
                ) : null}

                {/* Tailor Quick Actions */}
                {isTailor && !isAdminOrManager && order.status !== "COMPLETED" && order.status !== "DELIVERED" ? (
                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    {order.status === "ASSIGNED" ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={loading}
                        onClick={() => void runScanAction(order.orderCode, { action: "START_STITCHING" })}
                      >
                        {loadingAction === "START_STITCHING" ? <Spinner className="mr-1.5 h-3.5 w-3.5" /> : null}
                        {loadingAction === "START_STITCHING" ? "Starting..." : "Start Stitching"}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={loading}
                      onClick={() => void runScanAction(order.orderCode, { action: "COMPLETE_STITCHING" })}
                    >
                      {loadingAction === "COMPLETE_STITCHING" ? <Spinner className="mr-1.5 h-3.5 w-3.5" /> : null}
                      {loadingAction === "COMPLETE_STITCHING" ? "Completing..." : "Mark Stitching Completed"}
                    </Button>
                  </div>
                ) : null}

                {result?.whatsappLinks && result.whatsappLinks.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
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
