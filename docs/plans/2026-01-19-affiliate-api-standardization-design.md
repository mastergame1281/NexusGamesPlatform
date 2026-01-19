# Affiliate Portal API Standardization Design

**Date:** 2026-01-19
**Status:** Approved
**Author:** Claude + Team

---

## Overview

Standardize affiliate portal API paths and enhance period-metrics endpoint with missing summary and commission breakdown fields.

## Goals

1. Create consistent API convention under `/partner/affiliates/:id/*`
2. Add missing `summary` and `commissionBreakdown` to period-metrics
3. Maintain backward compatibility during transition

---

## API Convention

All affiliate portal endpoints grouped under single resource hierarchy:

```
/partner/affiliates/:id                              → Profile
/partner/affiliates/:id/dashboard                    → Dashboard metrics
/partner/affiliates/:id/dashboard/period-metrics     → Period metrics (enhanced)
/partner/affiliates/:id/bank-accounts                → Bank accounts CRUD
/partner/affiliates/:id/links                        → Marketing links CRUD
/partner/affiliates/:id/links/:linkId                → Single link operations
/partner/affiliates/:id/links/available-domains      → Available domains
/partner/affiliates/:id/payouts                      → Payout status
/partner/affiliates/:id/payouts/history              → Payout history
/partner/affiliates/:id/payouts/request              → Request payout
/partner/affiliates/:id/network/downline             → Downline tree
/partner/affiliates/:id/network/upline               → Upline chain
/partner/affiliates/:id/network/stats                → Network statistics
/partner/affiliates/:id/network/list                 → Downline list (flat)
/partner/affiliates/:id/reports/members              → Member search
/partner/affiliates/:id/reports/members/export       → Export members
/partner/affiliates/:id/reports/performance          → Player performance
/partner/affiliates/:id/reports/performance/export   → Export performance
/partner/affiliates/:id/reports/downline             → Downline performance
/partner/affiliates/:id/commissions/:period          → Commission by period
```

---

## Kong Route Mappings

| New Route | Method | Backend Target |
|-----------|--------|----------------|
| `/partner/affiliates/:id/dashboard` | GET | `/partners/dashboard/:id` |
| `/partner/affiliates/:id/dashboard/period-metrics` | GET | `/partners/dashboard/:id/period-metrics` |
| `/partner/affiliates/:id/bank-accounts` | GET,POST | `/affiliates/:id/bank-accounts` |
| `/partner/affiliates/:id/bank-accounts/:accountId` | PATCH,DELETE | `/affiliates/:id/bank-accounts/:accountId` |
| `/partner/affiliates/:id/bank-accounts/:accountId/set-primary` | POST | `/affiliates/:id/bank-accounts/:accountId/set-primary` |
| `/partner/affiliates/:id/links` | GET,POST | `/marketing/links/:id` |
| `/partner/affiliates/:id/links/:linkId` | PATCH,DELETE | `/marketing/links/:id/:linkId` |
| `/partner/affiliates/:id/links/:linkId/toggle-status` | POST | `/marketing/links/:id/:linkId/toggle-status` |
| `/partner/affiliates/:id/links/available-domains` | GET | `/marketing/links/:id/available-domains` |
| `/partner/affiliates/:id/payouts` | GET | `/payouts/status/:id` |
| `/partner/affiliates/:id/payouts/history` | GET | `/payouts/history/:id` |
| `/partner/affiliates/:id/payouts/request` | POST | `/payouts/request` |
| `/partner/affiliates/:id/network/downline` | GET | `/affiliates/:id/downline` |
| `/partner/affiliates/:id/network/upline` | GET | `/affiliates/:id/upline` |
| `/partner/affiliates/:id/network/stats` | GET | `/affiliates/:id/network-stats` |
| `/partner/affiliates/:id/network/list` | GET | `/affiliates/:id/downline/list` |
| `/partner/affiliates/:id/reports/members` | GET | `/reports/:id/members` |
| `/partner/affiliates/:id/reports/members/export` | GET | `/reports/:id/members/export` |
| `/partner/affiliates/:id/reports/performance` | GET | `/reports/:id/player-performance` |
| `/partner/affiliates/:id/reports/performance/export` | GET | `/reports/:id/player-performance/export` |
| `/partner/affiliates/:id/reports/downline` | GET | `/reports/:id/downline-performance` |
| `/partner/affiliates/:id/commissions/:period` | GET | `/reports/commissions/:id/:period` |

---

## Period Metrics Enhancement

### New Response Structure

```typescript
interface PeriodMetricsResponse {
  // Existing period arrays (6 periods each)
  registeredUsers: PeriodData[];
  firstDeposit: PeriodData[];
  deposits: PeriodData[];
  withdrawals: PeriodData[];
  netGaming: PeriodData[];
  commission: PeriodData[];

  // NEW: Additional period arrays
  bonus: PeriodData[];
  vipCashBonus: PeriodData[];
  turnover: PeriodData[];

  // Existing comparison values
  lastPeriodCommission: number;
  lastPeriodPlayers: number;

  // NEW: Summary totals (all-time)
  summary: {
    totalProfitLoss: number;
    totalJackpot: number;
    totalDeduction: number;
    totalRevenueTurnover: number;
    totalBonus: number;
    totalVipCashBonus: number;
    totalRevenueAdjustment: number;
    totalReferralCommission: number;
    totalPaymentFee: number;
  };

  // NEW: Commission breakdown by status
  commissionBreakdown: {
    pending: number;
    available: number;
    processingWithdrawal: number;
  };
}

interface PeriodData {
  period: string;
  count: number;
  amount: number;
}
```

### Data Source Mapping

| Field | Table | Query |
|-------|-------|-------|
| `summary.totalProfitLoss` | `player_activities` | `SUM(net_revenue)` |
| `summary.totalJackpot` | `commissions` | Extract from `product_breakdown` JSON |
| `summary.totalDeduction` | `commissions` | `SUM(deductions)` |
| `summary.totalRevenueTurnover` | `player_activities` | `SUM(total_bets)` |
| `summary.totalBonus` | `commissions` | Extract from `product_breakdown` JSON |
| `summary.totalVipCashBonus` | `commissions` | Extract from `product_breakdown` JSON |
| `summary.totalRevenueAdjustment` | `commissions` | `WHERE commission_type = 'ADJUSTMENT'` |
| `summary.totalReferralCommission` | `commissions` | `WHERE commission_type LIKE '%REFERRAL%'` |
| `summary.totalPaymentFee` | `payments` | `SUM(processing_fee)` |
| `commissionBreakdown.pending` | `commissions` | `SUM(commission_amount) WHERE status = 'PENDING'` |
| `commissionBreakdown.available` | `commissions` | `SUM(commission_amount) WHERE status = 'APPROVED'` |
| `commissionBreakdown.processingWithdrawal` | `payments` | `SUM(amount) WHERE status = 'PROCESSING'` |

---

## Files to Modify

### Backend (partner-matrix)

1. `src/modules/reporting/dashboard.service.ts`
   - Add `getSummaryTotals()` method
   - Add `getCommissionBreakdown()` method
   - Update `getPeriodMetrics()` to include new data

2. `src/modules/reporting/dto/dashboard.dto.ts`
   - Add `SummaryDto` interface
   - Add `CommissionBreakdownDto` interface
   - Update `PeriodMetricsResponseDto`

### Infrastructure (Kong)

1. `infrastructure/helm/kong-gateway/values.yaml`
   - Add 22 new route definitions under `routes:`

### Frontend (separate repo)

1. Update API service paths to use new convention
2. Update TypeScript interfaces to match new response

---

## Implementation Order

1. **Backend DTOs** - Add new interfaces
2. **Backend Service** - Implement queries
3. **Kong Routes** - Add new mappings
4. **Test** - Verify via new paths
5. **Frontend** - Update API calls (separate PR)

---

## Backward Compatibility

- Keep existing Kong routes active
- New routes run parallel to old
- Frontend migrates incrementally
- Remove old routes after frontend fully migrated

---

## Testing Checklist

- [ ] Period metrics returns summary object
- [ ] Period metrics returns commissionBreakdown object
- [ ] All new Kong routes resolve correctly
- [ ] Bank accounts CRUD works via new path
- [ ] Marketing links CRUD works via new path
- [ ] Network endpoints work via new path
- [ ] Reports endpoints work via new path
- [ ] Payouts endpoints work via new path
