# Design: Scope Dashboard Summary to Current Week

**Date:** 2026-03-07
**Service:** partner-matrix
**File:** `agents/partner-matrix/src/modules/reporting/dashboard.service.ts`

## Problem

`getSummaryTotals()` returns all-time data (no date filter). The dashboard displays P&L, Deductions, Net Profit, etc. alongside period-specific metrics, but summary values never change with period selection.

Example: omarfaruk shows all-time P&L of (3,340) when this week's actual P&L is only 100.

## Solution: Approach A — Scope to Current Week

Add Monday-to-now date filtering to all queries inside `getSummaryTotals()`.

### Week Boundaries

Same logic already used in `getPeriodMetrics`:

```
dayOfWeek = now.getDay()
mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
thisWeekStart = today + mondayOffset (at 00:00:00)
thisWeekEnd = now
```

### Queries to Filter

| Query | Filter Field | Value |
|---|---|---|
| playerActivity.aggregate | period (string) | `>= 'YYYY-MM-DD'` (Monday) |
| commission.aggregate (totals) | calculationDate | `>= mondayStart` |
| commission.aggregate (adjustments) | calculationDate | `>= mondayStart` |
| commission.aggregate (referrals) | calculationDate | `>= mondayStart` |
| commission.aggregate (sub-affiliates) | calculationDate | `>= mondayStart` |
| commission.findMany (breakdowns) | calculationDate | `>= mondayStart` |
| payment.aggregate (fees) | createdAt | `>= mondayStart` |
| playerAttribution.aggregate (deposits) | firstDepositDate | `>= mondayStart` |
| **commission.findFirst (carryover)** | **NO CHANGE** | Latest non-zero (cross-period) |

### No API Contract Change

Same response shape, just filtered data.

## Approved

User approved Approach A on 2026-03-07.
