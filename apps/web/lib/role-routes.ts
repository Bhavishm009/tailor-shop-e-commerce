export type AppRole =
  | "ADMIN"
  | "MANAGER"
  | "ACCOUNTANT"
  | "CUSTOMER_CARE"
  | "TAILOR"
  | "CUTTER"
  | "CUSTOMER"

export const ALL_ROLES: AppRole[] = [
  "ADMIN",
  "MANAGER",
  "ACCOUNTANT",
  "CUSTOMER_CARE",
  "TAILOR",
  "CUTTER",
  "CUSTOMER",
]

export const BUSINESS_ROLES: AppRole[] = [
  "ADMIN",
  "MANAGER",
  "ACCOUNTANT",
  "CUSTOMER_CARE",
  "TAILOR",
  "CUTTER",
]

export const ROLE_PRIORITY: AppRole[] = [
  "ADMIN",
  "MANAGER",
  "ACCOUNTANT",
  "CUSTOMER_CARE",
  "CUTTER",
  "TAILOR",
  "CUSTOMER",
]

export const ROLE_LABELS: Record<AppRole, string> = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  ACCOUNTANT: "Accountant",
  CUSTOMER_CARE: "Customer Care",
  TAILOR: "Tailor",
  CUTTER: "Cutter",
  CUSTOMER: "Customer",
}

export function normalizeUserRoles(
  primaryRole?: string | null,
  roles?: Array<string | null | undefined> | null,
): AppRole[] {
  const set = new Set<AppRole>()
  if (Array.isArray(roles)) {
    for (const r of roles) {
      if (r && ALL_ROLES.includes(r as AppRole)) {
        set.add(r as AppRole)
      }
    }
  }
  if (primaryRole && ALL_ROLES.includes(primaryRole as AppRole)) {
    set.add(primaryRole as AppRole)
  }
  if (set.size === 0) {
    set.add("CUSTOMER")
  }
  return ROLE_PRIORITY.filter((r) => set.has(r))
}

export function pickPrimaryRole(roles: AppRole[], preferred?: string | null): AppRole {
  const normalized = normalizeUserRoles(preferred, roles)
  if (preferred && normalized.includes(preferred as AppRole)) {
    return preferred as AppRole
  }
  return normalized[0] || "CUSTOMER"
}

export function formatRolesLabel(
  primaryRole?: string | null,
  roles?: Array<string | null | undefined> | null,
): string {
  const list = normalizeUserRoles(primaryRole, roles)
  return list.map((r) => ROLE_LABELS[r] ?? r).join(" • ")
}

export function getDashboardByRole(role?: string | null) {
  if (role === "ADMIN" || role === "MANAGER") return "/admin/dashboard"
  if (role === "ACCOUNTANT") return "/accountant/dashboard"
  if (role === "CUSTOMER_CARE") return "/customer-care/dashboard"
  if (role === "TAILOR" || role === "CUTTER") return "/tailor/dashboard"
  return "/customer/dashboard"
}

export function getPortalsForRoles(roles: AppRole[]): Array<{ role: AppRole; label: string; href: string }> {
  const seenHref = new Set<string>()
  const portals: Array<{ role: AppRole; label: string; href: string }> = []
  for (const r of ROLE_PRIORITY) {
    if (!roles.includes(r)) continue
    const href = getDashboardByRole(r)
    if (seenHref.has(href)) continue
    seenHref.add(href)
    const label =
      r === "ADMIN" || r === "MANAGER"
        ? "Admin Portal"
        : r === "ACCOUNTANT"
          ? "Accounts Portal"
          : r === "CUSTOMER_CARE"
            ? "Customer Care"
            : r === "TAILOR" || r === "CUTTER"
              ? "Tailor / Cutter"
              : "Customer Portal"
    portals.push({ role: r, label, href })
  }
  return portals
}

function checkSingleRoleAccess(userRole: string, requiredList: Array<AppRole | string>): boolean {
  for (const req of requiredList) {
    if (userRole === req) return true
    if (userRole === "ADMIN" && (req === "ACCOUNTANT" || req === "CUSTOMER_CARE" || req === "MANAGER")) {
      return true
    }
    if (userRole === "MANAGER" && req === "ADMIN") {
      return true
    }
    if (userRole === "CUTTER" && req === "TAILOR") {
      return true
    }
  }
  return false
}

export function hasRoleAccess(
  userRoleOrRoles?: string | string[] | null,
  required?: AppRole | AppRole[] | string,
  extraRoles?: string[] | null,
) {
  if (!required) return false
  const requiredList = Array.isArray(required) ? required : [required]
  const candidates = new Set<string>()
  if (Array.isArray(userRoleOrRoles)) {
    for (const r of userRoleOrRoles) if (r) candidates.add(r)
  } else if (userRoleOrRoles) {
    candidates.add(userRoleOrRoles)
  }
  if (Array.isArray(extraRoles)) {
    for (const r of extraRoles) if (r) candidates.add(r)
  }
  if (candidates.size === 0) return false
  for (const role of candidates) {
    if (checkSingleRoleAccess(role, requiredList)) return true
  }
  return false
}
