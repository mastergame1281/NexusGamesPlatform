# Affiliate Commission Calculation Fixes

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix 8 bugs in partner-matrix commission calculation — CUSTOM deal type, carryover race conditions, high roller exclusion bypass, deduction inconsistency, productType tracking, CPA tenant safety, negative carryover handling, and TURNOVER rate field.

**Architecture:** All fixes are in `agents/partner-matrix/src/modules/commission/` and `agents/partner-matrix/src/shared/kafka/`. The commission system has two paths: real-time (engine service via API/Kafka) and batch (processor via Bull queue scheduler). These paths must produce consistent results.

**Tech Stack:** NestJS, Prisma, TypeScript, Bull queues, KafkaJS

---

### Task 1: Implement CUSTOM deal type calculation

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission-engine.service.ts:258-265`

**Step 1: Implement the calculateCustom method**

The CUSTOM deal type should use `deal.calculationSettings` JSON to define custom rules. It supports a flexible formula: apply custom rates per product, custom deductions, and custom base (NGR or turnover).

```typescript
private async calculateCustom(
  context: CommissionContext,
  deal: any,
): Promise<Commission> {
  const config = deal.calculationSettings as any;

  if (!config || !config.formula) {
    // Fallback: treat as revenue share if no custom config
    return this.createZeroCommission(context, 'CUSTOM_NO_CONFIG');
  }

  let amount = 0;
  const base = config.formula === 'TURNOVER'
    ? context.activity.totalBets
    : context.activity.netRevenue;

  // Apply custom rate
  const rate = parseFloat(config.rate?.toString() || '0');
  amount = base * (rate / 100);

  // Apply custom deductions if specified
  if (config.deductions) {
    amount = this.applyDeductions(amount, config.deductions);
  }

  // Apply custom cap if specified
  if (config.maxCommission && amount > config.maxCommission) {
    amount = config.maxCommission;
  }
  if (config.minCommission && amount < config.minCommission) {
    amount = config.minCommission;
  }

  // Handle negative carryover
  let carryover = 0;
  if (deal.negativeCarryover) {
    carryover = await this.getCarryover(context.affiliateId, context.period, deal.tenantId);
    amount += carryover;
  }

  let newCarryover = 0;
  if (amount < 0 && deal.negativeCarryover) {
    newCarryover = amount;
    amount = 0;
    await this.updateCarryover(context.affiliateId, context.period, newCarryover, deal.tenantId);
  }

  return {
    affiliateId: context.affiliateId,
    playerId: context.playerId,
    dealId: context.dealId,
    type: 'CUSTOM',
    amount,
    rate,
    period: context.period,
    grossRevenue: context.activity.grossRevenue,
    netRevenue: context.activity.netRevenue,
    productBreakdown: this.calculateProductBreakdown(
      context.activity.productBreakdown,
      rate,
      config.productRates,
    ),
    carryover: newCarryover,
  };
}
```

**Step 2: Add CUSTOM case in processor batch calculation**

In `commission.processor.ts`, add CUSTOM handling in the switch block (after TURNOVER case, before default):

```typescript
case 'CUSTOM': {
  const customConfig = (affiliate.deals?.[0]?.calculationSettings || affiliate.tier?.dealConfig) as any;
  if (customConfig?.formula) {
    const base = customConfig.formula === 'TURNOVER' ? totals.totalBets : netRevenue;
    commissionRate = parseFloat(customConfig.rate?.toString() || '0');
    commissionAmount = base * (commissionRate / 100);
    if (customConfig.maxCommission && commissionAmount > customConfig.maxCommission) {
      commissionAmount = customConfig.maxCommission;
    }
    if (customConfig.minCommission && commissionAmount < customConfig.minCommission) {
      commissionAmount = customConfig.minCommission;
    }
  }
  break;
}
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission-engine.service.ts agents/partner-matrix/src/modules/commission/commission.processor.ts
git commit -m "fix(partner-matrix): implement CUSTOM deal type commission calculation"
```

---

### Task 2: Add high roller exclusion to batch processor

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.processor.ts:60-102`

The engine service checks `deal.highRollerExclusion` at line 60-63, but the batch processor skips this check entirely.

**Step 1: Add high roller check after deal config resolution**

After the `dealConfig` is resolved (around line 102), and before fetching activities, add:

```typescript
// Check high roller exclusion (align with engine service logic)
if (dealConfig.highRollerExclusion) {
  // Filter out high roller players from activities
  // highRollerThreshold comes from the deal or tier config
  const threshold = dealConfig.highRollerThreshold || 0;
  if (threshold > 0) {
    activities = activities.filter(
      (act) => Number(act.totalBets) < threshold,
    );
    if (activities.length === 0) {
      this.logger.debug(`All players are high rollers for affiliate ${affiliateId}`);
      return { success: true, commissions: 0 };
    }
  }
}
```

**Step 2: Update DealConfig interface to include the missing fields**

Add to the `DealConfig` interface in `commission.processor.ts`:

```typescript
highRollerExclusion?: boolean;
highRollerThreshold?: number;
```

**Step 3: Populate the new fields when building dealConfig from CommissionDeal**

In the `else if (affiliate.deals...)` block around line 86-97, add:

```typescript
highRollerExclusion: deal.highRollerExclusion,
highRollerThreshold: deal.highRollerThreshold ? Number(deal.highRollerThreshold) : undefined,
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.processor.ts
git commit -m "fix(partner-matrix): add high roller exclusion to batch commission processor"
```

---

### Task 3: Fix CPA duplicate check to be multi-tenant safe

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission-engine.service.ts:156-162`

**Step 1: Add tenantId to CPA duplicate check queries**

The engine's `calculate()` receives a `CommissionContext` but it doesn't have `tenantId`. We need to get it from the deal.

In `calculateCPA` (line 156), change the findFirst query:

```typescript
const existingCpa = await this.prisma.commission.findFirst({
  where: {
    tenantId: deal.tenantId,
    playerId: context.playerId,
    affiliateId: context.affiliateId,
    commissionType: 'CPA',
  },
});
```

Similarly in `calculateHybrid` (line 194):

```typescript
const existingCpa = await this.prisma.commission.findFirst({
  where: {
    tenantId: deal.tenantId,
    playerId: context.playerId,
    affiliateId: context.affiliateId,
    commissionType: 'HYBRID',
  },
});
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission-engine.service.ts
git commit -m "fix(partner-matrix): add tenantId filter to CPA duplicate checks"
```

---

### Task 4: Align deduction logic between engine and processor

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission-engine.service.ts:285-301`

The engine's `applyDeductions()` uses flat amounts (`deductions.chargebacks`, `deductions.bonuses`, `deductions.adminFees`), while the processor uses percentage-based fees (`platformFeePercentage`, `paymentProcessingPercentage`) and conditional bonus/chargeback deductions. The processor logic is more complete.

**Step 1: Enhance the engine's applyDeductions to support both formats**

Replace the `applyDeductions` method:

```typescript
private applyDeductions(revenue: number, deductions: any): number {
  let result = revenue;

  // Percentage-based fees (processor-style)
  if (deductions.platformFeePercentage) {
    result -= revenue * (deductions.platformFeePercentage / 100);
  }
  if (deductions.paymentProcessingPercentage) {
    result -= revenue * (deductions.paymentProcessingPercentage / 100);
  }

  // Flat amount deductions (legacy style)
  if (typeof deductions.chargebacks === 'number') {
    result -= deductions.chargebacks;
  }
  if (typeof deductions.bonuses === 'number') {
    result -= deductions.bonuses;
  }
  if (typeof deductions.adminFees === 'number') {
    result -= deductions.adminFees;
  }

  return result;
}
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission-engine.service.ts
git commit -m "fix(partner-matrix): align deduction logic between engine and processor"
```

---

### Task 5: Add productType tracking to activity accumulation

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.service.ts:500-537`
- Modify: `agents/partner-matrix/src/shared/kafka/kafka-consumer.service.ts:481-537`

**Step 1: Add productType parameter to accumulateActivity**

Update the method signature and upsert:

```typescript
async accumulateActivity(
  tenantId: string,
  affiliateId: string,
  playerId: string,
  activity: { bets: number; wins: number; netRevenue: number; productType?: string },
): Promise<void> {
  if (!tenantId) {
    throw new BadRequestException('Tenant ID is required');
  }

  const period = new Date().toISOString().slice(0, 7); // YYYY-MM format

  // Upsert activity accumulation with tenant context
  await this.prisma.playerActivity.upsert({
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
      netRevenue: activity.netRevenue,
      betCount: activity.bets > 0 ? 1 : 0,
      productType: activity.productType || null,
    },
    update: {
      totalBets: { increment: activity.bets },
      totalWins: { increment: activity.wins },
      netRevenue: { increment: activity.netRevenue },
      betCount: activity.bets > 0 ? { increment: 1 } : undefined,
      // Only set productType if not already set (first event determines it)
      ...(activity.productType ? { productType: activity.productType } : {}),
    },
  });
}
```

**Step 2: Pass productType from Kafka consumer**

In `handleBetPlaced` (line 493), derive productType from topic/event:

```typescript
// Determine product type from event source
const productType = event.productType || event.gameType ||
  (event.topic?.includes('game.bet') ? 'casino' : 'sports');

await this.commissionService.accumulateActivity(
  attribution.tenantId,
  attribution.affiliateId,
  event.playerId,
  {
    bets: betAmount,
    wins: 0,
    netRevenue: 0,
    productType,
  },
);
```

In `handleGameRoundCompleted` (line 527):

```typescript
const productType = event.productType || event.gameType ||
  (event.topic?.includes('game.round') ? 'casino' : 'sports');

await this.commissionService.accumulateActivity(
  attribution.tenantId,
  attribution.affiliateId,
  event.playerId,
  {
    bets: 0,
    wins: winAmount,
    netRevenue: ggr,
    productType,
  },
);
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.service.ts agents/partner-matrix/src/shared/kafka/kafka-consumer.service.ts
git commit -m "fix(partner-matrix): add productType tracking to activity accumulation"
```

---

### Task 6: Fix negative carryover handling consistency

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission-engine.service.ts:82-122`

The engine applies carryover to `netRevenue` before calculating commission (line 100: `netRevenue += carryover`), which changes the revenue base. The processor applies carryover to the final `commissionAmount` (line 245: `commissionAmount += previousCarryover`). The processor approach is correct — carryover should adjust the final commission, not the revenue base.

**Step 1: Fix engine to apply carryover to commission amount, not revenue**

In `calculateRevShare`, change the carryover application:

```typescript
// Remove: netRevenue += carryover; (line 100)
// Move carryover application AFTER commission calculation

let commission = netRevenue * (rate / 100);

// Apply carryover to commission amount (not revenue base)
if (deal.negativeCarryover) {
  commission += carryover;
}

// Handle negative carryover
let newCarryover = 0;
if (commission < 0 && deal.negativeCarryover) {
  newCarryover = commission;
  commission = 0;
  await this.updateCarryover(
    context.affiliateId,
    context.period,
    newCarryover,
    deal.tenantId,
  );
}
```

**Step 2: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission-engine.service.ts
git commit -m "fix(partner-matrix): apply carryover to commission amount not revenue base"
```

---

### Task 7: Fix TURNOVER rate field in processor

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission.processor.ts:230-233`

The processor uses `dealConfig.revSharePercentage` for TURNOVER calculation, but it should use a dedicated `turnoverPercentage` field.

**Step 1: Add turnoverPercentage to DealConfig interface**

```typescript
turnoverPercentage?: number;
```

**Step 2: Populate turnoverPercentage from deal**

In the `else if (affiliate.deals...)` block:

```typescript
turnoverPercentage: deal.turnoverPercentage ? Number(deal.turnoverPercentage) : undefined,
```

**Step 3: Fix the TURNOVER case in the switch**

```typescript
case 'TURNOVER':
  commissionRate = dealConfig.turnoverPercentage || dealConfig.revSharePercentage || 0;
  commissionAmount = totals.totalBets * (commissionRate / 100);
  break;
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission.processor.ts
git commit -m "fix(partner-matrix): use turnoverPercentage field for TURNOVER deal type in processor"
```

---

### Task 8: Wrap carryover operations in transaction

**Files:**
- Modify: `agents/partner-matrix/src/modules/commission/commission-engine.service.ts:322-386`

**Step 1: Add transaction support to getCarryover + updateCarryover**

Add an optional `tx` parameter to both methods so they can participate in a transaction:

```typescript
async getCarryover(
  affiliateId: string,
  period: string,
  tenantId?: string,
  tx?: any,
): Promise<number> {
  const prisma = tx || this.prisma;
  const where: any = {
    affiliateId,
    period: { lt: period },
    carryoverAmount: { not: 0 },
  };
  if (tenantId) {
    where.tenantId = tenantId;
  }

  const lastCommission = await prisma.commission.findFirst({
    where,
    orderBy: { calculationDate: 'desc' },
  });

  return parseFloat(lastCommission?.carryoverAmount?.toString() || '0');
}

private async updateCarryover(
  affiliateId: string,
  period: string,
  amount: number,
  tenantId?: string,
  tx?: any,
): Promise<void> {
  const prisma = tx || this.prisma;
  const where: any = { affiliateId, period };
  if (tenantId) {
    where.tenantId = tenantId;
  }

  const existing = await prisma.commission.findFirst({
    where,
    orderBy: { calculationDate: 'desc' },
  });

  if (existing) {
    await prisma.commission.update({
      where: { id: existing.id },
      data: { carryoverAmount: amount },
    });
  } else if (tenantId) {
    await prisma.commission.create({
      data: {
        tenantId,
        affiliateId,
        playerId: 'SYSTEM_CARRYOVER',
        calculationDate: new Date(),
        period,
        commissionType: 'CARRYOVER',
        grossRevenue: 0,
        netRevenue: 0,
        commissionRate: 0,
        commissionAmount: 0,
        currency: 'USD',
        productBreakdown: {},
        status: 'PENDING',
        carryoverAmount: amount,
      },
    });
  }
}
```

**Step 2: Wrap the calculateRevShare carryover section in a transaction**

```typescript
// In calculateRevShare, wrap carryover read+write in transaction
let carryover = 0;
let newCarryover = 0;

if (deal.negativeCarryover) {
  const result = await this.prisma.$transaction(async (tx) => {
    const co = await this.getCarryover(context.affiliateId, context.period, deal.tenantId, tx);
    let comm = netRevenue * (rate / 100) + co;
    let nco = 0;
    if (comm < 0) {
      nco = comm;
      comm = 0;
      await this.updateCarryover(context.affiliateId, context.period, nco, deal.tenantId, tx);
    }
    return { commission: comm, carryover: nco };
  });
  // Use transaction results
  commission = result.commission;
  newCarryover = result.carryover;
} else {
  commission = netRevenue * (rate / 100);
}
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/commission/commission-engine.service.ts
git commit -m "fix(partner-matrix): wrap carryover operations in transaction to prevent race conditions"
```
