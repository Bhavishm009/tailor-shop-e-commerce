import { NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { emitToAll } from "@/lib/realtime-server"
import { ALL_ROLES, type AppRole } from "@/lib/role-routes"
import {
  DEFAULT_ROLE_PERMISSIONS,
  ensureDefaultPermissions,
  getPermissionModules,
  getPermissionsForRole,
  type PermissionFlags,
} from "@/lib/permissions"

export async function GET() {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    await ensureDefaultPermissions("GLOBAL")

    const [modules, admin, manager, accountant, customerCare, tailor, cutter, customer] = await Promise.all([
      getPermissionModules(),
      getPermissionsForRole("ADMIN", "GLOBAL"),
      getPermissionsForRole("MANAGER", "GLOBAL"),
      getPermissionsForRole("ACCOUNTANT", "GLOBAL"),
      getPermissionsForRole("CUSTOMER_CARE", "GLOBAL"),
      getPermissionsForRole("TAILOR", "GLOBAL"),
      getPermissionsForRole("CUTTER", "GLOBAL"),
      getPermissionsForRole("CUSTOMER", "GLOBAL"),
    ])

    const matrix: Record<AppRole, Record<string, PermissionFlags>> = {
      ADMIN: admin,
      MANAGER: manager,
      ACCOUNTANT: accountant,
      CUSTOMER_CARE: customerCare,
      TAILOR: tailor,
      CUTTER: cutter,
      CUSTOMER: customer,
    }

    return NextResponse.json({
      roles: ALL_ROLES,
      modules,
      matrix,
    })
  } catch (error) {
    console.error("[admin/permissions/get]", error)
    return NextResponse.json({ error: "Failed to load role permissions" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const body = (await request.json()) as {
      key?: string
      label?: string
      description?: string
    }

    const label = body.label?.trim()
    const rawKey = (body.key || label || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s_-]/g, "")
      .replace(/[\s-]+/g, "_")
      .replace(/_+/g, "_")
    const description = body.description?.trim() || ""

    if (!rawKey || !label) {
      return NextResponse.json({ error: "Permission key and label are required." }, { status: 400 })
    }

    const existing = await db.permissionModule.findUnique({ where: { key: rawKey } })
    if (existing) {
      return NextResponse.json({ error: "Permission module with this key already exists." }, { status: 409 })
    }

    const created = await db.permissionModule.create({
      data: {
        key: rawKey,
        label,
        description,
        isSystem: false,
      },
    })

    await db.rolePermission.createMany({
      data: ALL_ROLES.map((role) => {
        const isAdmin = role === "ADMIN"
        return {
          tenantId: "GLOBAL",
          role,
          moduleKey: rawKey,
          canView: isAdmin,
          canAdd: isAdmin,
          canEdit: isAdmin,
          canDelete: isAdmin,
        }
      }),
      skipDuplicates: true,
    })

    revalidateTag("role-permissions", "max")
    emitToAll("permissions:updated", { scope: "all" })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error("[admin/permissions/post]", error)
    return NextResponse.json({ error: "Failed to add permission module" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const body = (await request.json()) as {
      role?: AppRole
      reset?: boolean
      permissions?: Record<string, PermissionFlags>
    }

    const role = body.role
    if (!role || !ALL_ROLES.includes(role)) {
      return NextResponse.json({ error: "Valid role is required" }, { status: 400 })
    }

    const modules = await getPermissionModules()
    const sourceMap = body.reset ? DEFAULT_ROLE_PERMISSIONS[role] : body.permissions
    if (!sourceMap) {
      return NextResponse.json({ error: "Permissions payload is required" }, { status: 400 })
    }

    await db.$transaction(
      modules.map((mod) => {
        const incoming = sourceMap[mod.key] ?? { canView: false, canAdd: false, canEdit: false, canDelete: false }
        const flags: PermissionFlags = {
          canView: Boolean(incoming.canView),
          canAdd: Boolean(incoming.canAdd),
          canEdit: Boolean(incoming.canEdit),
          canDelete: Boolean(incoming.canDelete),
        }

        return db.rolePermission.upsert({
          where: {
            tenantId_role_moduleKey: {
              tenantId: "GLOBAL",
              role,
              moduleKey: mod.key,
            },
          },
          create: {
            tenantId: "GLOBAL",
            role,
            moduleKey: mod.key,
            ...flags,
          },
          update: flags,
        })
      }),
    )

    revalidateTag("role-permissions", "max")
    emitToAll("permissions:updated", { scope: "role", role })
    const updated = await getPermissionsForRole(role, "GLOBAL")
    return NextResponse.json({ ok: true, role, permissions: updated })
  } catch (error) {
    console.error("[admin/permissions/put]", error)
    return NextResponse.json({ error: "Failed to update permissions" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const { searchParams } = new URL(request.url)
    const key = searchParams.get("key")?.trim()
    if (!key) {
      return NextResponse.json({ error: "Permission key is required" }, { status: 400 })
    }

    const existing = await db.permissionModule.findUnique({ where: { key } })
    if (!existing) {
      return NextResponse.json({ error: "Permission module not found" }, { status: 404 })
    }
    if (existing.isSystem) {
      return NextResponse.json({ error: "System permission modules cannot be deleted." }, { status: 400 })
    }

    await db.$transaction([
      db.rolePermission.deleteMany({ where: { moduleKey: key } }),
      db.userPermission.deleteMany({ where: { moduleKey: key } }),
      db.permissionModule.delete({ where: { key } }),
    ])

    revalidateTag("role-permissions", "max")
    emitToAll("permissions:updated", { scope: "all" })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[admin/permissions/delete]", error)
    return NextResponse.json({ error: "Failed to delete permission module" }, { status: 500 })
  }
}
