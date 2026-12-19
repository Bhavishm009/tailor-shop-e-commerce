"use client"

import type React from "react"
import { BarChart3, Receipt, Wallet } from "lucide-react"
import { RoleShell, type RoleNavItem } from "@/components/role-shell"

const NAV_ITEMS: RoleNavItem[] = [
  { href: "/accountant/dashboard", label: "Financial Overview", icon: BarChart3, permissionModule: "dashboard" },
  { href: "/accountant/payouts", label: "Tailor Payouts", icon: Wallet, permissionModule: "tailor_payouts" },
]

export default function AccountantLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleShell
      requiredRole="ACCOUNTANT"
      portalTitle="Finance & Accounts"
      navItems={NAV_ITEMS}
      profileHref="/accountant/dashboard"
    >
      {children}
    </RoleShell>
  )
}
