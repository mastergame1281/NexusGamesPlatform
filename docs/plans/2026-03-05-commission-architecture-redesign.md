# Commission Architecture Redesign

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Eliminate dual calculation paths (engine vs processor) by making the batch processor the sole commission calculator, backed by pure stateless calculation functions. Daily calculations for dashboard visibility, weekly settlements for payouts.

**Architecture:** All changes in `agents/partner-matrix/src/modules/commission/` and `agents/partner-matrix/src/shared/kafka/`.

**Tech Stack:** NestJS, Prisma, TypeScript, Bull queues, KafkaJS

**Prerequisite:** Complete the 8-fix plan (`2026-03-04-affiliate-commission-fixes.md`) before starting this redesign.

---

## Architecture Overview

### Current (two paths, divergent)
```
Kafka events → CommissionEngineService.calculate() → commission records (real-time, per-player)
Scheduler → Bull queue → CommissionProcessor.handleCalculateAffiliate() → commission records (batch, per-affiliate)
```

### New (single path, batch-only)
```
Kafka events → player_activities (real-time accumulation only)
                     |
Daily scheduler (midnight) → CommissionProcessor → CommissionCalc → commission records (CALCULATED)
                     |
Weekly settlement (Monday 00:00) → aggregate daily records → settlement record (PAYABLE) → PayoutService
```

- **CommissionCalc** — Pure stateless functions (no DB, no DI). Input → output.
- **CommissionProcessor** — Sole commission creator. Calls CommissionCalc for math.
- **Kafka consumers** — Only accumulate player_activities. No commission calculation.
- **CommissionEngineService** — Deleted.
- **CPA** — Stays event-driven (FTD/registration Kafka events → creates commission record directly via CommissionService.checkCpaCommission).

---

## Data Model

No new tables. Existing `commission` table with revised status flow:

| Status | Meaning |
|--------|---------|
| `CALCULATED` | Daily calc result (dashboard-visible, not payable) |
| `PAYABLE` | Weekly settlement aggregated, ready for payout |
| `PROCESSING` | Payout in progress |
| `PAID` | Payout complete |
| `HELD` | Below minimum payout threshold (carries to next week) |

**Period format:**
- Daily records: `YYYY-MM-DD` (e.g., `2026-03-05`)
- Weekly settlement: `YYYY-Www` (e.g., `2026-W10`)
- CPA records: `YYYY-MM` (unchanged)

**Negative carryover:**
- Stored on weekly settlement record's `carryoverAmount`
- Negative week → `carryoverAmount = negative_net`, `commissionAmount = 0`
- Next week reads previous settlement's `carryoverAmount`, applies before commission calc

---

## Component Changes

### New: `commission-calc.ts`
Pure functions, no class:

```typescript
export function calcRevShare(netRevenue: number, rate: number, carryover: number, negativeCarryover: boolean): { amount: number; newCarryover: number }
export function calcCPA(cpaAmount: number, isEligible: boolean): number
export function calcHybrid(netRevenue: number, revShareRate: number, cpaAmount: number, cpaEligible: boolean): { revShare: number; cpa: number; total: number }
export function calcTurnover(totalBets: number, rate: number): number
export function calcCustom(base: number, rate: number, config: CustomConfig): number
export function applyDeductions(grossRevenue: number, deductions: DeductionConfig): { netRevenue: number; totalDeductions: number; breakdown: DeductionBreakdown }
export function calcProductCommission(products: ProductData, rates: ProductRates): number
```

### Modified: `CommissionProcessor`
- Remove inline calculation logic (switch statement, deduction math)
- Import and call `CommissionCalc` functions
- Receive `commissionPeriod` as `YYYY-MM-DD` from daily scheduler

### Modified: `CalculationScheduler`
- Remove `calculationPeriod` filtering — **all affiliates calculated daily**
- Daily cron (midnight): queue all active affiliates with `commissionPeriod = YYYY-MM-DD`
- New weekly settlement cron (Monday 00:00): call `CommissionService.settleWeek()`
- Keep daily stats aggregation (00:30) unchanged

### Modified: `CommissionService`
- Remove `calculateForPlayer()` — no real-time commission calculation
- Keep: `accumulateActivity()`, `getCommissions()`, `getCommissionList()`, `getSummary()`, approval methods, `checkCpaCommission()`
- Add `settleWeek()`: aggregate daily `CALCULATED` records (Mon-Sun) → weekly `PAYABLE` record with carryover

### Deleted: `CommissionEngineService`
- All calculation logic migrated to `CommissionCalc` pure functions
- File removed

### Modified: Kafka Consumer
- Remove all `commissionEngine.calculate()` calls
- Keep `commissionService.accumulateActivity()` calls
- Keep `commissionService.checkCpaCommission()` for FTD/registration CPA

---

## Weekly Settlement Logic

```
settleWeek(tenantId, affiliateId, weekEndDate):
  1. Determine Mon-Sun date range for the week
  2. Query commission records WHERE status=CALCULATED AND period IN [Mon..Sun dates]
  3. Sum grossRevenue, netRevenue, commissionAmount across daily records
  4. Read previous week's settlement carryoverAmount (if negativeCarryover enabled)
  5. adjustedNet = weeklyNet + previousCarryover
  6. If adjustedNet <= 0: commissionAmount=0, carryover=adjustedNet
  7. If adjustedNet > 0: recalculate commission using CommissionCalc with adjusted revenue
  8. Check minPayoutAmount → HELD if below
  9. Delete existing settlement for this week (idempotent)
  10. Create settlement record with period=YYYY-Www, status=PAYABLE (or HELD)
  11. Mark daily records as status=SETTLED (optional, for audit)
```

---

## Error Handling

- **Daily calc failure:** Log error, continue to next affiliate. No retry — next day recalculates from same data.
- **Weekly settlement failure:** Log error, continue to next affiliate. Can be re-triggered manually.
- **No daily records for week:** Skip affiliate, log warning.
- **Partial week (new affiliate):** Settle available days only.
- **CPA independent:** CPA records created by Kafka events are not aggregated into weekly settlement (separate commission type).
- **Idempotency:** Both daily calc and weekly settlement delete existing records before creating new ones.

---

## Testing Strategy

- **Unit tests for CommissionCalc:** Pure input/output tests for all deal types, deductions, carryover, product rates, edge cases (zero, negative, large amounts). No mocking needed.
- **Integration tests for CommissionProcessor:** Mock Prisma, verify correct CommissionCalc calls and DB record creation.
- **Integration tests for weekly settlement:** Mock daily CALCULATED records, verify aggregation, carryover, PAYABLE status.
- **Delete:** CommissionEngineService tests removed with the service.
