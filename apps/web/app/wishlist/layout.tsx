import type { Metadata } from "next"
import type React from "react"

export const metadata: Metadata = {
  title: "Your Wishlists",
  description: "Organize saved outfits and fabrics into custom wishlists on TailorHub.",
  robots: { index: false, follow: true },
}

export default function WishlistLayout({ children }: { children: React.ReactNode }) {
  return children
}
