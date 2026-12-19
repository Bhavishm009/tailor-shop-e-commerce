"use client"

import type React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import { LogOut, Package, Ruler, Scissors, Settings, ShoppingBag, User } from "lucide-react"
import { GlobalNavbar } from "@/components/global-navbar"
import { SiteFooter } from "@/components/site-footer"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/hooks/use-auth"
import { cn } from "@/lib/utils"

const ACCOUNT_TABS = [
  { href: "/customer/orders", label: "Orders & Tracking", icon: Package, exact: false },
  { href: "/customer/orders/custom", label: "Custom Stitching", icon: Scissors, exact: false },
  { href: "/customer/measurements", label: "Measurements", icon: Ruler, exact: false },
  { href: "/customer/products", label: "Checkout", icon: ShoppingBag, exact: false },
  { href: "/customer/profile", label: "Profile & Addresses", icon: User, exact: false },
  { href: "/customer/settings", label: "Preferences", icon: Settings, exact: false },
]

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? ""
  const { session, isLoading } = useAuth("CUSTOMER")

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <GlobalNavbar />

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="space-y-4 py-6">
            <Skeleton className="h-10 w-64 rounded-xl" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
            </div>
          </div>
        ) : !session ? null : (
          <div className="space-y-5">
            {/* Clean Customer Account Strip (Replaces Admin-Style Sidebar Dashboard) */}
            <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent">My Account</p>
                <h1 className="truncate font-display text-2xl font-semibold text-foreground">
                  {session.user.name || "Customer Account"}
                </h1>
                <p className="truncate text-xs text-muted-foreground">{session.user.email}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="self-start sm:self-auto"
              >
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
                Sign Out
              </Button>
            </div>

            <nav aria-label="Account sections" className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {ACCOUNT_TABS.map((tab) => {
                const Icon = tab.icon
                const isCustomOrders = pathname.startsWith("/customer/orders/custom")
                const active =
                  tab.href === "/customer/orders"
                    ? (pathname === "/customer/orders" || pathname.startsWith("/customer/orders/")) && !isCustomOrders
                    : pathname === tab.href || pathname.startsWith(`${tab.href}/`)
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </Link>
                )
              })}
            </nav>

            <div className="pb-6">{children}</div>
          </div>
        )}
      </div>

      <SiteFooter />
    </div>
  )
}
