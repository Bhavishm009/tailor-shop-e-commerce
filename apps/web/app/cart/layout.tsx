import type { Metadata } from "next"
import type React from "react"

export const metadata: Metadata = {
  title: "Your Shopping Bag",
  description: "Review your selected garments and proceed to checkout on TailorHub.",
  robots: { index: false, follow: true },
}

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children
}
