-- Partner-Matrix Tenant Affiliate Config Migration
-- Creates tenant_affiliate_configs table for tenant-specific affiliate settings

-- =====================================================
-- PHASE 1: Create Enums
-- =====================================================

-- Create enum for commission types
CREATE TYPE "TenantCommissionType" AS ENUM ('REVENUE_SHARE', 'CPA', 'HYBRID');

-- Create enum for payment frequencies
CREATE TYPE "TenantPaymentFrequency" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY');


-- =====================================================
-- PHASE 2: Create Table
-- =====================================================

CREATE TABLE "tenant_affiliate_configs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "commission_type" "TenantCommissionType" NOT NULL DEFAULT 'REVENUE_SHARE',
    "revenue_share_percent" DECIMAL(5,2) NOT NULL DEFAULT 25.0,
    "cpa_amount" DECIMAL(10,2) NOT NULL DEFAULT 50.0,
    "tracking_domain" TEXT,
    "cookie_duration_days" INTEGER NOT NULL DEFAULT 30,
    "postback_urls" JSONB NOT NULL DEFAULT '{}',
    "default_deal_template" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_affiliate_configs_pkey" PRIMARY KEY ("id")
);


-- =====================================================
-- PHASE 3: Create Indexes and Constraints
-- =====================================================

-- Unique constraint on tenant_id (one config per tenant)
CREATE UNIQUE INDEX "tenant_affiliate_configs_tenant_id_key" ON "tenant_affiliate_configs"("tenant_id");

-- Index for tenant lookups
CREATE INDEX "idx_tenant_affiliate_configs_tenant" ON "tenant_affiliate_configs"("tenant_id");
