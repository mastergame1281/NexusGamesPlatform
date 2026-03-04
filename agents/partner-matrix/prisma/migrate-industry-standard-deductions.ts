import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Migration: Update all existing tiers and deals with iGaming industry-standard deduction fields.
 *
 * Adds to dealConfig / deductions JSON:
 *   - jackpotContributionPercentage (default: 1%)
 *   - providerRoyaltyPercentage (default: 10%)
 *   - taxPercentage (default: 0% — jurisdiction-specific, set per tenant)
 *   - licensingFeePercentage (default: 0% — set per tenant)
 *   - bonusDeduction: true (industry standard)
 *   - chargebackDeduction: true (industry standard)
 *   - minPayoutAmount (default: 100)
 *   - highRollerExclusion + highRollerThreshold
 *
 * Safe to run multiple times (idempotent — only sets fields if not already present).
 *
 * Usage:
 *   npx ts-node prisma/migrate-industry-standard-deductions.ts
 *   # or with dotenv:
 *   npx ts-node -r dotenv/config prisma/migrate-industry-standard-deductions.ts
 */

// Industry-standard defaults
const DEFAULT_DEDUCTIONS = {
  platformFeePercentage: 5,
  paymentProcessingPercentage: 3,
  jackpotContributionPercentage: 1,
  providerRoyaltyPercentage: 10,
  taxPercentage: 0,
  licensingFeePercentage: 0,
  bonusDeduction: true,
  chargebackDeduction: true,
};

const DEFAULT_DEAL_EXTRAS = {
  minPayoutAmount: 100,
  highRollerExclusion: true,
  highRollerThreshold: 50000,
};

async function main() {
  console.log('=== Migration: Add industry-standard deductions to tiers and deals ===\n');

  // ==========================================
  // 1. Update AffiliateTier dealConfig
  // ==========================================
  const tiers = await prisma.affiliateTier.findMany();
  console.log(`Found ${tiers.length} tier(s) to update.\n`);

  let tiersUpdated = 0;
  for (const tier of tiers) {
    const config = (tier.dealConfig as Record<string, any>) || {};
    const existingDeductions = (config.deductions as Record<string, any>) || {};

    // Merge: only set fields that are not already present
    const mergedDeductions = {
      ...DEFAULT_DEDUCTIONS,
      ...existingDeductions, // existing values take precedence
    };

    const mergedConfig = {
      ...config,
      deductions: mergedDeductions,
      minPayoutAmount: config.minPayoutAmount ?? DEFAULT_DEAL_EXTRAS.minPayoutAmount,
      highRollerExclusion: config.highRollerExclusion ?? DEFAULT_DEAL_EXTRAS.highRollerExclusion,
      highRollerThreshold: config.highRollerThreshold ?? DEFAULT_DEAL_EXTRAS.highRollerThreshold,
      baseCurrency: config.baseCurrency ?? config.currency ?? 'BDT',
    };

    await prisma.affiliateTier.update({
      where: { id: tier.id },
      data: { dealConfig: mergedConfig },
    });

    tiersUpdated++;
    console.log(`  Tier "${tier.name}" (${tier.id}) — updated dealConfig`);
    console.log(`    deductions: ${JSON.stringify(mergedDeductions)}`);
    console.log(`    minPayoutAmount: ${mergedConfig.minPayoutAmount}`);
    console.log(`    highRollerExclusion: ${mergedConfig.highRollerExclusion} (threshold: ${mergedConfig.highRollerThreshold})`);
    console.log(`    baseCurrency: ${mergedConfig.baseCurrency}\n`);
  }

  // ==========================================
  // 2. Update CommissionDeal deductions
  // ==========================================
  const deals = await prisma.commissionDeal.findMany();
  console.log(`Found ${deals.length} deal(s) to update.\n`);

  let dealsUpdated = 0;
  for (const deal of deals) {
    const existingDeductions = (deal.deductions as Record<string, any>) || {};

    // Merge: existing values take precedence
    const mergedDeductions = {
      ...DEFAULT_DEDUCTIONS,
      ...existingDeductions,
    };

    const updateData: Record<string, any> = {
      deductions: mergedDeductions,
    };

    // Set highRollerExclusion and threshold if not already configured
    if (!deal.highRollerExclusion) {
      updateData.highRollerExclusion = DEFAULT_DEAL_EXTRAS.highRollerExclusion;
    }
    if (!deal.highRollerThreshold) {
      updateData.highRollerThreshold = DEFAULT_DEAL_EXTRAS.highRollerThreshold;
    }

    // Set CPA qualifying deposit for CPA and HYBRID deals
    if ((deal.dealType === 'CPA' || deal.dealType === 'HYBRID') && !deal.cpaQualifyingDeposit) {
      updateData.cpaQualifyingDeposit = 20; // Minimum $20 deposit to qualify for CPA
    }

    // Add minPayoutAmount to deal terms
    const existingTerms = (deal.terms as Record<string, any>) || {};
    if (!existingTerms.minPayoutAmount) {
      updateData.terms = {
        ...existingTerms,
        minPayoutAmount: DEFAULT_DEAL_EXTRAS.minPayoutAmount,
      };
    }

    await prisma.commissionDeal.update({
      where: { id: deal.id },
      data: updateData,
    });

    dealsUpdated++;
    console.log(`  Deal "${deal.name}" (${deal.id}) [${deal.dealType}]`);
    console.log(`    deductions: ${JSON.stringify(mergedDeductions)}`);
    if (updateData.cpaQualifyingDeposit) {
      console.log(`    cpaQualifyingDeposit: ${updateData.cpaQualifyingDeposit}`);
    }
    console.log(`    highRollerExclusion: ${updateData.highRollerExclusion ?? deal.highRollerExclusion} (threshold: ${updateData.highRollerThreshold ?? deal.highRollerThreshold})\n`);
  }

  // ==========================================
  // 3. Update TenantAffiliateConfig with exchange rates
  // ==========================================
  const tenantConfigs = await prisma.tenantAffiliateConfig.findMany();
  console.log(`Found ${tenantConfigs.length} tenant config(s) to update.\n`);

  let configsUpdated = 0;
  for (const config of tenantConfigs) {
    const existingRates = (config as any).exchangeRates;
    if (!existingRates) {
      // Set default BDT exchange rates
      await prisma.tenantAffiliateConfig.update({
        where: { tenantId: config.tenantId },
        data: {
          exchangeRates: {
            BDT: { USD: 0.0091, EUR: 0.0084 },
            USD: { BDT: 110.0, EUR: 0.92 },
            EUR: { BDT: 119.0, USD: 1.09 },
          },
        } as any,
      });

      configsUpdated++;
      console.log(`  Tenant ${config.tenantId} — set default exchange rates (BDT/USD/EUR)`);
    } else {
      console.log(`  Tenant ${config.tenantId} — exchange rates already set, skipping`);
    }
  }

  // ==========================================
  // Summary
  // ==========================================
  console.log('\n=== Migration complete ===');
  console.log(`  Tiers updated: ${tiersUpdated}`);
  console.log(`  Deals updated: ${dealsUpdated}`);
  console.log(`  Tenant configs updated: ${configsUpdated}`);
  console.log('\nDefault deductions applied:');
  console.log(`  Platform fee: ${DEFAULT_DEDUCTIONS.platformFeePercentage}%`);
  console.log(`  Payment processing: ${DEFAULT_DEDUCTIONS.paymentProcessingPercentage}%`);
  console.log(`  Jackpot contribution: ${DEFAULT_DEDUCTIONS.jackpotContributionPercentage}%`);
  console.log(`  Provider royalty: ${DEFAULT_DEDUCTIONS.providerRoyaltyPercentage}%`);
  console.log(`  Tax: ${DEFAULT_DEDUCTIONS.taxPercentage}%`);
  console.log(`  Licensing fee: ${DEFAULT_DEDUCTIONS.licensingFeePercentage}%`);
  console.log(`  Bonus deduction: ${DEFAULT_DEDUCTIONS.bonusDeduction}`);
  console.log(`  Chargeback deduction: ${DEFAULT_DEDUCTIONS.chargebackDeduction}`);
  console.log(`  Min payout: ${DEFAULT_DEAL_EXTRAS.minPayoutAmount}`);
  console.log(`  High-roller threshold: ${DEFAULT_DEAL_EXTRAS.highRollerThreshold}`);
}

main()
  .catch((e) => {
    console.error('Migration failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
