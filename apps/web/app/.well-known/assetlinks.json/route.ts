import { NextResponse } from "next/server"

/**
 * Android Digital Asset Links for com.tailorhub.app deep linking.
 * Set ANDROID_APP_SHA256_CERT_FINGERPRINTS (comma-separated SHA-256 hex digests) in environment.
 */
export async function GET() {
  const raw = process.env.ANDROID_APP_SHA256_CERT_FINGERPRINTS || ""
  const fingerprints = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  if (fingerprints.length === 0) {
    return NextResponse.json([], {
      headers: {
        "Cache-Control": "public, max-age=3600",
      },
    })
  }

  return NextResponse.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.tailorhub.app",
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
      },
    },
  )
}
