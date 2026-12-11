CREATE TABLE IF NOT EXISTS "SiteAppearance" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "brandName" TEXT NOT NULL DEFAULT 'TailorHub',
  "tagline" TEXT NOT NULL DEFAULT 'Bespoke Atelier & Ready-Made Fashion',
  "primaryColor" TEXT NOT NULL DEFAULT '#1C1917',
  "accentColor" TEXT NOT NULL DEFAULT '#A16207',
  "backgroundColor" TEXT NOT NULL DEFAULT '#FAFAF9',
  "cardColor" TEXT NOT NULL DEFAULT '#FFFFFF',
  "borderColor" TEXT NOT NULL DEFAULT '#E7E5E4',
  "inputColor" TEXT NOT NULL DEFAULT '#FFFFFF',
  "borderRadius" TEXT NOT NULL DEFAULT '0.75rem',
  "cardStyle" TEXT NOT NULL DEFAULT 'bordered',
  "inputStyle" TEXT NOT NULL DEFAULT 'outlined',
  "buttonStyle" TEXT NOT NULL DEFAULT 'rounded',
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SiteAppearance_pkey" PRIMARY KEY ("id")
);
