import { ImageResponse } from "next/og"
import { getSiteAppearance } from "@/lib/appearance-server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const alt = "TailorHub - Custom Stitching & Ready-Made Fashion"
export const size = {
  width: 1200,
  height: 600,
}
export const contentType = "image/png"

export default async function TwitterImage() {
  const appearance = await getSiteAppearance()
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
          background: "linear-gradient(130deg, #111114 0%, #1F1917 65%, #342116 100%)",
          color: "#F8F8FA",
          padding: "52px 60px",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: accent,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              fontWeight: 800,
              color: "#FFFFFF",
            }}
          >
            {brand.slice(0, 1).toUpperCase()}
          </div>
          <div style={{ fontSize: 30, fontWeight: 700 }}>{brand}</div>
        </div>
        <div style={{ fontSize: 60, lineHeight: 1.08, fontWeight: 800, maxWidth: 960, letterSpacing: -1.8 }}>
          Custom Stitching & Ready-Made Fashion
        </div>
        <div style={{ fontSize: 24, color: "rgba(248,248,250,0.84)" }}>{appearance.tagline}</div>
      </div>
    ),
    size,
  )
}
