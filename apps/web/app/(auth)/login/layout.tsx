import type { Metadata } from "next"
import type React from "react"

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your TailorHub account to manage orders, measurements, and tailoring progress.",
  robots: { index: false, follow: true },
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children
}
