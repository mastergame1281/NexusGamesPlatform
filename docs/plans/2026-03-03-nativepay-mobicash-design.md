# NativePay + MobCash Integration Design

**Date:** 2026-03-03
**Status:** Approved
**Branch:** feature/mobicash

## Overview

Integrate NativePay as a payment provider in money-matrix. NativePay has two capabilities:

1. **Standard Payment Gateway** — redirect-based deposits, API-based withdrawals, HMAC webhook callbacks (like APay)
2. **MobCash Agent Network** — agent-based cash-in/cash-out where physical agents facilitate deposits and withdrawals for players

Additionally, a new **player account number** system is required in gammatrix-core so players can identify themselves to MobCash agents.

## Part 1: Player Account Numbers (gammatrix-core)

### Schema Change

New column on `Player` entity:

| Column | Type | Notes |
|---|---|---|
| account_number | varchar(8) | Unique per [account_number, tenant_id] |

### Generation Algorithm

- Format: `1XXXXXC` — 8 digits total
  - `1` — fixed prefix (identifies as player account)
  - `XXXXX` — 5-digit sequential counter per tenant (zero-padded)
  - `C` — Luhn check digit
- Example: `10000127`
- Generated automatically on player creation
- Backfill migration for all existing players

### Implementation

- Add `accountNumber` field to Player entity in gammatrix-core
- Add generation logic in PlayerService (on create)
- Migration: add column + unique index + backfill existing players
- Expose via player profile API (read-only)

## Part 2: NativePay Standard Gateway (money-matrix)

Follows the existing APay/JB007 factory-based provider pattern.

### Provider Class

`src/modules/providers/integrations/nativepay.provider.ts`

Methods:
- `processDeposit()` — call NativePay API to create payment page, return `redirectUrl`
- `processWithdrawal()` — call NativePay API to initiate payout (requires `paymentSystem` + account data)
- `checkPaymentStatus()` — poll NativePay for transaction status
- `verifyWebhook()` — validate HMAC-SHA256 signature
- `getProviderStatus()` — health check via circuit breaker
- `getCircuitState()` / `resetCircuit()` — circuit breaker management

### Config DTO

`src/modules/providers/dto/nativepay.dto.ts`

```typescript
interface NativePayConfig {
  apiKey: string;          // Per-tenant API key
  merchantId: string;      // Our merchant ID on NativePay
  baseUrl: string;         // NativePay API base URL
  webhookSecret: string;   // HMAC-SHA256 shared secret
  returnUrl: string;       // Redirect URL after payment
}
```

### Webhook Handler

`src/modules/webhooks/services/handlers/nativepay-webhook.handler.ts`

- HMAC-SHA256 signature verification (like Pay2Local pattern)
- Handle deposit success/failure → credit/release wallet
- Handle withdrawal status updates → debit confirmation
- Idempotency via `externalEventId`

### Registration

- Factory-based provider (like APay/JB007) — per-tenant credentials in `TenantPaymentProvider`
- Migration inserts `payment_providers` record with code `nativepay`
- `PaymentProviderFactory` updated to instantiate `NativePayProvider`
- Registered in `providers.module.ts` and `webhooks.module.ts`
- Webhook controller route: `POST /webhooks/nativepay`

### Files to Create/Modify

| File | Action |
|---|---|
| `src/modules/providers/integrations/nativepay.provider.ts` | Create |
| `src/modules/providers/dto/nativepay.dto.ts` | Create |
| `src/modules/webhooks/services/handlers/nativepay-webhook.handler.ts` | Create |
| `src/modules/providers/services/payment-provider.factory.ts` | Modify — add nativepay case |
| `src/modules/providers/services/provider.service.ts` | Modify — add nativepay routing |
| `src/modules/providers/providers.module.ts` | Modify — register provider |
| `src/modules/webhooks/webhooks.controller.ts` | Modify — add route |
| `src/modules/webhooks/webhooks.module.ts` | Modify — register handler |
| `src/modules/webhooks/services/webhook-processor.service.ts` | Modify — add nativepay case |
| `src/modules/webhooks/services/webhook-verifier.service.ts` | Modify — add HMAC verification |
| `src/migrations/XXXX-AddNativePayProvider.ts` | Create |

## Part 3: MobCash Agent Feature (money-matrix)

### 3a. Adapter Module

New module: `src/modules/adapter/`

Inbound endpoints called by NativePay's agent-cashier-service:

| Method | Path | Purpose |
|---|---|---|
| POST | /api/v1/adapter/credit-player | Credit player wallet (agent deposit) |
| POST | /api/v1/adapter/debit-player | Debit player wallet |
| GET | /api/v1/adapter/player-info | Return partial player profile |
| GET | /api/v1/adapter/player-balance | Return player available balance |
| POST | /api/v1/adapter/notify-withdrawal-complete | Acknowledge withdrawal completion |

#### Security

- HMAC-SHA256 verification on every inbound request using `webhookSecret`
- Idempotency on credit/debit using NativePay's `reference` field
- Player lookup by `accountNumber` (8-digit number)
- Rate limiting on all adapter endpoints

#### Service Logic

- `creditPlayer(playerAccountId, amount, currency, reference)` — find player by accountNumber → validate active status → credit wallet → return merchantRef (our transaction ID)
- `debitPlayer(playerAccountId, amount, currency, reference)` — find player → validate balance → debit wallet → return merchantRef
- `getPlayerInfo(playerAccountId)` — find player → return partial name + status + currency
- `getPlayerBalance(playerAccountId)` — find player → return available balance
- `notifyWithdrawalComplete(merchantRef, agentRef)` — find withdrawal → mark completed → finalize wallet debit

### 3b. Withdrawal Code System

When a player requests a MobCash withdrawal on our platform:

1. Player requests withdrawal → money-matrix debits/holds the amount
2. Generate withdrawal code: format `MBC-XXXX-XXXX` (8 alphanumeric chars, no ambiguous 0/O/1/I/L characters)
3. Register withdrawal with NativePay: `POST /api/v1/merchant/withdrawals`
4. Send code to player via notification-gateway (SMS + email via Kafka event)
5. Code expires in 24 hours

#### Withdrawal Entity

New entity: `MobCashWithdrawal`

| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| transaction_id | UUID | FK → transactions |
| user_id | UUID | Player ID |
| tenant_id | UUID | Tenant scope |
| withdrawal_code | varchar(12) | Unique, e.g. MBC-A7K2-X9P4 |
| code_expires_at | timestamptz | 24h from creation |
| nativepay_withdrawal_id | UUID | NativePay's withdrawal ID |
| status | enum | pending_registration, registered, agent_claimed, cash_dispensed, completed, expired, failed |
| merchant_reference | varchar | Our transaction ID sent to NativePay |
| created_at | timestamptz | |
| updated_at | timestamptz | |

#### Expiry Worker

Background job (cron or interval-based) that:
- Checks for expired codes past `code_expires_at`
- Refunds player wallet (release hold)
- Marks withdrawal as `expired`
- Notifies player via notification-gateway

### 3c. Outbound Merchant API Client

Service to call NativePay's Merchant API endpoints:

| Endpoint We Call | Purpose |
|---|---|
| POST /api/v1/merchant/withdrawals | Register withdrawal with code |
| GET /api/v1/merchant/withdrawals/:id | Check withdrawal status |
| POST /api/v1/merchant/deposits/:id/confirm | Confirm deposit acknowledgement |
| GET /api/v1/merchant/transactions | Transaction history for reconciliation |

Auth: API Key + HMAC-SHA256 signature on outbound requests.

### 3d. Kafka Event Consumption

Subscribe to NativePay events for real-time status sync:

| Event | Our Action |
|---|---|
| agent.deposit.completed | Confirm credit in records |
| agent.deposit.failed | Reverse credit if already applied |
| agent.withdrawal.claimed | Update MobCashWithdrawal status |
| agent.withdrawal.dispensed | Update status to cash_dispensed |
| agent.withdrawal.expired | Refund player if not already refunded |

### Files to Create

| File | Purpose |
|---|---|
| `src/modules/adapter/adapter.module.ts` | Module registration |
| `src/modules/adapter/adapter.controller.ts` | Inbound endpoint routes |
| `src/modules/adapter/adapter.service.ts` | Business logic for adapter calls |
| `src/modules/adapter/dto/adapter.dto.ts` | Request/response DTOs |
| `src/modules/adapter/guards/hmac-auth.guard.ts` | HMAC signature verification guard |
| `src/modules/adapter/entities/mobcash-withdrawal.entity.ts` | MobCashWithdrawal entity |
| `src/modules/adapter/services/withdrawal-code.service.ts` | Code generation + expiry |
| `src/modules/adapter/services/nativepay-merchant-api.service.ts` | Outbound API client |
| `src/migrations/XXXX-AddMobCashWithdrawals.ts` | Migration for withdrawal table |

## Environment Variables

| Variable | Purpose |
|---|---|
| NATIVEPAY_BASE_URL | NativePay API base URL (fallback) |
| NATIVEPAY_RETURN_URL | Redirect URL after standard gateway payment |
| NATIVEPAY_WEBHOOK_SECRET | HMAC secret (fallback, prefer per-tenant) |

Per-tenant credentials stored encrypted in `TenantPaymentProvider.credentials`.

## Supported Operations

| Feature | Deposits | Withdrawals | Currency | Country |
|---|---|---|---|---|
| Standard Gateway | Yes (redirect) | Yes (API) | BDT | BD |
| MobCash | Yes (agent-initiated) | Yes (code-based) | BDT | BD |
