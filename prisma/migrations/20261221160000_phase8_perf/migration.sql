CREATE INDEX IF NOT EXISTS "Lead_email_trgm_idx" ON "Lead" USING gin ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Lead_website_trgm_idx" ON "Lead" USING gin ("website" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Lead_updatedAt_idx" ON "Lead" ("updatedAt");
CREATE INDEX IF NOT EXISTS "Lead_archivedAt_updatedAt_idx" ON "Lead" ("archivedAt", "updatedAt");
CREATE INDEX IF NOT EXISTS "Lead_ownerId_archivedAt_updatedAt_idx" ON "Lead" ("ownerId", "archivedAt", "updatedAt");
