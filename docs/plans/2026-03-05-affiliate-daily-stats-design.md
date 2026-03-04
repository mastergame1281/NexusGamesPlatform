# Affiliate Daily Stats — Design Document

**Date:** 2026-03-05
**Service:** partner-matrix
**Branch:** hotfix/affiliate-commission-fix

## Problem

The affiliate dashboard shows incorrect P&L and jackpot numbers because:

1. `player_activities.netRevenue` drifts from `totalBets - totalWins` due to Kafka event GGR values not matching bets-minus-wins
2. Dashboard reads raw `netRevenue` directly — no recalculation
3. Jackpot is estimated as 1% of turnover (total bets) instead of 1% of positive GGR
4. No persistent daily snapshot — if data corrupts, historical accuracy is lost

## Solution

### 1. New Table: `affiliate_daily_stats`

One row per affiliate per day. Stores pre-computed, authoritative metrics.

```prisma
model AffiliateDailyStat {
  id              String   @id @default(uuid())
  tenantId        String
  affiliateId     String
  date            DateTime @db.Date

  // Activity
  turnover        Decimal  @default(0) @db.Decimal(18, 2)
  totalWins       Decimal  @default(0) @db.Decimal(18, 2)
  ggr             Decimal  @default(0) @db.Decimal(18, 2) // totalBets - totalWins
  playerCount     Int      @default(0)
  betCount        Int      @default(0)

  // Deductions (applied only when GGR > 0)
  platformFee          Decimal @default(0) @db.Decimal(18, 2)
  paymentFee           Decimal @default(0) @db.Decimal(18, 2)
  jackpotFee           Decimal @default(0) @db.Decimal(18, 2)
  providerRoyalty      Decimal @default(0) @db.Decimal(18, 2)
  taxFee               Decimal @default(0) @db.Decimal(18, 2)
  licensingFee         Decimal @default(0) @db.Decimal(18, 2)
  bonusDeduction       Decimal @default(0) @db.Decimal(18, 2)
  chargebackDeduction  Decimal @default(0) @db.Decimal(18, 2)
  totalDeductions      Decimal @default(0) @db.Decimal(18, 2)

  // Result
  netRevenue      Decimal  @default(0) @db.Decimal(18, 2) // ggr - totalDeductions
  commission      Decimal  @default(0) @db.Decimal(18, 2)
  carryover       Decimal  @default(0) @db.Decimal(18, 2)

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  affiliate       Affiliate @relation(fields: [affiliateId], references: [id])

  @@unique([affiliateId, date])
  @@index([tenantId, affiliateId])
  @@index([tenantId, date])
  @@map("affiliate_daily_stats")
}
```

### 2. Daily Aggregation Cron

**Schedule:** `0 0 * * *` (midnight UTC)
**File:** `daily-stats.scheduler.ts` (new)

Flow:
1. Get all active affiliates (with tier config)
2. For each affiliate, query `player_activities` for yesterday's date range
3. Calculate GGR = SUM(totalBets) - SUM(totalWins) (NOT netRevenue)
4. If GGR > 0, apply tier deductions:
   - platformFee = GGR × platformFeePercentage / 100
   - paymentFee = GGR × paymentProcessingPercentage / 100
   - jackpotFee = GGR × jackpotContributionPercentage / 100
   - providerRoyalty = GGR × providerRoyaltyPercentage / 100
   - taxFee = GGR × taxPercentage / 100
   - licensingFee = GGR × licensingFeePercentage / 100
   - bonusDeduction = SUM(bonusAmount) from player_activities
   - chargebackDeduction = SUM(chargebackAmount) from player_activities
5. netRevenue = GGR - totalDeductions
6. Upsert into `affiliate_daily_stats` (idempotent — safe to re-run)

### 3. Dashboard Query Update

**Files:** `dashboard.service.ts`, `analytics.service.ts`, `report.service.ts`

Change `getSummaryTotals()` and `getPeriodMetrics()` to read from `affiliate_daily_stats`:
- `totalProfitLoss` = SUM(ggr) from daily_stats
- `totalRevenueTurnover` = SUM(turnover) from daily_stats
- `totalJackpot` = SUM(jackpotFee) from daily_stats
- `totalDeduction` = SUM(totalDeductions) from daily_stats
- Period metrics: filter by date range

For "today" (not yet aggregated), fall back to real-time calculation from `player_activities` using `totalBets - totalWins`.

### 4. accumulateActivity Fix

**File:** `commission.service.ts`

On upsert update, change `netRevenue` from `{ increment: activity.netRevenue }` to a read-after-write pattern:
1. Increment totalBets and totalWins
2. Read the updated record
3. Set netRevenue = totalBets - totalWins

This ensures `netRevenue` never drifts from the authoritative bets/wins values.

### 5. Data Migration

**One-time script:** `prisma/migrate-fix-net-revenue.ts`

1. Find all `player_activities` where `netRevenue != totalBets - totalWins`
2. Update `netRevenue = totalBets - totalWins` for each

### 6. Historical Backfill

**One-time script:** `prisma/backfill-daily-stats.ts`

1. Query all `player_activities` grouped by affiliate + month (since activity is monthly-bucketed)
2. For each group, compute daily stats using the affiliate's tier config deductions
3. Since player_activities are monthly-bucketed (not daily), create one row per affiliate per month-start date
4. Insert into `affiliate_daily_stats`

Note: Historical data is monthly-granularity. Daily granularity starts from deployment date.

## Files Changed

| File | Change |
|------|--------|
| `prisma/schema.prisma` | Add `AffiliateDailyStat` model |
| `src/modules/commission/daily-stats.scheduler.ts` | New — daily aggregation cron |
| `src/modules/commission/daily-stats.service.ts` | New — aggregation logic |
| `src/modules/commission/commission.module.ts` | Register new service + scheduler |
| `src/modules/commission/commission.service.ts` | Fix `accumulateActivity` |
| `src/modules/dashboard/dashboard.service.ts` | Read from daily_stats |
| `src/modules/analytics/analytics.service.ts` | Read from daily_stats |
| `src/modules/reporting/report.service.ts` | Read from daily_stats |
| `prisma/migrate-fix-net-revenue.ts` | One-time data fix |
| `prisma/backfill-daily-stats.ts` | One-time backfill |

## Verification

1. Run `npx tsc --noEmit` — no TS errors
2. Deploy to ECS
3. Run migration + backfill via temp EC2
4. Verify omarfaruk's dashboard shows correct GGR (-876.55 total, not -3,243.10)
5. Wait for midnight cron to run, verify new daily_stats row created
