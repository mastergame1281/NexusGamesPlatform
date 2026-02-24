import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * One-time migration: assign default tier to all affiliates missing tierId.
 *
 * For each tenant:
 *  1. Find or create a default AffiliateTier using TenantAffiliateConfig
 *  2. Bulk-update all affiliates with null tierId to the default tier
 *
 * Safe to run multiple times (idempotent).
 *
 * Usage:
 *   npx ts-node prisma/migrate-assign-default-tiers.ts
 *   # or with dotenv:
 *   npx ts-node -r dotenv/config prisma/migrate-assign-default-tiers.ts
 */
async function main() {
  console.log('=== Migrate: Assign default tiers to affiliates ===\n');

  // Find all tenants that have affiliates without a tier
  const tenantsWithUnassigned = await prisma.affiliate.findMany({
    where: { tierId: null },
    select: { tenantId: true },
    distinct: ['tenantId'],
  });

  if (tenantsWithUnassigned.length === 0) {
    console.log('All affiliates already have tiers assigned. Nothing to do.');
    return;
  }

  console.log(`Found ${tenantsWithUnassigned.length} tenant(s) with unassigned affiliates.\n`);

  let totalUpdated = 0;
  let tiersCreated = 0;

  for (const { tenantId } of tenantsWithUnassigned) {
    // Count unassigned affiliates for this tenant
    const unassignedCount = await prisma.affiliate.count({
      where: { tenantId, tierId: null },
    });

    console.log(`Tenant ${tenantId}: ${unassignedCount} affiliate(s) without tier`);

    // Find existing default tier
    let defaultTier = await prisma.affiliateTier.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });

    if (!defaultTier) {
      // Build deal config from TenantAffiliateConfig or sensible defaults
      const tenantConfig = await prisma.tenantAffiliateConfig.findUnique({
        where: { tenantId },
      });

      const dealConfig = {
        dealType: tenantConfig?.commissionType || 'REVENUE_SHARE',
        revSharePercentage: tenantConfig ? Number(tenantConfig.revenueSharePercent) : 25,
        cpaAmount: tenantConfig ? Number(tenantConfig.cpaAmount) : 50,
        currency: 'USD',
        negativeCarryover: true,
        ...(tenantConfig?.defaultDealTemplate as object || {}),
      };

      defaultTier = await prisma.affiliateTier.create({
        data: {
          tenantId,
          name: 'Default',
          level: 1,
          isDefault: true,
          isActive: true,
          dealConfig,
        },
      });

      tiersCreated++;
      console.log(`  -> Created default tier "${defaultTier.name}" (${defaultTier.id})`);
      console.log(`     dealConfig: ${JSON.stringify(dealConfig)}`);
    } else {
      console.log(`  -> Using existing tier "${defaultTier.name}" (${defaultTier.id})`);
    }

    // Bulk-update all unassigned affiliates
    const result = await prisma.affiliate.updateMany({
      where: { tenantId, tierId: null },
      data: { tierId: defaultTier.id },
    });

    totalUpdated += result.count;
    console.log(`  -> Updated ${result.count} affiliate(s)\n`);
  }

  console.log('=== Migration complete ===');
  console.log(`  Tiers created: ${tiersCreated}`);
  console.log(`  Affiliates updated: ${totalUpdated}`);
}

main()
  .catch((e) => {
    console.error('Migration failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
