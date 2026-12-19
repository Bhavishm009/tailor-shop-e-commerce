CREATE TABLE IF NOT EXISTS "AppRelease" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'android',
    "versionName" TEXT NOT NULL,
    "versionCode" INTEGER NOT NULL,
    "apkUrl" TEXT NOT NULL,
    "releaseNotes" TEXT NOT NULL DEFAULT '',
    "isMandatory" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppRelease_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AppRelease_platform_isActive_versionCode_idx"
ON "AppRelease"("platform", "isActive", "versionCode");

CREATE TABLE IF NOT EXISTS "MobileDeviceToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'android',
    "appVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MobileDeviceToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MobileDeviceToken_token_key"
ON "MobileDeviceToken"("token");

CREATE INDEX IF NOT EXISTS "MobileDeviceToken_userId_idx"
ON "MobileDeviceToken"("userId");

CREATE INDEX IF NOT EXISTS "MobileDeviceToken_platform_idx"
ON "MobileDeviceToken"("platform");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'MobileDeviceToken_userId_fkey'
    ) THEN
        ALTER TABLE "MobileDeviceToken"
        ADD CONSTRAINT "MobileDeviceToken_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
