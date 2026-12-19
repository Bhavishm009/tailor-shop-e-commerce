import { ImageResponse } from "next/og"
import { db } from "@/lib/db"
import { getSiteAppearance } from "@/lib/appearance-server"

export const runtime = "nodejs"
export const alt = "TailorHub Product Preview"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default async function ProductOpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const key = decodeURIComponent(id).trim()

  const [appearance, product] = await Promise.all([
    getSiteAppearance(),
    db.product.findFirst({
      where: {
        isActive: true,
        OR: [{ slug: key }, { id: key }],
      },
      select: {
        name: true,
        price: true,
        category: true,
        clothType: true,
        material: true,
        stock: true,
        image: true,
      },
    }),
  ])

  const brand = appearance.brandName || "TailorHub"
  const accent = appearance.accentColor || "#B35B28"

  if (!product) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "64px",
            background: "#121215",
            color: "#F8F8FA",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <div style={{ display: "flex", fontSize: 28, color: accent, fontWeight: 700 }}>{brand}</div>
          <div style={{ display: "flex", fontSize: 56, fontWeight: 800, marginTop: 12 }}>Ready-Made Collection</div>
        </div>
      ),
      size,
    )
  }

  const subtitle = [product.category, product.clothType, product.material].filter(Boolean).join(" • ")
  let embeddedImageSrc: string | null = null
  if (product.image) {
    try {
      const res = await fetch(product.image, { signal: AbortSignal.timeout(1500) })
      if (res.ok) {
        const mime = res.headers.get("content-type") || "image/png"
        if (mime.startsWith("image/")) {
          const buf = Buffer.from(await res.arrayBuffer())
          embeddedImageSrc = `data:${mime};base64,${buf.toString("base64")}`
        }
      }
    } catch {
      embeddedImageSrc = null
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "stretch",
          background: "linear-gradient(135deg, #111114 0%, #1B1817 65%, #2B1D16 100%)",
          color: "#F8F8FA",
          padding: "52px 58px",
          fontFamily: "system-ui, -apple-system, sans-serif",
          gap: 36,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 18,
              }}
            >
              {brand.slice(0, 1).toUpperCase()}
            </div>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 700 }}>{brand}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 20, fontWeight: 700, textTransform: "uppercase", letterSpacing: 2, color: "#E5A97C" }}>
              {subtitle || "Atelier Collection"}
            </div>
            <div style={{ display: "flex", fontSize: 54, fontWeight: 800, lineHeight: 1.08, marginTop: 14, letterSpacing: -1.5 }}>
              {product.name}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 24 }}>
              <div style={{ display: "flex", fontSize: 42, fontWeight: 800, color: "#E5A97C" }}>
                {`Rs. ${product.price.toLocaleString("en-IN")}`}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: 18,
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: product.stock > 0 ? "rgba(34,197,94,0.16)" : "rgba(239,68,68,0.18)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  color: product.stock > 0 ? "#86EFAC" : "#FCA5A5",
                  fontWeight: 600,
                }}
              >
                {product.stock > 0 ? "In Stock" : "Out of Stock"}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", fontSize: 20, color: "rgba(248,248,250,0.72)" }}>
            {`Quality checked • Fast delivery • ${brand}`}
          </div>
        </div>

        {embeddedImageSrc ? (
          <div
            style={{
              width: 390,
              height: 526,
              borderRadius: 24,
              overflow: "hidden",
              background: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px solid rgba(255,255,255,0.15)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={embeddedImageSrc}
              alt={product.name}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </div>
        ) : null}
      </div>
    ),
    size,
  )
}
