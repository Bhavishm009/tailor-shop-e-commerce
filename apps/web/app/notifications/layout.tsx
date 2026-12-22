import type { Metadata } from "next"
import type React from "react"

export const metadata: Metadata = {
  title: "Notifications",
  description: "View order updates, custom stitching progress, and announcements.",
  robots: { index: false, follow: false },
}

export default function NotificationsLayout({ children }: { children: React.ReactNode }) {
  return children
}
