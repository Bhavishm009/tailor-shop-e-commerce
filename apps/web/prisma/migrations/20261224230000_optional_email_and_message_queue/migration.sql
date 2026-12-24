-- Make User.email nullable and index User.phone for email-optional phone/email auth
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "User_phone_idx" ON "User"("phone");

-- Transactional OutboundMessage queue for WhatsApp & Email auto-delivery and retry (deleted once sent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OutboundChannel') THEN
    CREATE TYPE "OutboundChannel" AS ENUM ('WHATSAPP', 'EMAIL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OutboundStatus') THEN
    CREATE TYPE "OutboundStatus" AS ENUM ('PENDING', 'PROCESSING', 'FAILED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "OutboundMessage" (
  "id" TEXT NOT NULL,
  "channel" "OutboundChannel" NOT NULL,
  "eventType" TEXT NOT NULL,
  "recipientRole" TEXT NOT NULL DEFAULT 'CUSTOMER',
  "recipientUserId" TEXT,
  "recipientName" TEXT,
  "recipientPhone" TEXT,
  "recipientEmail" TEXT,
  "subject" TEXT,
  "bodyText" TEXT NOT NULL,
  "bodyHtml" TEXT,
  "mediaUrls" JSONB,
  "whatsappUrl" TEXT,
  "whatsappMobileUrl" TEXT,
  "status" "OutboundStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 6,
  "nextRetryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OutboundMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OutboundMessage_status_nextRetryAt_createdAt_idx" ON "OutboundMessage"("status", "nextRetryAt", "createdAt");
CREATE INDEX IF NOT EXISTS "OutboundMessage_eventType_createdAt_idx" ON "OutboundMessage"("eventType", "createdAt");
CREATE INDEX IF NOT EXISTS "OutboundMessage_recipientUserId_idx" ON "OutboundMessage"("recipientUserId");
