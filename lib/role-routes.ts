export type AppRole = "ADMIN" | "ACCOUNTANT" | "CUSTOMER_CARE" | "TAILOR" | "CUSTOMER"

export const ALL_ROLES: AppRole[] = [
  "ADMIN",
  "ACCOUNTANT",
  "CUSTOMER_CARE",
  "TAILOR",
  "CUSTOMER",
]

export const ROLE_LABELS: Record<AppRole, string> = {
  ADMIN: "Admin",
  ACCOUNTANT: "Accountant",
  CUSTOMER_CARE: "Customer Care",
  TAILOR: "Tailor",
  CUSTOMER: "Customer",
}

export function getDashboardByRole(role?: string | null) {
  if (role === "ADMIN") return "/admin/dashboard"
  if (role === "ACCOUNTANT") return "/accountant/dashboard"
  if (role === "CUSTOMER_CARE") return "/customer-care/dashboard"
  if (role === "TAILOR") return "/tailor/dashboard"
  return "/customer/dashboard"
}

export function hasRoleAccess(userRole?: string | null, required?: AppRole | AppRole[] | string) {
  if (!userRole || !required) return false
  const requiredList = Array.isArray(required) ? required : [required]

  for (const req of requiredList) {
    if (userRole === req) return true
    if (userRole === "ADMIN" && (req === "ACCOUNTANT" || req === "CUSTOMER_CARE")) {
      return true
    }
  }

  return false
}
