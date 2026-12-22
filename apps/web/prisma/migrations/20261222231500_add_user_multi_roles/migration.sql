-- Add multi-role support to User while keeping User.role as primary role
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "roles" "UserRole"[] NOT NULL DEFAULT ARRAY[]::"UserRole"[];
UPDATE "User" SET "roles" = ARRAY["role"]::"UserRole"[] WHERE cardinality("roles") = 0;
CREATE INDEX IF NOT EXISTS "User_roles_idx" ON "User" USING GIN ("roles");
