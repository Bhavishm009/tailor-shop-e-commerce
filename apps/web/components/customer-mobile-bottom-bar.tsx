"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { Home, Scissors, ShoppingBag, Store, User } from "lucide-react"
import { useCart } from "@/components/cart-provider"
import { cn } from "@/lib/utils"

const HIDDEN_PREFIXES = ["/admin", "/tailor", "/accountant", "/customer-care"]

export function CustomerMobileBottomBar() {
  const pathname = usePathname() ?? "/"
  const { data: session } = useSession()
  const { count } = useCart()

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }
  if (session?.user && session.user.role !== "CUSTOMER") {
    return null
  }

  const accountHref = session?.user ? "/customer/orders" : "/login"

  const tabs = [
    { key: "home", href: "/", label: "Home", icon: Home, active: pathname === "/" },
    {
      key: "shop",
      href: "/products",
      label: "Shop",
      icon: Store,
      active: pathname.startsWith("/products") || pathname.startsWith("/search"),
    },
    {
      key: "custom",
      href: "/custom-stitching",
      label: "Custom",
      icon: Scissors,
      active: pathname.startsWith("/custom-stitching") || pathname.startsWith("/customer/orders/custom"),
    },
    {
      key: "bag",
      href: "/cart",
      label: "Bag",
      icon: ShoppingBag,
      badge: count,
      active: pathname.startsWith("/cart") || pathname.startsWith("/wishlist") || pathname.startsWith("/customer/products"),
    },
    {
      key: "account",
      href: accountHref,
      label: session?.user ? "Account" : "Sign In",
      icon: User,
      active:
        (!session?.user && (pathname.startsWith("/login") || pathname.startsWith("/signup"))) ||
        (pathname.startsWith("/customer/orders") && !pathname.startsWith("/customer/orders/custom")) ||
        pathname.startsWith("/customer/profile") ||
        pathname.startsWith("/customer/measurements") ||
        pathname.startsWith("/customer/settings") ||
        pathname.startsWith("/customer/dashboard"),
    },
  ]

  const activeIndex = tabs.findIndex((tab) => tab.active)

  return (
    <>
      <div aria-hidden className="h-24 md:hidden" />
      <nav
        aria-label="Customer mobile navigation"
        className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[80] md:hidden"
      >
        <div className="pointer-events-auto mx-auto max-w-md rounded-3xl border border-white/50 bg-card/75 p-1.5 shadow-2xl backdrop-blur-2xl supports-[backdrop-filter]:bg-card/68 dark:border-white/15 dark:bg-card/72">
          <div className="relative grid grid-cols-5 items-center">
            <span
              aria-hidden
              style={{
                transform: activeIndex >= 0 ? `translateX(${activeIndex * 100}%)` : "translateX(0%)",
              }}
              className={cn(
                "pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-2xl bg-sidebar-accent shadow-xs transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                activeIndex >= 0 ? "opacity-100" : "opacity-0",
              )}
            />
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <Link
                  key={tab.key}
                  href={tab.href}
                  className={cn(
                    "relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] transition-colors duration-200 active:scale-95",
                    tab.active
                      ? "font-semibold text-sidebar-accent-foreground"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )}
                >
                  <div className="relative">
                    <Icon
                      className={cn(
                        "h-4 w-4 transition-transform duration-200 ease-out",
                        tab.active ? "-translate-y-0.5 scale-110" : "scale-100",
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
