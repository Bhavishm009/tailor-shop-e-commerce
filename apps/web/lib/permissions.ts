import { db } from "@/lib/db"
import { ALL_ROLES, normalizeUserRoles, type AppRole } from "@/lib/role-routes"

export type PermissionAction = "view" | "add" | "edit" | "delete"

export type PermissionFlags = {
  canView: boolean
  canAdd: boolean
  canEdit: boolean
  canDelete: boolean
}

export type PermissionModuleRecord = {
  id?: string
  key: string
  label: string
  description: string
  isSystem?: boolean
}

const INITIAL_MODULES: PermissionModuleRecord[] = [
  { key: "dashboard", label: "Dashboard & Analytics", description: "Role home dashboard and KPI metrics", isSystem: true },
  { key: "users", label: "Users & Customers", description: "Customer profiles, addresses, and measurements", isSystem: true },
  { key: "roles_permissions", label: "Roles & Permissions", description: "Staff role assignment and module permission matrix", isSystem: true },
  { key: "products", label: "Ready-Made Products", description: "Catalog items, pricing, media, and stock", isSystem: true },
  { key: "custom_orders", label: "Custom Stitching Orders", description: "Bespoke stitching orders and assignments", isSystem: true },
  { key: "ready_made_orders", label: "Ready-Made Orders", description: "E-commerce order fulfillment and tracking", isSystem: true },
  { key: "tailor_assignments", label: "Tailor Assigned Orders", description: "Tailor workbench, status updates, and finishing photos", isSystem: true },
  { key: "tailor_payouts", label: "Tailor Accounts & Payouts", description: "Tailor earnings, payouts, and settlement", isSystem: true },
  { key: "fabrics", label: "Fabrics & Inventory", description: "Fabric catalog, rates per meter, and stock", isSystem: true },
  { key: "stitching_services", label: "Stitching Services", description: "Garment service types and measurement templates", isSystem: true },
  { key: "measurements", label: "Measurements", description: "Body measurement profiles and sizing", isSystem: true },
  { key: "chats", label: "Order Chats", description: "Real-time customer, tailor, and support messaging", isSystem: true },
  { key: "complaints", label: "Complaints & Returns", description: "Fit issues, return requests, and resolution notes", isSystem: true },
  { key: "blogs", label: "Blogs & Editorial", description: "Editorial posts and SEO content", isSystem: true },
  { key: "reviews", label: "Product & Tailor Reviews", description: "Customer ratings and review moderation", isSystem: true },
  { key: "settings", label: "System Settings", description: "Platform configuration and notifications", isSystem: true },
  { key: "slip_customer_invoice", label: "Customer Invoice Slip", description: "View and download customer invoices", isSystem: true },
  { key: "slip_cutter", label: "Cutter Slip", description: "View and download cutter job slips (no pricing)", isSystem: true },
  { key: "slip_tailor", label: "Tailor Slip", description: "View and download tailor job slips (no pricing)", isSystem: true },
]

export const DEFAULT_ROLE_PERMISSIONS: Record<AppRole, Record<string, PermissionFlags>> = {
  ADMIN: Object.fromEntries(
    INITIAL_MODULES.map((m) => [m.key, { canView: true, canAdd: true, canEdit: true, canDelete: true }]),
  ),
  MANAGER: Object.fromEntries(
    INITIAL_MODULES.map((m) => [
      m.key,
      {
        canView: !m.key.startsWith("slip_"),
        canAdd: m.key !== "roles_permissions" && !m.key.startsWith("slip_"),
        canEdit: m.key !== "roles_permissions" && !m.key.startsWith("slip_"),
        canDelete: false,
      },
    ]),
  ),
  CUSTOMER_CARE: {
    dashboard: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    users: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    roles_permissions: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    products: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    custom_orders: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    ready_made_orders: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    tailor_assignments: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    tailor_payouts: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    fabrics: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    stitching_services: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    measurements: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    chats: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    complaints: { canView: true, canAdd: true, canEdit: true, canDelete: false },
    blogs: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    reviews: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    settings: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_customer_invoice: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    slip_cutter: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_tailor: { canView: false, canAdd: false, canEdit: false, canDelete: false },
  },
  ACCOUNTANT: {
    dashboard: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    users: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    roles_permissions: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    products: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    custom_orders: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    ready_made_orders: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    tailor_assignments: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    tailor_payouts: { canView: true, canAdd: true, canEdit: true, canDelete: false },
    fabrics: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    stitching_services: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    measurements: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    chats: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    complaints: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    blogs: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    reviews: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    settings: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    slip_customer_invoice: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    slip_cutter: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_tailor: { canView: false, canAdd: false, canEdit: false, canDelete: false },
  },
  TAILOR: {
    dashboard: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    users: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    roles_permissions: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    products: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    custom_orders: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    ready_made_orders: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    tailor_assignments: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    tailor_payouts: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    fabrics: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    stitching_services: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    measurements: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    chats: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    complaints: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    blogs: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    reviews: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    settings: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    slip_customer_invoice: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_cutter: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_tailor: { canView: true, canAdd: false, canEdit: false, canDelete: false },
  },
  CUTTER: {
    dashboard: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    users: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    roles_permissions: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    products: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    custom_orders: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    ready_made_orders: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    tailor_assignments: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    tailor_payouts: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    fabrics: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    stitching_services: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    measurements: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    chats: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    complaints: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    blogs: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    reviews: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    settings: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    slip_customer_invoice: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_cutter: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    slip_tailor: { canView: false, canAdd: false, canEdit: false, canDelete: false },
  },
  CUSTOMER: {
    dashboard: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    users: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    roles_permissions: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    products: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    custom_orders: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    ready_made_orders: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    tailor_assignments: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    tailor_payouts: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    fabrics: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    stitching_services: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    measurements: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    chats: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    complaints: { canView: true, canAdd: true, canEdit: false, canDelete: false },
    blogs: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    reviews: { canView: true, canAdd: true, canEdit: true, canDelete: false },
    settings: { canView: true, canAdd: false, canEdit: true, canDelete: false },
    slip_customer_invoice: { canView: true, canAdd: false, canEdit: false, canDelete: false },
    slip_cutter: { canView: false, canAdd: false, canEdit: false, canDelete: false },
    slip_tailor: { canView: false, canAdd: false, canEdit: false, canDelete: false },
  },
}

export async function ensurePermissionModules() {
  await db.permissionModule.createMany({
    data: INITIAL_MODULES.map((m) => ({
      key: m.key,
      label: m.label,
      description: m.description,
      isSystem: Boolean(m.isSystem),
    })),
    skipDuplicates: true,
  })
}

export async function getPermissionModules(): Promise<PermissionModuleRecord[]> {
  await ensurePermissionModules()
  return db.permissionModule.findMany({
    orderBy: [{ isSystem: "desc" }, { label: "asc" }],
  })
}

export async function ensureDefaultPermissions(tenantId = "GLOBAL") {
  await ensurePermissionModules()
  const modules = await db.permissionModule.findMany()
  const rows: Array<{
    tenantId: string
    role: AppRole
    moduleKey: string
    canView: boolean
    canAdd: boolean
    canEdit: boolean
    canDelete: boolean
  }> = []

  for (const role of ALL_ROLES) {
    const roleDefaults = DEFAULT_ROLE_PERMISSIONS[role]
    for (const mod of modules) {
      const flags = roleDefaults[mod.key] ?? {
        canView: role === "ADMIN",
        canAdd: role === "ADMIN",
        canEdit: role === "ADMIN",
        canDelete: role === "ADMIN",
      }
      rows.push({
        tenantId,
        role,
        moduleKey: mod.key,
        ...flags,
      })
    }
  }

  await db.rolePermission.createMany({
    data: rows,
    skipDuplicates: true,
  })
}

async function fetchRolePermissionsUncached(role: AppRole, tenantId: string): Promise<Record<string, PermissionFlags>> {
  const modules = await getPermissionModules()
  let records = await db.rolePermission.findMany({
    where: { tenantId, role },
  })

  if (records.length < modules.length) {
    await ensureDefaultPermissions(tenantId)
    records = await db.rolePermission.findMany({
      where: { tenantId, role },
    })
  }

  const roleDefaults = DEFAULT_ROLE_PERMISSIONS[role] || {}
  const map: Record<string, PermissionFlags> = {}
  for (const mod of modules) {
    const found = records.find((r) => r.moduleKey === mod.key)
    map[mod.key] = found
      ? {
          canView: found.canView,
          canAdd: found.canAdd,
          canEdit: found.canEdit,
          canDelete: found.canDelete,
        }
      : roleDefaults[mod.key] ?? {
          canView: false,
          canAdd: false,
          canEdit: false,
          canDelete: false,
        }
  }
  return map
}

export async function getPermissionsForRole(
  role: AppRole,
  tenantId = "GLOBAL",
): Promise<Record<string, PermissionFlags>> {
  const resolvedTenant = tenantId || "GLOBAL"
  return fetchRolePermissionsUncached(role, resolvedTenant)
}

export async function checkPermission(
  role: AppRole,
  moduleKey: string,
  action: PermissionAction,
  tenantId = "GLOBAL",
): Promise<boolean> {
  const perms = await getPermissionsForRole(role, tenantId)
  const mod = perms[moduleKey]
  if (!mod) return false
  if (action === "view") return mod.canView
  if (action === "add") return mod.canAdd
  if (action === "edit") return mod.canEdit
  return mod.canDelete
}

export async function getEffectivePermissionsForUser(
  userId: string,
  roleOrRoles: AppRole | AppRole[],
): Promise<Record<string, PermissionFlags>> {
  const userRecord = await db.user
    .findUnique({
      where: { id: userId },
      select: { role: true, roles: true },
    })
    .catch(() => null)

  const inputRoles = Array.isArray(roleOrRoles) ? roleOrRoles : [roleOrRoles]
  const resolvedRoles = userRecord
    ? normalizeUserRoles(userRecord.role, userRecord.roles)
    : normalizeUserRoles(inputRoles[0], inputRoles)

  const [rolePermsList, overrides] = await Promise.all([
    Promise.all(resolvedRoles.map((r) => getPermissionsForRole(r, "GLOBAL"))),
    db.userPermission.findMany({ where: { userId } }),
  ])

  const merged: Record<string, PermissionFlags> = {}
  for (const rolePerms of rolePermsList) {
    for (const [key, flags] of Object.entries(rolePerms)) {
      const prev = merged[key]
      if (!prev) {
        merged[key] = { ...flags }
      } else {
        merged[key] = {
          canView: prev.canView || flags.canView,
          canAdd: prev.canAdd || flags.canAdd,
          canEdit: prev.canEdit || flags.canEdit,
          canDelete: prev.canDelete || flags.canDelete,
        }
      }
    }
  }

  for (const item of overrides) {
    merged[item.moduleKey] = {
      canView: item.canView,
      canAdd: item.canAdd,
      canEdit: item.canEdit,
      canDelete: item.canDelete,
    }
  }
  return merged
}

export async function checkUserPermission(
  userId: string,
  roleOrRoles: AppRole | AppRole[],
  moduleKey: string,
  action: PermissionAction,
): Promise<boolean> {
  const perms = await getEffectivePermissionsForUser(userId, roleOrRoles)
  const mod = perms[moduleKey]
  if (!mod) return false
  if (action === "view") return mod.canView
  if (action === "add") return mod.canAdd
  if (action === "edit") return mod.canEdit
  return mod.canDelete
}
