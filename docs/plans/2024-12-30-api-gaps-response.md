# API Gaps Response - Backend Team

**Date:** 2024-12-30
**In Response To:** `nexus-player-portal/docs/plans/2024-12-30-api-gaps-backend-questions.md`

---

## Summary

After auditing the backend services, **most endpoints already exist** but were undocumented. Below are the findings and required frontend adjustments.

---

## 1. Payment Status Endpoint

**Status:** EXISTS

**Endpoint:**
```
GET /money/api/v1/payments/:transactionId/status
```

**Location:** `agents/money-matrix/src/modules/payments/payments.controller.ts:201`

**Response:**
```json
{
  "transactionId": "uuid",
  "status": "PENDING|PROCESSING|COMPLETED|FAILED|CANCELLED",
  "amount": "100.00",
  "currency": "USD",
  "fee": "2.50",
  "netAmount": "97.50",
  "paymentMethod": "string",
  "createdAt": "2024-01-01T00:00:00Z",
  "processedAt": "2024-01-01T00:00:00Z",
  "completedAt": "2024-01-01T00:00:00Z"
}
```

**Frontend Action:** None - endpoint exists as expected.

---

## 2. Pay2Local Endpoints (Bangladesh Payments)

**Status:** ALL EXIST

| Endpoint | Location |
|----------|----------|
| `GET /money/api/v1/payments/pay2local/options` | `payments.controller.ts:301` |
| `GET /money/api/v1/payments/pay2local/status/:requestId` | `payments.controller.ts:233` |
| `POST /money/api/v1/payments/pay2local/h2h/submit` | `payments.controller.ts:265` |

### GET /pay2local/options

**Query Parameters:**
- `currency` (optional, default: BDT)

**Response:**
```json
{
  "serviceTypes": ["p2p_agent", "p2c_qr", "p2c_api"],
  "bankTypes": ["Bkash", "Nagad", "Upay", "Rocket"],
  "limits": {
    "minDeposit": 100,
    "maxDeposit": 100000,
    "minWithdraw": 500,
    "maxWithdraw": 50000
  }
}
```

### GET /pay2local/status/:requestId

**Response:**
```json
{
  "requestId": "string",
  "status": "PENDING|PROCESSING|COMPLETED|FAILED",
  "requestType": "deposit|withdraw",
  "bankType": "Bkash",
  "serviceType": "p2p_agent",
  "amount": 1000,
  "currency": "BDT",
  "notes": "string"
}
```

### POST /pay2local/h2h/submit

**Request:**
```json
{
  "merchantPaymentId": "string",  // Required - our payment ID
  "transactionId": "string",      // Required - customer's MFS txn ID
  "customerNumber": "string"      // Optional - customer's phone
}
```

**Frontend Action:** None - all endpoints exist.

---

## 3. Payment Preview Endpoints

**Status:** EXIST but as GET, not POST

| Frontend Calls | Backend Has |
|----------------|-------------|
| `POST /payments/deposit/preview` | `GET /payments/deposit/preview` |
| `POST /payments/withdrawal/preview` | `GET /payments/withdrawal/preview` |

**Location:** `payments.controller.ts:129` and `payments.controller.ts:165`

### GET /payments/deposit/preview

**Query Parameters:**
- `amount` (required)
- `currency` (required)
- `paymentMethodId` (required)

**Response:**
```json
{
  "amount": 100.00,
  "currency": "USD",
  "fee": 2.50,
  "netAmount": 97.50,
  "processingTime": "instant",
  "limits": {
    "min": 10,
    "max": 10000
  }
}
```

### GET /payments/withdrawal/preview

**Query Parameters:**
- `amount` (required)
- `currency` (required)
- `paymentMethodId` (required)

**Response:** Same structure as deposit preview.

**Frontend Action Required:**
- Change from `POST` to `GET`
- Move body parameters to query string

---

## 4. Referral System Endpoints

**Status:** ALL EXIST

| Endpoint | Location |
|----------|----------|
| `GET /api/v1/referral/player/:playerId/stats` | `referral.controller.ts:15` |
| `GET /api/v1/referral/player/:playerId/records` | `referral.controller.ts:23` |
| `POST /api/v1/referral/player/:playerId/claim` | `referral.controller.ts:46` |
| `POST /api/v1/referral/player/:playerId/generate-code` | `referral.controller.ts:54` |

### GET /referral/player/:playerId/stats

**Response:**
```json
{
  "playerId": "uuid",
  "referralCode": "REF123ABC",
  "totalReferrals": 25,
  "activeReferrals": 20,
  "totalEarnings": 500.00,
  "pendingEarnings": 50.00,
  "claimableEarnings": 100.00
}
```

### GET /referral/player/:playerId/records

**Query Parameters:**
- `page` (optional, default: 1)
- `limit` (optional, default: 20)
- `status` (optional: PENDING|ACTIVE|COMPLETED)

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "referredPlayerId": "uuid",
      "referredUsername": "player123",
      "status": "ACTIVE",
      "earnings": 25.00,
      "registeredAt": "2024-01-01T00:00:00Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 25
  }
}
```

### POST /referral/player/:playerId/claim

**Response:**
```json
{
  "success": true,
  "claimedAmount": 100.00,
  "transactionId": "uuid"
}
```

### POST /referral/player/:playerId/generate-code

**Response:**
```json
{
  "referralCode": "REF456DEF",
  "referralUrl": "https://play.example.com?ref=REF456DEF"
}
```

**Frontend Action:** Remove mock data fallback - endpoints exist.

---

## 5. Betting History Endpoints

**Status:** EXIST with slight naming difference

| Frontend Calls | Backend Has |
|----------------|-------------|
| `GET /betting/players/:playerId/rounds` | `GET /betting/players/:playerId/rounds` |
| `GET /betting/players/:playerId/stats` | `GET /betting/players/:playerId/stats` |
| `GET /betting/rounds/:betId` | `GET /betting/rounds/:roundId` |

**Location:** `betting.controller.ts:111-128`

### GET /betting/players/:playerId/rounds

**Query Parameters:**
- `page` (optional)
- `pageSize` (optional)
- `status` (optional: OPEN|SETTLED|CANCELLED)
- `startDate` (optional)
- `endDate` (optional)

**Response:**
```json
{
  "data": [
    {
      "roundId": "uuid",
      "gameCode": "sweet-bonanza",
      "provider": "pragmatic",
      "status": "SETTLED",
      "totalBet": 10.00,
      "totalWin": 25.00,
      "currency": "USD",
      "createdAt": "2024-01-01T00:00:00Z",
      "settledAt": "2024-01-01T00:01:00Z"
    }
  ],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 150
  }
}
```

### GET /betting/players/:playerId/stats

**Response:**
```json
{
  "playerId": "uuid",
  "totalRounds": 1500,
  "totalBet": 15000.00,
  "totalWin": 14500.00,
  "netResult": -500.00,
  "favoriteGame": "sweet-bonanza",
  "lastPlayedAt": "2024-01-01T00:00:00Z"
}
```

### GET /betting/rounds/:roundId

**Note:** Parameter is `roundId`, not `betId`.

**Response:**
```json
{
  "roundId": "uuid",
  "playerId": "uuid",
  "gameCode": "string",
  "provider": "string",
  "status": "SETTLED",
  "bets": [
    {
      "betId": "uuid",
      "amount": 10.00,
      "type": "BET|WIN|REFUND"
    }
  ],
  "totalBet": 10.00,
  "totalWin": 25.00,
  "currency": "USD",
  "createdAt": "2024-01-01T00:00:00Z"
}
```

**Frontend Action Required:**
- Change `betId` parameter to `roundId` in URL

---

## 6. Wallet by Player Endpoint

**Status:** EXISTS

**Endpoint:**
```
GET /api/v1/wallets/player/:playerId
```

**Location:** `agents/gammatrix-core/src/modules/wallet/wallet.controller.ts:35`

**Response:**
```json
[
  {
    "id": "uuid",
    "playerId": "uuid",
    "currency": "USD",
    "balance": "1000.00",
    "availableBalance": "950.00",
    "lockedBalance": "50.00",
    "type": "MAIN",
    "status": "ACTIVE"
  }
]
```

**Additional Endpoint:**
```
GET /api/v1/wallets/player/:playerId/currency/:currency
```

**Frontend Action:** None - endpoint exists as expected.

---

## 7. Notifications Mark Read

**Status:** BOTH EXIST

| Endpoint | Location |
|----------|----------|
| `PATCH /notifications/:id/read` | `index.ts:312-314` |
| `PATCH /notifications/player/:playerId/read-all` | `index.ts:330-332` |

### PATCH /notifications/:id/read

**Response:**
```json
{
  "success": true
}
```

### PATCH /notifications/player/:playerId/read-all

**Response:**
```json
{
  "markedAsRead": 15
}
```

**Frontend Action:** None - endpoints exist as expected.

---

## Summary of Required Frontend Changes

| Issue | Change Required |
|-------|-----------------|
| Preview endpoints | Change `POST` to `GET`, use query params |
| Betting round detail | Change `betId` to `roundId` in URL |
| Mock data | Remove 404 fallbacks for referral/betting |

---

## Documentation Updated

The main API documentation has been updated with all endpoint schemas:
- `docs/api/kong-api-routes.md`

---

**Contact:** Backend Team
**Date:** 2024-12-30
