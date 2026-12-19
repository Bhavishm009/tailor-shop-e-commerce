import { ImageResponse } from "next/og"
import { db } from "@/lib/db"
import { getSiteAppearance } from "@/lib/appearance-server"

export const runtime = "nodejs"
export const alt = "TailorHub Journal Article"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default async function BlogOpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [appearance, post] = await Promise.all([
    getSiteAppearance(),
    db.blogPost.findUnique({
      where: { slug },
      select: { title: true, excerpt: true, category: true, isPublished: true },
    }),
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
          background: "linear-gradient(135deg, #111114 0%, #19181A 60%, #2B1E17 100%)",
          color: "#F8F8FA",
          padding: "56px 64px",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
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
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{`${brand} Journal`}</div>
          </div>
          {post?.category ? (
            <div
              style={{
                display: "flex",
                fontSize: 18,
                padding: "8px 18px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.1)",
                color: "#E5A97C",
                fontWeight: 600,
              }}
            >
              {post.category}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: 980 }}>
          <div style={{ display: "flex", fontSize: 54, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1.6 }}>
            {post?.title || "Tailoring Guides, Fabric Care & Style Notes"}
          </div>
          {post?.excerpt ? (
            <div style={{ display: "flex", marginTop: 20, fontSize: 24, lineHeight: 1.38, color: "rgba(248,248,250,0.78)" }}>
              {post.excerpt.slice(0, 150)}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", fontSize: 20, color: "#E5A97C", fontWeight: 600 }}>{appearance.tagline}</div>
      </div>
    ),
    size,
  )
}
