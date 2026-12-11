"use client"

import type React from "react"
import {
  BarChart3,
  Bell,
  FileText,
  KeyRound,
  MessageSquare,
  Package,
  Palette,
  Scissors,
  Settings,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from "lucide-react"
import { RoleShell, type RoleNavItem } from "@/components/role-shell"

const NAV_ITEMS: RoleNavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: BarChart3, permissionModule: "dashboard" },
  { href: "/admin/users", label: "Users", icon: Users, permissionModule: "users" },
  { href: "/admin/roles", label: "Roles & Staff", icon: ShieldCheck, permissionModule: "roles_permissions" },
  { href: "/admin/permissions", label: "Permissions Matrix", icon: KeyRound, permissionModule: "roles_permissions" },
  { href: "/admin/appearance", label: "Theme & UI Customizer", icon: Palette, permissionModule: "settings" },
  { href: "/admin/tailors", label: "Tailors", icon: Scissors, permissionModule: "tailor_assignments" },
  { href: "/admin/products", label: "Products", icon: Package, permissionModule: "products" },
  { href: "/admin/product-masters", label: "Product Masters", icon: Settings, permissionModule: "products" },
  { href: "/admin/blogs", label: "Blogs", icon: FileText, permissionModule: "blogs" },
  { href: "/admin/ready-made-orders", label: "Ready-Made Orders", icon: Package, permissionModule: "ready_made_orders" },
  { href: "/admin/custom-orders", label: "Custom Orders", icon: Scissors, permissionModule: "custom_orders" },
  { href: "/admin/chats", label: "Order Chats", icon: MessageSquare, permissionModule: "chats" },
  { href: "/admin/tailor-accounts", label: "Tailor Accounts", icon: Wallet, permissionModule: "tailor_payouts" },
  { href: "/admin/stitching-services", label: "Stitching Services", icon: Scissors, permissionModule: "stitching_services" },
  { href: "/admin/fabrics", label: "Fabrics", icon: Package, permissionModule: "fabrics" },
  { href: "/admin/reviews", label: "Reviews", icon: Star, permissionModule: "reviews" },
  { href: "/admin/notifications", label: "Notifications", icon: Bell, permissionModule: "settings" },
  { href: "/admin/settings", label: "Settings", icon: Settings, permissionModule: "settings" },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      requiredRole="ADMIN"
      portalTitle="Admin Console"
      navItems={NAV_ITEMS}
      profileHref="/admin/profile"
      settingsHref="/admin/settings"
    >
      {children}
    </RoleShell>
  )
}
