DO $$ BEGIN
  CREATE TYPE "TenantPlan" AS ENUM ('STARTER', 'PRO', 'ENTERPRISE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "TenantStatus" AS ENUM ('ACTIVE', 'TRIAL', 'SUSPENDED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "Tenant" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "plan" "TenantPlan" NOT NULL DEFAULT 'PRO',
  "status" "TenantStatus" NOT NULL DEFAULT 'ACTIVE',
  "ownerEmail" TEXT NOT NULL,
  "customDomain" TEXT,
  "logoUrl" TEXT,
  "primaryColor" TEXT DEFAULT '#1C1917',
  "maxStaff" INTEGER NOT NULL DEFAULT 15,
  "maxMonthlyOrders" INTEGER NOT NULL DEFAULT 500,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Tenant_slug_key" ON "Tenant"("slug");
CREATE INDEX IF NOT EXISTS "Tenant_slug_idx" ON "Tenant"("slug");
CREATE INDEX IF NOT EXISTS "Tenant_status_idx" ON "Tenant"("status");

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "tenantId" TEXT;
CREATE INDEX IF NOT EXISTS "User_tenantId_idx" ON "User"("tenantId");

DO $$ BEGIN
  ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "RolePermission" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT 'GLOBAL';
DROP INDEX IF EXISTS "RolePermission_role_moduleKey_key";
DROP INDEX IF EXISTS "RolePermission_role_idx";
CREATE UNIQUE INDEX IF NOT EXISTS "RolePermission_tenantId_role_moduleKey_key" ON "RolePermission"("tenantId", "role", "moduleKey");
CREATE INDEX IF NOT EXISTS "RolePermission_tenantId_role_idx" ON "RolePermission"("tenantId", "role");
