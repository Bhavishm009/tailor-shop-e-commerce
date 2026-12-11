"use client"

import type React from "react"
import { DollarSign, Home, MessageSquare, Package, Star, Wallet } from "lucide-react"
import { RoleShell, type RoleNavItem } from "@/components/role-shell"

const NAV_ITEMS: RoleNavItem[] = [
  { href: "/tailor/dashboard", label: "Dashboard", icon: Home, permissionModule: "dashboard" },
  { href: "/tailor/orders", label: "Assigned Orders", icon: Package, permissionModule: "tailor_assignments" },
  { href: "/tailor/chats", label: "Order Chats", icon: MessageSquare, permissionModule: "chats" },
  { href: "/tailor/earnings", label: "Earnings", icon: DollarSign, permissionModule: "tailor_payouts" },
  { href: "/tailor/account", label: "Account Panel", icon: Wallet, permissionModule: "tailor_payouts" },
  { href: "/tailor/profile", label: "Profile", icon: Star, permissionModule: "settings" },
]

export default function TailorLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      requiredRole="TAILOR"
      portalTitle="Tailor Studio"
      navItems={NAV_ITEMS}
      profileHref="/tailor/profile"
      settingsHref="/tailor/settings"
    >
      {children}
    </RoleShell>
  )
}
