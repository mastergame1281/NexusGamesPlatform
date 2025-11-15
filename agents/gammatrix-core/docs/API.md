# GamMatrix Core API Documentation

## Overview

RESTful API with GraphQL support for player account management.

## Base URL

```
http://localhost:3000/api/v1
```

## Authentication

All endpoints (except auth) require Bearer token:

```
Authorization: Bearer <access_token>
```

## Endpoints

### Authentication

#### Register Player
```http
POST /auth/register
Content-Type: application/json

{
  "email": "player@example.com",
  "username": "player123",
  "password": "SecurePass123!",
  "firstName": "John",
  "lastName": "Doe",
  "dateOfBirth": "1990-01-01",
  "country": "US",
  "phone": "+1234567890",
  "currency": "USD",
  "locale": "en",
  "timezone": "UTC"
}
```

#### Login
```http
POST /auth/login
Content-Type: application/json

{
  "email": "player@example.com",
  "password": "SecurePass123!"
}
```

Response:
```json
{
  "accessToken": "eyJhbGc...",
  "refreshToken": "eyJhbGc...",
  "player": {
    "id": "uuid",
    "email": "player@example.com",
    "username": "player123",
    "firstName": "John",
    "lastName": "Doe"
  }
}
```

### Player Management

#### Get Player
```http
GET /players/:id
Authorization: Bearer <token>
```

#### Update Player
```http
PUT /players/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "firstName": "Jane",
  "vipTier": "GOLD"
}
```

### Wallet Operations

#### Get Player Wallets
```http
GET /wallets/player/:playerId
Authorization: Bearer <token>
```

#### Get Wallet Balance
```http
GET /wallets/:id/balance
Authorization: Bearer <token>
```

### Transactions

#### Get Wallet Transactions
```http
GET /transactions/wallet/:walletId?limit=50
Authorization: Bearer <token>
```

## GraphQL

GraphQL endpoint available at `/graphql`

### Example Query
```graphql
query GetPlayer($id: ID!) {
  player(id: $id) {
    id
    email
    username
    firstName
    lastName
    vipTier
    wallets {
      id
      currency
      balance
      walletType
    }
  }
}
```

## Error Responses

```json
{
  "statusCode": 400,
  "message": "Validation error",
  "error": "Bad Request"
}
```

## Rate Limiting

- 100 requests per minute per IP
- 429 status code when exceeded
