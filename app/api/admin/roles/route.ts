import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/api-auth"
import { hashPassword } from "@/lib/auth-utils"
import { ALL_ROLES, type AppRole } from "@/lib/role-routes"

export async function GET(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const { searchParams } = new URL(request.url)
    const roleFilter = searchParams.get("role")
    const query = searchParams.get("q")?.trim()

    const users = await db.user.findMany({
      where: {
        ...(roleFilter && ALL_ROLES.includes(roleFilter as AppRole) ? { role: roleFilter as AppRole } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { email: { contains: query, mode: "insensitive" } },
                { phone: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
      take: 200,
    })

    return NextResponse.json(users)
  } catch (error) {
    console.error("[admin/roles/get]", error)
    return NextResponse.json({ error: "Failed to load users" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { response } = await requireRole("ADMIN")
    if (response) return response

    const body = (await request.json()) as {
      name?: string
      email?: string
      phone?: string
      role?: AppRole
      password?: string
    }

    const name = body.name?.trim()
    const email = body.email?.trim().toLowerCase()
    const password = body.password?.trim()
    const role = body.role

    if (!name || !email || !password || password.length < 6 || !role || !ALL_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Name, valid email, valid role, and password (min 6 chars) are required." },
        { status: 400 },
      )
    }

    const existing = await db.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: "User with this email already exists." }, { status: 409 })
    }

    const passwordHash = await hashPassword(password)
    const created = await db.user.create({
      data: {
        name,
        email,
        phone: body.phone?.trim() || null,
        role,
        password: passwordHash,
        ...(role === "TAILOR"
          ? {
              tailorProfile: {
                create: {
                  bio: "Atelier specialist tailor",
                  specializations: "Custom Stitching",
                  isActive: true,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    console.error("[admin/roles/post]", error)
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 })
  }
}
