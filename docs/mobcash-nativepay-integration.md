# MobCash Integration — NativePay API Specification

## Overview

This document describes the API integration between **NexusGames Platform (Merchant)** and **NativePay** for MobCash cash-out withdrawals. The integration is bidirectional:

- **Platform → NativePay**: Register withdrawal codes when players request cash-out
- **NativePay → Platform**: Query player info/balance, credit/debit wallets, notify withdrawal completion

## Architecture

```
Player App → Platform (money-matrix) → NativePay API
                    ↑                        ↓
                    ←←←← Webhook callbacks ←←←
```

## Part 1: Platform → NativePay (Outbound Calls)

These calls are made by the platform to NativePay's Merchant API.

### Authentication (Outbound)

All outbound requests include:
- `Content-Type: application/json`
- `x-api-key: {NATIVEPAY_API_KEY}` — Merchant API key
- `x-signature: {hmac_sha256_hex}` — HMAC-SHA256 signature of the JSON request body, signed with `NATIVEPAY_API_KEY`

**Signature computation:**
```
signature = HMAC-SHA256(JSON.stringify(body), NATIVEPAY_API_KEY).hexdigest()
```

### 1.1 Register Withdrawal

Called when a player requests a MobCash cash-out. The platform has already debited the player's wallet and generated a unique code.

```
POST {NATIVEPAY_BASE_URL}/api/v1/merchant/withdrawals
```

**Request:**
```json
{
  "withdrawal_id": "uuid-of-withdrawal-record",
  "withdrawal_code": "MBC-A3K7-Z9RQ",
  "user_id": "player-uuid",
  "amount": "500.0000",
  "currency": "BDT",
  "merchant_reference": "MBC-WD-1709500000000-a1b2c3"
}
```

**Expected Response (200):**
```json
{
  "withdrawal_id": "nativepay-withdrawal-id",
  "status": "registered"
}
```

The platform stores `withdrawal_id` from the response for status tracking.

### 1.2 Get Withdrawal Status

Used to poll/reconcile withdrawal state.

```
GET {NATIVEPAY_BASE_URL}/api/v1/merchant/withdrawals/{withdrawalId}
```

**Headers:** Same HMAC auth (signature computed over empty body `{}`)

**Expected Response (200):**
```json
{
  "withdrawal_id": "nativepay-withdrawal-id",
  "status": "registered|agent_claimed|cash_dispensed|completed|expired",
  "agent_ref": "agent-id-if-claimed"
}
```

### 1.3 Confirm Deposit

Called after the platform has verified and credited a player's wallet for a deposit.

```
POST {NATIVEPAY_BASE_URL}/api/v1/merchant/deposits/{depositId}/confirm
```

**Request:**
```json
{
  "deposit_id": "nativepay-deposit-id"
}
```

---

## Part 2: NativePay → Platform (Inbound Webhook Callbacks)

These endpoints are hosted by the platform for NativePay to call.

**Base URL:** `https://{PLATFORM_HOST}/api/v1/adapter`

### Authentication (Inbound)

All inbound requests from NativePay must include:
- `x-signature: {hmac_sha256_hex}` — HMAC-SHA256 signature of the raw request body, signed with the shared `NATIVEPAY_WEBHOOK_SECRET`
- `x-tenant-id: {tenant_uuid}` — Tenant context (required for credit/debit/player-info/player-balance)

**Signature verification:**
```
expected = HMAC-SHA256(raw_request_body, NATIVEPAY_WEBHOOK_SECRET).hexdigest()
valid = timing_safe_equal(request.headers['x-signature'], expected)
```

Requests with missing or invalid signatures are rejected with `401 Unauthorized`.

### 2.1 Get Player Info

Verify a player exists before processing a payment.

```
GET /api/v1/adapter/player-info?player_account_id=10002506
```

**Response (200):**
```json
{
  "player_account_id": "10002506",
  "name": "John D.",
  "status": "active",
  "currency": "BDT"
}
```

**Note:** `player_account_id` is an 8-digit numeric account number (not UUID). The `name` field returns a privacy-safe format (first name + last initial).

### 2.2 Get Player Balance

Check available funds before withdrawal.

```
GET /api/v1/adapter/player-balance?player_account_id=10002506
```

**Response (200):**
```json
{
  "player_account_id": "10002506",
  "available_balance": 10490.90,
  "currency": "BDT"
}
```

### 2.3 Credit Player (Deposit)

Credit a player's wallet when a deposit is confirmed.

```
POST /api/v1/adapter/credit-player
```

**Request:**
```json
{
  "player_account_id": "10002506",
  "amount": 500,
  "currency": "BDT",
  "reference": "nativepay-unique-transaction-ref"
}
```

**Response (200):**
```json
{
  "merchant_ref": "nativepay-unique-transaction-ref",
  "status": "credited"
}
```

**Idempotency:** Duplicate `reference` values are rejected with `409 Conflict`.

### 2.4 Debit Player (Withdrawal)

Debit a player's wallet for a withdrawal.

```
POST /api/v1/adapter/debit-player
```

**Request:**
```json
{
  "player_account_id": "10002506",
  "amount": 100,
  "currency": "BDT",
  "reference": "nativepay-unique-transaction-ref"
}
```

**Response (200):**
```json
{
  "merchant_ref": "nativepay-unique-transaction-ref",
  "status": "debited"
}
```

**Idempotency:** Duplicate `reference` values are rejected with `409 Conflict`.

### 2.5 Notify Withdrawal Complete

Called after the MobCash agent dispenses cash to the player.

```
POST /api/v1/adapter/notify-withdrawal-complete
```

**Request:**
```json
{
  "merchant_ref": "MBC-WD-1709500000000-a1b2c3",
  "agent_ref": "nativepay-agent-id"
}
```

**Response (200):**
```json
{
  "success": true,
  "withdrawalId": "uuid-of-withdrawal-record"
}
```

**Idempotency:** Already-completed withdrawals return success without re-processing.

---

## Part 3: Complete MobCash Deposit Flow (Cash → Wallet)

```
Step  Action                                   Who → Who
──────────────────────────────────────────────────────────────────────────────
1     Player sees account number in app        Player (frontend)
2     Player visits MobCash agent with cash    Player → Agent (offline)
3     Player tells agent account number        Player → Agent (offline)
4     Agent enters account + amount            Agent → NativePay (their system)
5     NativePay verifies player exists         NativePay → Platform  [GET /adapter/player-info?player_account_id=10002506]
6     NativePay credits player's wallet        NativePay → Platform  [POST /adapter/credit-player]
7     Platform credits wallet internally       Platform (internal)
8     Platform confirms deposit to NativePay   Platform → NativePay  [POST /merchant/deposits/{id}/confirm]
9     Player sees updated balance in app       Player (frontend)
```

### Deposit Notes
- The player's **account number** is an 8-digit numeric string (e.g., `10002506`) — this is what the player gives to the agent
- NativePay should call `GET /adapter/player-info` first to verify the account exists and show the player's name to the agent for confirmation
- The `reference` field in the credit-player call must be unique per transaction — duplicates are rejected with `409 Conflict`
- The platform confirms the deposit back to NativePay via `POST /merchant/deposits/{depositId}/confirm` after successfully crediting the wallet
- Deposits are processed instantly — no codes, no expiry

---

## Part 4: Complete MobCash Withdrawal Flow (Wallet → Cash)

```
Step  Action                              Who → Who
─────────────────────────────────────────────────────────────
1     Player requests cash-out (amount)   Player → Platform
2     Platform debits player's wallet     Platform (internal)
3     Platform generates MBC-XXXX-XXXX    Platform (internal)
4     Platform registers withdrawal       Platform → NativePay  [POST /merchant/withdrawals]
5     Platform returns code to player     Platform → Player
6     Player visits MobCash agent         Player → Agent (offline)
7     Player gives code to agent          Player → Agent (offline)
8     Agent looks up code in NativePay    Agent → NativePay (their system)
9     Agent dispenses cash                Agent → Player (offline)
10    NativePay notifies platform         NativePay → Platform  [POST /adapter/notify-withdrawal-complete]
11    Platform marks withdrawal complete  Platform (internal)
```

### Code Expiry
- Withdrawal codes expire after **24 hours**
- Platform runs an automated job every 5 minutes to expire unclaimed codes
- When a code expires, the debited amount is **automatically refunded** to the player's wallet
- Expired codes cannot be used

### Withdrawal Status Lifecycle
```
PENDING_REGISTRATION → REGISTERED → AGENT_CLAIMED → CASH_DISPENSED → COMPLETED
                                                                         ↓
                    or at any expirable stage ──────────────────────→ EXPIRED (auto-refund)
                                                                         ↓
                                                                      FAILED
```

---

## Configuration Required from NativePay

To complete the integration, we need the following from NativePay:

| Item | Description | Current Value |
|------|-------------|---------------|
| `NATIVEPAY_BASE_URL` | Merchant API base URL | `https://api.nativepay.com` (placeholder) |
| `NATIVEPAY_API_KEY` | API key for outbound request signing | Not configured |
| `NATIVEPAY_WEBHOOK_SECRET` | Shared secret for inbound webhook HMAC verification | `nativepay-hmac-secret-change-me` (placeholder) |

### Platform Adapter URL for NativePay to Call

```
https://{PLATFORM_HOST}/api/v1/adapter/
```

Endpoints available at this base:
- `GET  /player-info?player_account_id={id}`
- `GET  /player-balance?player_account_id={id}`
- `POST /credit-player`
- `POST /debit-player`
- `POST /notify-withdrawal-complete`

### Player Account IDs
- Format: 8-digit numeric string (e.g., `10002506`)
- Unique per tenant
- Luhn-checked for validity
