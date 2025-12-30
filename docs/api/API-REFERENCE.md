# NexusGamesPlatform - API Reference

## Overview
Comprehensive API documentation for NexusGamesPlatform microservices. All endpoints use base URL: `/api/v1`.

---

## 1. Analytics Platform Service
**Base Path**: `/analytics`
**Authentication**: Bearer JWT Token

### Endpoints
- **GET** `/analytics/revenue` - Get revenue analytics
  - Query: `startDate`, `endDate`, `currency`, `tenantId`, `groupBy`
  - Auth: JWT

- **GET** `/analytics/players` - Get player analytics
  - Query: `startDate`, `endDate`, `tenantId`, `country`, `channel`, `groupBy`
  - Auth: JWT

- **GET** `/analytics/games` - Get game analytics
  - Query: `startDate`, `endDate`, `tenantId`, `providerCode`, `gameType`, `groupBy`
  - Auth: JWT

- **GET** `/analytics/bonuses` - Get bonus analytics
  - Query: `startDate`, `endDate`, `tenantId`, `bonusType`, `campaignId`
  - Auth: JWT

**Endpoints Count**: 4

---

## 2. Auth Service
**Base Path**: `/auth`
**Authentication**: Bearer JWT Token (except public endpoints)

### Identity Management
- **POST** `/auth/register` - Register new user (Public)
  - Body: `email`, `password`, `tenantId` (optional via X-Tenant-ID header)
  - Auth: None

- **POST** `/auth/login` - User login (Public)
  - Body: `email`, `password`, `tenantId`
  - Auth: None

- **POST** `/auth/admin/login` - Admin login (Public)
  - Body: `email`, `password`, `tenantId`
  - Auth: None

- **GET** `/auth/me` - Get current user profile
  - Auth: JWT

- **POST** `/auth/logout` - Logout user
  - Auth: JWT

- **POST** `/auth/change-password` - Change user password
  - Body: `oldPassword`, `newPassword`
  - Auth: JWT

- **POST** `/auth/refresh` - Refresh access token (Public)
  - Body: `refreshToken`
  - Auth: None

- **GET** `/auth/admin/profile` - Get admin profile
  - Auth: JWT (Admin)

- **POST** `/auth/admin/logout` - Logout admin
  - Auth: JWT (Admin)

- **POST** `/auth/admin/refresh` - Refresh admin token (Public)
  - Body: `refreshToken`
  - Auth: None

### OAuth/SSO
- **GET** `/auth/oauth/google` - Initiate Google OAuth (Public)
  - Auth: None

- **GET** `/auth/oauth/google/callback` - Google OAuth callback (Public)
  - Auth: None

- **GET** `/auth/oauth/facebook` - Initiate Facebook OAuth (Public)
  - Auth: None

- **GET** `/auth/oauth/facebook/callback` - Facebook OAuth callback (Public)
  - Auth: None

- **GET** `/auth/oauth/saml` - Initiate SAML SSO (Public)
  - Auth: None

- **GET** `/auth/oauth/saml/callback` - SAML SSO callback (Public)
  - Auth: None

**Endpoints Count**: 16

---

## 3. GammaMatrix Core Service
**Base Path**: `/players`, `/wallets`
**Authentication**: Bearer JWT Token + Tenant Guard

### Player Management
- **GET** `/players` - Get players list (tenant-scoped)
  - Query: `page`, `limit`, `status`, `search`, `vipTier`, `tenantId`
  - Auth: JWT (Tenant Guard)

- **GET** `/players/me` - Get current player profile
  - Auth: JWT

- **GET** `/players/:id` - Get player by ID
  - Auth: JWT (Player Access Guard)

- **PUT** `/players/:id` - Update player
  - Auth: JWT (Player Access Guard)

- **PUT** `/players/:id/status` - Update player status (Admin)
  - Body: `status` (ACTIVE|SUSPENDED|BANNED), `reason`
  - Auth: JWT (Admin only)

- **PUT** `/players/:id/suspend` - Suspend player (Admin)
  - Auth: JWT (Admin only)

- **PUT** `/players/:id/activate` - Activate player (Admin)
  - Auth: JWT (Admin only)

- **DELETE** `/players/:id` - Delete player (Admin)
  - Auth: JWT (Admin only)

- **GET** `/players/:id/wallets` - Get player wallets (Service)
  - Auth: X-Internal-Api-Key or Service

- **GET** `/players/:id/limits` - Get responsible gaming limits (Service)
  - Auth: X-Internal-Api-Key or Service

- **PUT** `/players/:id/limits` - Update responsible gaming limits
  - Body: `dailyLimit`, `weeklyLimit`, `monthlyLimit`
  - Auth: JWT (Player or Admin)

- **POST** `/players/:id/check-deposit-limit` - Check deposit limit (Service)
  - Body: `amount`
  - Auth: X-Internal-Api-Key or Service

- **POST** `/players/:id/self-exclude` - Self-exclude player
  - Auth: JWT (Player or Admin)

- **POST** `/players/:id/freeze` - Freeze account (Compliance)
  - Auth: X-Internal-Api-Key or Service

### Wallet Management
- **POST** `/wallets` - Create new wallet
  - Body: `playerId`, `currency`, `walletType`
  - Auth: JWT

- **GET** `/wallets/player/:playerId` - Get all wallets for player
  - Auth: JWT

- **GET** `/wallets/player/:playerId/currency/:currency` - Get wallet by currency
  - Query: `walletType`
  - Auth: JWT

- **GET** `/wallets/:id` - Get wallet by ID
  - Auth: JWT

- **GET** `/wallets/:id/balance` - Get wallet balance
  - Auth: JWT

- **POST** `/wallets/:id/credit` - Credit funds to wallet
  - Body: `amount`, `type`, `transactionId`, `description`, `metadata`
  - Auth: JWT

- **POST** `/wallets/:id/debit` - Debit funds from wallet
  - Body: `amount`, `type`, `transactionId`, `description`, `metadata`
  - Auth: JWT

- **POST** `/wallets/:id/reserve` - Reserve funds
  - Body: `amount`
  - Auth: JWT

- **POST** `/wallets/:id/release` - Release reserved funds
  - Body: `amount`
  - Auth: JWT

- **POST** `/wallets/:id/lock` - Lock wallet (Admin/Operator)
  - Body: `reason`, `lockedBy`
  - Auth: JWT (Admin/Operator/Service)

- **POST** `/wallets/:id/unlock` - Unlock wallet (Admin/Operator)
  - Body: `unlockedBy`
  - Auth: JWT (Admin/Operator/Service)

**Endpoints Count**: 25

---

## 4. Money Matrix Service
**Base Path**: `/payments`
**Authentication**: Bearer JWT Token

### Payment Methods
- **GET** `/payments/methods/deposit` - Get deposit payment methods (Public)
  - Query: `currency`, `country`
  - Auth: None

- **GET** `/payments/methods/withdrawal` - Get withdrawal methods (Public)
  - Query: `currency`, `country`
  - Auth: None

### Payments & Transactions
- **POST** `/payments/deposit` - Initiate deposit
  - Body: `amount`, `currency`, `paymentMethodId`
  - Auth: JWT

- **POST** `/payments/withdrawal` - Initiate withdrawal
  - Body: `amount`, `currency`, `paymentMethodId`
  - Auth: JWT

- **GET** `/payments/deposit/preview` - Get deposit preview
  - Query: `amount`, `currency`, `paymentMethodId`
  - Auth: JWT

- **GET** `/payments/withdrawal/preview` - Get withdrawal preview
  - Query: `amount`, `currency`, `paymentMethodId`
  - Auth: JWT

- **GET** `/payments/:transactionId/status` - Get payment status
  - Auth: JWT

- **GET** `/payments/history` - Get payment history
  - Query: `limit`, `type` (deposit|withdrawal)
  - Auth: JWT

### Pay2Local Integration
- **GET** `/payments/pay2local/options` - Get Pay2Local options (Public)
  - Auth: None

- **GET** `/payments/pay2local/status/:requestId` - Check Pay2Local status
  - Query: `currency` (default: BDT)
  - Auth: JWT

- **POST** `/payments/pay2local/h2h/submit` - Submit H2H transaction
  - Body: `merchantPaymentId`, `transactionId`, `customerNumber`
  - Auth: JWT

**Endpoints Count**: 11

---

## 5. Bonus Engine Service
**Base Path**: `/campaigns`
**Authentication**: Bearer JWT Token (Admin/Operator roles required)

### Campaign Management
- **POST** `/campaigns` - Create new campaign
  - Body: Campaign data (name, budget, startDate, endDate, etc.)
  - Auth: JWT (Admin/Operator)
  - Roles: `admin`, `operator`

- **GET** `/campaigns` - Get all campaigns
  - Query: Filter parameters
  - Auth: JWT (Admin/Operator)
  - Roles: `admin`, `operator`

- **GET** `/campaigns/:id` - Get campaign by ID
  - Auth: JWT (Admin/Operator)
  - Roles: `admin`, `operator`

- **PUT** `/campaigns/:id` - Update campaign
  - Auth: JWT (Admin/Operator)
  - Roles: `admin`, `operator`

- **DELETE** `/campaigns/:id` - Delete campaign
  - Auth: JWT (Admin)
  - Roles: `admin`

- **GET** `/campaigns/:id/stats` - Get campaign statistics
  - Auth: JWT (Admin/Operator)
  - Roles: `admin`, `operator`

- **PATCH** `/campaigns/bulk-status` - Bulk update campaign status
  - Body: `campaignIds[]`, `status`
  - Auth: JWT (Admin/Operator)
  - Roles: `admin`, `operator`

**Endpoints Count**: 7

---

## 6. Partner Matrix Service
**Base Path**: `/partners`
**Authentication**: Bearer JWT Token

### Partner/Affiliate Management
- **GET** `/partners` - Get all partners
  - Query: `status`, `type`, `parentId`
  - Auth: JWT

- **GET** `/partners/:id` - Get partner by ID
  - Auth: JWT

- **GET** `/partners/dashboard/:id` - Get partner dashboard
  - Auth: JWT

- **POST** `/partners` - Create new partner
  - Body: Partner data
  - Auth: JWT

- **PATCH** `/partners/:id` - Update partner
  - Body: Update data
  - Auth: JWT

- **POST** `/partners/:id/activate` - Activate partner
  - Auth: JWT

- **POST** `/partners/:id/suspend` - Suspend partner
  - Body: `reason` (optional)
  - Auth: JWT

**Endpoints Count**: 7

---

## Authentication Requirements

### Public Endpoints
No authentication required:
- OAuth flows (Google, Facebook, SAML)
- User registration & login
- Token refresh
- Payment methods listing
- Pay2Local options

### JWT Bearer Token
Required format: `Authorization: Bearer <token>`
- Contains claims: `sub` (user ID), `tenantId`, `email`, `type` (player|admin|service), `roles[]`

### Service Authentication
Internal service calls:
- Header: `X-Internal-Api-Key: <api-key>`
- Used for service-to-service communication

### Tenant Guard
Automatically restricts data based on:
- User's `tenantId` claim
- Super admins can access all tenants (tenantId=null)
- Tenant admins scoped to their tenant

---

## Common Response Format

### Success Response
```json
{
  "data": { /* resource data */ },
  "statusCode": 200,
  "message": "Success"
}
```

### Error Response
```json
{
  "statusCode": 400,
  "message": "Error description",
  "error": "Bad Request"
}
```

---

## Service Statistics

| Service | Endpoints | Avg Auth Level | Primary Functions |
|---------|-----------|-----------------|-------------------|
| Analytics Platform | 4 | JWT | Revenue, player, game, bonus analytics |
| Auth Service | 16 | Mixed | Identity, OAuth/SSO, token management |
| GammaMatrix Core | 25 | JWT + Guards | Players, wallets, responsible gaming |
| Money Matrix | 11 | JWT | Payments, withdrawals, Pay2Local |
| Bonus Engine | 7 | JWT + Roles | Campaign management & statistics |
| Partner Matrix | 7 | JWT | Partner/affiliate management |
| **TOTAL** | **70** | | |

---

## Error Codes

| Code | Description |
|------|-------------|
| 200 | OK |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden/Insufficient permissions |
| 404 | Not Found |
| 409 | Conflict (duplicate/constraint) |

---

## Version
Generated: 2025-12-30
API Version: v1
Last Updated: Production deployment
