-- Add logoUrl column to SiteAppearance
ALTER TABLE "SiteAppearance" ADD COLUMN IF NOT EXISTS "logoUrl" TEXT;
