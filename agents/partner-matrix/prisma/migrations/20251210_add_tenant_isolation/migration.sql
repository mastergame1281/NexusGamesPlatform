-- Partner-Matrix Multi-Tenant Isolation Migration
-- Adds tenantId to all entities for complete tenant isolation

-- =====================================================
-- PHASE 1: Add tenantId columns (nullable initially)
-- =====================================================

-- Affiliates table
ALTER TABLE "affiliates" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Commission Deals table
ALTER TABLE "commission_deals" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Tracking Clicks table
ALTER TABLE "tracking_clicks" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Tracking Impressions table
ALTER TABLE "tracking_impressions" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Player Attribution table
ALTER TABLE "player_attribution" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Commissions table
ALTER TABLE "commissions" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Agent Credits table
ALTER TABLE "agent_credits" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Marketing Materials table
ALTER TABLE "marketing_materials" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Campaigns table
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Payments table
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Messages table
ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Notifications table
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Fraud Logs table (nullable for cross-tenant fraud detection)
ALTER TABLE "fraud_logs" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Audit Logs table
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Player Activities table
ALTER TABLE "player_activities" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;

-- Postback Logs table
ALTER TABLE "postback_logs" ADD COLUMN IF NOT EXISTS "tenant_id" TEXT;


-- =====================================================
-- PHASE 2: Backfill with default tenant
-- Use 'default' as the default tenant ID for existing data
-- =====================================================

UPDATE "affiliates" SET "tenant_id" = 'default' WHERE "tenant_id" IS NULL;

UPDATE "commission_deals" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "commission_deals"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "tracking_clicks" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "tracking_clicks"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "tracking_impressions" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "tracking_impressions"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "player_attribution" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "player_attribution"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "commissions" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "commissions"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "agent_credits" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "agent_credits"."agent_id"
) WHERE "tenant_id" IS NULL;

UPDATE "marketing_materials" SET "tenant_id" = COALESCE(
  (SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "marketing_materials"."affiliate_id"),
  'default'
) WHERE "tenant_id" IS NULL;

UPDATE "campaigns" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "campaigns"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "payments" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "payments"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "messages" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "messages"."recipient_id"
) WHERE "tenant_id" IS NULL;

UPDATE "notifications" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "notifications"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "player_activities" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "player_activities"."affiliate_id"
) WHERE "tenant_id" IS NULL;

UPDATE "postback_logs" SET "tenant_id" = (
  SELECT "tenant_id" FROM "affiliates" WHERE "affiliates"."id" = "postback_logs"."affiliate_id"
) WHERE "tenant_id" IS NULL;

-- Audit logs - set to default for existing
UPDATE "audit_logs" SET "tenant_id" = 'default' WHERE "tenant_id" IS NULL;


-- =====================================================
-- PHASE 3: Make columns NOT NULL (except where noted)
-- =====================================================

ALTER TABLE "affiliates" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "commission_deals" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "tracking_clicks" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "tracking_impressions" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "player_attribution" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "commissions" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "agent_credits" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "marketing_materials" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "campaigns" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "payments" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "messages" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "notifications" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "player_activities" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "postback_logs" ALTER COLUMN "tenant_id" SET NOT NULL;
-- Note: fraud_logs.tenant_id and audit_logs.tenant_id remain NULLABLE


-- =====================================================
-- PHASE 4: Create indexes for tenant queries
-- =====================================================

-- Affiliates indexes
CREATE INDEX IF NOT EXISTS "idx_affiliates_tenant" ON "affiliates"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_affiliates_tenant_status" ON "affiliates"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "idx_affiliates_tenant_parent" ON "affiliates"("tenant_id", "parent_id");

-- Commission Deals indexes
CREATE INDEX IF NOT EXISTS "idx_commission_deals_tenant" ON "commission_deals"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_commission_deals_tenant_affiliate" ON "commission_deals"("tenant_id", "affiliate_id");

-- Tracking Clicks indexes
CREATE INDEX IF NOT EXISTS "idx_tracking_clicks_tenant" ON "tracking_clicks"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_tracking_clicks_tenant_affiliate" ON "tracking_clicks"("tenant_id", "affiliate_id");

-- Tracking Impressions indexes
CREATE INDEX IF NOT EXISTS "idx_tracking_impressions_tenant" ON "tracking_impressions"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_tracking_impressions_tenant_affiliate" ON "tracking_impressions"("tenant_id", "affiliate_id");

-- Player Attribution indexes
CREATE INDEX IF NOT EXISTS "idx_player_attribution_tenant" ON "player_attribution"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_player_attribution_tenant_affiliate" ON "player_attribution"("tenant_id", "affiliate_id");

-- Commissions indexes
CREATE INDEX IF NOT EXISTS "idx_commissions_tenant" ON "commissions"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_commissions_tenant_affiliate" ON "commissions"("tenant_id", "affiliate_id");
CREATE INDEX IF NOT EXISTS "idx_commissions_tenant_status" ON "commissions"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "idx_commissions_tenant_period" ON "commissions"("tenant_id", "period");

-- Agent Credits indexes
CREATE INDEX IF NOT EXISTS "idx_agent_credits_tenant" ON "agent_credits"("tenant_id");

-- Marketing Materials indexes
CREATE INDEX IF NOT EXISTS "idx_marketing_materials_tenant" ON "marketing_materials"("tenant_id");

-- Campaigns indexes
CREATE INDEX IF NOT EXISTS "idx_campaigns_tenant" ON "campaigns"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_campaigns_tenant_affiliate" ON "campaigns"("tenant_id", "affiliate_id");

-- Payments indexes
CREATE INDEX IF NOT EXISTS "idx_payments_tenant" ON "payments"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_payments_tenant_status" ON "payments"("tenant_id", "status");

-- Messages indexes
CREATE INDEX IF NOT EXISTS "idx_messages_tenant" ON "messages"("tenant_id");

-- Notifications indexes
CREATE INDEX IF NOT EXISTS "idx_notifications_tenant" ON "notifications"("tenant_id");

-- Fraud Logs indexes
CREATE INDEX IF NOT EXISTS "idx_fraud_logs_tenant" ON "fraud_logs"("tenant_id");

-- Audit Logs indexes
CREATE INDEX IF NOT EXISTS "idx_audit_logs_tenant" ON "audit_logs"("tenant_id");

-- Player Activities indexes
CREATE INDEX IF NOT EXISTS "idx_player_activities_tenant" ON "player_activities"("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_player_activities_tenant_affiliate_period" ON "player_activities"("tenant_id", "affiliate_id", "period");

-- Postback Logs indexes
CREATE INDEX IF NOT EXISTS "idx_postback_logs_tenant" ON "postback_logs"("tenant_id");


-- =====================================================
-- PHASE 5: Update unique constraints
-- Affiliate code is now unique per tenant, not globally
-- =====================================================

-- Drop old global unique constraint on affiliate code
ALTER TABLE "affiliates" DROP CONSTRAINT IF EXISTS "affiliates_code_key";

-- Add new tenant-scoped unique constraint
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_tenant_code_unique" UNIQUE ("tenant_id", "code");
