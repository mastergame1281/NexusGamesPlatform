# Gammatrix Core API Reference

**Service Name:** gammatrix-core
**Base URL:** `http://gammatrix-core.applications.svc.cluster.local:3000`
**External URL (Staging):** `https://staging-api.nexusgames.xyz/gammatrix`

## Overview

Gammatrix Core is the central player and wallet management microservice for the Nexus Games platform. It handles:

- Player registration, authentication, and profile management
- Wallet operations (credit, debit, reserve, release)
- Transaction recording and history
- Admin dashboard and reporting
- Responsible gaming limits and self-exclusion
- Kafka event publishing for downstream services

---

## Authentication

### Service-to-Service Authentication

Internal services authenticate using the `ServiceAuthGuard`:

```http
X-Internal-Api-Key: <internal-api-key>
X-Service-Name: <calling-service-name>
```

Or via JWT Bearer token:

```http
Authorization: Bearer <jwt-token>
```

### Player Authentication

Players authenticate via JWT tokens obtained from the `/auth/login` endpoint.

---

## API Endpoints

### 1. Authentication (`/auth`)

#### POST `/auth/register`
Register a new player account.

**Request Body:**
```json
{
  "email": "player@example.com",
  "username": "player123",
  "password": "SecurePass123!",
  "firstName": "John",
  "lastName": "Doe",
  "dateOfBirth": "1990-01-15",
  "country": "US",
  "phone": "+1234567890",
  "currency": "USD",
  "locale": "en-US",
  "timezone": "America/New_York"
}
```

**Response:** `201 Created`
```json
{
  "player": { "id": "uuid", "email": "...", ... },
  "accessToken": "jwt...",
  "refreshToken": "jwt...",
  "expiresIn": 900
}
```

#### POST `/auth/login`
Player login with email/password.

**Request Body:**
```json
{
  "email": "player@example.com",
  "password": "SecurePass123!"
}
```

**Response:** `200 OK`
```json
{
  "accessToken": "jwt...",
  "refreshToken": "jwt...",
  "expiresIn": 900,
  "player": { "id": "uuid", "email": "...", "username": "..." }
}
```

#### POST `/auth/refresh`
Refresh access token.

**Request Body:**
```json
{
  "refreshToken": "jwt..."
}
```

#### POST `/auth/logout`
Logout player (requires Bearer token).

**Headers:** `Authorization: Bearer <token>`

#### POST `/auth/admin/register`
Register a new admin user.

#### POST `/auth/admin/login`
Admin login.

#### GET `/auth/admin/profile`
Get current admin profile (requires Bearer token).

---

### 2. Players (`/players`)

#### GET `/players`
List players with pagination and filters.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 50) |
| status | string | Filter by status (ACTIVE, SUSPENDED, etc.) |
| search | string | Search by email/username |
| vipTier | string | Filter by VIP tier |

**Response:** `200 OK`
```json
{
  "data": [{ "id": "uuid", "email": "...", ... }],
  "total": 100,
  "page": 1,
  "limit": 50
}
```

#### GET `/players/:id`
Get player by ID.

#### PUT `/players/:id`
Update player profile.

**Request Body:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "phone": "+1234567890",
  "city": "New York",
  "address": "123 Main St"
}
```

#### PUT `/players/:id/suspend`
Suspend player account.

#### PUT `/players/:id/activate`
Activate player account.

#### DELETE `/players/:id`
Delete player (soft delete).

#### GET `/players/:id/wallets`
Get all wallets for a player.

**Headers:** `X-Internal-Api-Key: <key>` (Service auth required)

**Response:**
```json
[
  {
    "id": "wallet-uuid",
    "playerId": "player-uuid",
    "walletType": "REAL_MONEY",
    "currency": "USD",
    "balance": "1000.00",
    "reservedBalance": "50.00",
    "availableBalance": "950.00",
    "status": "ACTIVE"
  }
]
```

#### GET `/players/:id/limits`
Get player responsible gaming limits.

#### PUT `/players/:id/limits`
Update responsible gaming limits.

**Request Body:**
```json
{
  "dailyDepositLimit": 500,
  "weeklyDepositLimit": 2000,
  "monthlyDepositLimit": 5000,
  "sessionTimeLimit": 240
}
```

#### POST `/players/:id/check-deposit-limit`
Check if deposit amount is within player limits.

**Request Body:**
```json
{
  "amount": 100
}
```

**Response:**
```json
{
  "allowed": true,
  "remainingDaily": 400,
  "remainingWeekly": 1900,
  "remainingMonthly": 4900
}
```

#### POST `/players/:id/self-exclude`
Self-exclude player from platform.

**Request Body:**
```json
{
  "duration": "6_MONTHS",
  "reason": "Personal request"
}
```

#### POST `/players/:id/freeze`
Freeze player account (admin/compliance).

---

### 3. Wallets (`/wallets`)

**All wallet endpoints require ServiceAuthGuard authentication.**

#### POST `/wallets`
Create new wallet for player.

**Request Body:**
```json
{
  "playerId": "player-uuid",
  "currency": "USD",
  "walletType": "REAL_MONEY"
}
```

**Wallet Types:**
- `REAL_MONEY` - Primary wallet for real money transactions
- `BONUS` - Bonus funds (wagering requirements apply)
- `PENDING_WITHDRAWAL` - Funds pending withdrawal
- `TOURNAMENT` - Tournament-specific wallet

#### GET `/wallets/:id`
Get wallet by ID.

#### GET `/wallets/:id/balance`
Get wallet available balance.

**Response:**
```json
{
  "balance": "950.00"
}
```

#### GET `/wallets/player/:playerId`
Get all wallets for a player.

#### GET `/wallets/player/:playerId/currency/:currency`
Get specific wallet by player and currency.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| walletType | string | Optional wallet type filter |

#### POST `/wallets/:id/credit`
Credit funds to wallet (deposits, wins, bonuses).

**Request Body:**
```json
{
  "amount": 100.00,
  "type": "DEPOSIT",
  "transactionId": "external-tx-id",
  "description": "Deposit via Stripe",
  "metadata": {
    "providerCode": "stripe",
    "externalTransactionId": "pi_xxx"
  }
}
```

**Response:**
```json
{
  "success": true,
  "wallet": { "id": "...", "balance": "1100.00", ... },
  "transactionId": "external-tx-id",
  "message": "Credited 100.00 USD"
}
```

#### POST `/wallets/:id/debit`
Debit funds from wallet (withdrawals, bets, fees).

**Request Body:**
```json
{
  "amount": 50.00,
  "type": "BET",
  "transactionId": "game-round-id",
  "description": "Slot bet - Book of Ra",
  "metadata": {
    "gameId": "book-of-ra",
    "roundId": "round-123"
  }
}
```

#### POST `/wallets/:id/reserve`
Reserve funds for pending operations (e.g., withdrawals).

**Request Body:**
```json
{
  "amount": 200.00
}
```

#### POST `/wallets/:id/release`
Release reserved funds.

**Request Body:**
```json
{
  "amount": 200.00
}
```

#### POST `/wallets/:id/lock`
Lock wallet (fraud prevention, investigation).

**Request Body:**
```json
{
  "reason": "Suspicious activity detected",
  "lockedBy": "admin-uuid"
}
```

#### POST `/wallets/:id/unlock`
Unlock wallet.

**Request Body:**
```json
{
  "unlockedBy": "admin-uuid"
}
```

---

### 4. Transactions (`/transactions`)

#### POST `/transactions`
Create transaction record (internal service use).

**Headers:** `X-Internal-Api-Key: <key>`

**Request Body:**
```json
{
  "walletId": "wallet-uuid",
  "externalId": "unique-external-id",
  "type": "DEPOSIT",
  "amount": 100.00,
  "currency": "USD",
  "description": "Deposit via credit card",
  "metadata": {
    "paymentProvider": "stripe",
    "providerTxId": "pi_xxx"
  }
}
```

**Transaction Types:**
- `DEPOSIT` - Player deposit
- `WITHDRAWAL` - Player withdrawal
- `BET` - Game bet (debit)
- `WIN` - Game win (credit)
- `BONUS_AWARD` - Bonus credited
- `BONUS_CANCEL` - Bonus cancelled
- `BONUS_CONVERT` - Bonus converted to real money
- `REFUND` - Transaction refund
- `ADJUSTMENT` - Manual adjustment
- `FEE` - Fee charged
- `TRANSFER` - Internal wallet transfer

#### GET `/transactions/:id`
Get transaction by ID.

#### GET `/transactions/wallet/:walletId`
Get transactions for a wallet.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| limit | number | Max results (default: 100) |

#### GET `/transactions/player/:playerId`
Get player transaction history.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| type | string | Filter by type |
| status | string | Filter by status |
| from | string | Start date (ISO 8601) |
| to | string | End date (ISO 8601) |
| limit | number | Max results |
| offset | number | Pagination offset |

#### PUT `/transactions/:id/status`
Update transaction status.

**Request Body:**
```json
{
  "status": "COMPLETED",
  "providerTransactionId": "ext-tx-123",
  "metadata": { "completedAt": "2024-01-15T10:30:00Z" }
}
```

**Transaction Statuses:**
- `PENDING` - Awaiting processing
- `PROCESSING` - Currently being processed
- `COMPLETED` - Successfully completed
- `FAILED` - Processing failed
- `CANCELLED` - Cancelled by user/system
- `REVERSED` - Transaction reversed

---

### 5. Admin (`/admin`)

#### GET `/admin/dashboard`
Get dashboard statistics (no auth required).

**Response:**
```json
{
  "players": {
    "total": 15000,
    "active": 12000,
    "newToday": 150,
    "newThisMonth": 2500
  },
  "wallets": {
    "totalBalance": "5000000.00",
    "activeCurrencies": ["USD", "EUR", "GBP"]
  },
  "transactions": {
    "todayCount": 5000,
    "todayVolume": "250000.00",
    "pendingCount": 45
  }
}
```

#### GET `/admin/wallets`
List all wallets with filters (requires ServiceAuthGuard).

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| playerId | string | Filter by player |
| currency | string | Filter by currency |
| status | string | Filter by status |
| limit | number | Max results |
| offset | number | Pagination offset |

#### POST `/admin/wallets/:id/adjust`
Manually adjust wallet balance (admin action).

**Request Body:**
```json
{
  "amount": 50.00,
  "type": "ADJUSTMENT",
  "reason": "Compensation for technical issue",
  "adminId": "admin-uuid",
  "ticketId": "SUPPORT-12345"
}
```

#### GET `/admin/players/search`
Search players with advanced filters.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| email | string | Partial email match |
| username | string | Partial username match |
| firstName | string | Partial first name match |
| lastName | string | Partial last name match |
| status | string | Player status |
| vipTier | string | VIP tier |
| registeredAfter | string | Registration date from |
| registeredBefore | string | Registration date to |

#### GET `/admin/reports/daily-settlement`
Get daily settlement report.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| date | string | Report date (YYYY-MM-DD) |
| currency | string | Currency (default: USD) |

**Response:**
```json
{
  "date": "2024-01-15",
  "currency": "USD",
  "summary": {
    "totalDeposits": 50000.00,
    "totalWithdrawals": 25000.00,
    "totalBets": 150000.00,
    "totalWins": 140000.00,
    "netRevenue": 10000.00,
    "transactionCount": 5000
  },
  "deposits": {
    "count": 500,
    "total": 50000.00,
    "average": 100.00
  },
  "withdrawals": {
    "count": 200,
    "total": 25000.00,
    "average": 125.00
  },
  "gaming": {
    "betCount": 4000,
    "betTotal": 150000.00,
    "winCount": 2500,
    "winTotal": 140000.00,
    "ggr": 10000.00
  },
  "players": {
    "activeCount": 1200,
    "newRegistrations": 150,
    "firstTimeDepositors": 80
  }
}
```

---

### 6. Health (`/health`)

#### GET `/health`
Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "info": {
    "database": { "status": "up" },
    "kafka": { "status": "up" }
  }
}
```

---

## Error Responses

All endpoints return errors in the following format:

```json
{
  "statusCode": 400,
  "message": "Error description",
  "error": "Bad Request"
}
```

### Common Error Codes

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Bad Request | Invalid input data |
| 401 | Unauthorized | Missing or invalid authentication |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource not found |
| 409 | Conflict | Duplicate transaction (idempotency) |
| 422 | Unprocessable Entity | Business rule violation |
| 500 | Internal Server Error | Server error |

---

## Idempotency

Wallet credit/debit operations support idempotency via the `transactionId` field. If a transaction with the same `transactionId` already exists, the existing transaction is returned instead of creating a duplicate.

---

## Rate Limits

| Endpoint Pattern | Rate Limit |
|------------------|------------|
| `/auth/*` | 10 req/min per IP |
| `/players/*` | 100 req/min per user |
| `/wallets/*` | 500 req/min per service |
| `/admin/*` | 200 req/min per admin |

---

## Related Documentation

- [Authentication & Security](./AUTHENTICATION.md)
- [Kafka Events](./KAFKA-EVENTS.md)
- [Data Models](./DATA-MODELS.md)
- [Integration Guide](./INTEGRATION-GUIDE.md)
