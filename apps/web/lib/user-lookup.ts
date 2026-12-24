import { db } from "@/lib/db"
import { normalizeIndianPhone, validateEmail, validateIndianMobile } from "@/lib/validation"

/**
 * Resolves a User by either Email address OR 10-digit Indian Mobile Number.
 */
export async function resolveUserByIdentifier(rawIdentifier: string) {
  const trimmed = rawIdentifier.trim()
  if (!trimmed) return null

  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase()
    if (!validateEmail(email)) return null
    return db.user.findUnique({ where: { email } })
  }

  const normalizedPhone = normalizeIndianPhone(trimmed)
  if (normalizedPhone && validateIndianMobile(normalizedPhone)) {
    const matches = await db.user.findMany({
      where: {
        OR: [
          { phone: normalizedPhone },
          { phone: `+91${normalizedPhone}` },
          { phone: `91${normalizedPhone}` },
          { phone: trimmed },
        ],
      },
      orderBy: { createdAt: "asc" },
      take: 2,
    })
    if (matches.length > 0) return matches[0]
  }

  return null
}

/**
 * Checks if either an optional email or a normalized phone already belongs to a User.
 */
export async function findExistingUserConflict(params: { email?: string | null; phone?: string | null }) {
  const email = params.email?.trim().toLowerCase() || ""
  const phone = params.phone ? normalizeIndianPhone(params.phone) : ""

  if (email) {
    const byEmail = await db.user.findUnique({ where: { email }, select: { id: true } })
    if (byEmail) return "Email address is already registered."
  }

  if (phone) {
    const byPhone = await db.user.findFirst({
      where: {
        OR: [{ phone }, { phone: `+91${phone}` }, { phone: `91${phone}` }],
      },
      select: { id: true },
    })
    if (byPhone) return "Mobile number is already registered."
  }

  return null
}

export function getUserOtpTargetKey(user: { id: string; email?: string | null; phone?: string | null }): string {
  if (user.email) return user.email.trim().toLowerCase()
  const normPhone = user.phone ? normalizeIndianPhone(user.phone) : ""
  if (normPhone) return `phone:${normPhone}`
  return `user:${user.id}`
}
