# Commission Architecture Redesign — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Eliminate dual calculation paths (engine vs processor) by making the batch processor the sole commission calculator, backed by pure stateless calculation functions. Daily calculations for dashboard visibility, weekly settlements for payouts.

**Architecture:** Extract all commission math into pure functions (`commission-calc.ts`). Refactor `CommissionProcessor` to call those functions. Remove `CommissionEngineService`. Change scheduler to calculate all affiliates daily. Add weekly settlement cron for payouts with cross-week negative carryover.

**Tech Stack:** NestJS, Prisma, TypeScript, Bull queues, KafkaJS, Jest

**Prerequisite:** Complete the 8-fix plan (`2026-03-04-affiliate-commission-fixes.md`) first.

---

### Task 1: Create `commission-calc.ts` with pure calculation functions + tests

**Files:**
- Create: `agents/partner-matrix/src/modules/commission/commission-calc.ts`
- Create: `agents/partner-matrix/src/modules/commission/commission-calc.spec.ts`

**Step 1: Create the pure calculation module**

This file has ZERO imports from NestJS, Prisma, or any framework. Pure TypeScript functions only.

```typescript
// agents/partner-matrix/src/modules/commission/commission-calc.ts

export interface DeductionConfig {
  platformFeePercentage?: number;
  paymentProcessingPercentage?: number;
  jackpotContributionPercentage?: number;
  providerRoyaltyPercentage?: number;
  taxPercentage?: number;
  licensingFeePercentage?: number;
  bonusDeduction?: boolean;
  chargebackDeduction?: boolean;
  // Legacy flat amounts
  chargebacks?: number;
  bonuses?: number;
  adminFees?: number;
}

export interface DeductionBreakdown {
  platformFee: number;
  processingFee: number;
  jackpotFee: number;
  providerRoyalty: number;
  taxFee: number;
  licensingFee: number;
  bonusDeduction: number;
  chargebackDeduction: number;
}

export interface DeductionResult {
  netRevenue: number;
  totalDeductions: number;
  breakdown: DeductionBreakdown;
}

export interface ProductData {
  [product: string]: { bets: number; wins: number; ngr: number };
}

export interface ProductRates {
  [product: string]: number;
}

export interface CustomConfig {
  formula?: 'TURNOVER' | 'NGR';
  rate?: number;
  maxCommission?: number;
  minCommission?: number;
  deductions?: DeductionConfig;
  productRates?: ProductRates;
}

export interface RevShareResult {
  amount: number;
  newCarryover: number;
}

export interface HybridResult {
  revShare: number;
  cpa: number;
  total: number;
}

/**
 * Apply deductions to gross revenue.
 * Only applied when grossRevenue > 0 (industry standard).
 */
export function applyDeductions(
  grossRevenue: number,
  deductions: DeductionConfig,
  bonusAmount: number = 0,
  chargebackAmount: number = 0,
): DeductionResult {
  const breakdown: DeductionBreakdown = {
    platformFee: 0,
    processingFee: 0,
    jackpotFee: 0,
    providerRoyalty: 0,
    taxFee: 0,
    licensingFee: 0,
    bonusDeduction: 0,
    chargebackDeduction: 0,
  };

  if (grossRevenue <= 0) {
    return { netRevenue: grossRevenue, totalDeductions: 0, breakdown };
  }

  // Percentage-based fees
  breakdown.platformFee = grossRevenue * ((deductions.platformFeePercentage || 0) / 100);
  breakdown.processingFee = grossRevenue * ((deductions.paymentProcessingPercentage || 0) / 100);
  breakdown.jackpotFee = grossRevenue * ((deductions.jackpotContributionPercentage || 0) / 100);
  breakdown.providerRoyalty = grossRevenue * ((deductions.providerRoyaltyPercentage || 0) / 100);
  breakdown.taxFee = grossRevenue * ((deductions.taxPercentage || 0) / 100);
  breakdown.licensingFee = grossRevenue * ((deductions.licensingFeePercentage || 0) / 100);

  // Conditional deductions
  if (deductions.bonusDeduction && bonusAmount > 0) {
    breakdown.bonusDeduction = bonusAmount;
  }
  if (deductions.chargebackDeduction && chargebackAmount > 0) {
    breakdown.chargebackDeduction = chargebackAmount;
  }

  // Legacy flat amount deductions
  if (typeof deductions.chargebacks === 'number') {
    breakdown.chargebackDeduction += deductions.chargebacks;
  }
  if (typeof deductions.bonuses === 'number') {
    breakdown.bonusDeduction += deductions.bonuses;
  }
  if (typeof deductions.adminFees === 'number') {
    breakdown.platformFee += deductions.adminFees;
  }

  const totalDeductions =
    breakdown.platformFee +
    breakdown.processingFee +
    breakdown.jackpotFee +
    breakdown.providerRoyalty +
    breakdown.taxFee +
    breakdown.licensingFee +
    breakdown.bonusDeduction +
    breakdown.chargebackDeduction;

  return {
    netRevenue: grossRevenue - totalDeductions,
    totalDeductions,
    breakdown,
  };
}

/**
 * Calculate product-specific commission using per-product rates.
 */
export function calcProductCommission(products: ProductData, rates: ProductRates): number {
  let total = 0;
  for (const [product, data] of Object.entries(products)) {
    const rate = rates[product];
    if (rate && data.ngr > 0) {
      total += data.ngr * (rate / 100);
    }
  }
  return total;
}

/**
 * Revenue share commission.
 * Applies carryover to commission amount (not revenue base).
 */
export function calcRevShare(
  netRevenue: number,
  rate: number,
  carryover: number,
  negativeCarryover: boolean,
): RevShareResult {
  let amount = netRevenue * (rate / 100);

  if (negativeCarryover) {
    amount += carryover;
  }

  let newCarryover = 0;
  if (amount < 0 && negativeCarryover) {
    newCarryover = amount;
    amount = 0;
  }

  return { amount, newCarryover };
}

/**
 * CPA commission — fixed amount if eligible.
 */
export function calcCPA(cpaAmount: number, isEligible: boolean): number {
  return isEligible ? cpaAmount : 0;
}

/**
 * Hybrid commission — CPA + RevShare combined.
 */
export function calcHybrid(
  netRevenue: number,
  revShareRate: number,
  cpaAmount: number,
  cpaEligible: boolean,
): HybridResult {
  const revShare = netRevenue * (revShareRate / 100);
  const cpa = cpaEligible ? cpaAmount : 0;
  return { revShare, cpa, total: revShare + cpa };
}

/**
 * Turnover-based commission — percentage of total bets.
 */
export function calcTurnover(totalBets: number, rate: number): number {
  return totalBets * (rate / 100);
}

/**
 * Custom deal commission — flexible formula.
 */
export function calcCustom(
  totalBets: number,
  netRevenue: number,
  config: CustomConfig,
): number {
  if (!config.formula || !config.rate) return 0;

  const base = config.formula === 'TURNOVER' ? totalBets : netRevenue;
  let amount = base * (config.rate / 100);

  if (config.maxCommission != null && amount > config.maxCommission) {
    amount = config.maxCommission;
  }
  if (config.minCommission != null && amount < config.minCommission) {
    amount = config.minCommission;
  }

  return amount;
}
```

**Step 2: Write unit tests**

```typescript
// agents/partner-matrix/src/modules/commission/commission-calc.spec.ts

import {
  applyDeductions,
  calcRevShare,
  calcCPA,
  calcHybrid,
  calcTurnover,
  calcCustom,
  calcProductCommission,
} from './commission-calc';

describe('CommissionCalc', () => {
  describe('applyDeductions', () => {
    it('should return zero deductions when grossRevenue <= 0', () => {
      const result = applyDeductions(-100, { platformFeePercentage: 10 });
      expect(result.netRevenue).toBe(-100);
      expect(result.totalDeductions).toBe(0);
    });

    it('should apply percentage-based fees', () => {
      const result = applyDeductions(1000, {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2,
      });
      expect(result.netRevenue).toBe(930); // 1000 - 50 - 20
      expect(result.totalDeductions).toBe(70);
      expect(result.breakdown.platformFee).toBe(50);
      expect(result.breakdown.processingFee).toBe(20);
    });

    it('should apply bonus deduction when enabled', () => {
      const result = applyDeductions(1000, { bonusDeduction: true }, 100);
      expect(result.netRevenue).toBe(900);
      expect(result.breakdown.bonusDeduction).toBe(100);
    });

    it('should not apply bonus deduction when disabled', () => {
      const result = applyDeductions(1000, { bonusDeduction: false }, 100);
      expect(result.netRevenue).toBe(1000);
    });

    it('should apply all iGaming deductions', () => {
      const result = applyDeductions(10000, {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 3,
        taxPercentage: 10,
        licensingFeePercentage: 1,
      });
      // Total = 5+2+1+3+10+1 = 22%
      expect(result.totalDeductions).toBe(2200);
      expect(result.netRevenue).toBe(7800);
    });

    it('should handle legacy flat deductions', () => {
      const result = applyDeductions(1000, {
        chargebacks: 50,
        bonuses: 30,
        adminFees: 20,
      });
      expect(result.totalDeductions).toBe(100);
      expect(result.netRevenue).toBe(900);
    });
  });

  describe('calcRevShare', () => {
    it('should calculate basic rev share', () => {
      const result = calcRevShare(1000, 30, 0, false);
      expect(result.amount).toBe(300);
      expect(result.newCarryover).toBe(0);
    });

    it('should apply positive carryover', () => {
      const result = calcRevShare(1000, 30, -100, true);
      // 300 + (-100) = 200
      expect(result.amount).toBe(200);
      expect(result.newCarryover).toBe(0);
    });

    it('should create negative carryover when commission goes negative', () => {
      const result = calcRevShare(100, 30, -500, true);
      // 30 + (-500) = -470
      expect(result.amount).toBe(0);
      expect(result.newCarryover).toBe(-470);
    });

    it('should ignore carryover when negativeCarryover is false', () => {
      const result = calcRevShare(1000, 30, -500, false);
      expect(result.amount).toBe(300);
      expect(result.newCarryover).toBe(0);
    });

    it('should handle zero revenue', () => {
      const result = calcRevShare(0, 30, 0, true);
      expect(result.amount).toBe(0);
    });

    it('should handle negative revenue without carryover enabled', () => {
      const result = calcRevShare(-500, 30, 0, false);
      expect(result.amount).toBe(-150);
      expect(result.newCarryover).toBe(0);
    });
  });

  describe('calcCPA', () => {
    it('should return amount when eligible', () => {
      expect(calcCPA(50, true)).toBe(50);
    });

    it('should return 0 when not eligible', () => {
      expect(calcCPA(50, false)).toBe(0);
    });
  });

  describe('calcHybrid', () => {
    it('should combine revshare and CPA', () => {
      const result = calcHybrid(1000, 30, 50, true);
      expect(result.revShare).toBe(300);
      expect(result.cpa).toBe(50);
      expect(result.total).toBe(350);
    });

    it('should skip CPA when not eligible', () => {
      const result = calcHybrid(1000, 30, 50, false);
      expect(result.cpa).toBe(0);
      expect(result.total).toBe(300);
    });
  });

  describe('calcTurnover', () => {
    it('should calculate turnover commission', () => {
      expect(calcTurnover(50000, 2)).toBe(1000);
    });

    it('should return 0 for zero bets', () => {
      expect(calcTurnover(0, 2)).toBe(0);
    });
  });

  describe('calcCustom', () => {
    it('should calculate NGR-based custom deal', () => {
      expect(calcCustom(10000, 1000, { formula: 'NGR', rate: 25 })).toBe(250);
    });

    it('should calculate turnover-based custom deal', () => {
      expect(calcCustom(10000, 1000, { formula: 'TURNOVER', rate: 2 })).toBe(200);
    });

    it('should apply max cap', () => {
      expect(calcCustom(100000, 10000, { formula: 'NGR', rate: 50, maxCommission: 1000 })).toBe(1000);
    });

    it('should apply min floor', () => {
      expect(calcCustom(100, 10, { formula: 'NGR', rate: 5, minCommission: 100 })).toBe(100);
    });

    it('should return 0 when no config', () => {
      expect(calcCustom(10000, 1000, {})).toBe(0);
    });
  });

  describe('calcProductCommission', () => {
    it('should calculate per-product commissions', () => {
      const products = {
        casino: { bets: 5000, wins: 4000, ngr: 1000 },
        sports: { bets: 3000, wins: 2500, ngr: 500 },
      };
      const rates = { casino: 30, sports: 25 };
      // casino: 1000*0.30=300, sports: 500*0.25=125
      expect(calcProductCommission(products, rates)).toBe(425);
    });

    it('should skip products with zero or negative NGR', () => {
      const products = {
        casino: { bets: 5000, wins: 6000, ngr: -1000 },
        sports: { bets: 3000, wins: 2500, ngr: 500 },
      };
      const rates = { casino: 30, sports: 25 };
      expect(calcProductCommission(products, rates)).toBe(125);
    });

    it('should skip products without rates', () => {
      const products = {
        casino: { bets: 5000, wins: 4000, ngr: 1000 },
        poker: { bets: 1000, wins: 800, ngr: 200 },
      };
      const rates = { casino: 30 };
      expect(calcProductCommission(products, rates)).toBe(300);
    });
  });
});
```

**Step 3: Run tests to verify they pass**

Run: `cd agents/partner-matrix && npx jest --testPathPattern commission-calc.spec --verbose`
Expected: All tests PASS

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission-calc.ts agents/partner-matrix/src/modules/commission/commission-calc.spec.ts
git commit -m "feat(partner-matrix): add pure commission calculation functions with tests"
```

---

### Task 2: Refactor `CommissionProcessor` to use `CommissionCalc`

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.processor.ts`

**Step 1: Replace inline calculation logic with `CommissionCalc` calls**

In `commission.processor.ts`, add import at top:

```typescript
import {
  applyDeductions as calcDeductions,
  calcRevShare,
  calcTurnover,
  calcCustom,
  calcProductCommission,
  DeductionConfig,
  ProductData,
  ProductRates,
} from './commission-calc';
```

**Step 2: Replace the deduction block (lines 217-263)**

Replace the entire deduction section with:

```typescript
      // Calculate deductions using pure function
      let deductionsResult = { netRevenue: grossRevenue, totalDeductions: 0, breakdown: {
        platformFee: 0, processingFee: 0, jackpotFee: 0, providerRoyalty: 0,
        taxFee: 0, licensingFee: 0, bonusDeduction: 0, chargebackDeduction: 0,
      }};

      if (dealConfig.deductions && grossRevenue > 0) {
        deductionsResult = calcDeductions(
          grossRevenue,
          dealConfig.deductions as DeductionConfig,
          bonusData.totalBonus,
          chargebackData.totalChargeback,
        );
      }

      const netRevenue = deductionsResult.netRevenue;
      const deductionsTotal = deductionsResult.totalDeductions;
      const bonusDeduction = deductionsResult.breakdown.bonusDeduction;
      const chargebackDeduction = deductionsResult.breakdown.chargebackDeduction;
      const jackpotFee = deductionsResult.breakdown.jackpotFee;
      const providerRoyalty = deductionsResult.breakdown.providerRoyalty;
      const taxFee = deductionsResult.breakdown.taxFee;
      const licensingFee = deductionsResult.breakdown.licensingFee;
```

**Step 3: Replace the commission calculation switch block (lines 299-353)**

Replace the switch block with:

```typescript
        const hasProductRates = dealConfig.productRates && Object.keys(dealConfig.productRates).length > 0;

        switch (dealConfig.dealType) {
          case 'REVENUE_SHARE': {
            commissionRate = dealConfig.revSharePercentage || 0;
            if (hasProductRates) {
              const rawProductCommission = calcProductCommission(
                productData as unknown as ProductData,
                dealConfig.productRates as ProductRates,
              );
              const deductionRatio = grossRevenue > 0 ? netRevenue / grossRevenue : 1;
              const carryoverAdjustment = previousCarryover !== 0 && grossRevenue > 0
                ? commissionableRevenue / netRevenue
                : 1;
              commissionAmount = rawProductCommission * deductionRatio * carryoverAdjustment;
            } else {
              const result = calcRevShare(commissionableRevenue, commissionRate, 0, false);
              commissionAmount = result.amount;
            }
            break;
          }

          case 'CPA':
            commissionAmount = 0; // CPA handled by Kafka events
            break;

          case 'HYBRID': {
            commissionRate = dealConfig.revSharePercentage || 0;
            if (hasProductRates) {
              const rawHybridCommission = calcProductCommission(
                productData as unknown as ProductData,
                dealConfig.productRates as ProductRates,
              );
              const deductionRatio = grossRevenue > 0 ? netRevenue / grossRevenue : 1;
              const carryoverAdjustment = previousCarryover !== 0 && grossRevenue > 0
                ? commissionableRevenue / netRevenue
                : 1;
              commissionAmount = rawHybridCommission * deductionRatio * carryoverAdjustment;
            } else {
              const result = calcRevShare(commissionableRevenue, commissionRate, 0, false);
              commissionAmount = result.amount;
            }
            break;
          }

          case 'TURNOVER':
            commissionRate = dealConfig.turnoverPercentage || dealConfig.revSharePercentage || 0;
            commissionAmount = calcTurnover(totals.totalBets, commissionRate);
            break;

          case 'CUSTOM': {
            const customConfig = dealConfig as any;
            commissionAmount = calcCustom(totals.totalBets, commissionableRevenue, {
              formula: customConfig.formula,
              rate: customConfig.rate,
              maxCommission: customConfig.maxCommission,
              minCommission: customConfig.minCommission,
            });
            commissionRate = customConfig.rate || 0;
            break;
          }

          default:
            this.logger.warn(`Unknown deal type: ${dealConfig.dealType}`);
            return { success: false, reason: 'Unknown deal type' };
        }
```

**Step 4: Delete the private `calculateProductCommission` method (lines 669-708)**

It's now replaced by `calcProductCommission` from the import.

**Step 5: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`
Expected: No errors (pre-existing TS4053 in affiliate.controller.ts is OK)

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.processor.ts
git commit -m "refactor(partner-matrix): use CommissionCalc pure functions in processor"
```

---

### Task 3: Simplify scheduler to calculate ALL affiliates daily

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/calculation.scheduler.ts`

**Step 1: Replace the 4 separate cron methods with a single daily cron**

Replace all of `calculateDailyCommissions`, `calculateWeeklyCommissions`, `calculateMonthlyCommissions`, and `calculateBiweeklyCommissions` with a single method:

```typescript
  /**
   * Daily commission calculation — runs at midnight for ALL affiliates.
   * Creates commission records with status CALCULATED and period YYYY-MM-DD.
   * These are aggregated into weekly settlement records on Monday.
   */
  @Cron('0 0 * * *')
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants (all affiliates)');

    const today = new Date();
    const activityPeriod = this.buildActivityPeriod(today);
    const commissionPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing daily calculations for ${tenantIds.length} tenants, period: ${commissionPeriod}`);

      for (const tenantId of tenantIds) {
        try {
          // Queue ALL active affiliates — no calculationPeriod filtering
          const result = await this.commissionService.queueBatchCalculation(tenantId, activityPeriod, undefined, commissionPeriod);
          this.logger.log(`Tenant ${tenantId}: Queued daily commission for ${result.queued} affiliates, period: ${commissionPeriod}`);
        } catch (error) {
          this.logger.error(`Failed to queue daily commissions for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed daily commission calculation', error);
    }
  }
```

**Step 2: Remove `getAffiliatesByCalculationPeriod` private method (lines 23-55)**

No longer needed — all affiliates are calculated daily.

**Step 3: Add weekly settlement cron**

Add after `calculateDailyCommissions`:

```typescript
  /**
   * Weekly settlement — runs Monday at 00:30.
   * Aggregates daily CALCULATED records (Mon-Sun) into a weekly PAYABLE record.
   * Runs at 00:30 to avoid racing with the daily calc at 00:00.
   */
  @Cron('30 0 * * 1')
  async settleWeeklyCommissions() {
    this.logger.log('Starting weekly commission settlement for all tenants');

    // Settlement covers the previous Mon-Sun week
    const today = new Date();
    const sundayEnd = new Date(today);
    sundayEnd.setDate(sundayEnd.getDate() - 1); // Yesterday = Sunday

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing weekly settlement for ${tenantIds.length} tenants`);

      for (const tenantId of tenantIds) {
        try {
          const result = await this.commissionService.settleWeek(tenantId, sundayEnd);
          this.logger.log(`Tenant ${tenantId}: Settled ${result.settled} affiliates, total: ${result.totalAmount}`);
        } catch (error) {
          this.logger.error(`Failed weekly settlement for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed weekly commission settlement', error);
    }
  }
```

**Step 4: Keep `aggregateDailyStats` cron unchanged (00:30)**

No changes needed.

**Step 5: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/calculation.scheduler.ts
git commit -m "refactor(partner-matrix): simplify scheduler to daily-all + weekly settlement"
```

---

### Task 4: Add `settleWeek()` to `CommissionService`

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.service.ts`

**Step 1: Add the `settleWeek` method**

Add at the end of the class (before the closing `}`), also add the import at the top:

```typescript
import { getISOWeek, getISOWeekYear, startOfISOWeek, endOfISOWeek, subWeeks, format } from 'date-fns';
import { calcRevShare } from './commission-calc';
```

Then add the method:

```typescript
  /**
   * Settle a week's daily CALCULATED records into a single weekly PAYABLE record per affiliate.
   * weekEndDate should be the Sunday that ends the settlement week.
   * Negative carryover carries across weeks.
   */
  async settleWeek(tenantId: string, weekEndDate: Date): Promise<{ settled: number; totalAmount: number }> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Determine the Mon-Sun date range
    const monday = startOfISOWeek(weekEndDate);
    const sunday = endOfISOWeek(weekEndDate);

    // Build the list of YYYY-MM-DD period strings for Mon-Sun
    const periodDates: string[] = [];
    const d = new Date(monday);
    while (d <= sunday) {
      periodDates.push(format(d, 'yyyy-MM-dd'));
      d.setDate(d.getDate() + 1);
    }

    // ISO week string for settlement record
    const isoWeek = getISOWeek(weekEndDate);
    const isoYear = getISOWeekYear(weekEndDate);
    const weekPeriod = `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;

    // Previous week for carryover lookup
    const prevSunday = subWeeks(weekEndDate, 1);
    const prevIsoWeek = getISOWeek(prevSunday);
    const prevIsoYear = getISOWeekYear(prevSunday);
    const prevWeekPeriod = `${prevIsoYear}-W${String(prevIsoWeek).padStart(2, '0')}`;

    // Get all affiliates with CALCULATED records this week
    const affiliateIds = await this.prisma.commission.findMany({
      where: {
        tenantId,
        period: { in: periodDates },
        status: 'CALCULATED' as any,
      },
      select: { affiliateId: true },
      distinct: ['affiliateId'],
    });

    let settled = 0;
    let totalAmount = 0;

    for (const { affiliateId } of affiliateIds) {
      try {
        // Get affiliate's deal config for carryover setting
        const affiliate = await this.prisma.affiliate.findFirst({
          where: { id: affiliateId, tenantId },
          include: { tier: true, deals: { where: { isActive: true }, take: 1 } },
        });

        const dealConfig = (affiliate?.tier?.dealConfig || affiliate?.deals?.[0]) as any;
        const negativeCarryover = dealConfig?.negativeCarryover ?? false;
        const commissionRate = dealConfig?.revSharePercentage || 0;
        const minPayoutAmount = dealConfig?.minPayoutAmount || 0;
        const currency = dealConfig?.currency || 'BDT';

        // Aggregate daily records for this week
        const dailyRecords = await this.prisma.commission.findMany({
          where: {
            tenantId,
            affiliateId,
            period: { in: periodDates },
            status: 'CALCULATED' as any,
          },
        });

        if (dailyRecords.length === 0) continue;

        const weeklyGross = dailyRecords.reduce((sum, r) => sum + Number(r.grossRevenue), 0);
        const weeklyNet = dailyRecords.reduce((sum, r) => sum + Number(r.netRevenue), 0);
        const weeklyCommission = dailyRecords.reduce((sum, r) => sum + Number(r.commissionAmount), 0);

        // Read previous week's carryover
        let previousCarryover = 0;
        if (negativeCarryover) {
          const prevSettlement = await this.prisma.commission.findFirst({
            where: {
              tenantId,
              affiliateId,
              period: prevWeekPeriod,
              status: { in: ['CALCULATED', 'PAYABLE', 'HELD'] as any[] },
            },
            orderBy: { calculationDate: 'desc' },
          });
          previousCarryover = Number(prevSettlement?.carryoverAmount || 0);
        }

        // Apply carryover to weekly commission
        let settlementAmount = weeklyCommission;
        let carryoverAmount = 0;

        if (negativeCarryover) {
          settlementAmount += previousCarryover;
          if (settlementAmount < 0) {
            carryoverAmount = settlementAmount;
            settlementAmount = 0;
          }
        }

        // Minimum payout check
        let status: string = 'PAYABLE';
        if (minPayoutAmount && settlementAmount > 0 && settlementAmount < minPayoutAmount) {
          status = 'HELD';
        }
        if (settlementAmount === 0 && carryoverAmount < 0) {
          status = 'CALCULATED'; // Negative week, not payable
        }

        // Aggregate product breakdown from daily records
        const productBreakdown = dailyRecords.reduce((acc: any, r) => {
          const pb = r.productBreakdown as any;
          if (!pb) return acc;
          acc.totalBets = (acc.totalBets || 0) + (pb.totalBets || 0);
          acc.totalWins = (acc.totalWins || 0) + (pb.totalWins || 0);
          acc.playerCount = (acc.playerCount || 0) + (pb.playerCount || 0);
          return acc;
        }, {});

        // Idempotent: delete existing settlement for this week
        await this.prisma.commission.deleteMany({
          where: { tenantId, affiliateId, period: weekPeriod },
        });

        // Create weekly settlement record
        await this.prisma.commission.create({
          data: {
            tenantId,
            affiliateId,
            playerId: dailyRecords[0].playerId,
            calculationDate: new Date(),
            period: weekPeriod,
            commissionType: dailyRecords[0].commissionType,
            grossRevenue: weeklyGross,
            netRevenue: weeklyNet,
            deductions: dailyRecords.reduce((sum, r) => sum + Number(r.deductions || 0), 0),
            commissionRate,
            commissionAmount: settlementAmount,
            currency,
            productBreakdown,
            status: status as any,
            carryoverAmount,
            metadata: {
              settlementType: 'WEEKLY',
              weekPeriod,
              dailyRecordCount: dailyRecords.length,
              previousCarryover,
              settledAt: new Date().toISOString(),
            },
          },
        });

        // Mark daily records as SETTLED
        await this.prisma.commission.updateMany({
          where: {
            tenantId,
            affiliateId,
            period: { in: periodDates },
            status: 'CALCULATED' as any,
          },
          data: { status: 'SETTLED' as any },
        });

        settled++;
        totalAmount += settlementAmount;
      } catch (error) {
        this.logger.error(`Failed to settle week for affiliate ${affiliateId}`, error);
      }
    }

    return { settled, totalAmount: Math.round(totalAmount * 100) / 100 };
  }
```

**Step 2: Remove `calculateForPlayer` method (lines 22-101)**

This is the real-time commission calculation path. Delete it entirely.

**Step 3: Remove `calculateTierCommission` private method (lines 103-138)**

No longer needed — batch processor handles all commission calculation.

**Step 4: Update imports**

Add `date-fns` imports and `calcRevShare` import at the top of the file.

**Step 5: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`

**Step 6: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.service.ts
git commit -m "feat(partner-matrix): add weekly settlement, remove real-time commission calculation"
```

---

### Task 5: Update `CommissionProcessor` to set status `CALCULATED`

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.processor.ts`

**Step 1: Change default commission status from PENDING to CALCULATED**

In `handleCalculateAffiliate`, find the line (around line 412):

```typescript
        commissionStatus = 'PENDING';
```

Change to:

```typescript
        commissionStatus = 'CALCULATED';
```

Also find and update the HELD condition (around line 413):

```typescript
        if (dealConfig.minPayoutAmount && commissionAmount > 0 && commissionAmount < dealConfig.minPayoutAmount) {
          commissionStatus = 'HELD';
```

Remove this block — minimum payout is now handled by the weekly settlement in Task 4. Replace with:

```typescript
        // Minimum payout threshold is now handled by weekly settlement
```

**Step 2: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.processor.ts
git commit -m "refactor(partner-matrix): set commission status to CALCULATED, move min payout to weekly"
```

---

### Task 6: Delete `CommissionEngineService` and update module

**Files:**
- Delete: `agents/partner-matrix/src/modules/commission/commission-engine.service.ts`
- Modify: `agents/partner-matrix/src/modules/commission/commission.module.ts`

**Step 1: Remove `CommissionEngineService` from the module**

In `commission.module.ts`, remove the import and all references:

```typescript
// Remove this import line:
// import { CommissionEngineService } from './commission-engine.service';

// Remove CommissionEngineService from providers array
// Remove CommissionEngineService from exports array
```

Updated module:

```typescript
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { CommissionService } from './commission.service';
import { CommissionController } from './commission.controller';
import { DealService } from './deal.service';
import { CalculationScheduler } from './calculation.scheduler';
import { CommissionProcessor } from './commission.processor';
import { DailyStatsService } from './daily-stats.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'commission-calculation',
    }),
  ],
  controllers: [CommissionController],
  providers: [
    CommissionService,
    DealService,
    CalculationScheduler,
    CommissionProcessor,
    DailyStatsService,
  ],
  exports: [CommissionService, DealService, DailyStatsService],
})
export class CommissionModule {}
```

**Step 2: Update `CommissionProcessor` imports**

In `commission.processor.ts`, remove the `CommissionEngineService` import and constructor injection:

```typescript
// Remove: import { CommissionEngineService } from './commission-engine.service';

// In constructor, remove: private commissionEngine: CommissionEngineService,
```

Also remove all calls to `this.commissionEngine.getCarryover()` — replace with a direct Prisma query inline or move the carryover logic into the processor:

```typescript
  // Replace this.commissionEngine.getCarryover with inline query
  private async getCarryover(affiliateId: string, period: string, tenantId: string): Promise<number> {
    const lastCommission = await this.prisma.commission.findFirst({
      where: {
        affiliateId,
        tenantId,
        period: { lt: period },
        carryoverAmount: { not: 0 },
      },
      orderBy: { calculationDate: 'desc' },
    });
    return parseFloat(lastCommission?.carryoverAmount?.toString() || '0');
  }
```

**Step 3: Check for other files importing `CommissionEngineService`**

Search and fix any remaining imports. The Kafka consumer does NOT import it — it only uses `CommissionService`.

**Step 4: Delete the engine service file**

```bash
rm agents/partner-matrix/src/modules/commission/commission-engine.service.ts
```

**Step 5: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`

**Step 6: Commit**

```bash
git add -A agents/partner-matrix/src/modules/commission/
git commit -m "refactor(partner-matrix): delete CommissionEngineService, single calculation path"
```

---

### Task 7: Update `getSummary` to show daily CALCULATED + weekly PAYABLE data

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.service.ts`

**Step 1: Update `getSummary` method**

The current `getSummary` uses `getPeriodDateRange` which returns `{ gte, lte }` date ranges. Update it to also include `CALCULATED` status records in the summary:

In the `getSummary` method, update the `byStatus` default object to include the new statuses:

```typescript
    const byStatus = { CALCULATED: 0, PAYABLE: 0, PROCESSING: 0, PAID: 0, HELD: 0, SETTLED: 0 };
```

No other changes needed — the existing query already groups by status.

**Step 2: Verify TypeScript compiles**

Run: `cd agents/partner-matrix && npx tsc --noEmit`

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.service.ts
git commit -m "refactor(partner-matrix): update commission summary for new status flow"
```

---

### Task 8: Run full test suite and verify build

**Step 1: Run unit tests**

```bash
cd agents/partner-matrix && npx jest --verbose
```

Expected: All `commission-calc.spec.ts` tests pass.

**Step 2: Run TypeScript compilation**

```bash
cd agents/partner-matrix && npx tsc --noEmit
```

Expected: No errors (aside from pre-existing TS4053).

**Step 3: Run build**

```bash
cd agents/partner-matrix && npm run build
```

Expected: Build succeeds.

**Step 4: Final commit if any fixes needed**

```bash
git add -A && git commit -m "fix(partner-matrix): resolve build issues from commission redesign"
```
