CREATE TABLE IF NOT EXISTS "SpecialRequirement" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "category" TEXT,
  "extraPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SpecialRequirement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SpecialRequirement_isActive_idx" ON "SpecialRequirement"("isActive");
CREATE INDEX IF NOT EXISTS "SpecialRequirement_category_idx" ON "SpecialRequirement"("category");

ALTER TABLE "StitchingOrder"
  ADD COLUMN IF NOT EXISTS "specialRequirements" JSONB;
