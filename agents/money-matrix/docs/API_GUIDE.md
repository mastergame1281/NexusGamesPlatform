# Money Matrix API Integration Guide

## Overview

Money Matrix is the PCI DSS compliant payment processing platform for Nexus Games Platform. This guide covers integration patterns, authentication, and common use cases.

## Base URLs

| Environment | URL |
|------------|-----|
| Production | `https://api.nexusgames.com/api/v1` |
| Staging | `https://staging-api.nexusgames.com/api/v1` |
| Local | `http://localhost:3005/api/v1` |

## Authentication

All API requests (except webhooks and public payment methods) require JWT authentication.

```http
Authorization: Bearer <your-jwt-token>
```

Tokens are obtained from the authentication service and include:
- `sub`: User ID
- `tenantId`: Tenant identifier
- `roles`: User roles

## Common Headers

| Header | Description | Required |
|--------|-------------|----------|
| `Authorization` | JWT Bearer token | Yes (except public endpoints) |
| `Content-Type` | `application/json` | Yes for POST/PUT |
| `X-Idempotency-Key` | UUID for idempotent requests | Recommended for payments |
| `X-Request-ID` | Request tracking ID | Optional |

## Rate Limits

- Standard endpoints: 100 requests/minute per user
- Payment initiation: 10 requests/minute per user
- Admin endpoints: 1000 requests/minute

---

## Quick Start: Processing a Deposit

### 1. Get Available Payment Methods

```http
GET /payments/methods/deposit?currency=USD&country=US
```

Response:
```json
[
  {
    "id": "pm_card_visa",
    "name": "Visa",
    "displayName": "Visa Credit/Debit",
    "type": "credit_card",
    "depositLimits": { "min": "10.00", "max": "5000.00" },
    "depositFee": { "percent": "2.5", "fixed": "0.30" },
    "processingTime": { "deposit": "Instant" }
  }
]
```

### 2. Preview the Deposit (Optional)

```http
GET /payments/deposit/preview?amount=100&currency=USD&paymentMethodId=pm_card_visa
```

Response:
```json
{
  "amount": 100,
  "currency": "USD",
  "fee": { "percent": "2.50", "fixed": "0.30", "total": "2.80" },
  "netAmount": "97.20",
  "paymentMethod": { "id": "pm_card_visa", "name": "Visa", "type": "credit_card" },
  "limits": { "min": "10.00", "max": "5000.00" },
  "isValid": true
}
```

### 3. Initiate the Deposit

```http
POST /payments/deposit
Content-Type: application/json
X-Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000

{
  "amount": 100.00,
  "currency": "USD",
  "paymentMethodId": "pm_card_visa",
  "returnUrl": "https://your-app.com/deposit/complete"
}
```

Response:
```json
{
  "transactionId": "txn_abc123",
  "status": "PENDING",
  "amount": "100.00",
  "currency": "USD",
  "fee": "2.80",
  "netAmount": "97.20",
  "paymentMethod": "Visa",
  "createdAt": "2024-01-15T10:30:00Z",
  "requiresAction": true,
  "actionType": "redirect",
  "redirectUrl": "https://payment-provider.com/checkout/xyz"
}
```

### 4. Handle Payment Completion

After the user completes payment at the redirect URL, they return to your `returnUrl`. Poll for status:

```http
GET /payments/txn_abc123/status
```

Response when complete:
```json
{
  "transactionId": "txn_abc123",
  "status": "COMPLETED",
  "amount": "100.00",
  "currency": "USD",
  "fee": "2.80",
  "netAmount": "97.20",
  "completedAt": "2024-01-15T10:32:15Z"
}
```

---

## Processing a Withdrawal

### 1. Check Balance

```http
GET /wallets/check-balance?playerId={userId}&currency=USD&amount=500
```

Response:
```json
{
  "sufficient": true,
  "availableBalance": "1250.00",
  "requestedAmount": "500.00"
}
```

### 2. Get Withdrawal Methods

```http
GET /payments/methods/withdrawal?currency=USD
```

### 3. Initiate Withdrawal

```http
POST /payments/withdrawal
Content-Type: application/json
X-Idempotency-Key: 550e8400-e29b-41d4-a716-446655440001

{
  "amount": 500.00,
  "currency": "USD",
  "paymentMethodId": "pm_bank_transfer",
  "withdrawalDetails": {
    "bankName": "Chase Bank",
    "accountNumber": "****1234",
    "routingNumber": "021000021"
  }
}
```

Response:
```json
{
  "transactionId": "txn_def456",
  "status": "PROCESSING",
  "amount": "500.00",
  "currency": "USD",
  "fee": "5.00",
  "netAmount": "495.00",
  "paymentMethod": "Bank Transfer",
  "createdAt": "2024-01-15T11:00:00Z"
}
```

---

## Transaction Management

### Get Transaction Details

```http
GET /transactions/{transactionId}
```

### Get User's Transactions

```http
GET /transactions/me?limit=20
```

### Get User Statistics

```http
GET /transactions/me/stats
```

Response:
```json
{
  "totalDeposits": "5000.00",
  "totalWithdrawals": "2500.00",
  "totalFees": "125.00",
  "depositCount": 15,
  "withdrawalCount": 5,
  "lastDepositAt": "2024-01-15T10:32:15Z",
  "lastWithdrawalAt": "2024-01-10T14:20:00Z"
}
```

### Refund a Transaction

```http
POST /transactions/{transactionId}/refund
Content-Type: application/json

{
  "amount": 50.00,
  "reason": "Customer request"
}
```

### Cancel a Pending Transaction

```http
POST /transactions/{transactionId}/cancel
Content-Type: application/json

{
  "reason": "User cancelled"
}
```

---

## Wallet Operations

### Get User Wallets

```http
GET /wallets/me
```

Response:
```json
[
  {
    "walletId": "wal_123",
    "playerId": "user_456",
    "currency": "USD",
    "balance": "1250.00",
    "walletType": "REAL_MONEY",
    "status": "ACTIVE"
  },
  {
    "walletId": "wal_124",
    "playerId": "user_456",
    "currency": "EUR",
    "balance": "0.00",
    "walletType": "REAL_MONEY",
    "status": "ACTIVE"
  }
]
```

### Get Specific Wallet Balance

```http
GET /wallets/{walletId}/balance
```

---

## Webhook Integration

Money Matrix sends webhooks for payment status updates. Configure your webhook endpoint in the provider settings.

### Supported Events

| Event | Description |
|-------|-------------|
| `payment.completed` | Payment successfully processed |
| `payment.failed` | Payment processing failed |
| `payment.refunded` | Payment was refunded |
| `withdrawal.approved` | Withdrawal approved for payout |
| `withdrawal.completed` | Withdrawal funds sent |
| `withdrawal.rejected` | Withdrawal was rejected |

### Webhook Payload Example

```json
{
  "id": "evt_abc123",
  "type": "payment.completed",
  "created": "2024-01-15T10:32:15Z",
  "data": {
    "transactionId": "txn_abc123",
    "status": "COMPLETED",
    "amount": "100.00",
    "currency": "USD",
    "userId": "user_456"
  }
}
```

### Webhook Security

All webhooks include a signature header for verification:

| Provider | Header |
|----------|--------|
| Stripe | `stripe-signature` |
| PayPal | `paypal-transmission-sig` |
| Crypto | `x-signature` |

Always verify webhook signatures before processing.

---

## Error Handling

### Error Response Format

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Invalid amount: must be greater than 0",
  "details": [
    {
      "field": "amount",
      "message": "Amount must be at least 0.01"
    }
  ]
}
```

### Common Error Codes

| Status | Meaning |
|--------|---------|
| 400 | Bad Request - Invalid input |
| 401 | Unauthorized - Invalid or missing token |
| 403 | Forbidden - Insufficient permissions |
| 404 | Not Found - Resource doesn't exist |
| 409 | Conflict - Duplicate transaction |
| 422 | Unprocessable - Validation failed (limits, balance) |
| 429 | Too Many Requests - Rate limit exceeded |
| 500 | Server Error - Internal error |
| 503 | Service Unavailable - Dependency down |

### Validation Errors (422)

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "message": "Deposit validation failed",
  "details": [
    {
      "field": "amount",
      "message": "Amount exceeds maximum limit of 5000.00"
    }
  ]
}
```

---

## Idempotency

For payment operations, always include an `X-Idempotency-Key` header with a UUID:

```http
X-Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
```

- Keys are valid for 24 hours
- Duplicate requests with the same key return the original response
- Use different keys for different operations

---

## Best Practices

### 1. Always Use Idempotency Keys
Prevent duplicate payments by including unique idempotency keys.

### 2. Handle Async Payments
Many payment methods are asynchronous. Implement webhooks or poll for status.

### 3. Validate Before Submit
Use preview endpoints to show users fees and limits before confirming.

### 4. Store Transaction IDs
Keep transaction IDs for reconciliation and support queries.

### 5. Handle Failures Gracefully
Payment failures are common. Show clear error messages and retry options.

### 6. Implement Webhook Handlers
Don't rely solely on polling. Webhooks provide real-time updates.

---

## Service-to-Service Integration

### For Casino Engine

Get player balance:
```http
GET /wallets/player/{playerId}/currency/USD?walletType=REAL_MONEY
```

Check sufficient funds:
```http
GET /wallets/check-balance?playerId={playerId}&currency=USD&amount=50
```

### Internal Transaction Creation

```http
POST /transactions
Content-Type: application/json

{
  "userId": "user_456",
  "type": "ADJUSTMENT",
  "amount": 50.00,
  "currency": "USD",
  "paymentMethod": "INTERNAL",
  "metadata": {
    "reason": "Promotional credit",
    "approvedBy": "admin_123"
  }
}
```

---

## Health Checks

### Basic Health
```http
GET /health
```

### Readiness (for load balancers)
```http
GET /health/ready
```

### Liveness (for orchestrators)
```http
GET /health/live
```

### Detailed Health (with dependencies)
```http
GET /health/detailed
```

### Circuit Breaker Status
```http
GET /health/circuits
```

---

## Support

For API issues or questions:
- Check the OpenAPI spec: `/docs/openapi.yaml`
- Contact: platform-team@nexusgames.com
