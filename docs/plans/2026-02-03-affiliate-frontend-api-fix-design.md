# Affiliate Frontend API Fix - Design Document

**Date:** 2026-02-03
**Issue:** #14 - Affiliate frontend API fix
**Branch:** `14-affiliate-frontend-api-fix`

## Problem Statement

MFS (Mobile Financial Services) accounts functionality is broken due to:
1. **Route mismatch**: Frontend calls `/affiliates/:id/mfs-accounts` but backend only exposes `/partners/:id/mfs-accounts`
2. **DTO field mismatch**: Frontend sends `mfsProvider` but backend expects `provider`
3. **Enum case mismatch**: Frontend sends lowercase `'personal'` but backend expects uppercase `'PERSONAL'`

## Solution

### Backend Changes

**File:** `agents/partner-matrix/src/modules/affiliate/affiliate.controller.ts`

Add MFS account endpoints to AffiliateController that delegate to existing `MFSAccountService`:

```typescript
// Endpoints to add:
GET    /:id/mfs-accounts              - List MFS accounts
GET    /:id/mfs-accounts/:accountId   - Get single MFS account
POST   /:id/mfs-accounts              - Create MFS account
PATCH  /:id/mfs-accounts/:accountId   - Update MFS account
DELETE /:id/mfs-accounts/:accountId   - Delete MFS account
POST   /:id/mfs-accounts/:accountId/set-primary - Set as primary
```

**File:** `agents/partner-matrix/src/modules/affiliate/affiliate.module.ts`

- Import `MFSAccountService` if not already imported

### Frontend Changes

**File:** `nexus-affiliator-portal/src/types/index.ts`

Update interfaces:

| Field | Before | After |
|-------|--------|-------|
| Provider field | `mfsProvider` | `provider` |
| Account type values | `'personal' \| 'agent' \| 'merchant'` | `'PERSONAL' \| 'AGENT' \| 'MERCHANT'` |

**Additional files:** Update any components referencing `mfsProvider` to use `provider`

## Implementation Order

1. Backend: Add MFS endpoints to AffiliateController
2. Backend: Verify module imports
3. Frontend: Update types/index.ts
4. Frontend: Update component references
5. Test end-to-end

## Testing

- `GET /affiliates/:id/mfs-accounts` returns account list
- `POST /affiliates/:id/mfs-accounts` creates account with `provider` and uppercase `accountType`
- Frontend can create, list, update, and delete MFS accounts

## Files Changed

### Backend
- `agents/partner-matrix/src/modules/affiliate/affiliate.controller.ts`
- `agents/partner-matrix/src/modules/affiliate/affiliate.module.ts`

### Frontend
- `nexus-affiliator-portal/src/types/index.ts`
- Components using MFS accounts (to be identified)
