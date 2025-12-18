# Bonus Engine API Reference

## Overview
Bonus and promotions management system supporting deposit bonuses, free spins, cashback, campaigns, gamification, and loyalty programs.

**Base URL:** `/api/v1`

**Auth:** All endpoints require Bearer token with `tenantId` claim

---

## Bonus Management

### GET /available
Get available bonuses for authenticated player.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "bonuses": [
      {
        "id": "string",
        "name": "string",
        "type": "DEPOSIT|FREE_SPINS|CASHBACK",
        "amount": 0,
        "percentage": 0,
        "maxBonus": 0,
        "currency": "BDT",
        "wagering": 0,
        "validityDays": 0,
        "minDeposit": 0,
        "freeSpinsCount": 0,
        "expiresAt": "ISO8601",
        "status": "available",
        "description": "string",
        "termsAndConditions": "string",
        "requiresCode": true
      }
    ]
  }
}
```

---

### GET /player/:playerId
Get all bonuses for specific player.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "bonuses": [
      {
        "id": "string",
        "bonusId": "string",
        "name": "string",
        "type": "DEPOSIT|FREE_SPINS",
        "bonusAmount": 0,
        "bonusBalance": 0,
        "wageringRequired": 0,
        "wageringCompleted": 0,
        "freeSpinsRemaining": 0,
        "status": "ACTIVE|PENDING|COMPLETED|EXPIRED",
        "activatedAt": "ISO8601",
        "expiresAt": "ISO8601",
        "completedAt": "ISO8601"
      }
    ]
  }
}
```

---

### POST /claim
Claim bonus for player.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "bonusId": "string",
  "playerId": "string",
  "bonusCode": "string"
}
```

**Response:** `201 Created`

---

### POST /
Create new bonus.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "name": "string",
  "type": "DEPOSIT|FREE_SPINS|CASHBACK|NO_DEPOSIT",
  "amount": 0,
  "percentage": 0,
  "maxBonus": 0,
  "wageringMultiplier": 0,
  "validityDays": 0,
  "minDeposit": 0,
  "bonusCode": "string",
  "requiresCode": true,
  "startDate": "ISO8601",
  "endDate": "ISO8601",
  "description": "string",
  "termsAndConditions": "string"
}
```

**Response:** `201 Created`

---

### GET /
Get all bonuses with filters.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `type`: Filter by bonus type
- `status`: Filter by status
- `startDate`: Filter by start date
- `endDate`: Filter by end date

**Response:** `200 OK`

---

### GET /:id
Get bonus by ID.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### PUT /:id
Update bonus.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "name": "string",
  "status": "ACTIVE|INACTIVE",
  "wageringMultiplier": 0
}
```

**Response:** `200 OK`

---

### DELETE /:id
Delete bonus.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `204 No Content`

---

## Bonus Templates

### GET /templates
Get all bonus templates.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### GET /templates/:id
Get bonus template by ID.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

## Campaign Management

### POST /campaigns
Create new campaign.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "name": "string",
  "type": "EMAIL|SMS|PUSH|IN_APP",
  "startDate": "ISO8601",
  "endDate": "ISO8601",
  "targetAudience": "string",
  "budget": 0,
  "bonusId": "string"
}
```

**Response:** `201 Created`

---

### GET /campaigns
Get all campaigns with filters.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `type`: Filter by campaign type
- `status`: Filter by status

**Response:** `200 OK`

---

### GET /campaigns/:id
Get campaign by ID.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### PUT /campaigns/:id
Update campaign.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### DELETE /campaigns/:id
Delete campaign.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `204 No Content`

---

### GET /campaigns/:id/stats
Get campaign statistics.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`
```json
{
  "impressions": 0,
  "clicks": 0,
  "conversions": 0,
  "conversionRate": 0,
  "roi": 0,
  "spent": 0,
  "budget": 0
}
```

---

### PATCH /campaigns/bulk-status
Bulk update campaign status.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "campaignIds": ["string"],
  "status": "ACTIVE|PAUSED|COMPLETED"
}
```

**Response:** `200 OK`

---

## Gamification

### GET /gamification/player/:playerId/achievements
Get player achievements.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /gamification/player/:playerId/level
Get player level and points.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /gamification/leaderboards/:id
Get leaderboard entries.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Number of entries (default: 100)

**Response:** `200 OK`

---

### GET /gamification/leaderboards/:id/rank/:playerId
Get player rank in leaderboard.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /gamification/leaderboards
Create leaderboard.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "name": "string",
  "type": "WAGERING|WINS|POINTS",
  "startDate": "ISO8601",
  "endDate": "ISO8601",
  "prizes": []
}
```

**Response:** `201 Created`

---

## Loyalty Program

### GET /loyalty/tiers
Get all loyalty tiers.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### GET /loyalty/player/:playerId
Get player loyalty status.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "playerId": "string",
    "currentTier": "string",
    "points": 0,
    "nextTierPoints": 0,
    "benefits": []
  }
}
```

---

### POST /loyalty/player/:playerId/points
Award loyalty points to player.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "points": 0,
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /loyalty/tiers
Create loyalty tier.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "name": "string",
  "minPoints": 0,
  "benefits": [],
  "cashbackRate": 0
}
```

**Response:** `201 Created`

---

### PATCH /loyalty/tiers/:id
Update loyalty tier.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### DELETE /loyalty/tiers/:id
Delete loyalty tier.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

## Total Endpoints: 30
