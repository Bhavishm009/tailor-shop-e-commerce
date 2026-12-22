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
      featured: true,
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

  return (
    <>
      <div aria-hidden className="h-24" />
      <nav
        aria-label="Customer bottom navigation"
        className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[80]"
      >
        <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-1 rounded-3xl border border-white/50 bg-card/75 px-2 py-1.5 shadow-2xl backdrop-blur-2xl supports-[backdrop-filter]:bg-card/68 dark:border-white/15 dark:bg-card/72">
          {tabs.map((tab) => {
            const Icon = tab.icon
            if (tab.featured) {
              return (
                <Link
                  key={tab.key}
                  href={tab.href}
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-transform active:scale-95",
                    tab.active
                      ? "bg-accent text-accent-foreground shadow-sm"
                      : "bg-primary text-primary-foreground shadow-sm",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </Link>
              )
            }

            return (
              <Link
                key={tab.key}
                href={tab.href}
                className={cn(
                  "relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors",
                  tab.active
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <div className="relative">
                  <Icon className="h-4 w-4" />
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
      </nav>
    </>
  )
}
