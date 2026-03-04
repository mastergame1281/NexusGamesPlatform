import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Backfill affiliate_daily_stats from historical data ===\n');

  const affiliates = await prisma.affiliate.findMany({
    where: { status: 'ACTIVE' },
    include: { tier: true },
  });

  console.log(`Found ${affiliates.length} active affiliates\n`);
  let totalCreated = 0;

  for (const affiliate of affiliates) {
    const dealConfig = (affiliate.tier?.dealConfig as any) || {};
    const deductions = dealConfig.deductions || {};

    // Get all activity periods for this affiliate
    const activities = await prisma.playerActivity.findMany({
      where: { affiliateId: affiliate.id },
      select: { period: true },
      distinct: ['period'],
    });

    for (const { period } of activities) {
      // Parse period (YYYY-MM) to date (1st of month)
      const [year, month] = period.split('-').map(Number);
      const date = new Date(year, month - 1, 1);

      // Aggregate activity for this period
      const totals = await prisma.playerActivity.aggregate({
        where: { affiliateId: affiliate.id, period },
        _sum: {
          totalBets: true, totalWins: true,
          bonusAmount: true, chargebackAmount: true, betCount: true,
        },
        _count: { playerId: true },
      });

      const turnover = Number(totals._sum?.totalBets || 0);
      const totalWins = Number(totals._sum?.totalWins || 0);
      const ggr = turnover - totalWins;
      const playerCount = totals._count?.playerId || 0;
      const betCount = Number(totals._sum?.betCount || 0);

      let platformFee = 0, paymentFee = 0, jackpotFee = 0;
      let providerRoyaltyAmt = 0, taxFeeAmt = 0, licensingFeeAmt = 0;
      let bonusDed = 0, chargebackDed = 0;

      if (ggr > 0) {
        platformFee = ggr * (deductions.platformFeePercentage || 0) / 100;
        paymentFee = ggr * (deductions.paymentProcessingPercentage || 0) / 100;
        jackpotFee = ggr * (deductions.jackpotContributionPercentage || 0) / 100;
        providerRoyaltyAmt = ggr * (deductions.providerRoyaltyPercentage || 0) / 100;
        taxFeeAmt = ggr * (deductions.taxPercentage || 0) / 100;
        licensingFeeAmt = ggr * (deductions.licensingFeePercentage || 0) / 100;
        if (deductions.bonusDeduction) bonusDed = Number(totals._sum?.bonusAmount || 0);
        if (deductions.chargebackDeduction) chargebackDed = Number(totals._sum?.chargebackAmount || 0);
      }

      const totalDed = platformFee + paymentFee + jackpotFee + providerRoyaltyAmt + taxFeeAmt + licensingFeeAmt + bonusDed + chargebackDed;
      const netRev = ggr - totalDed;

      // Get commission for this period
      const commData = await prisma.commission.aggregate({
        where: { affiliateId: affiliate.id, period: { startsWith: period } },
        _sum: { commissionAmount: true, carryoverAmount: true },
      });

      const r = (n: number) => Math.round(n * 100) / 100;

      await prisma.affiliateDailyStat.upsert({
        where: { affiliateId_date: { affiliateId: affiliate.id, date } },
        create: {
          tenantId: affiliate.tenantId, affiliateId: affiliate.id, date,
          turnover: r(turnover), totalWins: r(totalWins), ggr: r(ggr),
          playerCount, betCount,
          platformFee: r(platformFee), paymentFee: r(paymentFee),
          jackpotFee: r(jackpotFee), providerRoyalty: r(providerRoyaltyAmt),
          taxFee: r(taxFeeAmt), licensingFee: r(licensingFeeAmt),
          bonusDeduction: r(bonusDed), chargebackDeduction: r(chargebackDed),
          totalDeductions: r(totalDed), netRevenue: r(netRev),
          commission: r(Number(commData._sum?.commissionAmount || 0)),
          carryover: r(Number(commData._sum?.carryoverAmount || 0)),
        },
        update: {
          turnover: r(turnover), totalWins: r(totalWins), ggr: r(ggr),
          playerCount, betCount,
          platformFee: r(platformFee), paymentFee: r(paymentFee),
          jackpotFee: r(jackpotFee), providerRoyalty: r(providerRoyaltyAmt),
          taxFee: r(taxFeeAmt), licensingFee: r(licensingFeeAmt),
          bonusDeduction: r(bonusDed), chargebackDeduction: r(chargebackDed),
          totalDeductions: r(totalDed), netRevenue: r(netRev),
          commission: r(Number(commData._sum?.commissionAmount || 0)),
          carryover: r(Number(commData._sum?.carryoverAmount || 0)),
        },
      });

      console.log(`  ${affiliate.username} period=${period}: GGR=${r(ggr)}, deductions=${r(totalDed)}, net=${r(netRev)}`);
      totalCreated++;
    }
  }

  console.log(`\n=== Backfill complete: ${totalCreated} daily stat records created/updated ===`);
}

main()
  .catch((e) => { console.error('Backfill failed:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
