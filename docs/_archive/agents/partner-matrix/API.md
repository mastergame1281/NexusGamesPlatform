# PartnerMatrix API Documentation

## Base URL
```
http://localhost:3008
```

## Authentication
All API requests require authentication using API keys passed in the header:
```
Authorization: Bearer {api_key}
```

## Endpoints

### Affiliate Management

#### Register Affiliate
```http
POST /affiliates
Content-Type: application/json

{
  "companyName": "Example Marketing Ltd",
  "contactEmail": "contact@example.com",
  "contactPhone": "+1234567890",
  "website": "https://example.com",
  "type": "AFFILIATE",
  "parentId": "optional-parent-id",
  "password": "secure-password"
}
```

**Response:**
```json
{
  "id": "uuid",
  "code": "AFF123ABC",
  "companyName": "Example Marketing Ltd",
  "status": "PENDING",
  "kycStatus": "NOT_STARTED",
  "apiKey": "generated-api-key",
  "createdAt": "2024-01-01T00:00:00Z"
}
```

#### List Affiliates
```http
GET /affiliates?status=ACTIVE&type=AFFILIATE
```

#### Get Affiliate Details
```http
GET /affiliates/{id}
```

#### Update Affiliate
```http
PATCH /affiliates/{id}
Content-Type: application/json

{
  "companyName": "Updated Name",
  "website": "https://newsite.com"
}
```

#### Activate Affiliate
```http
POST /affiliates/{id}/activate
```

### Tracking

#### Track Click
```http
POST /tracking/click
Content-Type: application/json

{
  "affiliateId": "aff-id",
  "campaignId": "campaign-id",
  "landingPage": "https://casino.com/welcome",
  "utmParams": {
    "source": "facebook",
    "medium": "cpc",
    "campaign": "winter-promo"
  }
}
```

**Response:**
```json
{
  "clickId": "unique-click-id",
  "success": true
}
```

#### Track Registration
```http
POST /tracking/registration
Content-Type: application/json

{
  "playerId": "player-123",
  "clickId": "unique-click-id",
  "affiliateId": "aff-id",
  "ip": "192.168.1.1",
  "userAgent": "Mozilla/5.0..."
}
```

#### Get Attribution
```http
GET /tracking/attribution/{playerId}
```

**Response:**
```json
{
  "playerId": "player-123",
  "affiliateId": "aff-id",
  "clickId": "click-id",
  "registrationDate": "2024-01-01T00:00:00Z",
  "attributionChain": [
    {
      "affiliateId": "direct-aff",
      "level": 1
    },
    {
      "affiliateId": "parent-aff",
      "level": 2
    }
  ]
}
```

### Commission Management

#### Create Commission Deal
```http
POST /commissions/deals
Content-Type: application/json

{
  "affiliateId": "aff-id",
  "name": "30% RevShare Deal",
  "dealType": "REVENUE_SHARE",
  "revSharePercentage": 30,
  "currency": "USD",
  "negativeCarryover": true,
  "highRollerExclusion": false,
  "validFrom": "2024-01-01",
  "tieredRates": [
    { "from": 0, "to": 10000, "rate": 25 },
    { "from": 10000, "to": null, "rate": 30 }
  ]
}
```

#### Calculate Commission
```http
POST /commissions/calculate
Content-Type: application/json

{
  "playerId": "player-123",
  "period": "2024-01",
  "activity": {
    "grossRevenue": 1000,
    "netRevenue": 950,
    "deposits": 500,
    "withdrawals": 100,
    "totalBets": 5000,
    "isNewPlayer": false,
    "isHighRoller": false,
    "productBreakdown": [
      {
        "product": "slots",
        "ggr": 800,
        "ngr": 760,
        "bets": 4000,
        "wins": 3200
      }
    ]
  }
}
```

#### Get Commission Summary
```http
GET /commissions/summary/{affiliateId}/{period}
```

**Response:**
```json
{
  "period": "2024-01",
  "total": 2850.50,
  "count": 125,
  "byType": {
    "REVENUE_SHARE": 2500.50,
    "CPA": 350
  },
  "byStatus": {
    "PENDING": 80,
    "APPROVED": 45
  },
  "currency": "USD"
}
```

### Agent Management

#### Create Agent
```http
POST /agents
Content-Type: application/json

{
  "companyName": "Master Agent Ltd",
  "contactEmail": "agent@example.com",
  "parentId": "optional-parent-agent-id",
  "creditLimit": 100000,
  "currency": "USD"
}
```

#### Allocate Credit
```http
POST /agents/{id}/credit/allocate
Content-Type: application/json

{
  "amount": 50000,
  "currency": "USD"
}
```

#### Cascade Credits
```http
POST /agents/{id}/credit/cascade
Content-Type: application/json

{
  "distributions": [
    { "subAgentId": "agent-1", "amount": 20000 },
    { "subAgentId": "agent-2", "amount": 15000 }
  ]
}
```

#### Get Credit Summary
```http
GET /agents/{id}/credit/summary
```

**Response:**
```json
{
  "creditLimit": 100000,
  "usedCredit": 35000,
  "availableCredit": 65000,
  "utilizationRate": 35,
  "currency": "USD",
  "lastSettlement": "2024-01-15"
}
```

### Marketing Tools

#### Create Banner
```http
POST /marketing/banners
Content-Type: application/json

{
  "affiliateId": "aff-id",
  "name": "Welcome Banner 728x90",
  "width": 728,
  "height": 90,
  "imageUrl": "https://cdn.example.com/banner.jpg",
  "campaignId": "campaign-id"
}
```

**Response:**
```json
{
  "id": "banner-id",
  "trackingUrl": "https://track.casino.com/click?aff=xxx&cid=yyy",
  "embedCode": "<a href=\"...\"><img src=\"...\" /></a>"
}
```

#### Generate Tracking Link
```http
POST /marketing/links/generate
Content-Type: application/json

{
  "affiliateId": "aff-id",
  "campaignId": "campaign-id",
  "customParams": {
    "promo": "WELCOME100"
  }
}
```

### Reporting

#### Get Dashboard
```http
GET /reports/dashboard/{affiliateId}
```

**Response:**
```json
{
  "clicks30Days": 15234,
  "totalPlayers": 342,
  "pendingCommissions": 12450.75,
  "paidCommissions": 45890.20
}
```

#### Get Player Report
```http
GET /reports/players/{affiliateId}?startDate=2024-01-01&endDate=2024-01-31
```

#### Get Performance Metrics
```http
GET /reports/performance/{affiliateId}/{period}
```

### Payments

#### Create Payment
```http
POST /payments
Content-Type: application/json

{
  "affiliateId": "aff-id",
  "amount": 5000,
  "currency": "USD",
  "paymentMethod": "BANK_TRANSFER",
  "periodStart": "2024-01-01",
  "periodEnd": "2024-01-31",
  "accountDetails": {
    "bankName": "Example Bank",
    "accountNumber": "****1234",
    "swiftCode": "EXAMPLEXXX"
  }
}
```

#### Get Payment History
```http
GET /payments/history/{affiliateId}
```

## Error Responses

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    "contactEmail must be an email"
  ]
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Affiliate with ID xxx not found"
}
```

### 500 Internal Server Error
```json
{
  "statusCode": 500,
  "message": "Internal server error"
}
```

## Rate Limiting

API requests are limited to 100 requests per minute per API key.

## Webhooks

Configure webhooks to receive real-time updates:

### Available Events
- `affiliate.created`
- `affiliate.activated`
- `player.registered`
- `commission.calculated`
- `payment.completed`
- `fraud.detected`

### Webhook Payload Format
```json
{
  "event": "commission.calculated",
  "timestamp": "2024-01-01T00:00:00Z",
  "data": {
    // Event-specific data
  }
}
```
