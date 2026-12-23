import type React from "react"
import type { Metadata, Viewport } from "next"
import Script from "next/script"
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Providers } from "@/components/providers"
import { NotificationPermissionPrompt } from "@/components/notification-permission-prompt"
import { PWARegister } from "@/components/pwa-register"
import { PwaInstallPrompt } from "@/components/pwa-install-prompt"
import { CustomerMobileBottomBar } from "@/components/customer-mobile-bottom-bar"
import { PersistentPublicNavbar } from "@/components/persistent-public-navbar"
import { PushAutoSync } from "@/components/push-auto-sync"
import { getServerLanguage } from "@/lib/i18n-server"
import { buildAppearanceCss } from "@/lib/appearance"
import { getSiteAppearance } from "@/lib/appearance-server"
import { getSiteUrl } from "@/lib/site-url"
import "./globals.css"

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans-loaded",
  display: "swap",
})

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-loaded",
  display: "swap",
})

export async function generateMetadata(): Promise<Metadata> {
  const appearance = await getSiteAppearance()
  const brand = appearance.brandName || "TailorHub"
  const tagline = appearance.tagline || "Custom Stitching & Premium Ready-Made Fashion"

  return {
    metadataBase: new URL(getSiteUrl()),
    title: {
      default: `${brand} | ${tagline}`,
      template: `%s | ${brand}`,
    },
    description:
      `${brand} offers custom stitching, expert tailoring, and premium ready-made clothing with fast delivery, secure checkout, and real-time order tracking.`,
    applicationName: brand,
    referrer: "origin-when-cross-origin",
    keywords: [
      "tailor",
      "custom stitching",
      "ready-made clothing",
      "tailoring service",
      "fashion ecommerce",
      "tailorhub",
      "online boutique",
      "clothing alterations",
    ],
    authors: [{ name: brand }],
    creator: brand,
    publisher: brand,
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    category: "fashion",
    alternates: {
      canonical: "/",
      languages: {
        "en-IN": "/?lang=en",
        "hi-IN": "/?lang=hi",
        "mr-IN": "/?lang=mr",
        "bn-IN": "/?lang=bn",
        "ta-IN": "/?lang=ta",
        "te-IN": "/?lang=te",
        "gu-IN": "/?lang=gu",
        "kn-IN": "/?lang=kn",
        "ml-IN": "/?lang=ml",
        "pa-IN": "/?lang=pa",
        "x-default": "/",
      },
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      title: `${brand} | ${tagline}`,
      description:
        `Book custom stitching and shop premium ready-made clothing with ${brand}. Experience expert craftsmanship and modern ecommerce convenience.`,
      type: "website",
      siteName: brand,
      url: "/",
      locale: "en_US",
      alternateLocale: ["hi_IN", "mr_IN", "bn_IN", "ta_IN", "te_IN", "gu_IN", "kn_IN", "ml_IN", "pa_IN"],
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${brand} custom stitching and ready-made fashion`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${brand} | ${tagline}`,
      description:
        `Custom tailoring and ready-made fashion in one place. ${brand} helps you get the perfect fit with a seamless online experience.`,
      images: ["/twitter-image"],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: brand,
    },
    icons: appearance.logoUrl
      ? {
          icon: [{ url: appearance.logoUrl }],
          shortcut: [appearance.logoUrl],
          apple: [{ url: appearance.logoUrl }],
        }
      : {
          icon: [
            { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
            { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
            { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
          ],
          shortcut: ["/favicon-32x32.png"],
          apple: [
            { url: "/apple-touch-icon-120x120.png", sizes: "120x120" },
            { url: "/apple-touch-icon-152x152.png", sizes: "152x152" },
            { url: "/apple-touch-icon-167x167.png", sizes: "167x167" },
            { url: "/apple-touch-icon-180x180.png", sizes: "180x180" },
          ],
        },
  }
}

export async function generateViewport(): Promise<Viewport> {
  const appearance = await getSiteAppearance()
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: appearance.backgroundColor || "#F8F8FA",
    colorScheme: "light dark",
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [lang, appearance] = await Promise.all([getServerLanguage(), getSiteAppearance()])
  const siteUrl = getSiteUrl()
  const appearanceCss = buildAppearanceCss(appearance)
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: appearance.brandName,
    description: appearance.tagline,
    url: siteUrl,
    logo: appearance.logoUrl || `${siteUrl}/android-512x512.png`,
  }
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: appearance.brandName,
    url: siteUrl,
    inLanguage: ["en-IN", "hi-IN", "mr-IN", "bn-IN", "ta-IN", "te-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN"],
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  }
  const pwaThemeSyncScript = `try{var t=localStorage.getItem("theme");var d=t==="dark"||((!t||t==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.remove("light","dark");r.classList.add(d?"dark":"light");var c=d?"#0C0C0E":${JSON.stringify(appearance.backgroundColor || "#F8F8FA")};r.style.backgroundColor=c;r.style.colorScheme=d?"dark":"light";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c);});}catch(e){}`
  return (
    <html
      lang={lang}
      suppressHydrationWarning
      data-card-style={appearance.cardStyle}
      data-button-style={appearance.buttonStyle}
      data-table-style={appearance.tableStyle}
      className={`${plusJakartaSans.variable} ${cormorantGaramond.variable}`}
    >
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="preconnect" href="https://ik.imagekit.io" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://ik.imagekit.io" />
        <style id="site-appearance-vars" dangerouslySetInnerHTML={{ __html: appearanceCss }} />
      </head>
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd).replace(/</g, "\\u003c") }}
        />
        <Providers initialLanguage={lang} initialAppearance={appearance}>
          <PersistentPublicNavbar />
          <NotificationPermissionPrompt />
          {children}
          <CustomerMobileBottomBar />
          <PwaInstallPrompt />
          <PushAutoSync />
        </Providers>
        {process.env.VERCEL === "1" ? <Analytics /> : null}
        <PWARegister />
        <Script id="pwa-theme-sync" strategy="afterInteractive">
          {pwaThemeSyncScript}
        </Script>
      </body>
    </html>
  )
}
