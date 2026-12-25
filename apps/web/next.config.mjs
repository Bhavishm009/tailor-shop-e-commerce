import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const monorepoRoot = path.resolve(currentDir, "../..")
const workspaceRoot = fs.existsSync(path.join(monorepoRoot, "node_modules/next")) ? monorepoRoot : currentDir

/** @type {import('next').NextConfig} */
const imageKitUrlEndpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT
const imageRemotePatterns = []

if (imageKitUrlEndpoint) {
  const parsed = new URL(imageKitUrlEndpoint)
  imageRemotePatterns.push({
    protocol: parsed.protocol.replace(":", ""),
    hostname: parsed.hostname,
    pathname: "/**",
  })
}

const nextConfig = {
  poweredByHeader: false,
  compress: true,
  outputFileTracingRoot: workspaceRoot,
  outputFileTracingExcludes: {
    "/*": [
      "./public/downloads/*.apk",
      "public/downloads/*.apk",
      "**/public/downloads/*.apk",
      "../../TailorHub-release.apk",
      "../mobile/**/*",
      "../../apps/mobile/**/*",
      "**/*.apk",
    ],
    "next-server": [
      "./public/downloads/*.apk",
      "public/downloads/*.apk",
      "**/public/downloads/*.apk",
      "../../TailorHub-release.apk",
      "../mobile/**/*",
      "../../apps/mobile/**/*",
      "**/*.apk",
    ],
  },
  turbopack: {
    root: workspaceRoot,
  },
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "recharts",
      "@radix-ui/react-accordion",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@tiptap/react",
      "@tiptap/starter-kit",
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: imageRemotePatterns,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self)" },
        ],
      },
      {
        source: "/api/(.*)",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,PUT,PATCH,DELETE,OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization, X-Requested-With, Cache-Control, Pragma" },
        ],
      },
      {
        source: "/downloads/:file(.*\\.apk)",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: "attachment" },
          { key: "Cache-Control", value: "no-store, must-revalidate" },
        ],
      },
    ]
  },
}

export default nextConfig
