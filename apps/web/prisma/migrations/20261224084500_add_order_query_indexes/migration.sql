CREATE INDEX IF NOT EXISTS "Order_createdAt_idx" ON "Order"("createdAt");
CREATE INDEX IF NOT EXISTS "StitchingOrder_cutterId_idx" ON "StitchingOrder"("cutterId");
CREATE INDEX IF NOT EXISTS "StitchingOrder_status_createdAt_idx" ON "StitchingOrder"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "StitchingOrder_createdAt_idx" ON "StitchingOrder"("createdAt");
