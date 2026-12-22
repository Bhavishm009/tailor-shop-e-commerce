"use client"

import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { getDashboardByRole, hasRoleAccess, type AppRole } from "@/lib/role-routes"

export function useAuth(requiredRole?: AppRole | AppRole[]) {
  const { data: session, status } = useSession()
  const router = useRouter()

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login")
    }

    if (
      status === "authenticated" &&
      requiredRole &&
      !hasRoleAccess(session?.user?.role, requiredRole, session?.user?.roles)
    ) {
      router.push(getDashboardByRole(session?.user?.role))
    }
  }, [status, session, requiredRole, router])

  return { session, isLoading: status === "loading", isAuthenticated: status === "authenticated" }
}
