# iGaming Industry Standard Commission Compliance — Design

**Date:** 2026-03-04
**Status:** Approved
**Services:** partner-matrix

## Context

Audit of partner-matrix commission calculation against iGaming industry standards revealed 5 gaps and 2 partial implementations. All fixes below bring the system to full compliance.

## Standard NGR Formula (Industry)

```
NGR = GGR - Bonuses - Chargebacks - Payment Processing Fees - Admin Fees
      - Jackpot Contributions - Game Provider Royalties - Tax - Licensing Fees
```

Commission = `NGR × RevShare%`

## Fixes

### Fix 1: Jackpot Contributions Deduction

Add `jackpotContributionPercentage` to `Deductions` interface. Deduct `GGR × (jackpotContributionPercentage / 100)` in processor alongside existing fees. Default 0.

**Files:** `deal-config.interface.ts`, `commission.processor.ts`

### Fix 2: Game Provider Royalties Deduction

Add `providerRoyaltyPercentage` to `Deductions` interface. Deduct `GGR × (providerRoyaltyPercentage / 100)`. Operators set per deal based on provider agreements (e.g. Evolution ~10-15%). Default 0.

**Files:** `deal-config.interface.ts`, `commission.processor.ts`

### Fix 3: Tax/Licensing Deduction

Add `taxPercentage` and `licensingFeePercentage` to `Deductions`. Deduct from GGR same as other percentage-based fees. Jurisdiction-specific, configurable per deal.

**Files:** `deal-config.interface.ts`, `commission.processor.ts`

### Fix 4: Minimum Payout Threshold

Add `minPayoutAmount` to `DealConfig`. If commission > 0 but < minPayoutAmount, set status to `HELD` instead of `PENDING`. Held amount rolls into next period calculation. Add `HELD` to `CommissionStatus` enum.

**Files:** `deal-config.interface.ts`, `commission.processor.ts`, `schema.prisma`

### Fix 5: FX Conversion

Add `baseCurrency` and `fxConversionTiming` (`PER_TRANSACTION | PERIOD_END`) to `DealConfig`. If player currency differs from baseCurrency, convert using exchange rates stored on `TenantAffiliateConfig.exchangeRates` JSON. Default: no conversion.

**Files:** `deal-config.interface.ts`, `commission.processor.ts`, `schema.prisma`

### Fix 6: CPA Qualifying Deposit Enforcement

Schema field `cpaQualifyingDeposit` exists but not enforced. In `calculateCPA()` and `calculateHybrid()`, check if `context.activity.deposits < deal.cpaQualifyingDeposit` and return zero if so.

**Files:** `commission-engine.service.ts`

### Fix 7: High-Roller Threshold Enforcement

Schema fields `highRollerExclusion` and `highRollerThreshold` exist but threshold not checked. In processor, after aggregating totals, query individual PlayerActivity records with `totalBets > threshold` and exclude their contribution from affiliate totals.

**Files:** `commission.processor.ts`

## Schema Changes

### Deductions interface additions (JSON — no migration)
- `jackpotContributionPercentage?: number`
- `providerRoyaltyPercentage?: number`
- `taxPercentage?: number`
- `licensingFeePercentage?: number`

### DealConfig interface additions (JSON — no migration)
- `minPayoutAmount?: number`
- `baseCurrency?: string`
- `fxConversionTiming?: 'PER_TRANSACTION' | 'PERIOD_END'`

### Prisma migration required
- `CommissionStatus` enum: add `HELD`
- `TenantAffiliateConfig`: add `exchangeRates Json?`

## Execution

All 7 fixes touch independent code sections:
- Fixes 1-3: Deductions block in processor (~line 164)
- Fix 4: Post-commission status logic (~line 265)
- Fix 5: Pre-deduction currency conversion
- Fix 6: commission-engine.service.ts (CPA/Hybrid methods)
- Fix 7: Pre-aggregation player filtering in processor
