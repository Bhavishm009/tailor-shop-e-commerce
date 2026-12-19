import type React from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Custom Stitching & Bespoke Tailoring | TailorHub",
  description:
    "Book custom tailoring online with guided measurement profiles, curated mill fabrics, live order tracking, and doorstep delivery.",
  alternates: { canonical: "/custom-stitching" },
  openGraph: {
    title: "Custom Stitching & Bespoke Tailoring | TailorHub",
    description:
      "Select garments, fabrics, and measurements to book master-tailored custom stitching with TailorHub.",
    url: "/custom-stitching",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "TailorHub Custom Stitching" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Custom Stitching & Bespoke Tailoring | TailorHub",
    description:
      "Book custom tailoring online with guided measurement profiles and curated fabrics.",
    images: ["/twitter-image"],
  },
}

export default function CustomStitchingLayout({ children }: { children: React.ReactNode }) {
  return children
}
