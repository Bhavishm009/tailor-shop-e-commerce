import type { NextAuthOptions } from "next-auth"
import NextAuth from "next-auth"
import { getServerSession } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import GoogleProvider from "next-auth/providers/google"
import FacebookProvider from "next-auth/providers/facebook"
import { db } from "@/lib/db"
import { verifyAndConsumeLoginOtp } from "@/lib/otp-store"
import { generateSystemPasswordHash, verifyPassword } from "@/lib/auth-utils"
import { consumePasskeyLoginToken } from "@/lib/passkey-login-store"
import { getAuthSecret } from "@/lib/auth-secret"
import { ALL_ROLES, normalizeUserRoles, type AppRole } from "@/lib/role-routes"
import { getUserOtpTargetKey, resolveUserByIdentifier } from "@/lib/user-lookup"

export const authOptions: NextAuthOptions = {
  secret: getAuthSecret() || undefined,
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, account }) {
      if (!account) return false

      if (account.provider === "credentials" || account.provider === "password" || account.provider === "passkey") {
        return true
      }

      const email = user.email?.trim().toLowerCase()
      if (!email) return false

      let existing = await db.user.findUnique({
        where: { email },
      })

      if (!existing) {
        const hashedPassword = await generateSystemPasswordHash()
        existing = await db.user.create({
          data: {
            email,
            name: user.name || email.split("@")[0],
            password: hashedPassword,
            role: "CUSTOMER",
            roles: ["CUSTOMER"],
            profileImage: user.image || null,
          },
        })
      } else if (user.image && !existing.profileImage) {
        existing = await db.user.update({
          where: { id: existing.id },
          data: {
            profileImage: user.image,
          },
        })
      }

      ;(user as any).id = existing.id
      ;(user as any).role = existing.role
      ;(user as any).roles = normalizeUserRoles(existing.role, existing.roles)
      ;(user as any).tenantId = existing.tenantId || null
      return true
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = (user as any).role
        token.roles = normalizeUserRoles((user as any).role, (user as any).roles)
        token.tenantId = (user as any).tenantId ?? null
        token.tenantName = (user as any).tenantName ?? null
        token.picture = (user as any).image || null
      }

      if (
        (!token.id || !token.role || !Array.isArray(token.roles) || token.roles.length === 0 || !ALL_ROLES.includes(token.role as AppRole)) &&
        token.email
      ) {
        const existing = await db.user.findUnique({
          where: { email: token.email.trim().toLowerCase() },
          select: {
            id: true,
            role: true,
            roles: true,
            tenantId: true,
            profileImage: true,
            tenant: { select: { name: true } },
          },
        })
        if (existing) {
          token.id = existing.id
          token.role = existing.role
          token.roles = normalizeUserRoles(existing.role, existing.roles)
          token.tenantId = existing.tenantId || null
          token.tenantName = existing.tenant?.name || null
          token.picture = existing.profileImage || token.picture || null
        }
      }

      return token
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as AppRole
        session.user.roles = normalizeUserRoles(token.role as string, token.roles as string[] | undefined)
        session.user.tenantId = (token.tenantId as string | null | undefined) || null
        session.user.tenantName = (token.tenantName as string | null | undefined) || null
        session.user.image = (token.picture as string | null | undefined) || null
      }
      return session
    },
  },
  providers: [
    CredentialsProvider({
      id: "password",
      name: "password",
      credentials: {
        email: { label: "Mobile or Email", type: "text" },
        identifier: { label: "Mobile or Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const identifier =
          (typeof credentials?.identifier === "string" && credentials.identifier.trim()) ||
          (typeof credentials?.email === "string" && credentials.email.trim()) ||
          ""
        const password = credentials?.password

        if (!identifier || typeof password !== "string" || !password) {
          return null
        }

        const user = await resolveUserByIdentifier(identifier)

        if (!user || !user.password) {
          return null
        }

        const valid = await verifyPassword(password, user.password)
        if (!valid) {
          return null
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email || user.phone || user.id,
          image: user.profileImage,
          role: user.role,
          roles: normalizeUserRoles(user.role, user.roles),
          tenantId: user.tenantId,
        }
      },
    }),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Mobile or Email", type: "text" },
        identifier: { label: "Mobile or Email", type: "text" },
        otp: { label: "OTP", type: "text" },
      },
      async authorize(credentials) {
        const identifier =
          (typeof credentials?.identifier === "string" && credentials.identifier.trim()) ||
          (typeof credentials?.email === "string" && credentials.email.trim()) ||
          ""
        const otp = credentials?.otp

        if (!identifier || typeof otp !== "string") {
          return null
        }

        const user = await resolveUserByIdentifier(identifier)

        if (!user) {
          return null
        }

        const otpKey = getUserOtpTargetKey(user)
        const otpOk =
          (await verifyAndConsumeLoginOtp(otpKey, otp.trim())) ||
          (user.email ? await verifyAndConsumeLoginOtp(user.email, otp.trim()) : false)
        if (!otpOk) {
          return null
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email || user.phone || user.id,
          image: user.profileImage,
          role: user.role,
          roles: normalizeUserRoles(user.role, user.roles),
          tenantId: user.tenantId,
        }
      },
    }),
    CredentialsProvider({
      id: "passkey",
      name: "passkey",
      credentials: {
        loginToken: { label: "Passkey Login Token", type: "text" },
      },
      async authorize(credentials) {
        const loginToken = credentials?.loginToken
        if (typeof loginToken !== "string") {
          return null
        }

        const tokenRecord = consumePasskeyLoginToken(loginToken.trim())
        if (!tokenRecord) {
          return null
        }

        const user = await db.user.findUnique({
          where: { id: tokenRecord.userId },
        })

        if (!user) {
          return null
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email || user.phone || user.id,
          image: user.profileImage,
          role: user.role,
          roles: normalizeUserRoles(user.role, user.roles),
          tenantId: user.tenantId,
        }
      },
    }),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
    ...(process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET
      ? [
          FacebookProvider({
            clientId: process.env.FACEBOOK_CLIENT_ID,
            clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
          }),
        ]
      : []),
  ],
}

const authHandler = NextAuth(authOptions)

export const handlers = {
  GET: authHandler,
  POST: authHandler,
}

export function auth() {
  return getServerSession(authOptions)
}
