-- CreateEnum
CREATE TYPE "AffiliateType" AS ENUM ('AFFILIATE', 'AGENT', 'MASTER_AGENT');

-- CreateEnum
CREATE TYPE "AffiliateStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "DealType" AS ENUM ('REVENUE_SHARE', 'CPA', 'HYBRID', 'TURNOVER', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MarketingMaterialType" AS ENUM ('BANNER', 'LANDING_PAGE', 'EMAIL_TEMPLATE', 'SOCIAL_MEDIA');

-- CreateEnum
CREATE TYPE "TrackingEventType" AS ENUM ('CLICK', 'IMPRESSION', 'REGISTRATION', 'DEPOSIT', 'CONVERSION');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'PAYPAL', 'SKRILL', 'NETELLER', 'CRYPTO', 'WIRE');

-- CreateTable
CREATE TABLE "affiliates" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "AffiliateType" NOT NULL,
    "parent_id" TEXT,
    "company_name" TEXT NOT NULL,
    "contact_email" TEXT NOT NULL,
    "contact_phone" TEXT,
    "website" TEXT,
    "status" "AffiliateStatus" NOT NULL,
    "tier_level" INTEGER NOT NULL DEFAULT 1,
    "kyc_status" TEXT NOT NULL,
    "password_hash" TEXT,
    "api_key" TEXT,
    "default_currency" TEXT NOT NULL DEFAULT 'USD',
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "language" TEXT NOT NULL DEFAULT 'en',
    "metadata" JSONB,
    "tags" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "activated_at" TIMESTAMP(3),

    CONSTRAINT "affiliates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_deals" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "deal_type" "DealType" NOT NULL,
    "rev_share_percentage" DECIMAL(5,2),
    "tiered_rates" JSONB,
    "cpa_amount" DECIMAL(10,2),
    "hybrid_config" JSONB,
    "turnover_percentage" DECIMAL(5,2),
    "currency" TEXT NOT NULL,
    "negative_carryover" BOOLEAN NOT NULL DEFAULT false,
    "high_roller_exclusion" BOOLEAN NOT NULL DEFAULT false,
    "high_roller_threshold" DECIMAL(10,2),
    "product_rates" JSONB,
    "deductions" JSONB,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracking_clicks" (
    "id" TEXT NOT NULL,
    "click_id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "campaign_id" TEXT,
    "source" TEXT,
    "medium" TEXT,
    "term" TEXT,
    "content" TEXT,
    "ip_address" TEXT NOT NULL,
    "user_agent" TEXT NOT NULL,
    "device_fingerprint" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "referrer" TEXT,
    "landing_page" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "converted" BOOLEAN NOT NULL DEFAULT false,
    "converted_at" TIMESTAMP(3),

    CONSTRAINT "tracking_clicks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracking_impressions" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "campaign_id" TEXT,
    "material_id" TEXT,
    "ip_address" TEXT NOT NULL,
    "user_agent" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tracking_impressions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_attribution" (
    "player_id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "click_id" TEXT,
    "attribution_type" TEXT NOT NULL,
    "registration_date" TIMESTAMP(3) NOT NULL,
    "first_deposit_date" TIMESTAMP(3),
    "attribution_chain" JSONB NOT NULL,
    "source" TEXT,
    "medium" TEXT,
    "campaign" TEXT,
    "tags" JSONB,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_attribution_pkey" PRIMARY KEY ("player_id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "calculation_date" DATE NOT NULL,
    "period" TEXT NOT NULL,
    "commission_type" TEXT NOT NULL,
    "gross_revenue" DECIMAL(15,2) NOT NULL,
    "net_revenue" DECIMAL(15,2) NOT NULL,
    "deductions" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "commission_rate" DECIMAL(5,2) NOT NULL,
    "commission_amount" DECIMAL(15,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "product_breakdown" JSONB NOT NULL,
    "status" "CommissionStatus" NOT NULL,
    "payment_id" TEXT,
    "paid_at" TIMESTAMP(3),
    "carryover_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_credits" (
    "id" TEXT NOT NULL,
    "agent_id" TEXT NOT NULL,
    "credit_limit" DECIMAL(15,2) NOT NULL,
    "used_credit" DECIMAL(15,2) NOT NULL,
    "available_credit" DECIMAL(15,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "last_settlement" DATE,
    "risk_level" TEXT NOT NULL DEFAULT 'MEDIUM',
    "auto_approval" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_credits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "marketing_materials" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT,
    "type" "MarketingMaterialType" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "tracking_url" TEXT NOT NULL,
    "embed_code" TEXT,
    "image_url" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "performance_stats" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "budget" DECIMAL(10,2),
    "currency" TEXT,
    "utm_source" TEXT,
    "utm_medium" TEXT,
    "utm_campaign" TEXT,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "revenue" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "account_details" JSONB NOT NULL,
    "transaction_id" TEXT,
    "processing_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "net_amount" DECIMAL(15,2) NOT NULL,
    "notes" TEXT,
    "processed_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "sender_id" TEXT,
    "recipient_id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "attachments" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "affiliate_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fraud_logs" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "affiliate_id" TEXT,
    "player_id" TEXT,
    "ip_address" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "action_taken" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fraud_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "user_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "affiliates_code_key" ON "affiliates"("code");

-- CreateIndex
CREATE UNIQUE INDEX "affiliates_api_key_key" ON "affiliates"("api_key");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_clicks_click_id_key" ON "tracking_clicks"("click_id");

-- CreateIndex
CREATE INDEX "tracking_clicks_click_id_idx" ON "tracking_clicks"("click_id");

-- CreateIndex
CREATE INDEX "tracking_clicks_affiliate_id_timestamp_idx" ON "tracking_clicks"("affiliate_id", "timestamp");

-- CreateIndex
CREATE INDEX "tracking_clicks_ip_address_timestamp_idx" ON "tracking_clicks"("ip_address", "timestamp");

-- CreateIndex
CREATE INDEX "tracking_impressions_affiliate_id_timestamp_idx" ON "tracking_impressions"("affiliate_id", "timestamp");

-- CreateIndex
CREATE INDEX "player_attribution_affiliate_id_idx" ON "player_attribution"("affiliate_id");

-- CreateIndex
CREATE INDEX "commissions_affiliate_id_calculation_date_idx" ON "commissions"("affiliate_id", "calculation_date");

-- CreateIndex
CREATE INDEX "commissions_player_id_idx" ON "commissions"("player_id");

-- CreateIndex
CREATE INDEX "commissions_status_idx" ON "commissions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "agent_credits_agent_id_key" ON "agent_credits"("agent_id");

-- CreateIndex
CREATE INDEX "payments_affiliate_id_status_idx" ON "payments"("affiliate_id", "status");

-- CreateIndex
CREATE INDEX "messages_recipient_id_is_read_idx" ON "messages"("recipient_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_affiliate_id_is_read_idx" ON "notifications"("affiliate_id", "is_read");

-- CreateIndex
CREATE INDEX "fraud_logs_type_created_at_idx" ON "fraud_logs"("type", "created_at");

-- CreateIndex
CREATE INDEX "fraud_logs_affiliate_id_idx" ON "fraud_logs"("affiliate_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "affiliates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_deals" ADD CONSTRAINT "commission_deals_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_clicks" ADD CONSTRAINT "tracking_clicks_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_clicks" ADD CONSTRAINT "tracking_clicks_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_attribution" ADD CONSTRAINT "player_attribution_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player_attribution"("player_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_credits" ADD CONSTRAINT "agent_credits_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "marketing_materials" ADD CONSTRAINT "marketing_materials_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
