"use client"

import type React from "react"
import { Home, Package, Ruler, Scissors, User } from "lucide-react"
import { RoleShell, type RoleNavItem } from "@/components/role-shell"

const NAV_ITEMS: RoleNavItem[] = [
  { href: "/customer/dashboard", label: "Dashboard", icon: Home, permissionModule: "dashboard" },
  { href: "/customer/profile", label: "Profile", icon: User, permissionModule: "settings" },
  { href: "/customer/measurements", label: "Measurements", icon: Ruler, permissionModule: "measurements" },
  { href: "/customer/orders/custom", label: "Custom Stitching", icon: Scissors, permissionModule: "custom_orders" },
  { href: "/customer/orders", label: "My Orders", icon: Package, permissionModule: "ready_made_orders" },
]

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      requiredRole="CUSTOMER"
      portalTitle="Client Portal"
      navItems={NAV_ITEMS}
      profileHref="/customer/profile"
      settingsHref="/customer/settings"
    >
      {children}
    </RoleShell>
  )
}
