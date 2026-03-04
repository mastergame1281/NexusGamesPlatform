-- AlterEnum: Add HELD to CommissionStatus
ALTER TYPE "CommissionStatus" ADD VALUE IF NOT EXISTS 'HELD';

-- AlterTable: Add exchange_rates to tenant_affiliate_configs
ALTER TABLE "tenant_affiliate_configs" ADD COLUMN IF NOT EXISTS "exchange_rates" JSONB;
