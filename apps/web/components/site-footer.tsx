"use client"

import Link from "next/link"
import { Mail, Phone, MapPin } from "lucide-react"
import { useI18n } from "@/components/i18n-provider"
import { BrandMark } from "@/components/brand-logo"
import { useSiteAppearance } from "@/components/providers"

export function SiteFooter() {
  const { dictionary } = useI18n()
  const appearance = useSiteAppearance()
  const brand = appearance.brandName || "TailorHub"

  return (
    <footer className="mt-16 border-t border-border/75 bg-secondary/35 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:gap-10 lg:px-8">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <p className="font-display text-xl font-semibold tracking-tight">{brand}</p>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">{dictionary.footer.description}</p>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {dictionary.footer.explore}
          </p>
          <div className="space-y-2.5 text-sm">
            <Link href="/products" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.navbar.products}
            </Link>
            <Link href="/custom-stitching" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.navbar.customStitching}
            </Link>
            <Link href="/features" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.navbar.features}
            </Link>
            <Link href="/blog" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.navbar.blog}
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {dictionary.footer.company}
          </p>
          <div className="space-y-2.5 text-sm">
            <Link href="/login" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.navbar.signIn}
            </Link>
            <Link href="/signup" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.footer.createAccount}
            </Link>
            <Link href="/notifications" className="block text-foreground/85 transition-colors hover:text-accent">
              {dictionary.footer.notifications}
            </Link>
            <a href="/api/app-release/download" className="block font-medium text-accent transition-colors hover:underline">
              Download Android App (.apk)
            </a>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {dictionary.footer.contact}
          </p>
          <div className="space-y-2.5 text-sm text-muted-foreground">
            <p className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-accent" />
              <span>support@tailorhub.com</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-accent" />
              <span>+1 (800) 555-0148</span>
            </p>
            <p className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-accent" />
              <span>New York, United States</span>
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-border/70">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            © {new Date().getFullYear()} {brand}. {dictionary.footer.rights}
          </p>
          <p>{dictionary.footer.tagline}</p>
        </div>
      </div>
    </footer>
  )
}
