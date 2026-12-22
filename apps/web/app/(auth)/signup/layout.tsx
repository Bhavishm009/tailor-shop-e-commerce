import type { Metadata } from "next"
import type React from "react"

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create your TailorHub account for bespoke stitching and ready-made fashion.",
  robots: { index: false, follow: true },
}

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return children
}
