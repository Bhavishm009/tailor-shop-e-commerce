"use client"

import type React from "react"
import {
  BarChart3,
  Bell,
  FileText,
  KeyRound,
  MessageSquare,
  Package,
  Scissors,
  Settings,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from "lucide-react"
import { RoleShell, type RoleNavItem } from "@/components/role-shell"

const NAV_ITEMS: RoleNavItem[] = [
  // 1. Core Business Operations
  { href: "/admin/dashboard", label: "Dashboard", icon: BarChart3, permissionModule: "dashboard" },
  { href: "/admin/custom-orders", label: "Custom Orders", icon: Scissors, permissionModule: "custom_orders" },
  { href: "/admin/ready-made-orders", label: "Ready-Made Orders", icon: Package, permissionModule: "ready_made_orders" },
  { href: "/admin/chats", label: "Order Chats", icon: MessageSquare, permissionModule: "chats" },
  { href: "/admin/users", label: "Customers", icon: Users, permissionModule: "users" },
  { href: "/admin/tailor-accounts", label: "Tailor Accounts", icon: Wallet, permissionModule: "tailor_payouts" },
  // 2. Studio & Product Catalog
  { href: "/admin/stitching-services", label: "Stitching Services", icon: Scissors, permissionModule: "stitching_services" },
  { href: "/admin/fabrics", label: "Fabrics", icon: Package, permissionModule: "fabrics" },
  { href: "/admin/products", label: "Products", icon: Package, permissionModule: "products" },
  { href: "/admin/product-masters", label: "Product Masters", icon: Settings, permissionModule: "products" },
  // 3. Team, Content & Settings
  { href: "/admin/roles", label: "Business Users & Tailors", icon: ShieldCheck, permissionModule: "roles_permissions" },
  { href: "/admin/permissions", label: "Permissions Matrix", icon: KeyRound, permissionModule: "roles_permissions" },
  { href: "/admin/reviews", label: "Reviews", icon: Star, permissionModule: "reviews" },
  { href: "/admin/blogs", label: "Blogs", icon: FileText, permissionModule: "blogs" },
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
