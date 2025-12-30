/**
 * Migration Script: Migrate existing affiliates to tier-based system
 *
 * This script:
 * 1. Creates a default tier for each tenant
 * 2. Assigns all existing affiliates to their tenant's default tier
 * 3. Marks all existing CommissionDeals as custom overrides
 *
 * Run with: npx ts-node src/scripts/migrate-to-tiers.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface MigrationResult {
  tenantsProcessed: number;
  tiersCreated: number;
  affiliatesUpdated: number;
  dealsUpdated: number;
  errors: string[];
}

async function migrateToTiers(): Promise<MigrationResult> {
  const result: MigrationResult = {
    tenantsProcessed: 0,
    tiersCreated: 0,
    affiliatesUpdated: 0,
    dealsUpdated: 0,
    errors: [],
  };

  console.log('Starting tier migration...');

  try {
    // Step 1: Get all unique tenant IDs from affiliates
    const tenants = await prisma.affiliate.findMany({
      select: { tenantId: true },
      distinct: ['tenantId'],
    });

    console.log(`Found ${tenants.length} tenants to process`);

    for (const { tenantId } of tenants) {
      console.log(`\nProcessing tenant: ${tenantId}`);

      try {
        // Check if default tier already exists
        const existingTier = await prisma.affiliateTier.findFirst({
          where: { tenantId, isDefault: true },
        });

        if (existingTier) {
          console.log(`  Default tier already exists: ${existingTier.name}`);
        } else {
          // Create default tier
          const defaultTier = await prisma.affiliateTier.create({
            data: {
              tenantId,
              name: 'Default',
              level: 1,
              isDefault: true,
              isActive: true,
              dealConfig: {
                dealType: 'REVENUE_SHARE',
                revSharePercentage: 25,
                currency: 'USD',
                calculationPeriod: 'MONTHLY',
                negativeCarryover: true,
                highRollerExclusion: false,
              },
            },
          });
          console.log(`  Created default tier: ${defaultTier.id}`);
          result.tiersCreated++;
        }

        // Get the default tier (either existing or newly created)
        const tier = await prisma.affiliateTier.findFirst({
          where: { tenantId, isDefault: true },
        });

        if (!tier) {
          throw new Error('Default tier not found after creation');
        }

        // Assign all affiliates without a tier to the default tier
        const affiliatesWithoutTier = await prisma.affiliate.count({
          where: { tenantId, tierId: null },
        });

        if (affiliatesWithoutTier > 0) {
          const updated = await prisma.affiliate.updateMany({
            where: { tenantId, tierId: null },
            data: { tierId: tier.id },
          });
          console.log(`  Assigned ${updated.count} affiliates to default tier`);
          result.affiliatesUpdated += updated.count;
        } else {
          console.log('  All affiliates already have tiers');
        }

        result.tenantsProcessed++;
      } catch (error) {
        const errorMsg = `Error processing tenant ${tenantId}: ${error instanceof Error ? error.message : String(error)}`;
        console.error(`  ${errorMsg}`);
        result.errors.push(errorMsg);
      }
    }

    // Step 2: Mark all existing deals as custom overrides
    console.log('\nMarking existing deals as custom overrides...');

    const dealsToUpdate = await prisma.commissionDeal.count({
      where: { isCustomOverride: false },
    });

    if (dealsToUpdate > 0) {
      const updatedDeals = await prisma.commissionDeal.updateMany({
        where: {
          // Update all deals that don't have the flag set
          OR: [
            { isCustomOverride: false },
            // For deals created before migration, isCustomOverride might be null
          ],
        },
        data: { isCustomOverride: true },
      });
      console.log(`Marked ${updatedDeals.count} deals as custom overrides`);
      result.dealsUpdated = updatedDeals.count;
    } else {
      // Update all deals anyway (in case there's no isCustomOverride false but needs setting)
      const allDeals = await prisma.commissionDeal.updateMany({
        data: { isCustomOverride: true },
      });
      console.log(`Updated ${allDeals.count} total deals`);
      result.dealsUpdated = allDeals.count;
    }

  } catch (error) {
    const errorMsg = `Migration failed: ${error instanceof Error ? error.message : String(error)}`;
    console.error(errorMsg);
    result.errors.push(errorMsg);
  }

  return result;
}

async function main() {
  console.log('='.repeat(60));
  console.log('AFFILIATE TIER MIGRATION');
  console.log('='.repeat(60));

  const startTime = Date.now();
  const result = await migrateToTiers();
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('\n' + '='.repeat(60));
  console.log('MIGRATION COMPLETE');
  console.log('='.repeat(60));
  console.log(`Duration: ${duration}s`);
  console.log(`Tenants processed: ${result.tenantsProcessed}`);
  console.log(`Tiers created: ${result.tiersCreated}`);
  console.log(`Affiliates updated: ${result.affiliatesUpdated}`);
  console.log(`Deals updated: ${result.dealsUpdated}`);

  if (result.errors.length > 0) {
    console.log(`\nErrors (${result.errors.length}):`);
    result.errors.forEach(e => console.log(`  - ${e}`));
  }

  await prisma.$disconnect();
  process.exit(result.errors.length > 0 ? 1 : 0);
}

main();
