"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { useCart } from "@/components/cart-provider"
import { ThemeToggle } from "@/components/theme-toggle"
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
  const [query, setQuery] = useState("")
  const headerRef = useRef<HTMLElement | null>(null)
  const { dictionary } = useI18n()
  const appearance = useSiteAppearance()

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMobileOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false)
      }
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [mobileOpen])

  const navLinks = [
    { href: "/features", label: dictionary.navbar.features },
    { href: "/blog", label: dictionary.navbar.blog },
    { href: "/products", label: dictionary.navbar.products },
    { href: "/custom-stitching", label: dictionary.navbar.customStitching },
  ]

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedQuery = query.trim()
    setMobileOpen(false)
    if (!trimmedQuery) {
      router.push("/search")
      return
    }
    router.push(`/search?q=${encodeURIComponent(trimmedQuery)}`)
  }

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
        className="fixed inset-x-0 top-0 z-[70] border-b border-border/75 bg-background/88 backdrop-blur-xl supports-[backdrop-filter]:bg-background/78"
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

            <form onSubmit={onSearch} className="hidden flex-1 items-center gap-2 md:flex md:max-w-xs lg:max-w-sm">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={dictionary.navbar.searchPlaceholder}
                  aria-label={dictionary.navbar.searchPlaceholder}
                  className="pl-9"
                />
              </div>
              <Button type="submit" variant="outline" size="sm" className="hidden xl:inline-flex">
                {dictionary.navbar.searchButton}
              </Button>
            </form>

            <div className="flex items-center gap-1.5 sm:gap-2">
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
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Toggle navigation menu"
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>
          </div>

          {mobileOpen && (
            <div className="mt-3 space-y-4 rounded-xl border border-border bg-card p-4 shadow-md lg:hidden">
              <form onSubmit={onSearch} className="flex items-center gap-2 md:hidden">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={dictionary.navbar.searchPlaceholder}
                    aria-label={dictionary.navbar.searchPlaceholder}
                    className="pl-9"
                  />
                </div>
                <Button type="submit" variant="outline">
                  {dictionary.navbar.goButton}
                </Button>
              </form>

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
      <div aria-hidden className="h-[57px]" />
    </>
  )
}
