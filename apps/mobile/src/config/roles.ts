export type AppRole =
  | "ADMIN"
  | "MANAGER"
  | "ACCOUNTANT"
  | "CUSTOMER_CARE"
  | "TAILOR"
  | "CUTTER"
  | "CUSTOMER"

export type PermissionAction = "view" | "add" | "edit" | "delete"

export type PermissionFlags = {
  canView: boolean
  canAdd: boolean
  canEdit: boolean
  canDelete: boolean
}

export type PermissionMap = Record<string, PermissionFlags>

export type RoleNavKey =
  | "dashboard"
  | "users"
  | "roles"
  | "permissions"
  | "products"
  | "product_masters"
  | "blogs"
  | "orders"
  | "custom_orders"
  | "chats"
  | "tailor_accounts"
  | "stitching_services"
  | "fabrics"
  | "reviews"
  | "notifications"
  | "settings"
  | "measurements"
  | "earnings"
  | "complaints"
  | "profile"

export type MobileRoleNavItem = {
  key: RoleNavKey
  label: string
  permissionModule?: string
}

export const ALL_ROLES_LIST: AppRole[] = [
  "ADMIN",
  "MANAGER",
  "ACCOUNTANT",
  "CUSTOMER_CARE",
  "TAILOR",
  "CUTTER",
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

export const ROLE_WORKSPACE_TITLES: Record<AppRole, string> = {
  ADMIN: "Admin Console",
  MANAGER: "Manager Console",
  ACCOUNTANT: "Finance & Accounts",
  CUSTOMER_CARE: "Customer Care Desk",
  TAILOR: "Tailor Studio",
  CUTTER: "Cutter Studio",
  CUSTOMER: "Client Portal",
}

const ADMIN_AND_MANAGER_ITEMS: MobileRoleNavItem[] = [
  { key: "dashboard", label: "Dashboard", permissionModule: "dashboard" },
  { key: "users", label: "Customers", permissionModule: "users" },
  { key: "roles", label: "Business Users & Tailors", permissionModule: "roles_permissions" },
  { key: "permissions", label: "Permissions Matrix", permissionModule: "roles_permissions" },
  { key: "products", label: "Products", permissionModule: "products" },
  { key: "product_masters", label: "Product Masters", permissionModule: "products" },
  { key: "blogs", label: "Blogs", permissionModule: "blogs" },
  { key: "orders", label: "Ready-Made Orders", permissionModule: "ready_made_orders" },
  { key: "custom_orders", label: "Custom Orders", permissionModule: "custom_orders" },
  { key: "chats", label: "Order Chats", permissionModule: "chats" },
  { key: "tailor_accounts", label: "Tailor Accounts", permissionModule: "tailor_payouts" },
  { key: "stitching_services", label: "Stitching Services", permissionModule: "stitching_services" },
  { key: "fabrics", label: "Fabrics", permissionModule: "fabrics" },
  { key: "reviews", label: "Reviews", permissionModule: "reviews" },
  { key: "notifications", label: "Notifications", permissionModule: "settings" },
  { key: "settings", label: "Settings", permissionModule: "settings" },
]

export const ROLE_NAV_ITEMS: Record<AppRole, MobileRoleNavItem[]> = {
  ADMIN: ADMIN_AND_MANAGER_ITEMS,
  MANAGER: ADMIN_AND_MANAGER_ITEMS,
  TAILOR: [
    { key: "dashboard", label: "Dashboard", permissionModule: "dashboard" },
    { key: "custom_orders", label: "Assigned Orders", permissionModule: "tailor_assignments" },
    { key: "chats", label: "Order Chats", permissionModule: "chats" },
    { key: "earnings", label: "Earnings", permissionModule: "tailor_payouts" },
    { key: "tailor_accounts", label: "Account Panel", permissionModule: "tailor_payouts" },
    { key: "profile", label: "Profile", permissionModule: "settings" },
  ],
  CUTTER: [
    { key: "dashboard", label: "Dashboard", permissionModule: "dashboard" },
    { key: "custom_orders", label: "Assigned Orders", permissionModule: "tailor_assignments" },
    { key: "chats", label: "Order Chats", permissionModule: "chats" },
    { key: "earnings", label: "Earnings", permissionModule: "tailor_payouts" },
    { key: "tailor_accounts", label: "Account Panel", permissionModule: "tailor_payouts" },
    { key: "profile", label: "Profile", permissionModule: "settings" },
  ],
  ACCOUNTANT: [
    { key: "dashboard", label: "Financial Overview", permissionModule: "dashboard" },
    { key: "tailor_accounts", label: "Tailor Payouts", permissionModule: "tailor_payouts" },
    { key: "orders", label: "Ready-Made Orders", permissionModule: "ready_made_orders" },
    { key: "custom_orders", label: "Custom Orders", permissionModule: "custom_orders" },
    { key: "notifications", label: "Notifications", permissionModule: "settings" },
    { key: "profile", label: "Profile", permissionModule: "settings" },
  ],
  CUSTOMER_CARE: [
    { key: "dashboard", label: "Care Overview", permissionModule: "dashboard" },
    { key: "chats", label: "Order Chats", permissionModule: "chats" },
    { key: "complaints", label: "Complaints & Returns", permissionModule: "complaints" },
    { key: "custom_orders", label: "Order Lookup", permissionModule: "custom_orders" },
    { key: "orders", label: "Ready-Made Orders", permissionModule: "ready_made_orders" },
    { key: "notifications", label: "Notifications", permissionModule: "settings" },
    { key: "profile", label: "Profile", permissionModule: "settings" },
  ],
  CUSTOMER: [
    { key: "dashboard", label: "Dashboard", permissionModule: "dashboard" },
    { key: "profile", label: "Profile", permissionModule: "settings" },
    { key: "measurements", label: "Measurements", permissionModule: "measurements" },
    { key: "custom_orders", label: "Custom Stitching", permissionModule: "custom_orders" },
    { key: "orders", label: "My Orders", permissionModule: "ready_made_orders" },
    { key: "chats", label: "Order Chats", permissionModule: "chats" },
    { key: "notifications", label: "Notifications", permissionModule: "settings" },
  ],
}

export const MODULE_LABELS: Record<string, string> = {
  dashboard: "Dashboard & Analytics",
  users: "Users & Customers",
  roles_permissions: "Roles & Permissions",
  products: "Ready-Made Products",
  custom_orders: "Custom Stitching Orders",
  ready_made_orders: "Ready-Made Orders",
  tailor_assignments: "Tailor Assigned Orders",
  tailor_payouts: "Tailor Accounts & Payouts",
  fabrics: "Fabrics & Inventory",
  stitching_services: "Stitching Services",
  measurements: "Measurements",
  chats: "Order Chats",
  complaints: "Complaints & Returns",
  blogs: "Blogs & Editorial",
  reviews: "Product & Tailor Reviews",
  settings: "System Settings",
  slip_customer_invoice: "Customer Invoice Slip",
  slip_cutter: "Cutter Slip",
  slip_tailor: "Tailor Slip",
}

export const DEMO_ACCOUNTS: Array<{ role: string; email: string; password: string }> = [
  { role: "Admin", email: "admin@tailorhub.com", password: "Admin@123" },
  { role: "Accountant", email: "accountant@tailorhub.com", password: "Accountant@123" },
  { role: "Customer Care", email: "care@tailorhub.com", password: "Care@123" },
  { role: "Tailor", email: "tailor1@tailorhub.com", password: "Tailor@123" },
  { role: "Customer", email: "customer1@example.com", password: "Customer@123" },
]

export function getResolvedRoleNavItems(
  role: AppRole,
  permissions: PermissionMap,
  can: (moduleKey: string, action?: PermissionAction) => boolean,
): MobileRoleNavItem[] {
  const baseItems = ROLE_NAV_ITEMS[role] || ROLE_NAV_ITEMS.CUSTOMER
  if (role === "CUSTOMER") return baseItems

  const permKeys = Object.keys(permissions)
  if (permKeys.length === 0) return baseItems

  const merged: MobileRoleNavItem[] = []
  const seenKeys = new Set<RoleNavKey>()

  for (const item of baseItems) {
    const allowed =
      item.key === "dashboard" ||
      !item.permissionModule ||
      (role === "ADMIN" && item.permissionModule === "roles_permissions") ||
      can(item.permissionModule, "view")
    if (allowed && !seenKeys.has(item.key)) {
      seenKeys.add(item.key)
      merged.push(item)
    }
  }

  for (const extra of ADMIN_AND_MANAGER_ITEMS) {
    if (seenKeys.has(extra.key)) continue
    const allowed =
      extra.key === "dashboard" ||
      !extra.permissionModule ||
      (role === "ADMIN" && extra.permissionModule === "roles_permissions") ||
      can(extra.permissionModule, "view")
    if (allowed) {
      seenKeys.add(extra.key)
      merged.push(extra)
    }
  }

  if (can("complaints", "view") && !seenKeys.has("complaints")) {
    seenKeys.add("complaints")
    merged.push({ key: "complaints", label: "Complaints & Returns", permissionModule: "complaints" })
  }

  return merged
}
