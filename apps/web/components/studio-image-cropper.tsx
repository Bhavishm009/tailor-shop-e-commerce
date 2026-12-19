"use client"

import type React from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Crop, ImagePlus, Layers, RotateCcw, Scissors, Sparkles } from "lucide-react"

export type AspectKey = "3:4" | "1:1" | "4:5"
export type StudioFitMode = "auto-studio" | "crop-fill" | "studio-fit"
type OverlayPosition = "bottom-right" | "center" | "full-frame"

type AspectPreset = {
  key: AspectKey
  label: string
  width: number
  height: number
}

const ASPECT_PRESETS: AspectPreset[] = [
  { key: "3:4", label: "3:4 Fashion Portrait", width: 900, height: 1200 },
  { key: "4:5", label: "4:5 Editorial", width: 960, height: 1200 },
  { key: "1:1", label: "1:1 Square", width: 1000, height: 1000 },
]

export const STUDIO_BG_PRESETS = [
  { label: "Atelier Sand", color: "#CEBEAC" },
  { label: "Limewash Stone", color: "#C2B4A1" },
  { label: "Warm Ivory", color: "#EAE3D8" },
  { label: "Pure White", color: "#FFFFFF" },
  { label: "Obsidian", color: "#1C1917" },
]

export const DEFAULT_STUDIO_BG = "#CEBEAC"
export const STUDIO_OVERLAY_STORAGE_KEY = "tailorhub:studio-png-overlay"
export const STUDIO_BG_STORAGE_KEY = "tailorhub:studio-bg-color-v2"
export const STUDIO_FIT_STORAGE_KEY = "tailorhub:studio-fit-mode-v2"

type CutoutResult = {
  canvas: HTMLCanvasElement
  removedBg: boolean
  bounds: { x: number; y: number; w: number; h: number }
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "")
  if (clean.length !== 6) return false
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false
  return (r * 299 + g * 587 + b * 114) / 1000 < 128
}

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return dr * dr + dg * dg + db * db
}

function getOpaqueBounds(data: Uint8ClampedArray, w: number, h: number) {
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    for (let x = 0; x < w; x += 1) {
      if (data[(row + x) * 4 + 3] > 28) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, w, h }
  }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
}

/**
 * Detects uniform outer studio/white backgrounds or existing transparency,
 * removes edge-connected backdrop pixels with soft anti-aliased feathering,
 * and returns a tight subject cutout bounds box.
 */
function extractSubjectCutout(
  sourceImg: HTMLImageElement,
  mode: "auto" | "force" | "off",
  tolerance = 36,
): CutoutResult {
  const maxDim = 1280
  const scale = Math.min(1, maxDim / Math.max(sourceImg.width, sourceImg.height))
  const w = Math.max(1, Math.round(sourceImg.width * scale))
  const h = Math.max(1, Math.round(sourceImg.height * scale))

  const workCanvas = document.createElement("canvas")
  workCanvas.width = w
  workCanvas.height = h
  const ctx = workCanvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) {
    return { canvas: workCanvas, removedBg: false, bounds: { x: 0, y: 0, w, h } }
  }
  ctx.drawImage(sourceImg, 0, 0, w, h)

  if (mode === "off") {
    return { canvas: workCanvas, removedBg: false, bounds: { x: 0, y: 0, w, h } }
  }

  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data

  // Check if corners already have transparency (PNG cutout)
  const cornerCoords = [
    [2, 2],
    [Math.max(0, w - 3), 2],
    [2, Math.max(0, h - 3)],
    [Math.max(0, w - 3), Math.max(0, h - 3)],
  ]
  const transparentCorners = cornerCoords.filter(([cx, cy]) => data[(cy * w + cx) * 4 + 3] < 200).length
  if (transparentCorners >= 3) {
    return {
      canvas: workCanvas,
      removedBg: true,
      bounds: getOpaqueBounds(data, w, h),
    }
  }

  // Sample average RGB of the 4 corners (6x6 patches)
  const patchStats = cornerCoords.map(([cx, cy]) => {
    let sr = 0
    let sg = 0
    let sb = 0
    let count = 0
    const x0 = Math.max(0, Math.min(w - 6, cx - 2))
    const y0 = Math.max(0, Math.min(h - 6, cy - 2))
    for (let dy = 0; dy < 6 && y0 + dy < h; dy += 1) {
      for (let dx = 0; dx < 6 && x0 + dx < w; dx += 1) {
        const idx = ((y0 + dy) * w + (x0 + dx)) * 4
        sr += data[idx]
        sg += data[idx + 1]
        sb += data[idx + 2]
        count += 1
      }
    }
    return { r: sr / count, g: sg / count, b: sb / count }
  })

  const ref = {
    r: (patchStats[0].r + patchStats[1].r + patchStats[2].r + patchStats[3].r) / 4,
    g: (patchStats[0].g + patchStats[1].g + patchStats[2].g + patchStats[3].g) / 4,
    b: (patchStats[0].b + patchStats[1].b + patchStats[2].b + patchStats[3].b) / 4,
  }

  // Verify corners agree with each other (not a rich full-scene background)
  const maxCornerDiffSq = Math.max(
    ...patchStats.map((c) => colorDistSq(c.r, c.g, c.b, ref.r, ref.g, ref.b)),
  )
  const cornerThresholdSq = (mode === "force" ? 85 : 46) ** 2
  if (maxCornerDiffSq > cornerThresholdSq) {
    return { canvas: workCanvas, removedBg: false, bounds: { x: 0, y: 0, w, h } }
  }

  // In auto mode, only auto-cutout when background looks like a studio/neutral sweep (white, grey, cream, solid studio)
  const maxCh = Math.max(ref.r, ref.g, ref.b)
  const minCh = Math.min(ref.r, ref.g, ref.b)
  const saturation = maxCh - minCh
  if (mode === "auto" && saturation > 48 && maxCh < 210) {
    return { canvas: workCanvas, removedBg: false, bounds: { x: 0, y: 0, w, h } }
  }

  const hardThreshSq = tolerance * tolerance
  const softThreshSq = (tolerance + 18) * (tolerance + 18)
  const visited = new Uint8Array(w * h)
  const isBg = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let head = 0
  let tail = 0

  const trySeed = (x: number, y: number) => {
    const pos = y * w + x
    if (visited[pos]) return
    const idx = pos * 4
    if (colorDistSq(data[idx], data[idx + 1], data[idx + 2], ref.r, ref.g, ref.b) <= softThreshSq) {
      visited[pos] = 1
      queue[tail++] = pos
    }
  }

  for (let x = 0; x < w; x += 1) {
    trySeed(x, 0)
    trySeed(x, h - 1)
  }
  for (let y = 0; y < h; y += 1) {
    trySeed(0, y)
    trySeed(w - 1, y)
  }

  let removedCount = 0
  while (head < tail) {
    const pos = queue[head++]
    const idx = pos * 4
    const distSq = colorDistSq(data[idx], data[idx + 1], data[idx + 2], ref.r, ref.g, ref.b)
    if (distSq <= hardThreshSq) {
      isBg[pos] = 255
      removedCount += 1
    } else if (distSq <= softThreshSq) {
      const ratio = (Math.sqrt(distSq) - tolerance) / 18
      isBg[pos] = Math.max(0, Math.min(254, Math.round((1 - ratio) * 255)))
    } else {
      continue
    }

    const x = pos % w
    const y = (pos - x) / w
    if (x > 0) {
      const n = pos - 1
      if (!visited[n]) {
        const nIdx = n * 4
        if (colorDistSq(data[nIdx], data[nIdx + 1], data[nIdx + 2], ref.r, ref.g, ref.b) <= softThreshSq) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
    }
    if (x + 1 < w) {
      const n = pos + 1
      if (!visited[n]) {
        const nIdx = n * 4
        if (colorDistSq(data[nIdx], data[nIdx + 1], data[nIdx + 2], ref.r, ref.g, ref.b) <= softThreshSq) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
    }
    if (y > 0) {
      const n = pos - w
      if (!visited[n]) {
        const nIdx = n * 4
        if (colorDistSq(data[nIdx], data[nIdx + 1], data[nIdx + 2], ref.r, ref.g, ref.b) <= softThreshSq) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
    }
    if (y + 1 < h) {
      const n = pos + w
      if (!visited[n]) {
        const nIdx = n * 4
        if (colorDistSq(data[nIdx], data[nIdx + 1], data[nIdx + 2], ref.r, ref.g, ref.b) <= softThreshSq) {
          visited[n] = 1
          queue[tail++] = n
        }
      }
    }
  }

  const removedFraction = removedCount / (w * h)
  if (removedFraction < 0.04 || removedFraction > 0.93) {
    return { canvas: workCanvas, removedBg: false, bounds: { x: 0, y: 0, w, h } }
  }

  for (let pos = 0; pos < w * h; pos += 1) {
    const bgAlpha = isBg[pos]
    if (bgAlpha > 0) {
      const idx = pos * 4
      data[idx + 3] = Math.round((data[idx + 3] * (255 - bgAlpha)) / 255)
    }
  }
  ctx.putImageData(imgData, 0, 0)

  return {
    canvas: workCanvas,
    removedBg: true,
    bounds: getOpaqueBounds(data, w, h),
  }
}

/**
 * Draws the warm seamless Atelier cyclorama studio wall + soft daylight bloom +
 * floor shadow sweep + subtle plaster micro-grain matching generated studio product images.
 */
function paintAtelierCyclorama(ctx: CanvasRenderingContext2D, width: number, height: number, bgColor: string) {
  const darkBg = isDarkHex(bgColor)

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, width, height)

  // Soft overhead-right warm key light wash matching atelier product shots
  const keyLight = ctx.createRadialGradient(
    width * 0.62,
    height * 0.24,
    width * 0.04,
    width * 0.54,
    height * 0.36,
    width * 0.95,
  )
  keyLight.addColorStop(0, darkBg ? "rgba(255,255,255,0.1)" : "rgba(255,248,240,0.42)")
  keyLight.addColorStop(0.6, darkBg ? "rgba(255,255,255,0.03)" : "rgba(255,248,240,0.12)")
  keyLight.addColorStop(1, "rgba(0,0,0,0)")
  ctx.fillStyle = keyLight
  ctx.fillRect(0, 0, width, height)

  // Left-side subtle shadow falloff + cyclorama floor horizon at ~78-100% height
  const leftShade = ctx.createLinearGradient(0, 0, width * 0.55, 0)
  leftShade.addColorStop(0, darkBg ? "rgba(0,0,0,0.22)" : "rgba(58,42,26,0.08)")
  leftShade.addColorStop(1, "rgba(0,0,0,0)")
  ctx.fillStyle = leftShade
  ctx.fillRect(0, 0, width, height)

  const floorGrad = ctx.createLinearGradient(0, height * 0.68, 0, height)
  floorGrad.addColorStop(0, "rgba(0,0,0,0)")
  floorGrad.addColorStop(0.55, darkBg ? "rgba(0,0,0,0.18)" : "rgba(62,46,31,0.06)")
  floorGrad.addColorStop(1, darkBg ? "rgba(0,0,0,0.34)" : "rgba(52,38,24,0.13)")
  ctx.fillStyle = floorGrad
  ctx.fillRect(0, 0, width, height)

  // Subtle organic studio plaster texture grain (cached-fast deterministic pattern on a small tile)
  const tile = document.createElement("canvas")
  tile.width = 96
  tile.height = 96
  const tctx = tile.getContext("2d")
  if (tctx) {
    const img = tctx.createImageData(96, 96)
    let seed = 1337
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647
      const val = (seed & 1) === 0 ? 255 : 0
      img.data[i] = val
      img.data[i + 1] = val
      img.data[i + 2] = val
      img.data[i + 3] = darkBg ? 6 : 5
    }
    tctx.putImageData(img, 0, 0)
    const pattern = ctx.createPattern(tile, "repeat")
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(0, 0, width, height)
    }
  }
}

type StudioRenderOptions = {
  width: number
  height: number
  cutout: CutoutResult
  bgColor: string
  fitMode?: StudioFitMode
  zoom?: number
  offsetX?: number
  offsetY?: number
  overlayImg?: HTMLImageElement | null
  overlayPos?: OverlayPosition
  overlayOpacity?: number
}

function renderStudioCanvas(ctx: CanvasRenderingContext2D, opts: StudioRenderOptions) {
  const {
    width,
    height,
    cutout,
    bgColor,
    fitMode = "auto-studio",
    zoom = 1,
    offsetX = 0,
    offsetY = 0,
    overlayImg = null,
    overlayPos = "bottom-right",
    overlayOpacity = 0.85,
  } = opts

  const darkBg = isDarkHex(bgColor)
  paintAtelierCyclorama(ctx, width, height, bgColor)

  // Decide drawing behavior cleanly with no floating sticker card frames
  const useCutoutPlacement = cutout.removedBg && fitMode !== "crop-fill"
  const useFullBleed = fitMode === "crop-fill" || (fitMode === "auto-studio" && !cutout.removedBg)

  if (useCutoutPlacement) {
    const { bounds, canvas: srcCanvas } = cutout
    const padX = width * 0.08
    const padY = height * 0.065
    const availW = width - padX * 2
    const availH = height - padY * 2

    const baseScale = Math.min(availW / bounds.w, availH / bounds.h)
    const finalScale = baseScale * zoom
    const drawW = bounds.w * finalScale
    const drawH = bounds.h * finalScale
    const dx = (width - drawW) / 2 + (offsetX / 100) * (width * 0.45)
    const dy = (height - drawH) / 2 + (offsetY / 100) * (height * 0.45)

    // Soft ambient floor shadow ellipse beneath garment
    ctx.save()
    const shadowGrad = ctx.createRadialGradient(
      dx + drawW * 0.5,
      Math.min(height * 0.94, dy + drawH + height * 0.015),
      drawW * 0.05,
      dx + drawW * 0.5,
      Math.min(height * 0.94, dy + drawH + height * 0.015),
      drawW * 0.44,
    )
    shadowGrad.addColorStop(0, darkBg ? "rgba(0,0,0,0.45)" : "rgba(48,34,20,0.18)")
    shadowGrad.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = shadowGrad
    ctx.fillRect(0, Math.max(0, dy + drawH - height * 0.05), width, height * 0.16)
    ctx.restore()

    // Draw subject directly onto studio wall with subtle natural silhouette shadow
    ctx.save()
    ctx.shadowColor = darkBg ? "rgba(0,0,0,0.5)" : "rgba(42,30,18,0.22)"
    ctx.shadowBlur = 34
    ctx.shadowOffsetX = -10
    ctx.shadowOffsetY = 14
    ctx.drawImage(srcCanvas, bounds.x, bounds.y, bounds.w, bounds.h, dx, dy, drawW, drawH)
    ctx.restore()
  } else if (useFullBleed) {
    // Full-bleed edge-to-edge 3:4 framing (matching editorial full-frame shots without any border card)
    const src = cutout.canvas
    const baseScale = Math.max(width / src.width, height / src.height)
    const finalScale = baseScale * zoom
    const drawW = src.width * finalScale
    const drawH = src.height * finalScale
    const dx = (width - drawW) / 2 + (offsetX / 100) * (width * 0.5)
    const dy = (height - drawH) / 2 + (offsetY / 100) * (height * 0.5)
    ctx.drawImage(src, dx, dy, drawW, drawH)

    // Subtle warm atelier studio edge vignette so full photos share cohesive store tone
    const vignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      width * 0.35,
      width * 0.5,
      height * 0.5,
      width * 0.85,
    )
    vignette.addColorStop(0, "rgba(0,0,0,0)")
    vignette.addColorStop(1, "rgba(38,28,18,0.12)")
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, width, height)
  } else {
    // Uncropped studio-fit without sticker white card: blend softly over atelier cyclorama
    const src = cutout.canvas
    const padX = width * 0.06
    const padY = height * 0.05
    const baseScale = Math.min((width - padX * 2) / src.width, (height - padY * 2) / src.height)
    const finalScale = baseScale * zoom
    const drawW = src.width * finalScale
    const drawH = src.height * finalScale
    const dx = (width - drawW) / 2 + (offsetX / 100) * (width * 0.45)
    const dy = (height - drawH) / 2 + (offsetY / 100) * (height * 0.45)

    ctx.save()
    ctx.shadowColor = darkBg ? "rgba(0,0,0,0.45)" : "rgba(42,30,18,0.2)"
    ctx.shadowBlur = 28
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 12
    ctx.drawImage(src, dx, dy, drawW, drawH)
    ctx.restore()
  }

  // Optional PNG watermark / atelier brand stamp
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
      const targetW = width * 0.2
      const targetH = (overlayImg.height / overlayImg.width) * targetW
      const pad = Math.round(width * 0.045)
      ctx.drawImage(overlayImg, width - targetW - pad, height - targetH - pad, targetW, targetH)
    }
    ctx.restore()
  }
}

export async function autoProcessStudioImage(
  file: File,
  options?: {
    aspectKey?: AspectKey
    fitMode?: StudioFitMode
    bgColor?: string
    overlayDataUrl?: string
  },
): Promise<File> {
  const preset = ASPECT_PRESETS.find((p) => p.key === (options?.aspectKey || "3:4")) || ASPECT_PRESETS[0]
  const bgColor =
    options?.bgColor ||
    (typeof window !== "undefined" ? window.localStorage.getItem(STUDIO_BG_STORAGE_KEY) : null) ||
    DEFAULT_STUDIO_BG
  const fitMode =
    options?.fitMode ||
    ((typeof window !== "undefined" ? window.localStorage.getItem(STUDIO_FIT_STORAGE_KEY) : null) as StudioFitMode | null) ||
    "auto-studio"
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
    const cutout = extractSubjectCutout(sourceImg, fitMode === "crop-fill" ? "off" : "auto")

    const canvas = document.createElement("canvas")
    canvas.width = preset.width
    canvas.height = preset.height
    const ctx = canvas.getContext("2d")
    if (!ctx) return file

    renderStudioCanvas(ctx, {
      width: preset.width,
      height: preset.height,
      cutout,
      bgColor,
      fitMode,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      overlayImg,
    })

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.92))
    if (!blob) return file
    const baseName = file.name.replace(/\.[^.]+$/, "") || "product"
    return new File([blob], `${baseName}-studio.webp`, { type: "image/webp" })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

type Props = {
  open: boolean
  file: File | null
  initialBgColor?: string
  initialFitMode?: StudioFitMode
  onCancel: () => void
  onConfirm: (croppedFile: File) => void
}

export function StudioImageCropper({
  open,
  file,
  initialBgColor,
  initialFitMode,
  onCancel,
  onConfirm,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  })

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null)
  const [cutoutMode, setCutoutMode] = useState<"auto" | "force" | "off">("auto")
  const [tolerance, setTolerance] = useState(36)
  const [cutout, setCutout] = useState<CutoutResult | null>(null)

  const [aspectKey, setAspectKey] = useState<AspectKey>("3:4")
  const [fitMode, setFitMode] = useState<StudioFitMode>(
    () =>
      initialFitMode ||
      ((typeof window !== "undefined" ? window.localStorage.getItem(STUDIO_FIT_STORAGE_KEY) : null) as StudioFitMode | null) ||
      "auto-studio",
  )
  const [bgColor, setBgColor] = useState(
    () =>
      initialBgColor ||
      (typeof window !== "undefined" ? window.localStorage.getItem(STUDIO_BG_STORAGE_KEY) : null) ||
      DEFAULT_STUDIO_BG,
  )
  const [zoom, setZoom] = useState(1)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)

  const [overlayDataUrl, setOverlayDataUrl] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return window.localStorage.getItem(STUDIO_OVERLAY_STORAGE_KEY) || ""
  })
  const [overlayImg, setOverlayImg] = useState<HTMLImageElement | null>(null)
  const [overlayPos, setOverlayPos] = useState<OverlayPosition>("bottom-right")
  const [overlayOpacity, setOverlayOpacity] = useState(0.85)
  const [exporting, setExporting] = useState(false)

  const preset = ASPECT_PRESETS.find((p) => p.key === aspectKey) || ASPECT_PRESETS[0]

  useEffect(() => {
    if (initialBgColor) setBgColor(initialBgColor)
  }, [initialBgColor])

  useEffect(() => {
    if (initialFitMode) setFitMode(initialFitMode)
  }, [initialFitMode])

  useEffect(() => {
    if (!file) {
      setSourceImg(null)
      setCutout(null)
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
    if (!sourceImg) {
      setCutout(null)
      return
    }
    const effectiveMode = fitMode === "crop-fill" ? "off" : cutoutMode
    setCutout(extractSubjectCutout(sourceImg, effectiveMode, tolerance))
  }, [cutoutMode, fitMode, sourceImg, tolerance])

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
    if (!canvas || !cutout) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    canvas.width = preset.width
    canvas.height = preset.height
    renderStudioCanvas(ctx, {
      width: preset.width,
      height: preset.height,
      cutout,
      bgColor,
      fitMode,
      zoom,
      offsetX,
      offsetY,
      overlayImg,
      overlayPos,
      overlayOpacity,
    })
  }, [bgColor, cutout, fitMode, offsetX, offsetY, overlayImg, overlayOpacity, overlayPos, preset, zoom])

  useEffect(() => {
    drawCanvas()
  }, [drawCanvas])

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offsetX,
      origY: offsetY,
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const deltaX = ((e.clientX - dragRef.current.startX) / rect.width) * 180
    const deltaY = ((e.clientY - dragRef.current.startY) / rect.height) * 180
    setOffsetX(Math.max(-100, Math.min(100, Math.round(dragRef.current.origX + deltaX))))
    setOffsetY(Math.max(-100, Math.min(100, Math.round(dragRef.current.origY + deltaY))))
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    }
  }

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const step = e.deltaY < 0 ? 0.08 : -0.08
    setZoom((prev) => Number(Math.max(0.5, Math.min(2.5, prev + step)).toFixed(2)))
  }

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
          window.localStorage.setItem(STUDIO_OVERLAY_STORAGE_KEY, result)
        }
      }
    }
    reader.readAsDataURL(png)
  }

  const clearOverlay = () => {
    setOverlayDataUrl("")
    setOverlayImg(null)
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STUDIO_OVERLAY_STORAGE_KEY)
    }
  }

  const handleConfirm = () => {
    const canvas = canvasRef.current
    if (!canvas || !file) return
    setExporting(true)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STUDIO_BG_STORAGE_KEY, bgColor)
      window.localStorage.setItem(STUDIO_FIT_STORAGE_KEY, fitMode)
    }
    canvas.toBlob(
      (blob) => {
        setExporting(false)
        if (!blob) return
        const baseName = file.name.replace(/\.[^.]+$/, "") || "product"
        const outFile = new File([blob], `${baseName}-studio.webp`, { type: "image/webp" })
        onConfirm(outFile)
      },
      "image/webp",
      0.92,
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onCancel() : undefined)}>
      <DialogContent className="w-[95vw] max-w-4xl sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Crop className="h-4 w-4 text-accent" />
            Atelier Studio Frame & Cutout Editor
          </DialogTitle>
          <DialogDescription className="text-xs">
            Matches TailorHub&apos;s seamless studio backdrop ({preset.width}×{preset.height} WebP). Drag to reposition, scroll to zoom.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-[1fr_300px]">
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-muted/25 p-3">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className="max-h-[420px] w-auto cursor-grab active:cursor-grabbing rounded-lg border border-border shadow-sm touch-none"
            />
            <span className="mt-2 text-[11px] text-muted-foreground">
              {cutout?.removedBg
                ? "Uniform background keyed cleanly onto Atelier studio wall"
                : "Full-bleed editorial framing • Drag to pan, scroll to zoom"}
            </span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Aspect</Label>
                <div className="flex gap-1">
                  {ASPECT_PRESETS.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setAspectKey(item.key)}
                      className={`cursor-pointer flex-1 rounded-md border py-1 text-xs font-medium transition-colors ${
                        aspectKey === item.key
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      {item.key}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Framing</Label>
                <div className="flex gap-1">
                  {(
                    [
                      { key: "auto-studio", label: "Auto" },
                      { key: "crop-fill", label: "Fill" },
                      { key: "studio-fit", label: "Fit" },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => setFitMode(mode.key)}
                      className={`cursor-pointer flex-1 rounded-md border py-1 text-xs font-medium transition-colors ${
                        fitMode === mode.key
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {fitMode !== "crop-fill" ? (
              <div className="space-y-2 rounded-lg border border-border/70 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Scissors className="h-3.5 w-3.5 text-accent" />
                    Background Keying
                  </span>
                  <div className="flex gap-1 text-[11px]">
                    {(["auto", "force", "off"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setCutoutMode(m)}
                        className={`cursor-pointer rounded border px-1.5 py-0.5 capitalize ${
                          cutoutMode === m ? "border-primary bg-primary text-primary-foreground" : "border-border"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                {cutoutMode !== "off" ? (
                  <div>
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Edge Tolerance</span>
                      <span>{tolerance}</span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={75}
                      value={tolerance}
                      onChange={(e) => setTolerance(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label className="text-xs">Atelier Wall Backdrop</Label>
              <div className="flex flex-wrap gap-1.5">
                {STUDIO_BG_PRESETS.map((bg) => (
                  <button
                    key={bg.color}
                    type="button"
                    onClick={() => setBgColor(bg.color)}
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                      bgColor === bg.color ? "border-primary ring-1 ring-primary" : "border-border"
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full border border-border" style={{ backgroundColor: bg.color }} />
                    {bg.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-7 w-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
                  aria-label="Custom studio background color"
                />
                <Input value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-7 font-mono text-xs" />
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border/70 p-2.5">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-xs">Zoom ({zoom.toFixed(2)}x)</Label>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1)
                    setOffsetX(0)
                    setOffsetY(0)
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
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

            <div className="space-y-2 rounded-lg border border-border/70 p-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Layers className="h-3.5 w-3.5 text-accent" />
                  Brand PNG Stamp
                </span>
                {overlayDataUrl ? (
                  <button type="button" onClick={clearOverlay} className="cursor-pointer text-[11px] text-destructive underline">
                    Remove
                  </button>
                ) : null}
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted/40">
                <ImagePlus className="h-3.5 w-3.5" />
                {overlayDataUrl ? "Change PNG Watermark" : "Attach PNG Logo"}
                <input type="file" accept="image/png" className="hidden" onChange={onSelectPngOverlay} />
              </label>

              {overlayDataUrl ? (
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <select
                    value={overlayPos}
                    onChange={(e) => setOverlayPos(e.target.value as OverlayPosition)}
                    className="h-7 text-xs"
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
          <Button type="button" onClick={handleConfirm} disabled={exporting || !cutout}>
            <Sparkles className="mr-1.5 h-4 w-4" />
            {exporting ? "Generating..." : "Apply & Upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
