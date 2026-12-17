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

export const ROLE_LABELS: Record<AppRole, string> = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  ACCOUNTANT: "Accountant",
  CUSTOMER_CARE: "Customer Care",
  TAILOR: "Tailor",
  CUTTER: "Cutter",
  CUSTOMER: "Customer",
}

export function getDashboardByRole(role?: string | null) {
  if (role === "ADMIN" || role === "MANAGER") return "/admin/dashboard"
  if (role === "ACCOUNTANT") return "/accountant/dashboard"
  if (role === "CUSTOMER_CARE") return "/customer-care/dashboard"
  if (role === "TAILOR" || role === "CUTTER") return "/tailor/dashboard"
  return "/customer/dashboard"
}

export function hasRoleAccess(userRole?: string | null, required?: AppRole | AppRole[] | string) {
  if (!userRole || !required) return false
  const requiredList = Array.isArray(required) ? required : [required]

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
