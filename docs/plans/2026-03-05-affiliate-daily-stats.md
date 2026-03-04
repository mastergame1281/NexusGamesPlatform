# Affiliate Daily Stats Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a daily aggregation job that calculates and persists accurate affiliate metrics (GGR, deductions, commission) to a new `affiliate_daily_stats` table, fix the dashboard to read from it, and fix `accumulateActivity` to prevent future netRevenue drift.

**Architecture:** New Prisma model `AffiliateDailyStat` with a midnight cron that iterates active affiliates, computes GGR from `totalBets - totalWins`, applies tier deductions, and upserts. Dashboard/analytics/report services read from daily_stats for historical data and fall back to real-time calculation for today.

**Tech Stack:** NestJS, Prisma ORM, Bull queues, PostgreSQL, `@nestjs/schedule` (Cron)

---

### Task 1: Add Prisma Model

**Files:**
- Modify: `agents/partner-matrix/prisma/schema.prisma` (after PlayerActivity model ~line 885)

**Step 1: Add AffiliateDailyStat model to schema.prisma**

Add after the PlayerActivity model (after line 885):

```prisma
model AffiliateDailyStat {
  id              String   @id @default(uuid())
  tenantId        String   @map("tenant_id")
  affiliateId     String   @map("affiliate_id")
  date            DateTime @db.Date

  // Activity
  turnover        Decimal  @default(0) @map("turnover") @db.Decimal(18, 2)
  totalWins       Decimal  @default(0) @map("total_wins") @db.Decimal(18, 2)
  ggr             Decimal  @default(0) @map("ggr") @db.Decimal(18, 2)
  playerCount     Int      @default(0) @map("player_count")
  betCount        Int      @default(0) @map("bet_count")

  // Deductions
  platformFee          Decimal @default(0) @map("platform_fee") @db.Decimal(18, 2)
  paymentFee           Decimal @default(0) @map("payment_fee") @db.Decimal(18, 2)
  jackpotFee           Decimal @default(0) @map("jackpot_fee") @db.Decimal(18, 2)
  providerRoyalty      Decimal @default(0) @map("provider_royalty") @db.Decimal(18, 2)
  taxFee               Decimal @default(0) @map("tax_fee") @db.Decimal(18, 2)
  licensingFee         Decimal @default(0) @map("licensing_fee") @db.Decimal(18, 2)
  bonusDeduction       Decimal @default(0) @map("bonus_deduction") @db.Decimal(18, 2)
  chargebackDeduction  Decimal @default(0) @map("chargeback_deduction") @db.Decimal(18, 2)
  totalDeductions      Decimal @default(0) @map("total_deductions") @db.Decimal(18, 2)

  // Result
  netRevenue      Decimal  @default(0) @map("net_revenue") @db.Decimal(18, 2)
  commission      Decimal  @default(0) @map("commission") @db.Decimal(18, 2)
  carryover       Decimal  @default(0) @map("carryover") @db.Decimal(18, 2)

  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")

  affiliate       Affiliate @relation(fields: [affiliateId], references: [id])

  @@unique([affiliateId, date])
  @@index([tenantId, affiliateId])
  @@index([tenantId, date])
  @@map("affiliate_daily_stats")
}
```

Also add `dailyStats AffiliateDailyStat[]` to the Affiliate model's relations (around line 175 in schema.prisma, after `affiliateLinks`).

**Step 2: Generate and run migration**

Run: `cd agents/partner-matrix && npx prisma migrate dev --name add-affiliate-daily-stats`

**Step 3: Commit**

```bash
git add agents/partner-matrix/prisma/
git commit -m "feat(partner-matrix): add AffiliateDailyStat schema"
```

---

### Task 2: Create Daily Stats Service

**Files:**
- Create: `agents/partner-matrix/src/modules/commission/daily-stats.service.ts`

**Step 1: Create the service**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DailyStatsService {
  private readonly logger = new Logger(DailyStatsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Aggregate daily stats for all active affiliates for a given date.
   * Idempotent — safe to re-run (upserts by affiliateId+date).
   */
  async aggregateForDate(date: Date): Promise<{ processed: number; errors: number }> {
    const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dateStr = dateOnly.toISOString().slice(0, 10); // YYYY-MM-DD
    const periodMonth = dateStr.slice(0, 7); // YYYY-MM for PlayerActivity lookup

    this.logger.log(`Aggregating daily stats for ${dateStr}`);

    // Get all active affiliates with their tier config
    const affiliates = await this.prisma.affiliate.findMany({
      where: { status: 'ACTIVE' },
      include: { tier: true },
    });

    let processed = 0;
    let errors = 0;

    for (const affiliate of affiliates) {
      try {
        await this.aggregateForAffiliate(affiliate, dateOnly, periodMonth);
        processed++;
      } catch (error) {
        this.logger.error(
          `Failed to aggregate stats for affiliate ${affiliate.id}: ${error}`,
        );
        errors++;
      }
    }

    this.logger.log(
      `Daily stats aggregation complete: ${processed} processed, ${errors} errors`,
    );
    return { processed, errors };
  }

  private async aggregateForAffiliate(
    affiliate: any,
    date: Date,
    periodMonth: string,
  ): Promise<void> {
    const dealConfig = (affiliate.tier?.dealConfig as any) || {};
    const deductions = dealConfig.deductions || {};

    // Query player activities for this affiliate in the month
    // (PlayerActivity is bucketed monthly, not daily)
    const activities = await this.prisma.playerActivity.aggregate({
      where: {
        tenantId: affiliate.tenantId,
        affiliateId: affiliate.id,
        period: periodMonth,
      },
      _sum: {
        totalBets: true,
        totalWins: true,
        bonusAmount: true,
        chargebackAmount: true,
        betCount: true,
      },
      _count: { playerId: true },
    });

    const turnover = Number(activities._sum?.totalBets || 0);
    const totalWins = Number(activities._sum?.totalWins || 0);
    const ggr = turnover - totalWins; // Authoritative GGR from bets-wins
    const playerCount = activities._count?.playerId || 0;
    const betCount = Number(activities._sum?.betCount || 0);

    // Apply deductions only when GGR > 0
    let platformFee = 0;
    let paymentFee = 0;
    let jackpotFee = 0;
    let providerRoyalty = 0;
    let taxFee = 0;
    let licensingFee = 0;
    let bonusDeductionAmt = 0;
    let chargebackDeductionAmt = 0;

    if (ggr > 0) {
      platformFee = ggr * (deductions.platformFeePercentage || 0) / 100;
      paymentFee = ggr * (deductions.paymentProcessingPercentage || 0) / 100;
      jackpotFee = ggr * (deductions.jackpotContributionPercentage || 0) / 100;
      providerRoyalty = ggr * (deductions.providerRoyaltyPercentage || 0) / 100;
      taxFee = ggr * (deductions.taxPercentage || 0) / 100;
      licensingFee = ggr * (deductions.licensingFeePercentage || 0) / 100;

      if (deductions.bonusDeduction) {
        bonusDeductionAmt = Number(activities._sum?.bonusAmount || 0);
      }
      if (deductions.chargebackDeduction) {
        chargebackDeductionAmt = Number(activities._sum?.chargebackAmount || 0);
      }
    }

    const totalDeductions = platformFee + paymentFee + jackpotFee +
      providerRoyalty + taxFee + licensingFee +
      bonusDeductionAmt + chargebackDeductionAmt;
    const netRevenue = ggr - totalDeductions;

    // Get commission data for this affiliate in this period
    const commissionData = await this.prisma.commission.aggregate({
      where: {
        tenantId: affiliate.tenantId,
        affiliateId: affiliate.id,
        period: { startsWith: periodMonth },
      },
      _sum: {
        commissionAmount: true,
        carryoverAmount: true,
      },
    });

    const commission = Number(commissionData._sum?.commissionAmount || 0);
    const carryover = Number(commissionData._sum?.carryoverAmount || 0);

    // Round all values to 2 decimal places
    const round2 = (n: number) => Math.round(n * 100) / 100;

    // Upsert daily stats
    await this.prisma.affiliateDailyStat.upsert({
      where: {
        affiliateId_date: {
          affiliateId: affiliate.id,
          date,
        },
      },
      create: {
        tenantId: affiliate.tenantId,
        affiliateId: affiliate.id,
        date,
        turnover: round2(turnover),
        totalWins: round2(totalWins),
        ggr: round2(ggr),
        playerCount,
        betCount,
        platformFee: round2(platformFee),
        paymentFee: round2(paymentFee),
        jackpotFee: round2(jackpotFee),
        providerRoyalty: round2(providerRoyalty),
        taxFee: round2(taxFee),
        licensingFee: round2(licensingFee),
        bonusDeduction: round2(bonusDeductionAmt),
        chargebackDeduction: round2(chargebackDeductionAmt),
        totalDeductions: round2(totalDeductions),
        netRevenue: round2(netRevenue),
        commission: round2(commission),
        carryover: round2(carryover),
      },
      update: {
        turnover: round2(turnover),
        totalWins: round2(totalWins),
        ggr: round2(ggr),
        playerCount,
        betCount,
        platformFee: round2(platformFee),
        paymentFee: round2(paymentFee),
        jackpotFee: round2(jackpotFee),
        providerRoyalty: round2(providerRoyalty),
        taxFee: round2(taxFee),
        licensingFee: round2(licensingFee),
        bonusDeduction: round2(bonusDeductionAmt),
        chargebackDeduction: round2(chargebackDeductionAmt),
        totalDeductions: round2(totalDeductions),
        netRevenue: round2(netRevenue),
        commission: round2(commission),
        carryover: round2(carryover),
      },
    });
  }
}
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/daily-stats.service.ts
git commit -m "feat(partner-matrix): add DailyStatsService for daily aggregation"
```

---

### Task 3: Create Daily Stats Scheduler

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/calculation.scheduler.ts` (add new cron method after existing ones)

**Step 1: Add DailyStatsService import and injection**

At the top of `calculation.scheduler.ts`, add import:
```typescript
import { DailyStatsService } from './daily-stats.service';
```

Add to constructor:
```typescript
constructor(
  // ... existing params ...
  private dailyStatsService: DailyStatsService,
) {}
```

**Step 2: Add daily stats cron method**

Add after the last cron method (after `calculateBiweeklyCommissions`):

```typescript
/**
 * Daily stats aggregation — runs at 00:30 UTC.
 * Aggregates yesterday's data into affiliate_daily_stats for dashboard display.
 * Runs at 00:30 (not 00:00) to avoid race with daily commission cron.
 */
@Cron('30 0 * * *')
async aggregateDailyStats() {
  this.logger.log('Starting daily stats aggregation cron');
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const result = await this.dailyStatsService.aggregateForDate(yesterday);
  this.logger.log(`Daily stats cron complete: ${result.processed} affiliates, ${result.errors} errors`);
}
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/calculation.scheduler.ts
git commit -m "feat(partner-matrix): add daily stats aggregation cron"
```

---

### Task 4: Register Service in Commission Module

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.module.ts`

**Step 1: Add import and register DailyStatsService**

Add import:
```typescript
import { DailyStatsService } from './daily-stats.service';
```

Add `DailyStatsService` to the `providers` array and `exports` array.

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.module.ts
git commit -m "feat(partner-matrix): register DailyStatsService in module"
```

---

### Task 5: Fix accumulateActivity netRevenue Drift

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.service.ts` (lines 553-579)

**Step 1: Change the upsert to recalculate netRevenue after incrementing**

Replace the upsert block (lines 553-579) with a two-step approach:

```typescript
// Upsert activity accumulation with tenant context
const result = await this.prisma.playerActivity.upsert({
  where: {
    playerId_affiliateId_period: {
      playerId,
      affiliateId,
      period,
    },
  },
  create: {
    tenantId,
    playerId,
    affiliateId,
    period,
    totalBets: activity.bets,
    totalWins: activity.wins,
    netRevenue: activity.bets - activity.wins, // GGR = bets - wins
    betCount: activity.bets > 0 ? 1 : 0,
    productType: activity.productType || null,
  },
  update: {
    totalBets: { increment: activity.bets },
    totalWins: { increment: activity.wins },
    betCount: activity.bets > 0 ? { increment: 1 } : undefined,
    productType: mergedProductType,
  },
});

// Recalculate netRevenue from authoritative bets/wins to prevent drift
const correctGGR = Number(result.totalBets) - Number(result.totalWins);
if (Math.abs(correctGGR - Number(result.netRevenue)) > 0.01) {
  await this.prisma.playerActivity.update({
    where: {
      playerId_affiliateId_period: {
        playerId,
        affiliateId,
        period,
      },
    },
    data: { netRevenue: correctGGR },
  });
}
```

Note: On `create`, we set `netRevenue = bets - wins` directly. On `update`, we remove the `netRevenue: { increment }` and instead do a read-after-write correction if the value drifted.

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.service.ts
git commit -m "fix(partner-matrix): recalculate netRevenue on accumulateActivity to prevent drift"
```

---

### Task 6: Update Dashboard Service — getSummaryTotals

**Files:**
- Modify: `agents/partner-matrix/src/modules/reporting/dashboard.service.ts` (lines 296-425)

**Step 1: Replace PlayerActivity.netRevenue read with daily_stats aggregation**

In `getSummaryTotals()`, replace the `activityTotals` aggregate query (around line 318) and the `totalProfitLoss` return value (line 414) to read from `affiliate_daily_stats`. Also fix the jackpot fallback (lines 405-411).

Replace the `activityTotals` aggregate with:
```typescript
// Read from daily stats for accurate pre-computed metrics
const dailyStatsTotals = await this.prisma.affiliateDailyStat.aggregate({
  where: { tenantId, affiliateId },
  _sum: {
    turnover: true,
    ggr: true,
    jackpotFee: true,
    totalDeductions: true,
    bonusDeduction: true,
    commission: true,
    carryover: true,
  },
});

// Fall back to real-time calculation for today's data (not yet aggregated)
const today = new Date().toISOString().slice(0, 7);
const todayActivity = await this.prisma.playerActivity.aggregate({
  where: { tenantId, affiliateId, period: today },
  _sum: { totalBets: true, totalWins: true, bonusAmount: true },
});
const todayGGR = Number(todayActivity._sum?.totalBets || 0) - Number(todayActivity._sum?.totalWins || 0);
const todayTurnover = Number(todayActivity._sum?.totalBets || 0);
```

Update the return values:
```typescript
totalProfitLoss: parseFloat(dailyStatsTotals._sum?.ggr?.toString() || '0') + todayGGR,
totalRevenueTurnover: parseFloat(dailyStatsTotals._sum?.turnover?.toString() || '0') + todayTurnover,
totalJackpot: parseFloat(dailyStatsTotals._sum?.jackpotFee?.toString() || '0'),
totalDeduction: parseFloat(dailyStatsTotals._sum?.totalDeductions?.toString() || '0'),
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/reporting/dashboard.service.ts
git commit -m "fix(partner-matrix): dashboard reads GGR from daily_stats instead of raw netRevenue"
```

---

### Task 7: Update Dashboard Service — getPeriodMetrics

**Files:**
- Modify: `agents/partner-matrix/src/modules/reporting/dashboard.service.ts` (lines 456-663)

**Step 1: Replace activityData netRevenue reads with daily_stats**

In `getPeriodMetrics()`, for each period (Today, Yesterday, This Week, etc.), replace the `activityData` aggregate (around line 532) that reads `netRevenue` with a query to `affiliate_daily_stats` filtered by date range. For "Today" period, fall back to real-time `totalBets - totalWins`.

Replace the activityData aggregate:
```typescript
// Read from daily stats for historical periods
const dailyStatsData = await this.prisma.affiliateDailyStat.aggregate({
  where: {
    tenantId,
    affiliateId,
    date: { gte: start, lte: end },
  },
  _sum: { turnover: true, ggr: true, totalDeductions: true },
  _count: true,
});

// Real-time fallback for today's data
const activityData = await this.prisma.playerActivity.aggregate({
  where: {
    tenantId,
    affiliateId,
    period: {
      gte: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
      lte: `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}`,
    },
  },
  _sum: { totalBets: true, totalWins: true },
  _count: { playerId: true },
});

const activityNetRevenue = parseFloat(dailyStatsData._sum?.ggr?.toString() || '0')
  || (Number(activityData._sum?.totalBets || 0) - Number(activityData._sum?.totalWins || 0));
```

Update `netGaming` line (583):
```typescript
netGaming: { count: 0, amount: activityNetRevenue },
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/reporting/dashboard.service.ts
git commit -m "fix(partner-matrix): period metrics use daily_stats for GGR"
```

---

### Task 8: Update Analytics and Report Services

**Files:**
- Modify: `agents/partner-matrix/src/modules/reporting/analytics.service.ts` (lines 117-127, 210, 292)
- Modify: `agents/partner-matrix/src/modules/reporting/report.service.ts` (lines 688, 765, 829, 887)

**Step 1: Analytics — getAffiliateKPIs (line 127)**

Replace:
```typescript
const revenue = parseFloat(revenueData._sum.netRevenue?.toString() || '0');
```
With:
```typescript
// Use totalBets - totalWins for authoritative GGR
const betsTotal = await this.prisma.playerActivity.aggregate({
  where: { affiliateId, period: { gte: periodStart, lte: periodEnd } },
  _sum: { totalBets: true, totalWins: true },
});
const revenue = Number(betsTotal._sum?.totalBets || 0) - Number(betsTotal._sum?.totalWins || 0);
```

**Step 2: Analytics — getTopPerformers (line 292)**

Replace the groupBy with `_sum: { netRevenue: true }` to use `totalBets` and `totalWins`:
```typescript
const revenueData = await this.prisma.playerActivity.groupBy({
  by: ['affiliateId'],
  where: { period: { gte: currentPeriod } },
  _sum: { totalBets: true, totalWins: true },
  take: limit,
});

affiliateMetrics = revenueData.map((item) => ({
  affiliateId: item.affiliateId,
  value: Number(item._sum?.totalBets || 0) - Number(item._sum?.totalWins || 0),
}));
// Sort by value descending since we can't orderBy computed field
affiliateMetrics.sort((a, b) => b.value - a.value);
```

**Step 3: Report — getAffiliatePerformance (line 765)**

Replace:
```typescript
const profitLoss = Number(actData?._sum?.netRevenue || 0);
```
With:
```typescript
const profitLoss = Number(actData?._sum?.totalBets || 0) - Number(actData?._sum?.totalWins || 0);
```

Apply the same pattern to `getDownlinePerformanceForSubAffiliates` (line 887) and `getMemberDetailedStats` (line 1345).

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/reporting/analytics.service.ts agents/partner-matrix/src/modules/reporting/report.service.ts
git commit -m "fix(partner-matrix): analytics and reports use totalBets-totalWins for GGR"
```

---

### Task 9: Data Migration — Fix netRevenue

**Files:**
- Create: `agents/partner-matrix/prisma/migrate-fix-net-revenue.ts`

**Step 1: Create migration script**

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('=== Fix player_activities netRevenue to match totalBets - totalWins ===\n');

  const activities = await prisma.playerActivity.findMany();
  let fixed = 0;
  let skipped = 0;

  for (const act of activities) {
    const correctGGR = Number(act.totalBets) - Number(act.totalWins);
    const currentNR = Number(act.netRevenue);

    if (Math.abs(correctGGR - currentNR) > 0.01) {
      await prisma.playerActivity.update({
        where: { id: act.id },
        data: { netRevenue: correctGGR },
      });
      console.log(`  Fixed: affiliate=${act.affiliateId} period=${act.period} player=${act.playerId}`);
      console.log(`    was: ${currentNR}, now: ${correctGGR} (diff: ${correctGGR - currentNR})`);
      fixed++;
    } else {
      skipped++;
    }
  }

  console.log(`\n=== Done: ${fixed} fixed, ${skipped} already correct ===`);
}

main()
  .catch((e) => { console.error('Migration failed:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/prisma/migrate-fix-net-revenue.ts
git commit -m "feat(partner-matrix): add migration to fix corrupted netRevenue values"
```

---

### Task 10: Backfill Daily Stats

**Files:**
- Create: `agents/partner-matrix/prisma/backfill-daily-stats.ts`

**Step 1: Create backfill script**

```typescript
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
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/prisma/backfill-daily-stats.ts
git commit -m "feat(partner-matrix): add backfill script for affiliate_daily_stats"
```

---

### Task 11: TypeScript Verification + Final Commit

**Step 1: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`
Expected: No errors

**Step 2: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix(partner-matrix): resolve TS errors from daily stats implementation"
```

---

### Post-Deploy Tasks (Manual on Production)

After deploying to ECS:

1. **Run Prisma migration**: `npx prisma migrate deploy` (auto-runs on container start if `migrationsRun: true`)
2. **Fix corrupted netRevenue**: Run `migrate-fix-net-revenue.ts` via temp EC2
3. **Backfill daily stats**: Run `backfill-daily-stats.ts` via temp EC2
4. **Verify**: Check omarfaruk's dashboard shows correct GGR (-876.55 total, not -3,243.10)
