import type { Prisma } from "@prisma/client"
import type { AppRole } from "@/lib/role-routes"

export function roleWhere(target: AppRole | AppRole[]): Prisma.UserWhereInput {
  const list = Array.isArray(target) ? target : [target]
  if (list.length === 1) {
    const single = list[0]
    return {
      OR: [{ role: single }, { roles: { has: single } }],
    }
  }
  return {
    OR: [{ role: { in: list } }, { roles: { hasSome: list } }],
  }
}
