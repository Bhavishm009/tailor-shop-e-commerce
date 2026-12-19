"use client"

import type React from "react"
import { AlertTriangle, Headphones, MessageSquare, Package } from "lucide-react"
import { RoleShell, type RoleNavItem } from "@/components/role-shell"

const NAV_ITEMS: RoleNavItem[] = [
  { href: "/customer-care/dashboard", label: "Care Overview", icon: Headphones, permissionModule: "dashboard" },
  { href: "/customer-care/chats", label: "Order Chats", icon: MessageSquare, permissionModule: "chats" },
  { href: "/customer-care/complaints", label: "Complaints & Returns", icon: AlertTriangle, permissionModule: "complaints" },
  { href: "/customer-care/orders", label: "Order Lookup", icon: Package, permissionModule: "custom_orders" },
]

export default function CustomerCareLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      requiredRole="CUSTOMER_CARE"
      portalTitle="Customer Care Desk"
      navItems={NAV_ITEMS}
      profileHref="/customer-care/dashboard"
    >
      {children}
    </RoleShell>
  )
}
