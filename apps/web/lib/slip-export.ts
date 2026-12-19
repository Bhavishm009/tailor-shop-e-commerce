import { jsPDF } from "jspdf"

export type SlipExportConfig = {
  type: "INVOICE" | "CUTTER SLIP" | "TAILOR SLIP"
  orderCode: string
  qrDataUrl: string
  metaLeft: string
  metaMid: string
  metaRight: string
  leftBoxTitle: string
  leftBoxLines: string[]
  rightBoxTitle: string
  rightBoxLines: string[]
  columns: Array<{ label: string; widthRatio: number; align?: "left" | "right" }>
  rows: string[][]
  totals?: Array<{ label: string; value: string; bold?: boolean }>
  footerLeftTitle?: string
  footerLeftSub?: string
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

async function renderSlipToCanvas(config: SlipExportConfig): Promise<HTMLCanvasElement> {
  const W = 1240
  const H = 1754
  const pad = 80
  const contentW = W - pad * 2

  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!

  // Crisp white page
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, W, H)

  // Header left: Brand logo + studio info
  ctx.fillStyle = "#171717"
  ctx.fillRect(pad, pad, 56, 56)
  ctx.fillStyle = "#ffffff"
  ctx.font = "bold 26px sans-serif"
  ctx.fillText("TH", pad + 10, pad + 38)

  ctx.fillStyle = "#171717"
  ctx.font = "bold 32px sans-serif"
  ctx.fillText("TailorHub", pad + 72, pad + 32)
  ctx.fillStyle = "#525252"
  ctx.font = "16px sans-serif"
  ctx.fillText("Custom Stitching & Atelier", pad + 72, pad + 56)
  ctx.fillText("TailorHub Studio  •  Phone: +91 9970538195", pad, pad + 92)

  // Header right: Big Title + Large Scannable QR Code on right-hand side
  const qrImg = await loadImage(config.qrDataUrl)
  const qrSize = 164
  const qrX = W - pad - qrSize
  const qrY = pad - 4
  if (qrImg) {
    ctx.strokeStyle = "#d4d4d4"
    ctx.lineWidth = 2
    ctx.strokeRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 30)
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize)
    ctx.fillStyle = "#171717"
    ctx.font = "bold 16px monospace"
    ctx.textAlign = "center"
    ctx.fillText(config.orderCode, qrX + qrSize / 2, qrY + qrSize + 17)
    ctx.textAlign = "left"
  }

  ctx.fillStyle = "#171717"
  ctx.font = "900 54px sans-serif"
  ctx.textAlign = "right"
  ctx.fillText(config.type, qrX - 24, pad + 54)
  ctx.font = "bold 18px monospace"
  ctx.fillStyle = "#525252"
  ctx.fillText(config.orderCode, qrX - 24, pad + 82)
  ctx.textAlign = "left"

  // Thick divider
  let y = pad + 184
  ctx.strokeStyle = "#171717"
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(pad, y)
  ctx.lineTo(W - pad, y)
  ctx.stroke()

  // Meta row
  y += 32
  ctx.fillStyle = "#171717"
  ctx.font = "18px sans-serif"
  ctx.fillText(config.metaLeft, pad, y)
  ctx.fillText(config.metaMid, pad + contentW * 0.36, y)
  ctx.fillText(config.metaRight, pad + contentW * 0.72, y)

  y += 20
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(pad, y)
  ctx.lineTo(W - pad, y)
  ctx.stroke()

  // 2-column grey header boxes (BILL TO / SHIP TO or GARMENT / NOTES)
  y += 24
  const colGap = 28
  const boxW = (contentW - colGap) / 2

  ctx.fillStyle = "#e5e7eb"
  ctx.fillRect(pad, y, boxW, 38)
  ctx.fillRect(pad + boxW + colGap, y, boxW, 38)

  ctx.fillStyle = "#171717"
  ctx.font = "bold 18px sans-serif"
  ctx.fillText(config.leftBoxTitle, pad + 14, y + 25)
  ctx.fillText(config.rightBoxTitle, pad + boxW + colGap + 14, y + 25)

  y += 38
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(pad, y)
  ctx.lineTo(pad + boxW, y)
  ctx.moveTo(pad + boxW + colGap, y)
  ctx.lineTo(W - pad, y)
  ctx.stroke()

  y += 28
  ctx.font = "18px sans-serif"
  ctx.fillStyle = "#262626"
  config.leftBoxLines.slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line.slice(0, 48), pad + 14, y + idx * 26)
  })
  config.rightBoxLines.slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line.slice(0, 48), pad + boxW + colGap + 14, y + idx * 26)
  })

  // Ruled Table (minimum 10 rows like reference invoice)
  y += 120
  const headerH = 44
  const rowH = 52
  const minRows = Math.max(10, config.rows.length)

  ctx.fillStyle = "#e5e7eb"
  ctx.fillRect(pad, y, contentW, headerH)

  ctx.strokeStyle = "#171717"
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(pad, y)
  ctx.lineTo(W - pad, y)
  ctx.moveTo(pad, y + headerH)
  ctx.lineTo(W - pad, y + headerH)
  ctx.stroke()

  let colX = pad
  const colPositions: number[] = []
  config.columns.forEach((col, i) => {
    const colW = contentW * col.widthRatio
    colPositions.push(colX)
    if (i > 0) {
      ctx.strokeStyle = "#525252"
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(colX, y)
      ctx.lineTo(colX, y + headerH + minRows * rowH)
      ctx.stroke()
    }
    ctx.fillStyle = "#171717"
    ctx.font = "bold 18px sans-serif"
    if (col.align === "right") {
      ctx.textAlign = "right"
      ctx.fillText(col.label, colX + colW - 14, y + 28)
      ctx.textAlign = "left"
    } else {
      ctx.fillText(col.label, colX + 14, y + 28)
    }
    colX += colW
  })

  y += headerH
  for (let r = 0; r < minRows; r++) {
    const row = config.rows[r] || []
    config.columns.forEach((col, cIdx) => {
      const colW = contentW * col.widthRatio
      const cx = colPositions[cIdx]
      const val = row[cIdx] || ""
      ctx.fillStyle = "#171717"
      ctx.font = "18px sans-serif"
      if (col.align === "right") {
        ctx.textAlign = "right"
        ctx.fillText(val, cx + colW - 14, y + 32)
        ctx.textAlign = "left"
      } else {
        ctx.fillText(val.slice(0, 46), cx + 14, y + 32)
      }
    })
    y += rowH
    ctx.strokeStyle = r === minRows - 1 ? "#171717" : "#737373"
    ctx.lineWidth = r === minRows - 1 ? 2.5 : 1.5
    ctx.beginPath()
    ctx.moveTo(pad, y)
    ctx.lineTo(W - pad, y)
    ctx.stroke()
  }

  // Footer: Thank You / Notes on left, Totals box on right (if provided)
  y += 56
  if (config.footerLeftTitle) {
    ctx.fillStyle = "#171717"
    ctx.font = "italic bold 44px Georgia, serif"
    ctx.fillText(config.footerLeftTitle, pad, y + 28)
  }
  if (config.footerLeftSub) {
    ctx.fillStyle = "#525252"
    ctx.font = "17px sans-serif"
    ctx.fillText(config.footerLeftSub, pad, y + 60)
  }

  if (config.totals && config.totals.length > 0) {
    const totW = 400
    const totX = W - pad - totW
    const totRowH = 42
    config.totals.forEach((t, idx) => {
      const ry = y - 10 + idx * totRowH
      ctx.fillStyle = "#e5e7eb"
      ctx.fillRect(totX, ry, 190, totRowH)

      ctx.strokeStyle = "#171717"
      ctx.lineWidth = 2
      ctx.beginPath()
      if (idx === 0) {
        ctx.moveTo(totX, ry)
        ctx.lineTo(totX + totW, ry)
      }
      ctx.moveTo(totX + 190, ry)
      ctx.lineTo(totX + 190, ry + totRowH)
      ctx.moveTo(totX, ry + totRowH)
      ctx.lineTo(totX + totW, ry + totRowH)
      ctx.stroke()

      ctx.fillStyle = "#171717"
      ctx.font = "bold 17px sans-serif"
      ctx.fillText(t.label, totX + 14, ry + 27)
      ctx.font = t.bold ? "bold 18px sans-serif" : "18px sans-serif"
      ctx.textAlign = "right"
      ctx.fillText(t.value, totX + totW - 14, ry + 27)
      ctx.textAlign = "left"
    })
  }

  return canvas
}

export async function downloadSlipAsImage(config: SlipExportConfig, filename: string) {
  const canvas = await renderSlipToCanvas(config)
  const dataUrl = canvas.toDataURL("image/png")
  const link = document.createElement("a")
  link.href = dataUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export async function downloadSlipAsPdf(config: SlipExportConfig, filename: string) {
  const canvas = await renderSlipToCanvas(config)
  const dataUrl = canvas.toDataURL("image/png")
  const doc = new jsPDF("p", "mm", "a4")
  doc.addImage(dataUrl, "PNG", 0, 0, 210, 297)
  doc.save(filename)
}
