import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"
import { getAuthSecret } from "@/lib/auth-secret"
import { extractBearerToken, verifyMobileToken } from "@/lib/mobile-auth"
import { getDashboardByRole, hasRoleAccess } from "@/lib/role-routes"

export async function proxy(request: NextRequest) {
  if (request.method === "OPTIONS") {
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, Cache-Control, Pragma",
      },
    })
  }
  const secret = getAuthSecret()
  const token = await getToken({
    req: request,
    secret: secret || undefined,
  })

  let role = token?.role as string | undefined
  let roles = (token?.roles as string[] | undefined) || undefined
  let authenticated = Boolean(token)

  if (!authenticated && request.nextUrl.pathname.startsWith("/api/")) {
    const bearer = extractBearerToken(request.headers.get("authorization"))
    if (bearer && secret) {
      const mobileUser = await verifyMobileToken(bearer, secret)
      if (mobileUser) {
        authenticated = true
        role = mobileUser.role
        roles = mobileUser.roles
      }
    }
  }

  const pathname = request.nextUrl.pathname
  const protectedPrefixes = [
    "/admin",
    "/accountant",
    "/customer-care",
    "/tailor",
    "/customer",
    "/api/admin",
    "/api/accountant",
    "/api/customer-care",
    "/api/tailor",
    "/api/customer",
  ]
  const requiresAuthMatch = protectedPrefixes.some((p) => pathname.startsWith(p))
  if (!requiresAuthMatch) {
    return NextResponse.next()
  }

  if (!authenticated) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("callbackUrl", `${request.nextUrl.pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(loginUrl)
  }

  const checks: Array<{ prefix: string; required: "ADMIN" | "ACCOUNTANT" | "CUSTOMER_CARE" | "TAILOR" | "CUSTOMER" }> = [
    { prefix: "/admin", required: "ADMIN" },
    { prefix: "/api/admin", required: "ADMIN" },
    { prefix: "/accountant", required: "ACCOUNTANT" },
    { prefix: "/api/accountant", required: "ACCOUNTANT" },
    { prefix: "/customer-care", required: "CUSTOMER_CARE" },
    { prefix: "/api/customer-care", required: "CUSTOMER_CARE" },
    { prefix: "/tailor", required: "TAILOR" },
    { prefix: "/api/tailor", required: "TAILOR" },
    { prefix: "/customer", required: "CUSTOMER" },
    { prefix: "/api/customer", required: "CUSTOMER" },
  ]

  for (const check of checks) {
    if (pathname.startsWith(check.prefix)) {
      if (!hasRoleAccess(role, check.required, roles)) {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 })
        }
        return NextResponse.redirect(new URL(getDashboardByRole(role), request.url))
      }
      break
    }
  }

  const response = NextResponse.next()
  response.headers.set("X-Robots-Tag", "noindex, nofollow")
  return response
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/accountant/:path*",
    "/customer-care/:path*",
    "/tailor/:path*",
    "/customer/:path*",
    "/api/:path*",
  ],
}
