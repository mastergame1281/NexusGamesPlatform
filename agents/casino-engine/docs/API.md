# Casino Engine API Documentation

## Services Overview

All services accessible via API Gateway: `http://localhost:3000/api`

### Game Catalog Service (Port 3001)

**Search Games**
```http
GET /api/games?query=book&type=slot&providerId=xxx&page=1&limit=20
```

**Featured Games**
```http
GET /api/games/featured?limit=10
```

**New Games**
```http
GET /api/games/new?limit=10
```

**Popular Games**
```http
GET /api/games/popular?limit=10
```

**Get Game**
```http
GET /api/games/{id}
GET /api/games/slug/{slug}
```

**Recommendations**
```http
GET /api/recommendations/player/{playerId}
GET /api/recommendations/similar/{gameId}
GET /api/recommendations/trending
```

### Session Service (Port 3004)

**Launch Game**
```http
POST /api/sessions/launch
{
  "gameId": "uuid",
  "playerId": "uuid",
  "operatorId": "uuid",
  "currency": "USD",
  "isDemo": false,
  "deviceType": "mobile"
}
```

**Get Session**
```http
GET /api/sessions/{sessionId}
```

**End Session**
```http
POST /api/sessions/{sessionId}/end
```

### Free Rounds Service (Port 3005)

**Allocate Free Rounds**
```http
POST /api/free-rounds/allocations
{
  "campaignId": "uuid",
  "playerId": "uuid",
  "roundsCount": 50,
  "expiryDays": 7,
  "wagering": 35
}
```

**Get Player Allocations**
```http
GET /api/free-rounds/allocations/player/{playerId}
```

**Use Round**
```http
POST /api/free-rounds/allocations/{id}/use
{
  "betAmount": 1.00,
  "winAmount": 2.50
}
```

### Provider Integration Service (Port 3002)

**Health Check**
```http
GET /health/providers
```

**Wallet Callbacks** (Internal)
```http
POST /wallet/balance
POST /wallet/debit
POST /wallet/credit
POST /wallet/refund
```

## Response Formats

**Success**
```json
{
  "data": {},
  "timestamp": "2025-01-14T..."
}
```

**Error**
```json
{
  "error": "Error message",
  "statusCode": 400,
  "timestamp": "2025-01-14T..."
}
```

## Rate Limiting

API Gateway: 100 requests/minute per IP

## Authentication

Integrate with gammatrix-core JWT authentication (not yet implemented in gateway)
