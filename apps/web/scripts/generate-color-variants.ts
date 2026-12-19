import { config } from "dotenv"
config({ path: ".env.local", override: true })
config()

import fs from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

export const STUDIO_COLORS = [
  "Black",
  "White",
  "Navy",
  "Grey",
  "Maroon",
  "Olive",
  "Cream",
  "Red",
  "Blue",
  "Green",
  "Brown",
  "Pink",
] as const

export type StudioColor = (typeof STUDIO_COLORS)[number]

type SwatchSpec = {
  h: number // 0..360
  s: number // 0..1
  l: number // 0..1
  contrastGain: number
}

const COLOR_SWATCHES: Record<StudioColor, SwatchSpec> = {
  Black: { h: 220, s: 0.08, l: 0.13, contrastGain: 0.42 },
  White: { h: 38, s: 0.08, l: 0.89, contrastGain: 0.46 },
  Navy: { h: 222, s: 0.56, l: 0.21, contrastGain: 0.54 },
  Grey: { h: 215, s: 0.05, l: 0.48, contrastGain: 0.64 },
  Maroon: { h: 348, s: 0.62, l: 0.26, contrastGain: 0.56 },
  Olive: { h: 78, s: 0.24, l: 0.34, contrastGain: 0.60 },
  Cream: { h: 38, s: 0.38, l: 0.81, contrastGain: 0.50 },
  Red: { h: 356, s: 0.64, l: 0.40, contrastGain: 0.60 },
  Blue: { h: 212, s: 0.48, l: 0.46, contrastGain: 0.64 },
  Green: { h: 152, s: 0.48, l: 0.28, contrastGain: 0.58 },
  Brown: { h: 26, s: 0.42, l: 0.34, contrastGain: 0.60 },
  Pink: { h: 348, s: 0.46, l: 0.66, contrastGain: 0.58 },
}

export type GarmentKey =
  | "shirt"
  | "kurta"
  | "blazer"
  | "trousers"
  | "dress"
  | "lehenga"
  | "saree"
  | "jacket"
  | "jeans"
  | "blouse"

// Colors that already natively match the unedited studio photo
const NATIVE_COLOR_FOR_GARMENT: Record<GarmentKey, StudioColor | null> = {
  shirt: "Blue",
  kurta: "Cream",
  blazer: "Brown",
  trousers: null, // trousers.jpg is split-frame; we produce clean single-garment images for every color
  dress: "Red",
  lehenga: "Maroon",
  saree: "Green",
  jacket: "Olive",
  jeans: "Navy",
  blouse: "Maroon",
}

function clamp(v: number, min: number, max: number) {
  return v < min ? min : v > max ? max : v
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = ((hDeg % 360) + 360) % 360 / 360
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue2rgb = (t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  return [
    Math.round(clamp(hue2rgb(h + 1 / 3) * 255, 0, 255)),
    Math.round(clamp(hue2rgb(h) * 255, 0, 255)),
    Math.round(clamp(hue2rgb(h - 1 / 3) * 255, 0, 255)),
  ]
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function boxBlurFloat(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const dst = new Float32Array(w * h)
  const size = radius * 2 + 1
  for (let y = 0; y < h; y++) {
    let sum = 0
    for (let x = -radius; x <= radius; x++) {
      sum += src[y * w + clamp(x, 0, w - 1)]
    }
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / size
      const addX = clamp(x + radius + 1, 0, w - 1)
      const remX = clamp(x - radius, 0, w - 1)
      sum += src[y * w + addX] - src[y * w + remX]
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let y = -radius; y <= radius; y++) {
      sum += tmp[clamp(y, 0, h - 1) * w + x]
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum / size
      const addY = clamp(y + radius + 1, 0, h - 1)
      const remY = clamp(y - radius, 0, h - 1)
      sum += tmp[addY * w + x] - tmp[remY * w + x]
    }
  }
  return dst
}

/**
 * Keeps only foreground pixels connected to a guaranteed garment interior seed point,
 * eliminating any isolated background shadow corners (e.g. bottom-right vignette).
 */
function keepCenterComponent(
  rawMask: Float32Array,
  w: number,
  h: number,
  seedsNorm: Array<[number, number]>,
  blurRadius = 2,
): Float32Array {
  const kept = new Float32Array(w * h)
  const queue = new Int32Array(w * h)
  let head = 0
  let tail = 0

  for (const [sxn, syn] of seedsNorm) {
    const sx = clamp(Math.floor(sxn * w), 0, w - 1)
    const sy = clamp(Math.floor(syn * h), 0, h - 1)
    // Search small 11x11 neighborhood in case exact pixel is a gap
    let found = -1
    for (let dy = -5; dy <= 5 && found < 0; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const nx = clamp(sx + dx, 0, w - 1)
        const ny = clamp(sy + dy, 0, h - 1)
        const idx = ny * w + nx
        if (rawMask[idx] > 0.5) {
          found = idx
          break
        }
      }
    }
    if (found >= 0 && kept[found] === 0) {
      kept[found] = 1
      queue[tail++] = found
    }
  }

  while (head < tail) {
    const idx = queue[head++]
    const x = idx % w
    const y = (idx - x) / w
    if (x > 0 && rawMask[idx - 1] > 0.5 && kept[idx - 1] === 0) {
      kept[idx - 1] = 1
      queue[tail++] = idx - 1
    }
    if (x < w - 1 && rawMask[idx + 1] > 0.5 && kept[idx + 1] === 0) {
      kept[idx + 1] = 1
      queue[tail++] = idx + 1
    }
    if (y > 0 && rawMask[idx - w] > 0.5 && kept[idx - w] === 0) {
      kept[idx - w] = 1
      queue[tail++] = idx - w
    }
    if (y < h - 1 && rawMask[idx + w] > 0.5 && kept[idx + w] === 0) {
      kept[idx + w] = 1
      queue[tail++] = idx + w
    }
  }

  return boxBlurFloat(kept, w, h, blurRadius)
}

function buildGarmentMask(
  garment: GarmentKey,
  data: Buffer,
  w: number,
  h: number,
  channels: number,
): Float32Array {
  if (garment === "blazer") {
    const raw = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      const yn = y / h
      if (yn < 0.14 || yn > 0.86) continue
      for (let x = 0; x < w; x++) {
        const xn = x / w
        if (xn < 0.16 || xn > 0.84) continue
        const idx = y * w + x
        const p = idx * channels
        const r = data[p]
        const g = data[p + 1]
        const b = data[p + 2]
        const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        if (l < 0.72 && (r - b > 48 || l < 0.55)) {
          raw[idx] = 1
        }
      }
    }
    return keepCenterComponent(raw, w, h, [[0.35, 0.45], [0.65, 0.45], [0.5, 0.35]], 2)
  }

  if (garment === "jacket") {
    const raw = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      const yn = y / h
      if (yn < 0.18 || yn > 0.825) continue
      for (let x = 0; x < w; x++) {
        const xn = x / w
        if (xn < 0.16 || xn > 0.84) continue
        const idx = y * w + x
        const p = idx * channels
        const r = data[p]
        const g = data[p + 1]
        const b = data[p + 2]
        const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        if (l < 0.62 || (r - b < 14 && l < 0.70)) {
          raw[idx] = 1
        }
      }
    }
    return keepCenterComponent(raw, w, h, [[0.5, 0.45], [0.35, 0.45], [0.65, 0.45]], 2)
  }

  if (garment === "trousers") {
    const raw = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      const yn = y / h
      if (yn < 0.185 || yn > 0.816) continue
      for (let x = 0; x < w; x++) {
        const xn = x / w
        if (xn < 0.32 || xn > 0.76) continue
        const idx = y * w + x
        const p = idx * channels
        const l = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255
        if (l < 0.55) {
          raw[idx] = 1
        }
      }
    }
    return keepCenterComponent(raw, w, h, [[0.52, 0.30], [0.49, 0.55], [0.65, 0.55]], 2)
  }

  if (garment === "shirt") {
    const raw = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      const yn = y / h
      if (yn < 0.135 || yn > 0.86) continue
      for (let x = 0; x < w; x++) {
        const xn = x / w
        if (xn < 0.14 || xn > 0.86) continue
        const idx = y * w + x
        const p = idx * channels
        const r = data[p]
        const g = data[p + 1]
        const b = data[p + 2]
        const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255
        const warmth = r - b
        const isBody = warmth < 19
        // White collar/cuffs are strictly brighter than studio cyclorama (l > 0.83)
        const isCollar = yn < 0.25 && xn > 0.36 && xn < 0.64 && l > 0.83
        const isCuff = yn > 0.71 && yn < 0.85 && ((xn > 0.15 && xn < 0.26) || (xn > 0.74 && xn < 0.85)) && l > 0.83
        if (isBody || isCollar || isCuff) {
          raw[idx] = 1
        }
      }
    }
    return keepCenterComponent(raw, w, h, [[0.5, 0.45], [0.35, 0.45], [0.65, 0.45]], 1)
  }

  const mask = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const yn = y / h
    for (let x = 0; x < w; x++) {
      const xn = x / w
      const idx = y * w + x
      const p = idx * channels
      const r = data[p]
      const g = data[p + 1]
      const b = data[p + 2]
      const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255

      if (garment === "jeans") {
        if (xn < 0.24 || xn > 0.76 || yn < 0.15 || yn > 0.86) continue
        const darkScore = smoothstep(0.50, 0.36, l)
        const notWarmStone = smoothstep(18, 4, r - b)
        mask[idx] = Math.min(darkScore, Math.max(notWarmStone, smoothstep(0.28, 0.18, l)))
      } else if (garment === "blouse") {
        if (xn < 0.17 || xn > 0.79 || yn < 0.255 || yn > 0.538) continue
        if (yn < 0.28 && xn > 0.38 && xn < 0.57) continue
        const redDom = r - g
        const greenVsBlue = g - b
        const isBrightLinen = l > 0.56 && redDom < 24
        if (isBrightLinen) continue
        const isSilk = smoothstep(14, 28, redDom) * smoothstep(32, 14, greenVsBlue - redDom * 0.4)
        const isDarkCrease = smoothstep(0.24, 0.14, l) * smoothstep(6, 16, r - b)
        mask[idx] = Math.max(isSilk, isDarkCrease)
      } else if (garment === "saree") {
        // Greenness excess (-r + 2g - b) cleanly isolates sage silk (>12) from plaster wall (<7) & gold zari (r-g > 15)
        if (xn < 0.36 || xn > 0.71 || yn < 0.185 || yn > 0.855) continue
        if (yn < 0.36 - (xn - 0.36) * 0.78) continue
        const greenExcess = g - b - (r - g)
        const isSage = smoothstep(8, 16, greenExcess) * smoothstep(16, 10, r - g) * smoothstep(0.84, 0.55, l)
        mask[idx] = isSage
      } else if (garment === "dress") {
        if (xn < 0.31 || xn > 0.73 || yn < 0.12 || yn > 0.852) continue
        const terra = smoothstep(22, 34, r - g) * smoothstep(46, 62, r - b)
        mask[idx] = terra
      } else if (garment === "kurta") {
        // Strictly terracotta dupatta & neckline trim (zero ivory kurta, zero neck shadow, zero trousers)
        if (xn < 0.31 || xn > 0.71 || yn < 0.162 || yn > 0.80) continue
        if (yn > 0.715 && xn < 0.61) continue
        const terra = smoothstep(28, 42, r - g) * smoothstep(54, 68, r - b)
        mask[idx] = terra
      } else if (garment === "lehenga") {
        if (xn < 0.29 || xn > 0.79 || yn < 0.18 || yn > 0.925) continue
        const maroon = smoothstep(22, 34, r - g) * smoothstep(26, 38, r - b) * smoothstep(0.42, 0.28, l)
        mask[idx] = maroon
      }
    }
  }
  return boxBlurFloat(mask, w, h, 1)
}

async function prepareTrousersCanvas(srcPath: string): Promise<{ data: Buffer; width: number; height: number; channels: number }> {
  const srcImg = sharp(srcPath)
  const meta = await srcImg.metadata()
  const w = meta.width!
  const h = meta.height!
  // Crop strictly left trouser half (0..0.478 width keeps full trouser leg cleanly without neighboring jeans shadow)
  const cropW = Math.floor(w * 0.478)
  const leftCrop = await sharp(srcPath)
    .extract({ left: 0, top: 0, width: cropW, height: h })
    .raw()
    .toBuffer({ resolveWithObject: true })

  const bgData = Buffer.alloc(w * h * 3)
  const { data: cData, info: cInfo } = leftCrop
  const offsetX = Math.floor((w - cropW) / 2)
  for (let y = 0; y < h; y++) {
    // Use clean studio cyclorama column at x=12 for uniform seamless backdrop
    const idxL = (y * cInfo.width + 12) * cInfo.channels
    for (let x = 0; x < w; x++) {
      const out = (y * w + x) * 3
      bgData[out] = cData[idxL]
      bgData[out + 1] = cData[idxL + 1]
      bgData[out + 2] = cData[idxL + 2]
    }
  }

  for (let y = 0; y < h; y++) {
    for (let cx = 0; cx < cropW; cx++) {
      const alpha =
        cx < 44 ? smoothstep(0, 44, cx) : cx > cropW - 44 ? smoothstep(cropW, cropW - 44, cx) : 1
      const inIdx = (y * cropW + cx) * cInfo.channels
      const outIdx = (y * w + (offsetX + cx)) * 3
      bgData[outIdx] = Math.round(bgData[outIdx] * (1 - alpha) + cData[inIdx] * alpha)
      bgData[outIdx + 1] = Math.round(bgData[outIdx + 1] * (1 - alpha) + cData[inIdx + 1] * alpha)
      bgData[outIdx + 2] = Math.round(bgData[outIdx + 2] * (1 - alpha) + cData[inIdx + 2] * alpha)
    }
  }

  return { data: bgData, width: w, height: h, channels: 3 }
}

function recolorWithMask(
  data: Buffer,
  w: number,
  h: number,
  channels: number,
  mask: Float32Array,
  swatch: SwatchSpec,
): Buffer {
  // Compute median luminance inside high-confidence garment mask
  const lumSamples: number[] = []
  for (let i = 0; i < w * h; i++) {
    if (mask[i] > 0.75) {
      const p = i * channels
      const l = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255
      lumSamples.push(l)
    }
  }
  lumSamples.sort((a, b) => a - b)
  const lMedian = lumSamples.length > 0 ? lumSamples[Math.floor(lumSamples.length * 0.5)] : 0.45

  const out = Buffer.from(data)
  for (let i = 0; i < w * h; i++) {
    const m = mask[i]
    if (m <= 0.01) continue
    const p = i * channels
    const r = data[p]
    const g = data[p + 1]
    const b = data[p + 2]

    const lSrc = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    const delta = lSrc - lMedian
    const newL = clamp(swatch.l + delta * swatch.contrastGain, 0.03, 0.96)
    const [tr, tg, tb] = hslToRgb(swatch.h, swatch.s, newL)

    out[p] = Math.round(r * (1 - m) + tr * m)
    out[p + 1] = Math.round(g * (1 - m) + tg * m)
    out[p + 2] = Math.round(b * (1 - m) + tb * m)
  }
  return out
}

async function main() {
  const previewOnly = process.argv.includes("--preview")
  const outRoot = previewOnly
    ? "C:/Users/bhavi/.gemini/antigravity/brain/f080639e-6506-445a-9b13-f0197192eee2/scratch/color-previews"
    : "C:/Users/bhavi/.gemini/antigravity/brain/f080639e-6506-445a-9b13-f0197192eee2/scratch/color-variants"

  await fs.mkdir(outRoot, { recursive: true })
  const srcDir = path.join(process.cwd(), "public/products")

  const garments: GarmentKey[] = [
    "shirt",
    "kurta",
    "blazer",
    "trousers",
    "dress",
    "lehenga",
    "saree",
    "jacket",
    "jeans",
    "blouse",
  ]

  const previewColors: StudioColor[] = ["Black", "Navy", "Maroon", "White", "Green"]

  for (const garment of garments) {
    const srcPath = path.join(srcDir, `${garment}.jpg`)
    let rawBuf: Buffer
    let width: number
    let height: number
    let channels: number

    if (garment === "trousers") {
      const prep = await prepareTrousersCanvas(srcPath)
      rawBuf = prep.data
      width = prep.width
      height = prep.height
      channels = prep.channels
    } else {
      const loaded = await sharp(srcPath).raw().toBuffer({ resolveWithObject: true })
      rawBuf = loaded.data
      width = loaded.info.width
      height = loaded.info.height
      channels = loaded.info.channels
    }

    const mask = buildGarmentMask(garment, rawBuf, width, height, channels)
    const colorsToBuild = previewOnly ? previewColors.slice(0, 2) : [...STUDIO_COLORS]

    for (const color of colorsToBuild) {
      const outPath = path.join(outRoot, `${garment}-${color.toLowerCase()}.jpg`)
      if (NATIVE_COLOR_FOR_GARMENT[garment] === color && garment !== "trousers") {
        // Keep authentic studio photo untouched for its native color
        await fs.copyFile(srcPath, outPath)
      } else {
        const recolored = recolorWithMask(rawBuf, width, height, channels, mask, COLOR_SWATCHES[color])
        await sharp(recolored, { raw: { width, height, channels: channels as 3 | 4 } })
          .jpeg({ quality: 90, mozjpeg: true })
          .toFile(outPath)
      }
    }
    console.log(`Generated ${colorsToBuild.length} variants for ${garment}`)
  }

  console.log("Done:", outRoot)
}

if (process.argv[1]?.includes("generate-color-variants")) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
