# Deposit Bonus Auto-Claim - Design Document

**Date:** 2026-02-02
**Status:** Implemented
**Branch:** 15-welcome-bonus-and-deposit-bonus

## Overview

When a player selects a bonus during deposit, the system now automatically claims that bonus when the payment gateway webhook confirms the deposit was successful.

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐     ┌──────────────┐
│  Frontend   │────▶│ Money-Matrix │────▶│ Payment Gateway │────▶│   Webhook    │
│ (Deposit)   │     │  (Deposit)   │     │   (Pay2Local)   │     │   Handler    │
└─────────────┘     └──────────────┘     └─────────────────┘     └──────┬───────┘
      │                    │                                            │
      │ metadata:          │ Store in                                   │ On SUCCESS:
      │ {bonusPromoType}   │ transaction.metadata                       │ 1. Credit wallet
      │                    │                                            │ 2. Claim bonus
      ▼                    ▼                                            ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Bonus Engine                                    │
│  POST /api/v1/bonus/claim { playerId, bonusId, depositAmount }              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Data Flow

1. **Frontend** sends deposit request with `metadata.bonusPromoType` (e.g., "WELCOME", "RELOAD")
2. **Money-Matrix** stores metadata with transaction record
3. **Payment Gateway** processes payment, sends webhook on completion
4. **Webhook Handler** on SUCCESS:
   - Credits player wallet
   - Calls `claimBonusAfterDeposit()` which:
     - Checks if `bonusPromoType` exists in transaction metadata
     - Finds active bonus matching the type
     - Validates minimum deposit requirement
     - Claims bonus via Bonus Engine API
5. **Fire-and-forget**: Bonus claim errors are logged but don't fail the deposit

## Changes Made

### 1. BonusEngineClient (`src/clients/bonus-engine.client.ts`)

Added interfaces and method:
```typescript
interface ClaimBonusRequest {
  playerId: string;
  bonusType: string;
  depositAmount: number;
  transactionId?: string;
}

interface ClaimBonusResponse {
  success: boolean;
  playerBonusId?: string;
  bonusId?: string;
  bonusName?: string;
  bonusAmount?: number;
  error?: string;
}

async claimBonusForDeposit(request: ClaimBonusRequest, tenantId: string): Promise<ClaimBonusResponse>
```

### 2. WebhookHelperService (`src/modules/webhooks/services/webhook-helper.service.ts`)

Added method:
```typescript
async claimBonusAfterDeposit(transaction: any): Promise<ClaimBonusResponse | null>
```

- Reads `bonusPromoType` from `transaction.metadata`
- Calls `BonusEngineClient.claimBonusForDeposit()`
- Emits `deposit.bonus.claimed` event on success

### 3. Webhook Handlers

Updated both handlers to call `claimBonusAfterDeposit()` after wallet credit:
- `Pay2LocalWebhookHandler.handleDepositSuccess()`
- `APayWebhookHandler` deposit success flow

## Valid Bonus Types

| bonusPromoType | Description              |
|----------------|--------------------------|
| WELCOME        | 1st Deposit - 100%       |
| SECOND_DEPOSIT | 2nd Deposit - 50%        |
| RELOAD         | Reload - 50%             |
| WEEKLY_RELOAD  | Weekend Reload - 75%     |
| HIGH_ROLLER    | VIP - 100% (min ৳10,000) |
| (undefined)    | No bonus selected        |

## Error Handling

- **Bonus not found**: Logged, deposit succeeds
- **Min deposit not met**: Logged, deposit succeeds
- **Bonus already claimed**: Error from Bonus Engine, logged, deposit succeeds
- **Bonus Engine unavailable**: Circuit breaker, logged, deposit succeeds

## Testing

- APay webhook handler tests updated with `claimBonusAfterDeposit` mock
- All webhook handler tests pass
- Integration testing required with live Bonus Engine

## Deployment Notes

1. Deploy Money-Matrix with new changes
2. Ensure Bonus Engine has active bonuses for each type
3. Monitor logs for `[BONUS]` and `[DEPOSIT-BONUS]` entries
