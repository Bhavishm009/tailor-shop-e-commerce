"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useCart } from "@/components/cart-provider"
import { ThemeToggle } from "@/components/theme-toggle"
import { GlobalQrScannerButton } from "@/components/global-qr-scanner"
import { SmartSearchInput } from "@/components/smart-search-input"
import { Heart, Menu, Search, ShoppingCart, X } from "lucide-react"
import { getDashboardByRole } from "@/lib/role-routes"
import { useI18n } from "@/components/i18n-provider"
import { BrandMark } from "@/components/brand-logo"
import { useSiteAppearance } from "@/components/providers"
import { cn } from "@/lib/utils"

export function GlobalNavbar() {
  const router = useRouter()
  const pathname = usePathname() ?? "/"
  const { data: session } = useSession()
  const { count, wishlistCount } = useCart()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [query, setQuery] = useState("")
  const headerRef = useRef<HTMLElement | null>(null)
  const { dictionary } = useI18n()
  const appearance = useSiteAppearance()

  useEffect(() => {
    setMobileOpen(false)
    setMobileSearchOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen && !mobileSearchOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMobileOpen(false)
        setMobileSearchOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false)
        setMobileSearchOpen(false)
      }
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [mobileOpen, mobileSearchOpen])

  const navLinks = [
    { href: "/features", label: dictionary.navbar.features },
    { href: "/blog", label: dictionary.navbar.blog },
    { href: "/products", label: dictionary.navbar.products },
    { href: "/custom-stitching", label: dictionary.navbar.customStitching },
  ]

  return (
    <>
      {mobileOpen ? (
        <div
          aria-hidden
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 top-[57px] z-[65] bg-black/25 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}
      <header
        ref={headerRef}
        className="fixed inset-x-0 top-0 z-[70] border-b border-border/75 bg-background/88 backdrop-blur-xl supports-[backdrop-filter]:bg-background/78 print:hidden"
      >
        <div className="mx-auto max-w-7xl px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 lg:gap-4">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <BrandMark />
              <span className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
                {appearance.brandName || "TailorHub"}
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex xl:gap-2">
              {navLinks.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    className={cn(
                      "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </nav>

            <div className="hidden flex-1 md:block md:max-w-xs lg:max-w-sm">
              <SmartSearchInput
                value={query}
                onValueChange={setQuery}
                placeholder={dictionary.navbar.searchPlaceholder}
                buttonLabel={dictionary.navbar.searchButton}
                submitButtonClassName="hidden xl:inline-flex"
              />
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant={mobileSearchOpen ? "default" : "outline"}
                size="icon"
                className="md:hidden"
                onClick={() => {
                  setMobileOpen(false)
                  setMobileSearchOpen((prev) => !prev)
                }}
                aria-label="Search products and services"
                aria-expanded={mobileSearchOpen}
              >
                {mobileSearchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
              </Button>
              <Button variant="outline" size="icon" asChild className="relative">
                <Link href="/cart" aria-label={`${dictionary.navbar.cart} (${count})`}>
                  <ShoppingCart className="h-4 w-4" />
                  {count > 0 ? (
                    <Badge className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center px-1 text-[10px]">
                      {count}
                    </Badge>
                  ) : null}
                </Link>
              </Button>

              <Button variant="outline" size="icon" asChild className="relative">
                <Link href="/wishlist" aria-label={`${dictionary.navbar.wishlist} (${wishlistCount})`}>
                  <Heart className="h-4 w-4" />
                  {wishlistCount > 0 ? (
                    <Badge className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center px-1 text-[10px]">
                      {wishlistCount}
                    </Badge>
                  ) : null}
                </Link>
              </Button>

              <ThemeToggle />
              {session?.user ? <GlobalQrScannerButton userRole={session.user.role} /> : null}

              <div className="hidden items-center gap-2 lg:flex">
                {session?.user ? (
                  <Button
                    onClick={() => {
                      router.push(session.user.role === "CUSTOMER" ? "/customer/orders" : getDashboardByRole(session.user.role))
                    }}
                  >
                    {session.user.role === "CUSTOMER" ? "My Account" : dictionary.navbar.dashboard}
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" asChild>
                      <Link href="/login">{dictionary.navbar.signIn}</Link>
                    </Button>
                    <Button asChild>
                      <Link href="/signup">{dictionary.navbar.signUp}</Link>
                    </Button>
                  </>
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                className="lg:hidden"
                onClick={() => {
                  setMobileSearchOpen(false)
                  setMobileOpen((prev) => !prev)
                }}
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>
          </div>

          {mobileSearchOpen ? (
            <div className="mt-2.5 pb-1 md:hidden">
              <SmartSearchInput
                value={query}
                onValueChange={setQuery}
                onSubmitted={() => setMobileSearchOpen(false)}
                autoFocus
                placeholder={dictionary.navbar.searchPlaceholder}
                buttonLabel={dictionary.navbar.goButton}
              />
            </div>
          ) : null}

          {mobileOpen && (
            <div className="mt-3 space-y-4 rounded-xl border border-border bg-card p-4 shadow-md lg:hidden">
              <div className="md:hidden">
                <SmartSearchInput
                  value={query}
                  onValueChange={setQuery}
                  onSubmitted={() => setMobileOpen(false)}
                  placeholder={dictionary.navbar.searchPlaceholder}
                  buttonLabel={dictionary.navbar.goButton}
                />
              </div>

              <nav aria-label="Mobile navigation" className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {navLinks.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active ? "bg-secondary text-foreground" : "text-foreground/85 hover:bg-secondary/60",
                      )}
                    >
                      {item.label}
                    </Link>
                  )
                })}
              </nav>

              {session?.user ? (
                <Button
                  className="w-full"
                  onClick={() => {
                    setMobileOpen(false)
                    router.push(session.user.role === "CUSTOMER" ? "/customer/orders" : getDashboardByRole(session.user.role))
                  }}
                >
                  {session.user.role === "CUSTOMER" ? "My Account" : dictionary.navbar.dashboard}
                </Button>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="outline" asChild onClick={() => setMobileOpen(false)}>
                    <Link href="/login">{dictionary.navbar.signIn}</Link>
                  </Button>
                  <Button asChild onClick={() => setMobileOpen(false)}>
                    <Link href="/signup">{dictionary.navbar.signUp}</Link>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
      <div aria-hidden className="h-[57px] print:hidden" />
    </>
  )
}
