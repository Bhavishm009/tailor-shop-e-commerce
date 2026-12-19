-- Add studio image column to StitchingService
ALTER TABLE "StitchingService" ADD COLUMN IF NOT EXISTS "image" TEXT;
