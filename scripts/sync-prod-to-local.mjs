#!/usr/bin/env node
import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { Pool } = require("pg")

const rootDir = process.cwd()
const prodEnvPath = path.join(rootDir, "apps", "web", ".env.production")
const localEnvPath = path.join(rootDir, "apps", "web", ".env.local")

function readDatabaseUrl(envFilePath) {
  if (!fs.existsSync(envFilePath)) {
    throw new Error(`Env file not found: ${path.relative(rootDir, envFilePath)}`)
  }
  const content = fs.readFileSync(envFilePath, "utf8")
  const match = content.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m)
  if (!match?.[1]) {
    throw new Error(`DATABASE_URL missing in ${path.relative(rootDir, envFilePath)}`)
  }
  return match[1].trim()
}

// Ordered from parent tables to child tables so foreign keys are always satisfied
const SYNC_TABLE_ORDER = [
  "Tenant",
  "User",
  "TailorProfile",
  "PermissionModule",
  "RolePermission",
  "UserPermission",
  "SiteAppearance",
  "AppRelease",
  "StitchingService",
  "FabricOption",
  "ProductMaster",
  "Product",
  "ProductMasterSelection",
  "Faq",
  "ProductFaq",
  "BlogPost",
  "Address",
  "Measurement",
  "Order",
  "OrderItem",
  "StitchingOrder",
  "Assignment",
  "Payment",
  "Review",
  "ProductReview",
  "OrderConversation",
  "OrderMessage",
  "ReturnComplaint",
  "Notification",
  "PushSubscription",
  "MobileDeviceToken",
  "guest_push_subscriptions",
  "login_otps",
  "passkey_credentials",
]

async function main() {
  const prodUrl = readDatabaseUrl(prodEnvPath)
  const localUrl = readDatabaseUrl(localEnvPath)

  const localParsed = new URL(localUrl)
  if (!["localhost", "127.0.0.1", "::1"].includes(localParsed.hostname)) {
    throw new Error(
      `Refusing to overwrite non-local database (${localParsed.hostname}). Check apps/web/.env.local.`,
    )
  }

  const prodPool = new Pool({ connectionString: prodUrl })
  const localPool = new Pool({ connectionString: localUrl })

  try {
    console.log("1/4 Checking production & local PostgreSQL connections...")
    await prodPool.query("SELECT 1")
    try {
      await localPool.query("SELECT 1")
    } catch (err) {
      if (err && err.code === "ECONNREFUSED") {
        console.error(
          "\nLocal PostgreSQL is not running on port " +
            (localParsed.port || "5432") +
            ".\nOpen an Administrator PowerShell and run:  Start-Service postgresql-x64-18\nThen re-run:  yarn db:sync-local\n",
        )
      } else if (err && err.code === "28P01") {
        console.error(
          "\nPassword authentication failed for local PostgreSQL.\nVerify or update the password in apps/web/.env.local and re-run:  yarn db:sync-local\n",
        )
      }
      throw err
    }

    console.log("2/4 Syncing Prisma schema to local database...")
    try {
      execSync("yarn workspace @tailorhub/web migrate", {
        cwd: rootDir,
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL: localUrl,
        },
      })
    } catch {
      console.log("    migrate deploy skipped (existing schema); running prisma db push instead...")
      const prismaCli = path.join(rootDir, "node_modules", "prisma", "build", "index.js")
      execSync(`node "${prismaCli}" db push`, {
        cwd: path.join(rootDir, "apps", "web"),
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL: localUrl,
        },
      })
    }

    console.log("3/4 Reading column metadata & production rows...")
    const existingTablesRes = await localPool.query(`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename != '_prisma_migrations'
    `)
    const localTableSet = new Set(existingTablesRes.rows.map((r) => r.tablename))

    const prodTablesRes = await prodPool.query(`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename != '_prisma_migrations'
    `)
    const prodTableSet = new Set(prodTablesRes.rows.map((r) => r.tablename))

    const tablesToSync = SYNC_TABLE_ORDER.filter((t) => localTableSet.has(t) && prodTableSet.has(t))

    const colTypesRes = await localPool.query(
      `
      SELECT table_name, column_name, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])
      ORDER BY ordinal_position
      `,
      [tablesToSync],
    )

    const colsByTable = new Map()
    for (const row of colTypesRes.rows) {
      if (!colsByTable.has(row.table_name)) colsByTable.set(row.table_name, [])
      colsByTable.get(row.table_name).push({ name: row.column_name, udt: row.udt_name })
    }

    console.log("4/4 Copying production data into local database...")
    const localClient = await localPool.connect()
    try {
      await localClient.query("BEGIN")
      if (tablesToSync.length > 0) {
        await localClient.query(
          `TRUNCATE TABLE ${tablesToSync.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`,
        )
      }

      for (const table of tablesToSync) {
        const cols = colsByTable.get(table) || []
        if (cols.length === 0) continue

        const prodRowsRes = await prodPool.query(`SELECT * FROM "${table}"`)
        const rows = prodRowsRes.rows
        if (rows.length === 0) {
          console.log(`  - ${table}: 0 rows`)
          continue
        }

        const colListSql = cols.map((c) => `"${c.name}"`).join(", ")
        const chunkSize = 100
        for (let offset = 0; offset < rows.length; offset += chunkSize) {
          const chunk = rows.slice(offset, offset + chunkSize)
          const values = []
          const tuplesSql = chunk.map((row, rowIdx) => {
            const placeholders = cols.map((col, colIdx) => {
              const rawVal = row[col.name]
              const val =
                (col.udt === "json" || col.udt === "jsonb") && rawVal !== null && rawVal !== undefined
                  ? JSON.stringify(rawVal)
                  : rawVal
              values.push(val)
              return `$${rowIdx * cols.length + colIdx + 1}`
            })
            return `(${placeholders.join(", ")})`
          })

          await localClient.query(
            `INSERT INTO "${table}" (${colListSql}) VALUES ${tuplesSql.join(", ")}`,
            values,
          )
        }
        console.log(`  - ${table}: ${rows.length} rows synced`)
      }

      await localClient.query("COMMIT")
      console.log("\nDone! Local database is now synced with production data.")
    } catch (err) {
      await localClient.query("ROLLBACK")
      throw err
    } finally {
      localClient.release()
    }
  } finally {
    await Promise.allSettled([prodPool.end(), localPool.end()])
  }
}

main().catch((err) => {
  console.error("Sync failed:", err instanceof Error ? err.message : err)
  process.exit(1)
})
