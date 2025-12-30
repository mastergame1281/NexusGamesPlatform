# Casino Engine API Reference

## Overview
Game catalog, launch, session management, and aggregator integration for casino games.

**Base URL:** `/api/v1`

---

## Game Catalog

### GET /games
Search games with filters.

**Auth:** Bearer token required

**Query Parameters:**
- `search`: Search by game name
- `provider`: Filter by provider
- `category`: Filter by category
- `status`: Filter by status (ACTIVE, INACTIVE)
- `limit`: Results per page
- `offset`: Pagination offset

**Response:** `200 OK`
```json
{
  "games": [
    {
      "id": "string",
      "name": "string",
      "provider": "string",
      "category": "string",
      "thumbnail": "string",
      "featured": true,
      "status": "ACTIVE"
    }
  ],
  "total": 0
}
```

---

### GET /games/featured
Get featured games.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Number of games (default: 10)

**Response:** `200 OK`

---

### GET /games/new
Get new games.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Number of games (default: 10)

**Response:** `200 OK`

---

### GET /games/popular
Get popular games.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Number of games (default: 10)

**Response:** `200 OK`

---

### GET /games/provider/:providerId
Get games by provider.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Number of games (default: 20)

**Response:** `200 OK`

---

### GET /games/category/:categoryId
Get games by category.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Number of games (default: 20)

**Response:** `200 OK`

---

### GET /games/:id
Get game by ID.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "id": "string",
  "name": "string",
  "provider": "string",
  "category": "string",
  "description": "string",
  "thumbnail": "string",
  "featured": true,
  "status": "ACTIVE",
  "rtp": 96.5,
  "volatility": "HIGH"
}
```

---

### GET /games/slug/:slug
Get game by slug.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /games/:id/launch
Launch game session.

**Auth:** Bearer token required

**Headers:**
- `Authorization`: Bearer token
- `X-Player-ID`: Player identifier

**Request Body:**
```json
{
  "mode": "real|demo",
  "currency": "BDT"
}
```

**Response:** `200 OK`
```json
{
  "gameUrl": "string",
  "sessionId": "string"
}
```

---

### PUT /games/:id/status
Update game status (admin).

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "status": "ACTIVE|INACTIVE"
}
```

**Response:** `200 OK`

---

### PUT /games/:id/featured
Update game featured status (admin).

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "featured": true
}
```

**Response:** `200 OK`

---

## Game Launch (Aggregator Integration)

### POST /launch/game
Launch a game or product.

**Auth:** Bearer token required (playerId extracted from JWT)

**Request Body:**
```json
{
  "gameId": "string",
  "productCode": 0,
  "gameType": "string",
  "language": "en",
  "platform": "WEB|MOBILE",
  "playerIp": "string",
  "returnUrl": "string",
  "currency": "BDT",
  "mode": "real|demo"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "url": "string",
    "sessionId": "string"
  }
}
```

---

### POST /launch/super-lobby
Launch super lobby (aggregated game lobby).

**Auth:** Bearer token required

**Request Body:**
```json
{
  "language": "en",
  "platform": "WEB|MOBILE",
  "playerIp": "string",
  "returnUrl": "string"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "url": "string"
  }
}
```

---

### POST /launch/product
Launch product directly (for SPORT_BOOK products without gameId).

**Auth:** Bearer token required

**Request Body:**
```json
{
  "productCode": 0,
  "gameType": "SPORT_BOOK",
  "language": "en",
  "platform": "WEB",
  "playerIp": "string",
  "returnUrl": "string",
  "currency": "BDT"
}
```

**Response:** `200 OK`

---

### GET /launch/history/:wagerCode
Get game history URL.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "url": "string"
  }
}
```

---

### GET /launch/wagering/:playerId
Get wagering summary for player.

**Auth:** Bearer token required

**Query Parameters:**
- `startDate`: ISO8601 date
- `endDate`: ISO8601 date

**Response:** `200 OK`

---

## Free Rounds Management

### POST /launch/freeround
Create free round allocation.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "playerId": "string",
  "bonusId": "string",
  "gameIds": ["string"],
  "rounds": 0,
  "betValues": [
    {
      "betPerLine": 0,
      "totalBetAmount": 0,
      "currency": "BDT"
    }
  ],
  "currency": "BDT"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "bonusCode": "string"
  }
}
```

---

### POST /launch/freeround/cancel
Cancel free round.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "playerId": "string",
  "bonusId": "string"
}
```

**Response:** `200 OK`

---

### GET /launch/freeround/player/:playerId
Get player's free rounds.

**Auth:** Bearer token required

**Query Parameters:**
- `currency`: Currency code
- `productCode`: Product code
- `gameType`: Game type
- `channelCode`: Optional channel code

**Response:** `200 OK`

---

### GET /launch/betscales
Get bet scales for games.

**Auth:** Bearer token required

**Query Parameters:**
- `gameIds`: Comma-separated game IDs
- `currency`: Currency code
- `productCode`: Product code
- `gameType`: Game type
- `channelCode`: Optional

**Response:** `200 OK`

---

## Free Rounds Admin

### GET /launch/admin/freeround
List all free rounds with pagination.

**Auth:** Bearer token required
**Roles:** `admin`

**Query Parameters:**
- `page`: Page number
- `limit`: Results per page
- `status`: Filter by status (PENDING, ACTIVE, USED, EXPIRED, CANCELLED)
- `playerId`: Filter by player
- `gameId`: Filter by game
- `providerCode`: Filter by provider
- `dateFrom`: Start date
- `dateTo`: End date
- `sortBy`: Sort field
- `sortOrder`: asc/desc

**Response:** `200 OK`

---

### GET /launch/admin/freeround/player/:playerId
Get free rounds for specific player.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### GET /launch/admin/freeround/stats/summary
Get free round statistics.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### GET /launch/admin/freeround/:id
Get free round by ID.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### POST /launch/admin/freeround
Create free round allocation (admin endpoint).

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "playerId": "string",
  "gameId": "string",
  "rounds": 10,
  "betValue": 0,
  "currency": "BDT",
  "validUntil": "ISO8601",
  "tenantId": "string"
}
```

**Response:** `201 Created`

---

### POST /launch/admin/freeround/bulk
Bulk create free rounds for multiple players.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "playerIds": ["string"],
  "gameId": "string",
  "rounds": 10,
  "betValue": 0,
  "currency": "BDT"
}
```

**Response:** `201 Created`

---

### POST /launch/admin/freeround/cancel
Cancel free round (admin).

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "freeRoundId": "string",
  "reason": "string"
}
```

**Response:** `200 OK`

---

## Session Management

### POST /sessions/launch
Launch game session.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "gameId": "string",
  "playerId": "string",
  "mode": "real|demo"
}
```

**Response:** `200 OK`

---

### GET /sessions/:sessionId
Get session details.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /sessions/:sessionId/end
End game session.

**Auth:** Bearer token required

**Response:** `200 OK`

---

## Total Endpoints: 34
