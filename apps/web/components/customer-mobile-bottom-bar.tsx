"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { Home, Scissors, ShoppingBag, Store, User } from "lucide-react"
import { useCart } from "@/components/cart-provider"
import { getDashboardByRole } from "@/lib/role-routes"
import { cn } from "@/lib/utils"

const HIDDEN_PREFIXES = ["/admin", "/tailor", "/accountant", "/customer-care"]

export function CustomerMobileBottomBar() {
  const pathname = usePathname() ?? "/"
  const router = useRouter()
  const { data: session } = useSession()
  const { count } = useCart()
  const [pendingHref, setPendingHref] = useState<string | null>(null)

  useEffect(() => {
    setPendingHref(null)
  }, [pathname])

  const hidden = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))

  const isCustomer = !session?.user || session.user.role === "CUSTOMER"
  const accountHref = session?.user
    ? isCustomer
      ? "/customer/orders"
      : getDashboardByRole(session.user.role)
    : "/login"
  const accountLabel = session?.user ? (isCustomer ? "Account" : "Dashboard") : "Sign In"

  const tabs = useMemo(
    () => [
      { key: "home", href: "/", label: "Home", icon: Home },
      { key: "shop", href: "/products", label: "Shop", icon: Store },
      { key: "custom", href: "/custom-stitching", label: "Custom", icon: Scissors },
      { key: "bag", href: "/cart", label: "Bag", icon: ShoppingBag, badge: count },
      { key: "account", href: accountHref, label: accountLabel, icon: User },
    ],
    [accountHref, accountLabel, count],
  )

  useEffect(() => {
    if (hidden) return
    for (const tab of tabs) {
      router.prefetch(tab.href)
    }
  }, [hidden, router, tabs])

  if (hidden) {
    return null
  }

  const effectivePath = pendingHref ?? pathname
  const isTabActive = (key: string) => {
    if (key === "home") return effectivePath === "/"
    if (key === "shop") return effectivePath.startsWith("/products") || effectivePath.startsWith("/search")
    if (key === "custom") {
      return effectivePath.startsWith("/custom-stitching") || effectivePath.startsWith("/customer/orders/custom")
    }
    if (key === "bag") {
      return (
        effectivePath.startsWith("/cart") ||
        effectivePath.startsWith("/wishlist") ||
        effectivePath.startsWith("/customer/products")
      )
    }
    return (
      (!session?.user && (effectivePath.startsWith("/login") || effectivePath.startsWith("/signup"))) ||
      (effectivePath.startsWith("/customer/orders") && !effectivePath.startsWith("/customer/orders/custom")) ||
      effectivePath.startsWith("/customer/profile") ||
      effectivePath.startsWith("/customer/measurements") ||
      effectivePath.startsWith("/customer/settings") ||
      effectivePath.startsWith("/customer/dashboard")
    )
  }

  const activeIndex = tabs.findIndex((tab) => isTabActive(tab.key))

  return (
    <>
      <div aria-hidden className="h-24 lg:hidden" />
      <nav
        aria-label="Customer mobile navigation"
        className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[80] lg:hidden"
      >
        <div className="pointer-events-auto mx-auto max-w-md rounded-full border border-white/60 bg-card/82 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.12)] backdrop-blur-2xl supports-[backdrop-filter]:bg-card/72 dark:border-white/15 dark:bg-card/78">
          <div className="relative grid grid-cols-5 items-center">
            <span
              aria-hidden
              style={{
                transform: activeIndex >= 0 ? `translateX(${activeIndex * 100}%)` : "translateX(0%)",
              }}
              className={cn(
                "pointer-events-none absolute inset-y-0 left-0 w-1/5 p-0.5 transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
                activeIndex >= 0 ? "opacity-100" : "opacity-0",
              )}
            >
              <span className="block h-full w-full rounded-full bg-sidebar-accent shadow-xs ring-1 ring-accent/15" />
            </span>
            {tabs.map((tab) => {
              const Icon = tab.icon
              const active = isTabActive(tab.key)
              return (
                <Link
                  key={tab.key}
                  href={tab.href}
                  prefetch
                  onClick={() => {
                    if (tab.href !== pathname) {
                      setPendingHref(tab.href)
                    }
                  }}
                  className={cn(
                    "relative z-10 flex h-12 flex-col items-center justify-center gap-1 rounded-full text-[11px] leading-none transition-colors duration-200 active:scale-95",
                    active
                      ? "font-semibold text-sidebar-accent-foreground"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )}
                >
                  <div className="relative">
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px] transition-transform duration-200 ease-out",
                        active ? "-translate-y-0.5 scale-105" : "scale-100",
                      )}
                    />
                    {typeof tab.badge === "number" && tab.badge > 0 ? (
                      <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold text-accent-foreground">
                        {tab.badge > 99 ? "99+" : tab.badge}
                      </span>
                    ) : null}
                  </div>
                  <span>{tab.label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </nav>
    </>
  )
}
