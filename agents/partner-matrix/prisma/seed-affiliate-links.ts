/**
 * Seed script to create default affiliate links for existing affiliates
 * Run with: npx ts-node prisma/seed-affiliate-links.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedAffiliateLinks() {
  console.log('Starting affiliate links seed...');

  // Get all affiliates without any links
  const affiliatesWithoutLinks = await prisma.affiliate.findMany({
    where: {
      affiliateLinks: {
        none: {},
      },
      status: 'ACTIVE',
    },
    include: {
      _count: {
        select: { affiliateLinks: true },
      },
    },
  });

  console.log(`Found ${affiliatesWithoutLinks.length} affiliates without links`);

  for (const affiliate of affiliatesWithoutLinks) {
    try {
      // Get tenant config for tracking domain
      const tenantConfig = await prisma.tenantAffiliateConfig.findUnique({
        where: { tenantId: affiliate.tenantId },
      });

      const domain = tenantConfig?.trackingDomain || 'www.goldplaycasino.com';
      const keywords = `default-${affiliate.code.toLowerCase()}`;
      const trackingUrl = `https://${domain}/register?ref=${keywords}&aff=${affiliate.code}`;

      await prisma.affiliateLink.create({
        data: {
          tenantId: affiliate.tenantId,
          affiliateId: affiliate.id,
          domain,
          keywords,
          landingPage: '/',
          trackingUrl,
          status: 'ACTIVE',
        },
      });

      console.log(`Created link for affiliate ${affiliate.code} (${affiliate.id})`);
    } catch (error: any) {
      console.error(`Failed to create link for ${affiliate.code}: ${error.message}`);
    }
  }

  console.log('Seed completed!');
}

seedAffiliateLinks()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
