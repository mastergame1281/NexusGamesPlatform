-- CreateTable: affiliate_tiers
CREATE TABLE "affiliate_tiers" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "deal_config" JSONB NOT NULL,
    "promotion_criteria" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "affiliate_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: unique tier name per tenant
CREATE UNIQUE INDEX "affiliate_tiers_tenant_id_name_key" ON "affiliate_tiers"("tenant_id", "name");

-- CreateIndex: unique tier level per tenant
CREATE UNIQUE INDEX "affiliate_tiers_tenant_id_level_key" ON "affiliate_tiers"("tenant_id", "level");

-- CreateIndex: tenant lookup
CREATE INDEX "affiliate_tiers_tenant_id_idx" ON "affiliate_tiers"("tenant_id");

-- CreateIndex: default tier lookup
CREATE INDEX "affiliate_tiers_tenant_id_is_default_idx" ON "affiliate_tiers"("tenant_id", "is_default");

-- AlterTable: Add tier_id to affiliates
ALTER TABLE "affiliates" ADD COLUMN "tier_id" TEXT;

-- CreateIndex: affiliate tier lookup
CREATE INDEX "affiliates_tenant_id_tier_id_idx" ON "affiliates"("tenant_id", "tier_id");

-- AddForeignKey: affiliates.tier_id -> affiliate_tiers.id
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_tier_id_fkey" FOREIGN KEY ("tier_id") REFERENCES "affiliate_tiers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: Make affiliate_id nullable in commission_deals (for tier-based deals)
ALTER TABLE "commission_deals" ALTER COLUMN "affiliate_id" DROP NOT NULL;

-- AlterTable: Add is_custom_override to commission_deals
ALTER TABLE "commission_deals" ADD COLUMN "is_custom_override" BOOLEAN NOT NULL DEFAULT true;
