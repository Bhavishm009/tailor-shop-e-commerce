"use client"

import { usePathname } from "next/navigation"
import { GlobalNavbar } from "@/components/global-navbar"

const STAFF_PREFIXES = ["/admin", "/tailor", "/accountant", "/customer-care"]

export function PersistentPublicNavbar() {
  const pathname = usePathname() ?? "/"
  if (STAFF_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }
  return <GlobalNavbar />
}
