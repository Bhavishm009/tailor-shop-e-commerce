import type { DefaultSession } from "next-auth"
import type { AppRole } from "@/lib/role-routes"

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string
      role: AppRole
      roles?: AppRole[]
      tenantId?: string | null
      tenantName?: string | null
    }
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string
    role?: AppRole
    roles?: AppRole[]
    tenantId?: string | null
    tenantName?: string | null
    picture?: string | null
  }
}
