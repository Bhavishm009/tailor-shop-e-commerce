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
  outputFileTracingRoot: workspaceRoot,
  turbopack: {
    root: workspaceRoot,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: imageRemotePatterns,
  },
}

export default nextConfig
