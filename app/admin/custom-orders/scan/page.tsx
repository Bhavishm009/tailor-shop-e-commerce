"use client"

import { useRef, useState, useEffect } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Camera, ChevronLeft, MessageCircle, StopCircle } from "lucide-react"

type AdminScanResult = {
  id: string
  orderCode: string
  stitchingService: string
  status: string
  customerName: string
  tailorName?: string | null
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
  const [cameraActive, setCameraActive] = useState(false)
  const [result, setResult] = useState<AdminScanResult | null>(null)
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

  const scanReceiveOrder = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase()
    if (!clean) return
    setLoading(true)
    setError("")
    setSuccess("")
    try {
      const res = await fetch(`/api/admin/custom-orders/scan/${encodeURIComponent(clean)}`, {
        method: "POST",
        cache: "no-store",
      })
      const data = (await res.json().catch(() => ({}))) as AdminScanResult & { error?: string }
      if (!res.ok) {
        setResult(null)
        setError(data.error || "Failed to scan order.")
        return
      }
      setResult(data)
      setCodeInput(data.orderCode)
      setSuccess(`Order ${data.orderCode} marked ${data.status} and notifications sent!`)
    } finally {
      setLoading(false)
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
            await scanReceiveOrder(raw)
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
            <h1 className="text-2xl md:text-3xl font-bold">Scan QR — Mark Received Back</h1>
            <p className="text-sm text-muted-foreground">
              Scan the job slip QR when a Tailor/Cutter returns the finished garment to mark it Received / Completed and notify the customer.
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
            void scanReceiveOrder(codeInput)
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <Input
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="Scan or enter ST-XXXXXX"
          />
          <Button type="submit" disabled={loading || !codeInput.trim()}>
            {loading ? "Updating..." : "Mark Received"}
          </Button>
        </form>

        {result ? (
          <div className="border-t pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-semibold">{result.orderCode}</p>
              <Badge>{result.status}</Badge>
            </div>
            <p className="text-sm">Service: <span className="font-medium">{result.stitchingService}</span></p>
            <p className="text-sm">Customer: <span className="font-medium">{result.customerName}</span></p>
            {result.tailorName ? (
              <p className="text-sm">Tailor / Cutter: <span className="font-medium">{result.tailorName}</span></p>
            ) : null}

            {result.whatsappLinks && result.whatsappLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-2">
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
                    <MessageCircle className="mr-2 h-4 w-4" />
                    WhatsApp {w.name} ({w.role})
                  </Button>
                ))}
              </div>
            ) : null}

            <Button type="button" variant="outline" asChild>
              <Link href={`/admin/custom-orders/${result.id}`}>Open Order Details</Link>
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
