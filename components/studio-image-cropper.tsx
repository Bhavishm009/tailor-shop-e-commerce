"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Crop, ImagePlus, Layers, Sparkles } from "lucide-react"

type AspectPreset = {
  key: "3:4" | "1:1" | "4:5"
  label: string
  width: number
  height: number
}

const ASPECT_PRESETS: AspectPreset[] = [
  { key: "3:4", label: "3:4 Fashion Portrait", width: 900, height: 1200 },
  { key: "1:1", label: "1:1 Square", width: 1000, height: 1000 },
  { key: "4:5", label: "4:5 Editorial", width: 960, height: 1200 },
]

export const STUDIO_BG_PRESETS = [
  { label: "Warm Atelier", color: "#F5F3EF" },
  { label: "Pure White", color: "#FFFFFF" },
  { label: "Cool Studio", color: "#F1F5F9" },
  { label: "Obsidian", color: "#1C1917" },
]

export const STUDIO_OVERLAY_STORAGE_KEY = "tailorhub:studio-png-overlay"
export const STUDIO_BG_STORAGE_KEY = "tailorhub:studio-bg-color"

export async function autoProcessStudioImage(
  file: File,
  options?: {
    aspectKey?: "3:4" | "1:1" | "4:5"
    bgColor?: string
    overlayDataUrl?: string
  },
): Promise<File> {
  const preset = ASPECT_PRESETS.find((p) => p.key === (options?.aspectKey || "3:4")) || ASPECT_PRESETS[0]
  const bgColor =
    options?.bgColor ||
    (typeof window !== "undefined" ? window.localStorage.getItem(STUDIO_BG_STORAGE_KEY) : null) ||
    "#F5F3EF"
  const overlayDataUrl =
    options?.overlayDataUrl ??
    (typeof window !== "undefined" ? window.localStorage.getItem(STUDIO_OVERLAY_STORAGE_KEY) || "" : "")

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error("Failed to decode image"))
      img.src = src
    })

  const objectUrl = URL.createObjectURL(file)
  try {
    const sourceImg = await loadImg(objectUrl)
    const overlayImg = overlayDataUrl ? await loadImg(overlayDataUrl).catch(() => null) : null

    const canvas = document.createElement("canvas")
    canvas.width = preset.width
    canvas.height = preset.height
    const ctx = canvas.getContext("2d")
    if (!ctx) return file

    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, preset.width, preset.height)

    const scale = Math.min(preset.width / sourceImg.width, preset.height / sourceImg.height)
    const drawW = sourceImg.width * scale
    const drawH = sourceImg.height * scale
    const dx = (preset.width - drawW) / 2
    const dy = (preset.height - drawH) / 2
    ctx.drawImage(sourceImg, dx, dy, drawW, drawH)

    if (overlayImg) {
      ctx.save()
      ctx.globalAlpha = 0.85
      const targetW = preset.width * 0.22
      const targetH = (overlayImg.height / overlayImg.width) * targetW
      const pad = Math.round(preset.width * 0.04)
      ctx.drawImage(overlayImg, preset.width - targetW - pad, preset.height - targetH - pad, targetW, targetH)
      ctx.restore()
    }

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 0.95))
    if (!blob) return file
    const baseName = file.name.replace(/\.[^.]+$/, "") || "product"
    return new File([blob], `${baseName}-studio.png`, { type: "image/png" })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

type OverlayPosition = "bottom-right" | "center" | "full-frame"

type Props = {
  open: boolean
  file: File | null
  onCancel: () => void
  onConfirm: (croppedFile: File) => void
}

const OVERLAY_STORAGE_KEY = STUDIO_OVERLAY_STORAGE_KEY

export function StudioImageCropper({ open, file, onCancel, onConfirm }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null)
  const [aspectKey, setAspectKey] = useState<AspectPreset["key"]>("3:4")
  const [bgColor, setBgColor] = useState("#F5F3EF")
  const [zoom, setZoom] = useState(1)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)

  const [overlayDataUrl, setOverlayDataUrl] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return window.localStorage.getItem(OVERLAY_STORAGE_KEY) || ""
  })
  const [overlayImg, setOverlayImg] = useState<HTMLImageElement | null>(null)
  const [overlayPos, setOverlayPos] = useState<OverlayPosition>("bottom-right")
  const [overlayOpacity, setOverlayOpacity] = useState(0.85)
  const [exporting, setExporting] = useState(false)

  const preset = ASPECT_PRESETS.find((p) => p.key === aspectKey) || ASPECT_PRESETS[0]

  useEffect(() => {
    if (!file) {
      setSourceImg(null)
      return
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      setSourceImg(img)
      setZoom(1)
      setOffsetX(0)
      setOffsetY(0)
    }
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    if (!overlayDataUrl) {
      setOverlayImg(null)
      return
    }
    const img = new Image()
    img.onload = () => setOverlayImg(img)
    img.src = overlayDataUrl
  }, [overlayDataUrl])

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !sourceImg) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const { width, height } = preset
    canvas.width = width
    canvas.height = height

    // 1. Uniform Studio Background
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, width, height)

    // 2. Cropped & Positioned Product Image
    const baseScale = Math.min(width / sourceImg.width, height / sourceImg.height)
    const finalScale = baseScale * zoom
    const drawW = sourceImg.width * finalScale
    const drawH = sourceImg.height * finalScale
    const dx = (width - drawW) / 2 + (offsetX / 100) * (width * 0.5)
    const dy = (height - drawH) / 2 + (offsetY / 100) * (height * 0.5)

    ctx.drawImage(sourceImg, dx, dy, drawW, drawH)

    // 3. Optional Custom PNG Overlay / Watermark
    if (overlayImg) {
      ctx.save()
      ctx.globalAlpha = overlayOpacity
      if (overlayPos === "full-frame") {
        ctx.drawImage(overlayImg, 0, 0, width, height)
      } else if (overlayPos === "center") {
        const targetW = width * 0.42
        const targetH = (overlayImg.height / overlayImg.width) * targetW
        ctx.drawImage(overlayImg, (width - targetW) / 2, (height - targetH) / 2, targetW, targetH)
      } else {
        const targetW = width * 0.22
        const targetH = (overlayImg.height / overlayImg.width) * targetW
        const pad = Math.round(width * 0.04)
        ctx.drawImage(overlayImg, width - targetW - pad, height - targetH - pad, targetW, targetH)
      }
      ctx.restore()
    }
  }, [bgColor, offsetX, offsetY, overlayImg, overlayOpacity, overlayPos, preset, sourceImg, zoom])

  useEffect(() => {
    drawCanvas()
  }, [drawCanvas])

  const onSelectPngOverlay = (e: React.ChangeEvent<HTMLInputElement>) => {
    const png = e.target.files?.[0]
    e.target.value = ""
    if (!png) return
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : ""
      if (result) {
        setOverlayDataUrl(result)
        if (typeof window !== "undefined") {
          window.localStorage.setItem(OVERLAY_STORAGE_KEY, result)
        }
      }
    }
    reader.readAsDataURL(png)
  }

  const clearOverlay = () => {
    setOverlayDataUrl("")
    setOverlayImg(null)
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(OVERLAY_STORAGE_KEY)
    }
  }

  const handleConfirm = () => {
    const canvas = canvasRef.current
    if (!canvas || !file) return
    setExporting(true)
    canvas.toBlob(
      (blob) => {
        setExporting(false)
        if (!blob) return
        const baseName = file.name.replace(/\.[^.]+$/, "") || "product"
        const outFile = new File([blob], `${baseName}-studio.png`, { type: "image/png" })
        onConfirm(outFile)
      },
      "image/png",
      0.95,
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onCancel() : undefined)}>
      <DialogContent className="w-[95vw] max-w-4xl sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crop className="h-5 w-5 text-accent" />
            Studio Image Cropper & Uniform Background
          </DialogTitle>
          <DialogDescription>
            Crop to a uniform aspect ratio, apply a consistent studio background, and optionally stamp your custom PNG logo/frame.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-[1fr_320px]">
          <div className="flex items-center justify-center rounded-xl border border-border bg-muted/30 p-4">
            <canvas
              ref={canvasRef}
              className="max-h-[420px] w-auto rounded-lg border border-border shadow-sm"
            />
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Aspect Ratio</Label>
              <select
                value={aspectKey}
                onChange={(e) => setAspectKey(e.target.value as AspectPreset["key"])}
                className="w-full"
              >
                {ASPECT_PRESETS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label} ({item.width}×{item.height})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Uniform Studio Background</Label>
              <div className="flex flex-wrap gap-1.5">
                {STUDIO_BG_PRESETS.map((bg) => (
                  <button
                    key={bg.color}
                    type="button"
                    onClick={() => setBgColor(bg.color)}
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                      bgColor === bg.color ? "border-primary ring-1 ring-primary" : "border-border"
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: bg.color }} />
                    {bg.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5"
                  aria-label="Custom studio background color"
                />
                <Input value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-8 font-mono text-xs" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <Label>Zoom</Label>
                <span>{zoom.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px]">Pan X ({offsetX}%)</Label>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <Label className="text-[11px]">Pan Y ({offsetY}%)</Label>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Layers className="h-3.5 w-3.5 text-accent" />
                  Custom PNG Overlay
                </span>
                {overlayDataUrl ? (
                  <button type="button" onClick={clearOverlay} className="cursor-pointer text-[11px] text-destructive underline">
                    Remove PNG
                  </button>
                ) : null}
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-border px-3 py-2 text-xs font-medium hover:bg-muted/40">
                <ImagePlus className="h-3.5 w-3.5" />
                {overlayDataUrl ? "Change PNG Watermark" : "Upload Your PNG Overlay"}
                <input type="file" accept="image/png" className="hidden" onChange={onSelectPngOverlay} />
              </label>

              {overlayDataUrl ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <select
                    value={overlayPos}
                    onChange={(e) => setOverlayPos(e.target.value as OverlayPosition)}
                    className="h-8 text-xs"
                    aria-label="Overlay position"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="center">Center</option>
                    <option value="full-frame">Full Frame</option>
                  </select>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                    title="PNG Opacity"
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={exporting}>
            Cancel
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={exporting || !sourceImg}>
            <Sparkles className="mr-1.5 h-4 w-4" />
            {exporting ? "Processing..." : "Apply Crop & Upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
