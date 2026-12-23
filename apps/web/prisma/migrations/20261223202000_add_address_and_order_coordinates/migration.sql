-- Add optional address label and GPS coordinates on Address and StitchingOrder
ALTER TABLE "Address" ADD COLUMN IF NOT EXISTS "label" TEXT;
ALTER TABLE "Address" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;
ALTER TABLE "Address" ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;

ALTER TABLE "StitchingOrder" ADD COLUMN IF NOT EXISTS "addressLatitude" DOUBLE PRECISION;
ALTER TABLE "StitchingOrder" ADD COLUMN IF NOT EXISTS "addressLongitude" DOUBLE PRECISION;
