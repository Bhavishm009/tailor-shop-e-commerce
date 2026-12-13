import { NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { emitToUser } from "@/lib/realtime-server"
import type { AppRole } from "@/lib/role-routes"
import {
  getEffectivePermissionsForUser,
  getPermissionModules,
  getPermissionsForRole,
  type PermissionFlags,
} from "@/lib/permissions"

export async function GET(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get("userId")?.trim() || ""

    const [users, modules] = await Promise.all([
      db.user.findMany({
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: { id: true, name: true, email: true, role: true },
        take: 200,
      }),
      getPermissionModules(),
    ])

    const targetUser = userId ? users.find((u) => u.id === userId) : users[0]
    if (!targetUser) {
      return NextResponse.json({ users, modules, selectedUser: null, overrides: {}, effective: {} })
    }

    const [roleDefaults, overrideRows, effective] = await Promise.all([
      getPermissionsForRole(targetUser.role as AppRole, "GLOBAL"),
      db.userPermission.findMany({ where: { userId: targetUser.id } }),
      getEffectivePermissionsForUser(targetUser.id, targetUser.role as AppRole),
    ])

    const overrides: Record<string, PermissionFlags> = {}
    for (const row of overrideRows) {
      overrides[row.moduleKey] = {
        canView: row.canView,
        canAdd: row.canAdd,
        canEdit: row.canEdit,
        canDelete: row.canDelete,
      }
    }

    return NextResponse.json({
      users,
      modules,
      selectedUser: targetUser,
      roleDefaults,
      overrides,
      effective,
    })
  } catch (error) {
    console.error("[admin/user-permissions/get]", error)
    return NextResponse.json({ error: "Failed to load user permissions" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const body = (await request.json()) as {
      userId?: string
      reset?: boolean
      permissions?: Record<string, PermissionFlags>
    }

    const userId = body.userId?.trim()
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 })
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    })
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    if (body.reset) {
      await db.userPermission.deleteMany({ where: { userId } })
      revalidateTag(`user-permissions:${userId}`, "max")
      revalidateTag("role-permissions", "max")
      emitToUser(userId, "permissions:updated", { scope: "user", userId })
      const effective = await getEffectivePermissionsForUser(userId, user.role as AppRole)
      return NextResponse.json({ ok: true, effective, overrides: {} })
    }

    const modules = await getPermissionModules()
    const incomingMap = body.permissions || {}

    await db.$transaction(
      modules.map((mod) => {
        const flags = incomingMap[mod.key] ?? {
          canView: false,
          canAdd: false,
          canEdit: false,
          canDelete: false,
        }
        return db.userPermission.upsert({
          where: { userId_moduleKey: { userId, moduleKey: mod.key } },
          create: {
            userId,
            moduleKey: mod.key,
            canView: Boolean(flags.canView),
            canAdd: Boolean(flags.canAdd),
            canEdit: Boolean(flags.canEdit),
            canDelete: Boolean(flags.canDelete),
          },
          update: {
            canView: Boolean(flags.canView),
            canAdd: Boolean(flags.canAdd),
            canEdit: Boolean(flags.canEdit),
            canDelete: Boolean(flags.canDelete),
          },
        })
      }),
    )

    revalidateTag(`user-permissions:${userId}`, "max")
    revalidateTag("role-permissions", "max")
    emitToUser(userId, "permissions:updated", { scope: "user", userId })
    const effective = await getEffectivePermissionsForUser(userId, user.role as AppRole)
    return NextResponse.json({ ok: true, effective })
  } catch (error) {
    console.error("[admin/user-permissions/put]", error)
    return NextResponse.json({ error: "Failed to save user permissions" }, { status: 500 })
  }
}
