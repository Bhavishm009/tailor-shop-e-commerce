"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { Camera, ChevronLeft, StopCircle } from "lucide-react"

type ScannedOrder = {
  id: string
  orderCode: string
  stitchingService: string
  clothType: string
  clothSource?: string
  clothName?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  cutterName?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  status: "PENDING" | "ASSIGNED" | "STITCHING" | "QC" | "COMPLETED" | "DELIVERED" | "CANCELLED"
  customer: { name: string }
  notes?: string | null
  measurement?: {
    name?: string | null
    notes?: string | null
    measurementData?: Record<string, unknown> | null
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
  } | null
  autoAssigned?: boolean
}

const statusStyles: Record<ScannedOrder["status"], string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  ASSIGNED: "bg-blue-100 text-blue-800",
  STITCHING: "bg-purple-100 text-purple-800",
  QC: "bg-indigo-100 text-indigo-800",
  COMPLETED: "bg-green-100 text-green-800",
  DELIVERED: "bg-gray-100 text-gray-800",
  CANCELLED: "bg-red-100 text-red-800",
}

function cleanCode(value: string) {
  return value.trim().toUpperCase()
}

export default function TailorScanOrderPage() {
  const searchParams = useSearchParams()
  const [codeInput, setCodeInput] = useState("")
  const [order, setOrder] = useState<ScannedOrder | null>(null)
  const [loading, setLoading] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [cameraActive, setCameraActive] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const codeFromQuery = useMemo(() => cleanCode(searchParams?.get("code") || ""), [searchParams])

  const scanAndAutoAssign = async (orderCode: string) => {
    const clean = cleanCode(orderCode)
    if (!clean) return
    setLoading(true)
    setError("")
    setSuccess("")
    try {
      const response = await fetch(`/api/tailor/orders/scan/${encodeURIComponent(clean)}`, {
        method: "POST",
        cache: "no-store",
      })
      const data = (await response.json().catch(() => ({}))) as ScannedOrder & { error?: string }
      if (!response.ok) {
        setOrder(null)
        setError(data.error || "Failed to scan order.")
        return
      }
      setOrder(data)
      setCodeInput(data.orderCode)
      if (data.autoAssigned) {
        setSuccess(`Order ${data.orderCode} auto-assigned to you!`)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (codeFromQuery) {
      void scanAndAutoAssign(codeFromQuery)
    }
  }, [codeFromQuery])

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    setCameraActive(false)
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  const startCameraScanner = async () => {
    setError("")
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Camera unavailable. Type or scan with handheld scanner below.")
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
        setError("Live camera QR decoding not supported in this browser; enter code manually.")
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
            await scanAndAutoAssign(raw)
            return
          }
        } catch {
          // keep scanning
        }
        if (streamRef.current) {
          requestAnimationFrame(() => void tick())
        }
      }
      requestAnimationFrame(() => void tick())
    } catch {
      setError("Unable to access camera. Check camera permissions or enter code manually.")
      stopCamera()
    }
  }

  const updateStage = async (nextStatus: "STITCHING" | "COMPLETED") => {
    if (!order) return
    setUpdatingStatus(true)
    setError("")
    setSuccess("")
    try {
      const res = await fetch(`/api/tailor/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; status?: ScannedOrder["status"] }
      if (!res.ok) {
        setError(data.error || "Failed to update stage.")
        return
      }
      setOrder((prev) => (prev ? { ...prev, status: data.status || nextStatus } : prev))
      setSuccess(`Stage updated to ${nextStatus} and notifications sent.`)
    } finally {
      setUpdatingStatus(false)
    }
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      <FeedbackToasts error={error} success={success} />

      <Button variant="ghost" asChild>
        <Link href="/tailor/orders">
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to Orders
        </Link>
      </Button>

      <Card className="p-5 md:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Scan QR &amp; Auto-Assign Order</h1>
            <p className="text-sm text-muted-foreground">
              Scan slip QR (example: ST-ABC123) to auto-assign unassigned orders to you and view measurements.
            </p>
          </div>
          {!cameraActive ? (
            <Button type="button" variant="outline" onClick={startCameraScanner}>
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
            void scanAndAutoAssign(codeInput)
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <Input
            value={codeInput}
            onChange={(event) => setCodeInput(event.target.value)}
            placeholder="Scan or enter ST-XXXXXX"
          />
          <Button type="submit" disabled={loading || !codeInput.trim()}>
            {loading ? (
              <>
                <Spinner className="mr-1.5 h-4 w-4" />
                Scanning...
              </>
            ) : (
              "Scan & Assign"
            )}
          </Button>
        </form>

        {order ? (
          <div className="border-t pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="text-lg font-semibold">{order.orderCode}</p>
                {order.autoAssigned ? <Badge>Auto-Assigned</Badge> : null}
              </div>
              <Badge className={statusStyles[order.status]}>{order.status}</Badge>
            </div>
            <p className="text-sm">Service: <span className="font-medium">{order.stitchingService}</span></p>
            <p className="text-sm">Cloth: <span className="font-medium">{order.clothType}{order.clothName ? ` • ${order.clothName}` : ""}</span></p>
            <p className="text-sm">Customer: <span className="font-medium">{order.customer.name}</span></p>
            {order.notes ? <p className="text-sm text-muted-foreground">Notes: {order.notes}</p> : null}

            {order.fabricImage || order.completedImage ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {order.fabricImage ? (
                  <a href={order.fabricImage} target="_blank" rel="noreferrer" className="rounded-lg border bg-background p-2 space-y-1 hover:border-accent">
                    <p className="text-xs font-medium text-muted-foreground">Fabric Photo</p>
                    <img src={order.fabricImage} alt="Fabric photo" className="h-32 w-full rounded object-cover" />
                  </a>
                ) : null}
                {order.completedImage ? (
                  <a href={order.completedImage} target="_blank" rel="noreferrer" className="rounded-lg border bg-background p-2 space-y-1 hover:border-accent">
                    <p className="text-xs font-medium text-muted-foreground">Completed Garment Photo</p>
                    <img src={order.completedImage} alt="Completed garment" className="h-32 w-full rounded object-cover" />
                  </a>
                ) : null}
              </div>
            ) : null}

            {order.measurement ? (
              <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                <p className="text-sm font-semibold">Measurements</p>
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                  {Object.entries(order.measurement.measurementData || {}).map(([k, v]) => (
                    <div key={k} className="rounded border bg-background px-2 py-1.5">
                      <span className="block capitalize text-muted-foreground">{k.replace(/_/g, " ")}</span>
                      <span className="font-semibold">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {order.status === "ASSIGNED" ? (
                <Button type="button" onClick={() => void updateStage("STITCHING")} disabled={updatingStatus}>
                  {updatingStatus ? (
                    <>
                      <Spinner className="mr-1.5 h-4 w-4" />
                      Starting...
                    </>
                  ) : (
                    "Start Stitching"
                  )}
                </Button>
              ) : null}
              {order.status === "STITCHING" ? (
                <Button type="button" onClick={() => void updateStage("COMPLETED")} disabled={updatingStatus}>
                  {updatingStatus ? (
                    <>
                      <Spinner className="mr-1.5 h-4 w-4" />
                      Completing...
                    </>
                  ) : (
                    "Mark Completed"
                  )}
                </Button>
              ) : null}
              <Button type="button" variant="outline" asChild>
                <Link href={`/tailor/orders/${order.id}`}>Open Order Details</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
