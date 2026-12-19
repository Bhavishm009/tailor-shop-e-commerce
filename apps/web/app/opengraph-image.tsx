import { ImageResponse } from "next/og"
import { db } from "@/lib/db"
import { getSiteAppearance } from "@/lib/appearance-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const alt = "TailorHub - Custom Stitching and Ready-Made Fashion"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default async function OpenGraphImage() {
  const [appearance, productCount, serviceCount] = await Promise.all([
    getSiteAppearance(),
    db.product.count({ where: { isActive: true } }).catch(() => 0),
    db.stitchingService.count({ where: { isActive: true } }).catch(() => 0),
  ])

  const brand = appearance.brandName || "TailorHub"
  const accent = appearance.accentColor || "#B35B28"

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #111114 0%, #1B1817 55%, #2C1E16 100%)",
          color: "#F8F8FA",
          padding: "56px 64px",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 22,
                fontWeight: 800,
                color: "#FFFFFF",
              }}
            >
              {brand.slice(0, 1).toUpperCase()}
            </div>
            <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: -0.6 }}>{brand}</div>
          </div>

          <div
            style={{
              display: "flex",
              fontSize: 18,
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.18)",
              padding: "8px 18px",
              borderRadius: 999,
              color: "#E5A97C",
              fontWeight: 600,
            }}
          >
            Bespoke Atelier & Storefront
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: 960 }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 64, lineHeight: 1.06, fontWeight: 800, letterSpacing: -2 }}>
            <span style={{ display: "flex" }}>Custom Stitching.</span>
            <span style={{ display: "flex" }}>Ready-Made Craft.</span>
          </div>
          <div style={{ display: "flex", marginTop: 20, fontSize: 26, lineHeight: 1.35, color: "rgba(248,248,250,0.82)" }}>
            {appearance.tagline}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 16 }}>
            <div
              style={{
                display: "flex",
                fontSize: 20,
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.14)",
                padding: "10px 18px",
                borderRadius: 12,
              }}
            >
              {`${productCount}+ Ready-Made Styles`}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 20,
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.14)",
                padding: "10px 18px",
                borderRadius: 12,
              }}
            >
              {`${serviceCount}+ Stitching Services`}
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 20, color: "#E5A97C", fontWeight: 600 }}>Shop + Stitch</div>
        </div>
      </div>
    ),
    size,
  )
}
