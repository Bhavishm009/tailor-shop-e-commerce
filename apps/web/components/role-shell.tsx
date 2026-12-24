"use client"

import type React from "react"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { signOut } from "next-auth/react"
import { LogOut, Menu, Settings, Store, User, X } from "lucide-react"
import { BrandMark } from "@/components/brand-logo"
import { useSiteAppearance } from "@/components/providers"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { NotificationsDropdown } from "@/components/notifications-dropdown"
import { ThemeToggle } from "@/components/theme-toggle"
import { FirstLoginPasswordPrompt } from "@/components/first-login-password-prompt"
import { GlobalQrScannerButton } from "@/components/global-qr-scanner"
import { MessageQueueBadge } from "@/components/admin/message-queue-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/hooks/use-auth"
import { useIsMobile } from "@/hooks/use-mobile"
import { usePermissions } from "@/hooks/use-permissions"
import { formatRolesLabel, getPortalsForRoles, normalizeUserRoles, type AppRole } from "@/lib/role-routes"

export type RoleNavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  permissionModule?: string
}

type RoleShellProps = {
  requiredRole: AppRole
  portalTitle: string
  navItems: RoleNavItem[]
  profileHref: string
  settingsHref?: string
  children: React.ReactNode
}

export function RoleShell({
  requiredRole,
  portalTitle,
  navItems,
  profileHref,
  settingsHref,
  children,
}: RoleShellProps) {
  const pathname = usePathname() ?? ""
  const router = useRouter()
  const appearance = useSiteAppearance()
  const { session, isLoading } = useAuth(requiredRole)
  const { permissions, can, loading: permsLoading } = usePermissions()

  useEffect(() => {
    const onRemoteSync = () => router.refresh()
    window.addEventListener("tailorhub:permissions-remote-sync", onRemoteSync)
    return () => window.removeEventListener("tailorhub:permissions-remote-sync", onRemoteSync)
  }, [router])

  const isMobile = useIsMobile()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [desktopOpen, setDesktopOpen] = useState(true)

  const activeNav = useMemo(
    () =>
      [...navItems]
        .sort((a, b) => b.href.length - a.href.length)
        .find((item) => pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`))),
    [navItems, pathname],
  )

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-background">
        <header className="fixed top-0 right-0 left-0 z-30 border-b border-border/80 bg-background/90 px-4 py-3 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-5 w-32" />
            </div>
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
        </header>
        <div className="flex min-h-dvh pt-14">
          <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 shrink-0 border-r border-border bg-sidebar p-4 md:block">
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          </aside>
          <main className="flex-1 p-6 md:pl-[calc(16rem+1.5rem)]">
            <Skeleton className="mb-4 h-8 w-56" />
            <div className="grid gap-4 sm:grid-cols-4">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
            </div>
          </main>
        </div>
      </div>
    )
  }

  if (!session) return null

  const userRole = session.user.role as AppRole
  const userRoles = normalizeUserRoles(userRole, session.user.roles)
  const portals = getPortalsForRoles(userRoles)
  const roleLabelText = formatRolesLabel(userRole, userRoles)
  const initials = (session.user.name || "T")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const toggleSidebar = () => {
    if (isMobile) {
      setMobileOpen((prev) => !prev)
      return
    }
    setDesktopOpen((prev) => !prev)
  }

  const visibleNavItems =
    permsLoading || Object.keys(permissions).length === 0
      ? navItems
      : navItems.filter(
          (item) =>
            !item.permissionModule ||
            (userRoles.includes("ADMIN") && item.permissionModule === "roles_permissions") ||
            can(item.permissionModule, "view"),
        )

  return (
    <div className="min-h-dvh bg-background">
      {isMobile && mobileOpen ? (
        <button
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs print:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        />
      ) : null}

      {/* Workspace Left Rail */}
      <aside
        className={`${
          isMobile
            ? `fixed inset-y-0 left-0 z-50 w-64 transform border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 ${
                mobileOpen ? "translate-x-0" : "-translate-x-full"
              }`
            : `fixed inset-y-0 left-0 z-40 hidden md:flex ${desktopOpen ? "w-60 border-r border-sidebar-border xl:w-64" : "w-0 border-r-0 pointer-events-none"} shrink-0 bg-sidebar text-sidebar-foreground transition-all duration-200`
        } flex flex-col overflow-hidden print:hidden`}
      >
        {/* Brand & Portal Workspace Box */}
        <div className="shrink-0 space-y-3 p-4 pb-2">
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5">
              <BrandMark size="sm" />
              <span className="text-lg font-semibold tracking-tight">{appearance.brandName || "TailorHub"}</span>
            </Link>
            {isMobile ? (
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X className="h-4 w-4" />
              </Button>
            ) : null}
          </div>

          <div className="space-y-2 rounded-xl border border-sidebar-border bg-card/60 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">{portalTitle}</p>
                <p className="truncate text-[11px] text-muted-foreground" title={roleLabelText}>
                  {roleLabelText}
                </p>
              </div>
              <Badge variant="outline" className="shrink-0 text-[10px] font-medium">
                Live
              </Badge>
            </div>
            {portals.length > 1 ? (
              <div className="flex flex-wrap gap-1 pt-1 border-t border-sidebar-border/60">
                {portals.map((portal) => {
                  const isCurrent = pathname.startsWith(portal.href.replace("/dashboard", ""))
                  return (
                    <Link
                      key={portal.href}
                      href={portal.href}
                      onClick={() => isMobile && setMobileOpen(false)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        isCurrent
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {portal.label}
                    </Link>
                  )
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Navigation Links */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          <nav className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon
              const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                    active
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                      : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-sidebar-accent-foreground" : ""}`} />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Bottom Storefront & Profile Strip */}
        <div className="shrink-0 space-y-2 border-t border-sidebar-border p-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent/50 hover:text-foreground"
          >
            <Store className="h-4 w-4 shrink-0" />
            <span>View Storefront</span>
          </Link>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-sidebar-border/80 bg-card/50 p-2.5">
            <Link href={profileHref} className="flex min-w-0 items-center gap-2.5">
              <Avatar className="size-8 border border-border">
                <AvatarImage src={session.user.image || ""} alt={session.user.name || "User"} />
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">{session.user.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{session.user.email}</p>
              </div>
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Logout"
              title="Logout"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut className="h-4 w-4 text-muted-foreground hover:text-destructive" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex min-h-dvh min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
          !isMobile && desktopOpen ? "md:pl-60 xl:pl-64" : "pl-0"
        } print:pl-0`}
      >
        <header
          className={`fixed top-0 right-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-xl transition-[left] duration-200 ${
            !isMobile && desktopOpen ? "left-0 md:left-60 xl:left-64" : "left-0"
          } print:hidden`}
        >
          <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={toggleSidebar}
                aria-label="Toggle navigation menu"
                className="shrink-0 cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <div className="flex min-w-0 items-center text-sm">
                <span className="truncate font-semibold text-foreground">{activeNav?.label || "Dashboard"}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <MessageQueueBadge userRole={userRole} />
              <GlobalQrScannerButton userRole={userRole} />
              <ThemeToggle />
              <NotificationsDropdown />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="cursor-pointer rounded-full focus:outline-none focus:ring-2 focus:ring-ring"
                    aria-label="Open profile menu"
                  >
                    <Avatar className="size-8 border border-border">
                      <AvatarImage src={session.user.image || ""} alt={session.user.name || "User"} />
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{session.user.name}</span>
                      <span className="text-xs text-muted-foreground">{session.user.email}</span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href={profileHref} className="cursor-pointer">
                      <User className="mr-2 h-4 w-4" />
                      Profile
                    </Link>
                  </DropdownMenuItem>
                  {settingsHref && (
                    <DropdownMenuItem asChild>
                      <Link href={settingsHref} className="cursor-pointer">
                        <Settings className="mr-2 h-4 w-4" />
                        Settings
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    className="cursor-pointer"
                    onClick={() => {
                      signOut({ callbackUrl: "/login" })
                    }}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 bg-background pt-14 print:pt-0">
          {(() => {
            if (permsLoading || Object.keys(permissions).length === 0) return children
            const requiredMod = activeNav?.permissionModule
            const isProtected =
              Boolean(requiredMod) &&
              !(userRole === "ADMIN" && requiredMod === "roles_permissions") &&
              !can(requiredMod!, "view")

            if (isProtected) {
              return (
                <div className="p-6 md:p-10">
                  <div className="mx-auto max-w-lg space-y-3 rounded-xl border border-border bg-card p-6">
                    <h1 className="text-xl font-semibold">Access Restricted</h1>
                    <p className="text-sm text-muted-foreground">
                      You do not have view permission for this module ({activeNav?.label}). Contact your administrator if you need access.
                    </p>
                    <Button type="button" variant="outline" asChild>
                      <Link href={navItems.find((item) => !item.permissionModule || can(item.permissionModule, "view"))?.href || "/"}>
                        Go Back
                      </Link>
                    </Button>
                  </div>
                </div>
              )
            }
            return children
          })()}
        </main>
      </div>
      <FirstLoginPasswordPrompt />
    </div>
  )
}
