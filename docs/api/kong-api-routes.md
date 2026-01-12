# Kong API Gateway Routes - NexusGames Platform

**Environments:**
- **Staging:** `https://api.staging.nexusgames.xyz` (Kong Admin: `kong-gateway-kong-admin:8001`)
- **Production:** `https://api.prod.nexusgames.xyz` (Kong Admin: `kong-gateway-kong-admin:8001`)

---

## Services Overview

| Service | Host | Port | Timeout |
|---------|------|------|---------|
| auth-service | auth-service-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| gammatrix-core | gammatrix-core-nexusgames-service.applications.svc.cluster.local | 3000 | 60s |
| money-matrix | money-matrix-nexusgames-service.applications.svc.cluster.local | 3000 | 60s |
| bonus-engine | bonus-engine-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| partner-matrix | partner-matrix-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| white-label-engine | white-label-engine-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| game-catalog | game-catalog-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| aggregator-integration | aggregator-integration-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| analytics-platform | analytics-platform-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| compliance-engine | compliance-engine-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |
| notification-gateway | notification-gateway-nexusgames-service.applications.svc.cluster.local | 3000 | 30s |

---

## Routes by Service

### 1. Auth Service

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| player-auth-login | `/api/v1/auth/login` | POST | Player login |
| player-auth-register | `/api/v1/auth/register` | POST | Player registration |
| player-auth-api | `/api/v1/auth/.*` | GET, POST, PUT, DELETE | Player auth endpoints |
| admin-auth-login | `/auth` | POST | Admin login |
| admin-auth-api | `/api/v1/auth/admin/.*` | GET, POST, PUT, DELETE | Admin auth endpoints |
| admin-roles | `/api/v1/roles(/.*)?` | GET, POST, PUT, DELETE | Role management |

### 2. Gammatrix Core

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-players | `/api/v1/players(/.*)?` | GET, POST, PUT, DELETE | Player management |
| player-profile | `/api/v1/players/.*` | GET, PUT, POST | Player profile |
| admin-wallets | `/api/v1/wallets/.*` | GET, POST, PUT, DELETE | Wallet management (admin) |
| player-wallet | `/api/v1/wallet` | GET | Player wallet |
| player-wallets | `/api/v1/wallets/.*` | GET, POST | Player wallets |
| admin-transactions | `/api/v1/transactions(/.*)?` | GET, POST | Transaction management |
| player-transactions | `/api/v1/transactions/.*` | GET | Player transactions |
| player-health | `/api/v1/health/.*` | GET | Health endpoints |
| player-betting | `/api/v1/betting/.*` | GET | Betting history |
| player-referrals | `/api/v1/referral/.*` | GET, POST | Referral system |
| admin-admin-api | `/api/v1/admin/.*` | GET, POST, PUT, DELETE | Admin API |

### 3. Money Matrix

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-money-payments | `/money/(.*)` | GET, POST, PUT, DELETE | Payment management |
| player-payments | `/money/(api/v1/payments/.*)` | GET, POST | Player payments |
| admin-withdrawals | `/api/v1/withdrawals/.*` | GET, POST, PUT | Withdrawal management |
| admin-withdrawals-pending | `/api/v1/admin/withdrawals(/.*)?` | GET, POST, PUT | Admin pending withdrawals |
| admin-disputes | `/money/api/v1/disputes(.*)` | GET, POST, PUT, DELETE | Dispute handling |
| admin-provider-health | `/money/api/v1/provider-health(.*)` | GET, POST, PUT | Provider health |
| admin-approval-queue | `/money/api/v1/approval-queue(.*)` | GET, POST | Approval queue |
| admin-approval-rules | `/money/api/v1/approval-rules(.*)` | GET, POST, PUT, DELETE | Approval rules |
| admin-payment-methods | `/money/api/v1/payments/methods(/.*)?` | GET, POST, PUT, DELETE | Payment methods |
| admin-money-reports | `/money/reports(/.*)?` | GET | Money reports |
| money-h2h-submit | `/money/api/v1/payments/h2h-submit` | POST | H2H payment submission |

### 4. Bonus Engine

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| player-bonuses | `/bonus(/.*)?` | GET, POST, PUT, DELETE | Player bonuses |
| admin-bonus-api | `/bonus$` | GET, POST, PUT, DELETE | Bonus API |
| admin-bonus-templates | `/bonus/templates(/.*)?` | GET, POST, PUT, DELETE | Bonus templates |
| admin-campaigns | `/bonus/campaigns(/.*)?` | GET, POST, PUT, DELETE | Campaign management |
| player-loyalty | `/bonus/loyalty/(.*)` | GET, POST, PATCH, DELETE | Loyalty program |
| player-gamification | `/bonus/gamification/(.*)` | GET, POST, PATCH, DELETE | Gamification |
| player-wagering | `/bonus/wagering/(.*)` | GET | Player wagering status |
| player-bonus-claim | `/bonus/claim` | POST | Claim bonus |
| player-bonus-available | `/bonus/available` | GET | Get available bonuses |
| admin-api-bonus-templates | `/api/v1/admin/bonus-templates(/.*)?` | GET, POST, PUT, DELETE | Admin bonus templates |
| admin-api-campaigns | `/api/v1/admin/campaigns(/.*)?` | GET, POST, PUT, DELETE | Admin campaigns |
| admin-api-bonuses | `/api/v1/admin/bonuses(/.*)?` | GET, POST, PUT, DELETE | Admin bonuses |

### 5. Partner Matrix (Affiliate System)

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| affiliate-auth | `/partner/auth/(.*)` | GET, POST, PUT, DELETE, OPTIONS | Affiliate auth |
| affiliate-dashboard | `/partner/partners/dashboard/(.*)` | GET | Affiliate dashboard |
| affiliate-campaigns | `/partner/campaigns/(.*)` | GET, POST, PUT | Affiliate campaigns |
| affiliate-commissions | `/partner/commissions/(.*)` | GET, POST | Commissions |
| affiliate-payouts | `/partner/payouts/(.*)` | GET, POST | Payouts |
| affiliate-reports | `/partner/reports/(.*)` | GET | Reports |
| affiliate-analytics | `/partner/analytics/(.*)` | GET | Analytics |
| affiliate-marketing | `/partner/marketing/(.*)` | GET, POST | Marketing |
| affiliate-fraud | `/partner/fraud/(.*)` | GET, POST, PUT | Fraud detection |
| affiliate-tenants | `/partner/tenants/(.*)` | GET | Tenant info |
| affiliate-tiers | `/partner/api/v1/tiers(/.*)?` | GET, POST, PUT, DELETE | Affiliate tier management |
| affiliate-self-service | `/partner/affiliates/(.*)` | GET, POST, PUT, PATCH, DELETE | Affiliate self-service (postback config, profile) |
| affiliate-tracking | `/partner/tracking/(.*)` | GET, POST | Affiliate tracking |
| admin-partners | `/partners(/.*)?` | GET, POST, PUT, DELETE | Partner management |
| admin-commissions | `/commissions/.*` | GET, POST, PUT, PATCH, DELETE | Commission management |
| admin-reports | `/reports/.*` | GET | Admin reports |
| admin-partner-fraud | `/partner/admin/fraud(/.*)?` | GET, POST, PUT, DELETE | Admin fraud |

### 6. White Label Engine

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-tenants | `/whitelabel/api/v1/admin/(.*)` | GET, POST, PUT, DELETE | Tenant management |
| admin-api-tenants | `/api/v1/admin/tenants(/.*)?` | GET, POST, PUT, DELETE | Admin tenants API |
| admin-tenant-batch | `/whitelabel/api/v1/admin/tenants/batch/(.*)` | POST | Batch operations |
| admin-tenant-domains | `/whitelabel/api/v1/admin/tenants/(.*)/domains(.*)` | GET, POST, DELETE | Domain management |
| admin-tenant-webhooks-dynamic | `/whitelabel/api/v1/admin/tenants/(.*)/webhooks(.*)` | GET, POST, PUT, DELETE | Webhooks |
| admin-tenant-webhooks-static | `/whitelabel/api/v1/admin/tenants/webhooks/(.*)` | GET | Webhook list |
| admin-api-keys | `/whitelabel/api/v1/admin/api-keys(.*)` | GET, POST, DELETE | API keys |
| player-tenant | `/tenants/(.*)` | GET | Tenant info |

### 7. Game Catalog

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-games | `/games(/.*)?` | GET, POST, PUT | Game management |
| admin-providers | `/providers(/.*)?` | GET | Provider list |
| casino-games | `/casino/games(/.*)?` | GET, POST | Casino games |
| casino-providers | `/casino/providers(/.*)?` | GET | Casino providers |
| casino-categories | `/casino/categories(/.*)?` | GET | Game categories |
| casino-recommendations | `/casino/recommendations(/.*)?` | GET | Game recommendations |

### 8. Aggregator Integration

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-aggregator-api | `/aggregator/(.*)` | GET, POST, PUT, DELETE | Aggregator API |
| game-launch | `/v1/api/launch/.*` | POST | Game launch |

### 9. Analytics Platform

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-analytics | `/analytics(/.*)?` | GET, POST | Analytics |

### 10. Compliance Engine

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| admin-compliance-api | `/compliance/.*` | GET, POST, PUT | Compliance |
| admin-compliance-kyc | `/gammatrix/api/v1/compliance/.*` | GET, POST, PUT | KYC |

### 11. Notification Gateway

| Route Name | Path | Methods | Description |
|------------|------|---------|-------------|
| player-notifications | `/notifications/(.*)` | GET, PATCH, DELETE | Player notifications |

---

## Common Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
X-Tenant-Id: <TENANT_ID>
```

## Authentication Flow

1. **Player Login:** `POST /api/v1/auth/login`
2. **Admin Login:** `POST /auth`
3. **Affiliate Login:** `POST /partner/auth/login`

## Request/Response Schemas

### Auth Service Schemas

#### Player Login - `POST /api/v1/auth/login`

**Request:**
```json
{
  "email": "string",      // Email or username
  "password": "string",   // Min 8 characters
  "tenantId": "string"    // Optional, UUID format
}
```

**Response:**
```json
{
  "accessToken": "string",
  "refreshToken": "string",
  "expiresIn": 900,
  "user": {
    "id": "uuid",
    "email": "string",
    "username": "string",
    "roles": ["player"]
  }
}
```

#### Player Registration - `POST /api/v1/auth/register`

**Request:**
```json
{
  "email": "string",           // Required, valid email
  "username": "string",        // Required, unique
  "password": "string",        // Required, min 8 chars
  "firstName": "string",       // Required
  "lastName": "string",        // Required
  "dateOfBirth": "YYYY-MM-DD", // Required
  "country": "string",         // Required
  "phone": "string",           // Required
  "currency": "USD",           // Optional: USD, EUR, BDT, INR
  "locale": "en",              // Optional
  "timezone": "UTC",           // Optional
  "tenantId": "uuid",          // Optional
  "affiliateCode": "string",   // Optional
  "clickId": "string"          // Optional, tracking
}
```

---

### Gammatrix Core Schemas

#### Wallet Operations

**Create Wallet - `POST /api/v1/wallets`**
```json
{
  "playerId": "uuid",          // Required
  "currency": "USD",           // Required: USD, EUR, BDT, INR, BTC, ETH, USDT
  "type": "MAIN",              // Optional: MAIN, BONUS, LOCKED
  "initialBalance": 0          // Optional, default 0
}
```

**Credit Wallet - `POST /api/v1/wallets/{id}/credit`**
```json
{
  "amount": 100.00,            // Required, min 0.01
  "currency": "USD",           // Required
  "reference": "string",       // Required, unique transaction ref
  "description": "string",     // Optional
  "metadata": {}               // Optional
}
```

**Debit Wallet - `POST /api/v1/wallets/{id}/debit`**
```json
{
  "amount": 50.00,             // Required, min 0.01
  "currency": "USD",           // Required
  "reference": "string",       // Required
  "description": "string",     // Optional
  "metadata": {}               // Optional
}
```

**Wallet Response:**
```json
{
  "id": "uuid",
  "playerId": "uuid",
  "currency": "USD",
  "balance": "1000.00",
  "availableBalance": "950.00",
  "lockedBalance": "50.00",
  "type": "MAIN",
  "status": "ACTIVE",
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

#### Update Player - `PUT /api/v1/players/{id}`

**Request:**
```json
{
  "firstName": "string",       // Optional
  "lastName": "string",        // Optional
  "phone": "string",           // Optional
  "dateOfBirth": "YYYY-MM-DD", // Optional
  "country": "string",         // Optional
  "city": "string",            // Optional
  "address": "string",         // Optional
  "postalCode": "string",      // Optional
  "locale": "string",          // Optional
  "timezone": "string",        // Optional
  "avatar": "url",             // Optional
  "preferences": {}            // Optional
}
```

---

### Money Matrix Schemas

#### Initiate Deposit - `POST /money/api/v1/payments/deposit`

**Request:**
```json
{
  "amount": 100.00,            // Required, min 0.01
  "currency": "USD",           // Required: USD, EUR, BDT, INR
  "paymentMethodId": "string", // Required
  "walletId": "uuid",          // Optional, resolved by currency
  "paymentDetails": {},        // Optional, provider-specific
  "returnUrl": "string",       // Optional, for redirect payments
  "metadata": {}               // Optional
}
```

#### Initiate Withdrawal - `POST /money/api/v1/payments/withdraw`

**Request:**
```json
{
  "amount": 50.00,             // Required, min 0.01
  "currency": "USD",           // Required
  "paymentMethodId": "string", // Required
  "walletId": "uuid",          // Optional
  "withdrawalDetails": {
    // Bank Transfer
    "bankName": "string",
    "accountNumber": "string",
    "routingNumber": "string",
    "iban": "string",
    "swift": "string",
    // Crypto
    "walletAddress": "string",
    "network": "string",
    // E-wallet
    "email": "string",
    "phone": "string",
    // Pay2Local (Bangladesh)
    "bankType": "Bkash|Nagad|Upay|Rocket",
    "serviceType": "p2p_agent|p2c_qr|p2c_api",
    "custPhone": "string"
  },
  "metadata": {}               // Optional
}
```

**Payment Status Response:**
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
  "completedAt": "2024-01-01T00:00:00Z",
  "redirectUrl": "string",
  "requiresAction": false,
  "actionType": "redirect|3ds|otp|manual",
  "actionData": {}
}
```

#### Get Payment Status - `GET /money/api/v1/payments/:transactionId/status`

Returns the current status of a specific payment transaction.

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

#### Payment Preview - `GET /money/api/v1/payments/deposit/preview`

Get fee calculation and limits before initiating deposit.

**Query Parameters:**
- `amount` (required) - Amount to deposit
- `currency` (required) - Currency code
- `paymentMethodId` (required) - Payment method ID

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

#### Withdrawal Preview - `GET /money/api/v1/payments/withdrawal/preview`

Get fee calculation and limits before initiating withdrawal. Same query params and response as deposit preview.

---

### Pay2Local (Bangladesh) Schemas

#### Get Pay2Local Options - `GET /money/api/v1/payments/pay2local/options`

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

#### Check Pay2Local Status - `GET /money/api/v1/payments/pay2local/status/:requestId`

**Query Parameters:**
- `currency` (optional, default: BDT)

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

#### Submit H2H Transaction - `POST /money/api/v1/payments/pay2local/h2h/submit`

Submit customer's MFS transaction ID after they have sent money to agent.

**Request:**
```json
{
  "merchantPaymentId": "string",  // Required - our payment ID
  "transactionId": "string",      // Required - customer's MFS txn ID
  "customerNumber": "string"      // Optional - customer's phone
}
```

**Response:**
```json
{
  "success": true,
  "status": "PENDING|PROCESSING",
  "message": "H2H transaction submitted successfully"
}
```

---

### Bonus Engine Schemas

#### Create Bonus Template - `POST /bonus/templates`

**Request:**
```json
{
  "name": "string",            // Required
  "description": "string",     // Optional
  "type": "DEPOSIT_MATCH|FREE_SPINS|FREE_BET|CASHBACK|RELOAD|REFERRAL",
  "status": "ACTIVE|INACTIVE|EXPIRED",
  "amount": 100.00,            // Optional, fixed amount
  "percentage": 50,            // Optional, 0-100
  "minDeposit": 10.00,         // Optional
  "maxBonus": 500.00,          // Optional
  "wageringMultiplier": 35,    // Required, min 1
  "validityDays": 30,          // Required, min 1
  "freeSpinsCount": 50,        // Optional
  "freeSpinsGame": "string",   // Optional, game ID
  "freeBetAmount": 10.00,      // Optional
  "eligibilityCriteria": {},   // Optional
  "gameContributions": {       // Optional
    "slots": 100,
    "table_games": 10,
    "live_casino": 5
  },
  "termsAndConditions": {},    // Optional
  "priority": 1,               // Optional
  "isAutoClaim": false,        // Optional
  "requiresCode": true,        // Optional
  "bonusCode": "WELCOME50",    // Optional
  "startDate": "2024-01-01",   // Optional
  "endDate": "2024-12-31",     // Optional
  "campaignId": "uuid"         // Optional
}
```

#### Claim Bonus - `POST /bonus/claim`

**Request:**
```json
{
  "bonusId": "uuid",           // Required
  "bonusCode": "string"        // Optional, if requiresCode=true
}
```

---

### Partner Matrix Schemas (Affiliate System)

#### Affiliate Login - `POST /partner/auth/login`

**Request:**
```json
{
  "username": "string",        // Required, 5-20 alphanumeric chars
  "password": "string"         // Required, 6-20 chars
}
```

#### Affiliate Registration - `POST /partner/auth/register`

**Request (3-Step Form):**
```json
{
  // Step 1: Account Information
  "username": "string",        // Required, 5-20 alphanumeric
  "password": "string",        // Required, 6-20 chars
  "currency": "USD",           // Required: BDT, USD, EUR, INR

  // Step 2: Personal Information
  "firstName": "string",       // Required
  "lastName": "string",        // Required
  "dateOfBirth": "YYYY-MM-DD", // Required, 18+ years
  "phoneCode": "+880",         // Required
  "phone": "1712345678",       // Required
  "email": "string",           // Required, valid email

  // Step 3: Additional Contact (Optional)
  "otherContactType": "whatsapp|telegram|line|wechat",
  "otherContactCode": "+880",
  "otherContact": "string",
  "referralCode": "AFFEQVYPWGC", // Optional, format: AFF + 6-10 alphanumeric

  // Optional
  "tenantId": "uuid",
  "companyName": "string",
  "website": "url"
}
```

#### Forgot Password - `POST /partner/auth/forgot-password`

**Request:**
```json
{
  "username": "string",        // Required
  "email": "string"            // Required
}
```

#### Reset Password - `POST /partner/auth/reset-password`

**Request:**
```json
{
  "token": "string",           // Required, from email
  "newPassword": "string",     // Required, 6-20 chars
  "confirmPassword": "string"  // Required, must match
}
```

---

### White Label Engine Schemas

#### Create Tenant - `POST /whitelabel/api/v1/admin/tenants`

**Request:**
```json
{
  "name": "string",            // Required
  "code": "string",            // Required, unique identifier
  "domain": "string",          // Required, primary domain
  "status": "ACTIVE",          // Optional: ACTIVE, INACTIVE, SUSPENDED
  "settings": {
    "currency": "USD",
    "locale": "en",
    "timezone": "UTC"
  },
  "theme": {
    "primaryColor": "#1890ff",
    "secondaryColor": "#52c41a"
  },
  "features": ["casino", "sports", "bonus"]
}
```

---

### Game Catalog Schemas

#### Search Games - `GET /games` or `GET /casino/games`

**Query Parameters:**
```
?query=string           // Search by name/description
&type=slot|live|sport|virtual|lottery|crash|arcade|bingo|fishing|poker|table|instant|keno|esports|scratchcard
&providerId=uuid        // Filter by provider
&categoryId=uuid        // Filter by category
&isLive=true           // Live games only
&isMobile=true         // Mobile-compatible only
&isNew=true            // New games only
&isFeatured=true       // Featured games only
&isPopular=true        // Popular games only
&minRtp=90             // Minimum RTP percentage
&maxRtp=99             // Maximum RTP percentage
&page=1                // Pagination (default: 1)
&limit=20              // Items per page (default: 20)
&sort=name|popularity|releaseDate|rtp
&order=asc|desc
```

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "string",
      "slug": "string",
      "type": "slot",
      "providerId": "uuid",
      "providerName": "string",
      "thumbnail": "url",
      "description": "string",
      "rtp": 96.5,
      "volatility": "LOW|MEDIUM|HIGH",
      "minBet": 0.10,
      "maxBet": 100.00,
      "features": ["free_spins", "multipliers"],
      "categories": ["popular", "slots"],
      "isMobile": true,
      "isLive": false,
      "isNew": false,
      "isFeatured": true,
      "releaseDate": "2024-01-01"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

**Game Types Enum:**
- `slot` - Slot machines
- `live` - Live casino (live_casino)
- `sport` - Sportsbook
- `virtual` - Virtual sports
- `lottery` - Lottery games
- `crash` - Crash games
- `arcade` - Arcade games
- `bingo` - Bingo
- `fishing` - Fishing games
- `poker` - Poker
- `table` - Table games
- `instant` - Instant win
- `keno` - Keno
- `esports` - Esports betting
- `scratchcard` - Scratch cards

---

### Campaign Management Schemas (Bonus Engine)

#### Create Campaign - `POST /bonus/campaigns`

**Request:**
```json
{
  "name": "string",              // Required
  "description": "string",       // Optional
  "type": "WELCOME|RETENTION|REACTIVATION|VIP|SEASONAL|PROMOTIONAL",
  "status": "DRAFT|ACTIVE|PAUSED|COMPLETED|CANCELLED",
  "startDate": "2024-01-01T00:00:00Z",  // Required
  "endDate": "2024-12-31T23:59:59Z",    // Required
  "budget": 50000.00,            // Optional, total budget
  "targetAudience": {
    "countries": ["US", "UK", "BD"],
    "playerSegments": ["new", "vip", "dormant"],
    "vipLevels": [1, 2, 3],
    "minAge": 21,
    "maxAge": 65,
    "registrationDateFrom": "2024-01-01",
    "registrationDateTo": "2024-06-30",
    "minDeposits": 5,
    "minTotalDeposited": 100.00,
    "excludeBonus": false,
    "excludeSelfExcluded": true
  },
  "enableABTesting": false,      // Optional
  "variants": [],                // Optional, for A/B testing
  "bonusTemplateIds": ["uuid"],  // Optional, linked bonuses
  "notificationSettings": {
    "email": true,
    "push": true,
    "sms": false,
    "inApp": true
  },
  "metadata": {}                 // Optional
}
```

**Response:**
```json
{
  "id": "uuid",
  "name": "string",
  "type": "WELCOME",
  "status": "DRAFT",
  "startDate": "2024-01-01T00:00:00Z",
  "endDate": "2024-12-31T23:59:59Z",
  "budget": 50000.00,
  "spent": 0,
  "participantCount": 0,
  "conversionRate": 0,
  "targetAudience": {},
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### Dispute Management Schemas (Money Matrix)

#### Create Dispute - `POST /money/api/v1/disputes`

**Request:**
```json
{
  "transactionId": "uuid",       // Required
  "type": "CHARGEBACK|REFUND_REQUEST|TECHNICAL_ISSUE|FRAUD_CLAIM|OTHER",
  "description": "string",       // Required, issue description
  "amount": 100.00,              // Optional, disputed amount
  "evidence": [                  // Optional
    {
      "type": "SCREENSHOT|DOCUMENT|LOG|VIDEO|EMAIL|OTHER",
      "url": "string",
      "description": "string"
    }
  ],
  "metadata": {}                 // Optional
}
```

#### Resolve Dispute - `PUT /money/api/v1/disputes/{id}/resolve`

**Request:**
```json
{
  "resolution": "APPROVED|REJECTED|PARTIAL",
  "resolutionAmount": 50.00,     // Required for PARTIAL
  "resolutionNotes": "string",   // Required
  "refundToWallet": true,        // Optional
  "notifyPlayer": true           // Optional, default true
}
```

#### List Disputes - `GET /money/api/v1/disputes`

**Query Parameters:**
```
?status=PENDING|UNDER_REVIEW|ESCALATED|RESOLVED|CLOSED
&type=CHARGEBACK|REFUND_REQUEST|TECHNICAL_ISSUE|FRAUD_CLAIM
&playerId=uuid
&transactionId=uuid
&fromDate=2024-01-01
&toDate=2024-12-31
&page=1
&limit=20
&sort=createdAt|updatedAt|amount
&order=asc|desc
```

**Dispute Response:**
```json
{
  "id": "uuid",
  "transactionId": "uuid",
  "playerId": "uuid",
  "type": "CHARGEBACK",
  "status": "PENDING",
  "description": "string",
  "amount": 100.00,
  "resolution": null,
  "resolutionAmount": null,
  "resolutionNotes": null,
  "assignedTo": "uuid",
  "priority": "LOW|MEDIUM|HIGH|CRITICAL",
  "slaDeadline": "2024-01-15T00:00:00Z",
  "evidence": [],
  "comments": [],
  "timeline": [
    {
      "action": "CREATED",
      "performedBy": "uuid",
      "timestamp": "2024-01-01T00:00:00Z",
      "notes": "string"
    }
  ],
  "tenantId": "uuid",
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

---

### Withdrawal Approval Rules Schemas (Money Matrix)

#### Create Approval Rule - `POST /money/api/v1/approval-rules`

**Request:**
```json
{
  "name": "string",              // Required
  "description": "string",       // Optional
  "type": "AMOUNT_THRESHOLD|KYC_REQUIRED|FRAUD_CHECK|VELOCITY|CUSTOM",
  "action": "AUTO_APPROVE|MANUAL_REVIEW|ESCALATE|REJECT",
  "priority": 100,               // Optional, 1-1000 (lower = higher priority)
  "conditions": [                // Optional
    {
      "field": "amount",
      "operator": "EQUALS|NOT_EQUALS|GREATER_THAN|LESS_THAN|BETWEEN|IN|NOT_IN|CONTAINS|STARTS_WITH|ENDS_WITH",
      "value": 1000,
      "secondaryValue": 5000     // For BETWEEN operator
    }
  ],
  "thresholds": {
    "amountMin": 0,
    "amountMax": 10000,
    "dailyLimit": 50000,
    "weeklyLimit": 100000,
    "monthlyLimit": 500000,
    "transactionCount": 10,
    "fraudScoreMax": 50,
    "accountAgeDays": 30,
    "kycLevel": "VERIFIED"
  },
  "currencies": ["USD", "EUR", "BDT"],
  "paymentMethods": ["bank_transfer", "crypto", "e_wallet"],
  "countries": ["US", "UK", "BD"],
  "requiresKycLevel": "BASIC",   // BASIC, VERIFIED, ENHANCED
  "escalationTimeoutMinutes": 60,
  "autoEscalate": true,
  "metadata": {}                 // Optional
}
```

**Response:**
```json
{
  "id": "uuid",
  "name": "string",
  "type": "AMOUNT_THRESHOLD",
  "action": "MANUAL_REVIEW",
  "priority": 100,
  "conditions": [],
  "thresholds": {},
  "currencies": [],
  "paymentMethods": [],
  "countries": [],
  "escalationTimeoutMinutes": 60,
  "autoEscalate": true,
  "isActive": true,
  "tenantId": "uuid",
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

**Approval Rule Types:**
- `AMOUNT_THRESHOLD` - Based on withdrawal amount
- `KYC_REQUIRED` - Based on KYC verification level
- `FRAUD_CHECK` - Based on fraud score
- `VELOCITY` - Based on transaction frequency
- `CUSTOM` - Custom rule logic

**Approval Actions:**
- `AUTO_APPROVE` - Automatically approve
- `MANUAL_REVIEW` - Requires manual approval
- `ESCALATE` - Escalate to higher authority
- `REJECT` - Automatically reject

---

### Transaction Management Schemas (Gammatrix Core)

#### Create Transaction - `POST /api/v1/transactions`

**Request:**
```json
{
  "walletId": "uuid",            // Required
  "type": "DEPOSIT|WITHDRAWAL|BET|WIN|BONUS|ADJUSTMENT|REFUND|TRANSFER",
  "amount": 100.00,              // Required
  "currency": "USD",             // Required
  "externalId": "string",        // Optional, external reference
  "referenceId": "string",       // Optional, related transaction
  "paymentMethod": "string",     // Optional
  "gameId": "string",            // Optional, for bet/win
  "roundId": "string",           // Optional, for bet/win
  "description": "string",       // Optional
  "metadata": {}                 // Optional
}
```

#### List Transactions - `GET /api/v1/transactions`

**Query Parameters:**
```
?walletId=uuid
&playerId=uuid
&type=DEPOSIT|WITHDRAWAL|BET|WIN|BONUS|ADJUSTMENT|REFUND|TRANSFER
&status=PENDING|COMPLETED|FAILED|CANCELLED|REVERSED
&currency=USD
&fromDate=2024-01-01
&toDate=2024-12-31
&minAmount=10
&maxAmount=1000
&externalId=string
&gameId=string
&page=1
&limit=50
&sort=createdAt|amount
&order=asc|desc
```

**Transaction Response:**
```json
{
  "id": "uuid",
  "walletId": "uuid",
  "playerId": "uuid",
  "type": "DEPOSIT",
  "status": "COMPLETED",
  "amount": "100.00",
  "currency": "USD",
  "balanceBefore": "500.00",
  "balanceAfter": "600.00",
  "externalId": "string",
  "referenceId": "string",
  "paymentMethod": "string",
  "gameId": "string",
  "roundId": "string",
  "description": "string",
  "metadata": {},
  "processedAt": "2024-01-01T00:00:00Z",
  "createdAt": "2024-01-01T00:00:00Z"
}
```

---

### Role Management Schemas (Gammatrix Core)

#### Create Role - `POST /api/v1/roles`

**Request:**
```json
{
  "name": "string",              // Required, e.g., "MODERATOR"
  "description": "string",       // Optional
  "permissions": [               // Required
    "users.read",
    "users.write",
    "content.moderate",
    "reports.view",
    "transactions.read"
  ],
  "status": "ACTIVE|INACTIVE"    // Optional, default ACTIVE
}
```

#### List Roles - `GET /api/v1/roles`

**Query Parameters:**
```
?search=string          // Search by name
&status=ACTIVE|INACTIVE
&page=1
&limit=10
```

**Role Response:**
```json
{
  "id": "uuid",
  "name": "MODERATOR",
  "description": "Can moderate content and manage users",
  "permissions": ["users.read", "users.write", "content.moderate"],
  "status": "ACTIVE",
  "userCount": 15,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

**Available Permissions:**
| Module | Permissions |
|--------|-------------|
| Users | `users.read`, `users.write`, `users.delete`, `users.ban` |
| Wallets | `wallets.read`, `wallets.write`, `wallets.credit`, `wallets.debit` |
| Transactions | `transactions.read`, `transactions.write`, `transactions.void` |
| Bonuses | `bonuses.read`, `bonuses.write`, `bonuses.approve`, `bonuses.cancel` |
| Reports | `reports.view`, `reports.export` |
| Settings | `settings.read`, `settings.write` |
| Compliance | `compliance.read`, `compliance.write`, `compliance.approve` |

---

### Loyalty Program Schemas (Bonus Engine)

#### Create Loyalty Tier - `POST /bonus/loyalty/tiers`

**Request:**
```json
{
  "name": "string",              // Required, e.g., "Gold"
  "level": 3,                    // Required, tier level (1-10)
  "pointsRequired": 10000,       // Required, points to reach tier
  "pointsMultiplier": 1.5,       // Required, points earning multiplier
  "cashbackRate": 5.0,           // Required, cashback percentage (0-100)
  "benefits": {
    "monthlyBonus": 100.00,      // Optional
    "birthdayBonus": 50.00,      // Optional
    "prioritySupport": true,     // Optional
    "fasterWithdrawals": true,   // Optional
    "exclusiveGames": true,      // Optional
    "personalManager": false,    // Optional
    "customLimits": false        // Optional
  },
  "icon": "url",                 // Optional
  "color": "#FFD700",            // Optional
  "description": "string",       // Optional
  "metadata": {}                 // Optional
}
```

**Loyalty Tier Response:**
```json
{
  "id": "uuid",
  "name": "Gold",
  "level": 3,
  "pointsRequired": 10000,
  "pointsMultiplier": 1.5,
  "cashbackRate": 5.0,
  "benefits": {
    "monthlyBonus": 100.00,
    "birthdayBonus": 50.00,
    "prioritySupport": true,
    "fasterWithdrawals": true
  },
  "icon": "url",
  "color": "#FFD700",
  "memberCount": 250,
  "createdAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T00:00:00Z"
}
```

#### Player Loyalty Status - `GET /bonus/loyalty/status`

**Response:**
```json
{
  "playerId": "uuid",
  "currentTier": {
    "id": "uuid",
    "name": "Silver",
    "level": 2
  },
  "nextTier": {
    "id": "uuid",
    "name": "Gold",
    "level": 3,
    "pointsRequired": 10000
  },
  "totalPoints": 7500,
  "pointsToNextTier": 2500,
  "progressPercent": 75,
  "lifetimePoints": 25000,
  "pointsEarnedThisMonth": 1200,
  "cashbackEarnedThisMonth": 45.00,
  "benefits": {
    "monthlyBonus": 50.00,
    "birthdayBonus": 25.00,
    "prioritySupport": false
  },
  "tierHistory": [
    {
      "tier": "Bronze",
      "achievedAt": "2024-01-01T00:00:00Z"
    },
    {
      "tier": "Silver",
      "achievedAt": "2024-06-01T00:00:00Z"
    }
  ]
}
```

---

### Referral System Schemas (Gammatrix Core)

#### Get Referral Stats - `GET /api/v1/referral/player/:playerId/stats`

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

#### Get Referral Records - `GET /api/v1/referral/player/:playerId/records`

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

#### Claim Referral Rewards - `POST /api/v1/referral/player/:playerId/claim`

**Response:**
```json
{
  "success": true,
  "claimedAmount": 100.00,
  "transactionId": "uuid"
}
```

#### Generate Referral Code - `POST /api/v1/referral/player/:playerId/generate-code`

**Response:**
```json
{
  "referralCode": "REF456DEF",
  "referralUrl": "https://play.example.com?ref=REF456DEF"
}
```

---

### Betting History Schemas (Gammatrix Core)

#### Get Player Rounds - `GET /api/v1/betting/players/:playerId/rounds`

**Query Parameters:**
- `page` (optional, default: 1)
- `pageSize` (optional, default: 20)
- `status` (optional: OPEN|SETTLED|CANCELLED)
- `provider` (optional)
- `gameCode` (optional)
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
    "total": 150,
    "totalPages": 8
  }
}
```

#### Get Player Betting Stats - `GET /api/v1/betting/players/:playerId/stats`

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

#### Get Round Details - `GET /api/v1/betting/rounds/:roundId`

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
      "type": "BET|WIN|REFUND",
      "createdAt": "2024-01-01T00:00:00Z"
    }
  ],
  "totalBet": 10.00,
  "totalWin": 25.00,
  "currency": "USD",
  "createdAt": "2024-01-01T00:00:00Z",
  "settledAt": "2024-01-01T00:01:00Z"
}
```

---

### Wallet by Player Schema (Gammatrix Core)

#### Get Player Wallets - `GET /api/v1/wallets/player/:playerId`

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
    "status": "ACTIVE",
    "createdAt": "2024-01-01T00:00:00Z"
  }
]
```

#### Get Wallet by Currency - `GET /api/v1/wallets/player/:playerId/currency/:currency`

**Response:** Single wallet object (same structure as above).

---

### Notification Schemas (Notification Gateway)

#### Mark Notification as Read - `PATCH /notifications/:id/read`

**Response:**
```json
{
  "success": true
}
```

#### Mark All Notifications as Read - `PATCH /notifications/player/:playerId/read-all`

**Response:**
```json
{
  "markedAsRead": 15
}
```

---

## Error Response Schemas

All API endpoints return consistent error responses following this structure:

### Standard Error Format

```json
{
  "statusCode": 400,
  "error": "ERROR_CODE",
  "message": "Human-readable error description",
  "timestamp": "2024-12-30T10:30:00.000Z",
  "path": "/api/v1/resource"
}
```

### HTTP Status Codes

| Code | Meaning | Usage |
|------|---------|-------|
| 400 | Bad Request | Validation errors, malformed requests |
| 401 | Unauthorized | Missing or invalid authentication |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate resource, state conflict |
| 422 | Unprocessable Entity | Business logic validation failure |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server errors |
| 502 | Bad Gateway | Upstream service unavailable |
| 503 | Service Unavailable | Service temporarily down |

### Authentication Errors (401)

```json
// Missing token
{
  "statusCode": 401,
  "error": "UNAUTHORIZED",
  "message": "No authentication token provided"
}

// Invalid/expired token
{
  "statusCode": 401,
  "error": "TOKEN_EXPIRED",
  "message": "Authentication token has expired"
}

// Invalid credentials (login)
{
  "statusCode": 401,
  "error": "INVALID_CREDENTIALS",
  "message": "Invalid username or password"
}
```

### Authorization Errors (403)

```json
// Insufficient permissions
{
  "statusCode": 403,
  "error": "FORBIDDEN",
  "message": "You do not have permission to perform this action",
  "requiredPermission": "users.write"
}

// Tenant access denied
{
  "statusCode": 403,
  "error": "TENANT_ACCESS_DENIED",
  "message": "Access to this tenant is not permitted"
}

// Resource ownership
{
  "statusCode": 403,
  "error": "ACCESS_DENIED",
  "message": "You can only access your own resources"
}
```

### Validation Errors (400/422)

```json
// Field validation failure
{
  "statusCode": 400,
  "error": "VALIDATION_ERROR",
  "message": "Validation failed",
  "errors": [
    {
      "field": "email",
      "constraints": {
        "isEmail": "email must be a valid email address"
      }
    },
    {
      "field": "password",
      "constraints": {
        "minLength": "Password must be at least 6 characters"
      }
    }
  ]
}

// Business rule violation
{
  "statusCode": 422,
  "error": "BUSINESS_RULE_VIOLATION",
  "message": "Withdrawal amount exceeds available balance",
  "details": {
    "requested": 1000.00,
    "available": 500.00
  }
}
```

### Not Found Errors (404)

```json
// Resource not found
{
  "statusCode": 404,
  "error": "NOT_FOUND",
  "message": "Player with ID '550e8400-e29b-41d4-a716-446655440000' not found"
}

// Route not found
{
  "statusCode": 404,
  "error": "ROUTE_NOT_FOUND",
  "message": "Cannot GET /api/v1/unknown-endpoint"
}
```

### Conflict Errors (409)

```json
// Duplicate resource
{
  "statusCode": 409,
  "error": "DUPLICATE_ENTRY",
  "message": "Username 'johndoe' is already taken"
}

// State conflict
{
  "statusCode": 409,
  "error": "STATE_CONFLICT",
  "message": "Bonus has already been claimed",
  "currentState": "CLAIMED"
}

// Concurrent modification
{
  "statusCode": 409,
  "error": "OPTIMISTIC_LOCK_FAILURE",
  "message": "Resource was modified by another request"
}
```

### Payment-Specific Errors

```json
// Provider credentials invalid
{
  "statusCode": 400,
  "error": "INVALID_CREDENTIALS",
  "message": "Invalid credentials for provider 'stripe'. Please check your configuration.",
  "providerCode": "stripe"
}

// Payment declined
{
  "statusCode": 400,
  "error": "PAYMENT_DECLINED",
  "message": "Payment was declined by the processor",
  "declineCode": "insufficient_funds",
  "providerCode": "stripe"
}

// Withdrawal limits exceeded
{
  "statusCode": 400,
  "error": "WITHDRAWAL_LIMIT_EXCEEDED",
  "message": "Daily withdrawal limit exceeded",
  "details": {
    "dailyLimit": 5000.00,
    "alreadyWithdrawn": 4500.00,
    "requested": 1000.00
  }
}

// Pending wagering requirements
{
  "statusCode": 400,
  "error": "WAGERING_INCOMPLETE",
  "message": "Cannot withdraw while wagering requirements are pending",
  "details": {
    "required": 1000.00,
    "completed": 750.00,
    "remaining": 250.00
  }
}
```

### Bonus-Specific Errors

```json
// Bonus not eligible
{
  "statusCode": 400,
  "error": "BONUS_NOT_ELIGIBLE",
  "message": "Player is not eligible for this bonus",
  "reasons": ["ALREADY_CLAIMED", "MIN_DEPOSIT_NOT_MET"]
}

// Bonus expired
{
  "statusCode": 400,
  "error": "BONUS_EXPIRED",
  "message": "This bonus offer has expired",
  "expiredAt": "2024-12-25T23:59:59Z"
}

// Invalid bonus code
{
  "statusCode": 400,
  "error": "INVALID_BONUS_CODE",
  "message": "Bonus code 'WELCOME100' is not valid or has been used"
}
```

### Rate Limit Errors (429)

```json
{
  "statusCode": 429,
  "error": "RATE_LIMIT_EXCEEDED",
  "message": "Too many requests. Please try again later.",
  "retryAfter": 60,
  "limit": 100,
  "remaining": 0,
  "resetAt": "2024-12-30T10:31:00Z"
}
```

### Server Errors (500/502/503)

```json
// Internal server error
{
  "statusCode": 500,
  "error": "INTERNAL_SERVER_ERROR",
  "message": "An unexpected error occurred",
  "requestId": "req-550e8400-e29b-41d4"
}

// Upstream service failure
{
  "statusCode": 502,
  "error": "BAD_GATEWAY",
  "message": "Payment provider is temporarily unavailable",
  "service": "stripe"
}

// Service unavailable
{
  "statusCode": 503,
  "error": "SERVICE_UNAVAILABLE",
  "message": "Service is under maintenance",
  "retryAfter": 300
}
```

### Error Code Reference

| Code | Service | Description |
|------|---------|-------------|
| `INVALID_CREDENTIALS` | Auth/Money | Bad login or provider credentials |
| `TOKEN_EXPIRED` | Auth | JWT token expired |
| `TENANT_ACCESS_DENIED` | All | Cross-tenant access attempt |
| `VALIDATION_ERROR` | All | DTO validation failure |
| `DUPLICATE_ENTRY` | All | Unique constraint violation |
| `NOT_FOUND` | All | Resource doesn't exist |
| `BONUS_NOT_ELIGIBLE` | Bonus | Player ineligible for bonus |
| `WAGERING_INCOMPLETE` | Money | Wagering requirements pending |
| `WITHDRAWAL_LIMIT_EXCEEDED` | Money | Daily/monthly limit hit |
| `PAYMENT_DECLINED` | Money | Provider rejected payment |
| `RATE_LIMIT_EXCEEDED` | All | Too many requests |
| `OPTIMISTIC_LOCK_FAILURE` | All | Concurrent modification |

---

## Quick Reference

```bash
# Port forward to Kong Admin (Staging)
kubectl port-forward svc/kong-gateway-kong-admin 8001:8001 -n applications --context nexusgames-staging-aks

# Port forward to Kong Admin (Production)
kubectl port-forward svc/kong-gateway-kong-admin 8001:8001 -n applications --context nexusgames-prod-aks

# List routes
curl http://localhost:8001/routes

# List services
curl http://localhost:8001/services

# List plugins
curl http://localhost:8001/plugins
```
