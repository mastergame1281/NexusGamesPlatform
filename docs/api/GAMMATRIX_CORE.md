# GamMatrix Core API Reference

## Overview
Player management, responsible gaming, profile management, and admin operations for the core platform.

**Base URL:** `/api/v1`

---

## Player Management (REST)

### GET /players
Get players list with pagination (tenant-scoped).

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `page`: Page number
- `limit`: Results per page
- `status`: Filter by status (ACTIVE, SUSPENDED, BANNED)
- `search`: Search by name/email
- `vipTier`: Filter by VIP tier
- `tenantId`: Filter by tenant (super admin only)

**Response:** `200 OK`
```json
{
  "players": [
    {
      "id": "string",
      "email": "string",
      "username": "string",
      "status": "ACTIVE",
      "vipTier": "string",
      "createdAt": "ISO8601"
    }
  ],
  "total": 0,
  "page": 1,
  "limit": 20
}
```

---

### GET /players/me
Get current player profile (from JWT).

**Auth:** Bearer token required (player only)

**Response:** `200 OK`
```json
{
  "id": "string",
  "email": "string",
  "tenantId": "string",
  "type": "player",
  "roles": []
}
```

---

### GET /players/:id
Get player by ID.

**Auth:** Bearer token required

**Authorization:**
- Players can only access their own profile
- Admins can access players in their tenant
- Super admins can access any player
- Service accounts can access any player

**Response:** `200 OK`
```json
{
  "id": "string",
  "email": "string",
  "username": "string",
  "firstName": "string",
  "lastName": "string",
  "phone": "string",
  "dateOfBirth": "ISO8601",
  "country": "string",
  "currency": "BDT",
  "status": "ACTIVE",
  "vipTier": "string",
  "kycLevel": "LEVEL_1",
  "createdAt": "ISO8601"
}
```

---

### PUT /players/:id
Update player profile.

**Auth:** Bearer token required

**Authorization:**
- Players can only update their own profile (limited fields)
- Admins can update players in their tenant

**Request Body:**
```json
{
  "firstName": "string",
  "lastName": "string",
  "phone": "string",
  "dateOfBirth": "ISO8601",
  "address": {
    "street": "string",
    "city": "string",
    "state": "string",
    "postalCode": "string",
    "country": "string"
  }
}
```

**Response:** `200 OK`

---

### PUT /players/:id/status
Update player status (admin only).

**Auth:** Bearer token required
**Roles:** `admin`, `service`

**Request Body:**
```json
{
  "status": "ACTIVE|SUSPENDED|BANNED",
  "reason": "string"
}
```

**Response:** `200 OK`

---

### PUT /players/:id/suspend
Suspend player (legacy endpoint).

**Auth:** Bearer token required
**Roles:** `admin`, `service`

**Response:** `200 OK`

---

### PUT /players/:id/activate
Activate player (legacy endpoint).

**Auth:** Bearer token required
**Roles:** `admin`, `service`

**Response:** `200 OK`

---

### DELETE /players/:id
Delete player (admin only).

**Auth:** Bearer token required
**Roles:** `admin`, `service`

**Response:** `200 OK`

---

### GET /players/:id/wallets
Get all wallets for a player (internal service endpoint).

**Auth:** Internal API Key (X-Internal-Api-Key header)

**Response:** `200 OK`
```json
{
  "wallets": [
    {
      "currency": "BDT",
      "balance": 5000,
      "availableBalance": 4800,
      "reservedBalance": 200
    }
  ]
}
```

---

### GET /players/:id/limits
Get player responsible gaming limits (internal).

**Auth:** Internal API Key

**Response:** `200 OK`

---

### PUT /players/:id/limits
Update player responsible gaming limits.

**Auth:** Bearer token required

**Authorization:**
- Players can update their own limits
- Admins can update any player's limits in their tenant

**Request Body:**
```json
{
  "dailyDepositLimit": 5000,
  "weeklyDepositLimit": 20000,
  "monthlyDepositLimit": 50000,
  "dailyLossLimit": 2000,
  "sessionTimeLimit": 120
}
```

**Response:** `200 OK`

---

### POST /players/:id/check-deposit-limit
Check if deposit amount is within player limits (internal).

**Auth:** Internal API Key

**Request Body:**
```json
{
  "amount": 1000
}
```

**Response:** `200 OK`
```json
{
  "allowed": true,
  "limit": 5000,
  "currentUsage": 3000,
  "remaining": 2000
}
```

---

### POST /players/:id/self-exclude
Self-exclude player from platform.

**Auth:** Bearer token required

**Authorization:**
- Players can only self-exclude themselves
- Admins can self-exclude players in their tenant

**Request Body:**
```json
{
  "duration": 6,
  "durationType": "MONTHS|YEARS|PERMANENT",
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /players/:id/freeze
Freeze player account (admin/compliance).

**Auth:** Internal API Key

**Request Body:**
```json
{
  "reason": "string"
}
```

**Response:** `200 OK`

---

## Player Management (GraphQL)

### Query: player
Get player by ID.

**Auth:** Bearer token required

**Arguments:**
- `id`: String (required)

**Returns:** Player object

---

### Mutation: updatePlayer
Update player profile.

**Auth:** Bearer token required

**Arguments:**
- `id`: String (required)
- `input`: UpdatePlayerInput (required)

**Returns:** Player object

---

## Responsible Gaming

### GET /players/:playerId/activity-statement
Generate player activity statement (GLI-19 §2.8 compliant).

**Auth:** Bearer token required

**Authorization:**
- Players can only access their own statement
- Admins can access statements for players in their tenant

**Query Parameters:**
- `from`: Start date (ISO8601, e.g., 2024-01-01)
- `to`: End date (ISO8601, e.g., 2024-01-31)

**Response:** `200 OK`
```json
{
  "playerId": "string",
  "period": {
    "from": "2024-01-01",
    "to": "2024-01-31"
  },
  "deposits": {
    "count": 10,
    "totalAmount": 10000,
    "currency": "BDT",
    "transactions": []
  },
  "withdrawals": {
    "count": 5,
    "totalAmount": 5000,
    "currency": "BDT",
    "transactions": []
  },
  "gaming": {
    "totalBets": 8000,
    "totalWins": 6000,
    "totalLosses": 2000,
    "netPosition": -2000,
    "gameBreakdown": []
  },
  "bonuses": {
    "totalAwarded": 500,
    "totalWagered": 1000,
    "details": []
  },
  "sessionStats": {
    "totalSessions": 50,
    "totalPlayTime": 1500,
    "averageSessionTime": 30,
    "longestSession": 120
  },
  "responsibleGaming": {
    "limits": {},
    "cooloffs": [],
    "selfExclusions": []
  },
  "generatedAt": "ISO8601",
  "requestedBy": "string"
}
```

---

## Authentication (Core)

### POST /auth/register
Register new player (handled by auth-service, synced to core).

**Public endpoint**

**Request Body:**
```json
{
  "email": "string",
  "username": "string",
  "password": "string",
  "firstName": "string",
  "lastName": "string",
  "dateOfBirth": "ISO8601",
  "country": "string",
  "currency": "BDT",
  "tenantId": "string"
}
```

**Response:** `201 Created`

---

### POST /auth/login
Login player.

**Public endpoint**

**Request Body:**
```json
{
  "email": "string",
  "password": "string",
  "tenantId": "string"
}
```

**Response:** `200 OK`

---

## Admin Operations

### GET /admin/players
Get all players (admin endpoint).

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `page`: Page number
- `limit`: Results per page
- `status`: Filter by status
- `kycLevel`: Filter by KYC level
- `vipTier`: Filter by VIP tier

**Response:** `200 OK`

---

### POST /admin/players/:id/kyc-approve
Approve player KYC.

**Auth:** Bearer token required
**Roles:** `admin`, `compliance`

**Response:** `200 OK`

---

### POST /admin/players/:id/kyc-reject
Reject player KYC.

**Auth:** Bearer token required
**Roles:** `admin`, `compliance`

**Request Body:**
```json
{
  "reason": "string"
}
```

**Response:** `200 OK`

---

### GET /admin/players/:id/history
Get player activity history.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### POST /admin/players/:id/note
Add internal note to player account.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "note": "string",
  "category": "SUPPORT|COMPLIANCE|VIP"
}
```

**Response:** `200 OK`

---

## Wallet Operations (Core)

### GET /wallet/balance
Get player wallet balance (handled by money-matrix).

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /wallet/deposit
Initiate deposit (handled by money-matrix).

**Auth:** Bearer token required

**Response:** `201 Created`

---

### POST /wallet/withdrawal
Request withdrawal (handled by money-matrix).

**Auth:** Bearer token required

**Response:** `201 Created`

---

## Bonus Operations (Core)

### GET /bonuses/available
Get available bonuses for player (handled by bonus-engine).

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /bonuses/claim
Claim bonus (handled by bonus-engine).

**Auth:** Bearer token required

**Response:** `200 OK`

---

## Betting Operations

### POST /betting/place
Place a bet.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "gameId": "string",
  "amount": 100,
  "currency": "BDT",
  "betType": "string",
  "selections": []
}
```

**Response:** `200 OK`

---

### GET /betting/history
Get player betting history.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Results per page
- `startDate`: Start date
- `endDate`: End date

**Response:** `200 OK`

---

## Referral System

### GET /referral/code
Get player's referral code.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "code": "string",
  "referrals": 0,
  "rewards": 0
}
```

---

### POST /referral/claim
Claim referral reward.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /referral/stats
Get referral statistics.

**Auth:** Bearer token required

**Response:** `200 OK`

---

## Audit & Compliance

### GET /audit/logs
Get audit logs (admin only).

**Auth:** Bearer token required
**Roles:** `admin`, `compliance`

**Query Parameters:**
- `playerId`: Filter by player
- `action`: Filter by action type
- `startDate`: Start date
- `endDate`: End date
- `limit`: Results per page

**Response:** `200 OK`

---

### POST /audit/export
Export audit logs.

**Auth:** Bearer token required
**Roles:** `admin`, `compliance`

**Request Body:**
```json
{
  "startDate": "ISO8601",
  "endDate": "ISO8601",
  "format": "CSV|JSON|PDF"
}
```

**Response:** `200 OK`

---

## KYC Management (Core)

### POST /kyc/submit
Submit KYC documents.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "documentType": "PASSPORT|ID_CARD|DRIVERS_LICENSE",
  "documentUrl": "string",
  "documentNumber": "string",
  "expiryDate": "ISO8601"
}
```

**Response:** `201 Created`

---

### GET /kyc/status
Get KYC verification status.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "status": "PENDING|VERIFIED|REJECTED",
  "level": "LEVEL_1|LEVEL_2|LEVEL_3",
  "submittedAt": "ISO8601",
  "reviewedAt": "ISO8601"
}
```

---

## Transaction History

### GET /transactions
Get player transaction history.

**Auth:** Bearer token required

**Query Parameters:**
- `type`: Filter by type (DEPOSIT, WITHDRAWAL, BET, WIN)
- `startDate`: Start date
- `endDate`: End date
- `limit`: Results per page

**Response:** `200 OK`

---

## Total Endpoints: 45+
