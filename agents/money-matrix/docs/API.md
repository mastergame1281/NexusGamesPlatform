# MoneyMatrix API Documentation

Base URL: `http://localhost:3005/api/v1`

## Authentication

Currently using API key authentication (to be implemented with JWT in production).

```
Authorization: Bearer YOUR_API_KEY
```

## Transaction Endpoints

### Create Transaction

Create a new payment transaction.

**Endpoint**: `POST /transactions`

**Request Body**:
```json
{
  "userId": "string (required)",
  "type": "deposit|withdrawal|p2p_transfer (required)",
  "amount": "number (required, min: 0.01)",
  "currency": "USD|EUR|GBP|BTC|ETH|USDT (required)",
  "paymentMethod": "string (required)",
  "paymentDetails": {
    "cardNumber": "string",
    "expiryMonth": "string",
    "expiryYear": "string",
    "cvv": "string"
  },
  "userIp": "string (optional)",
  "userAgent": "string (optional)",
  "deviceFingerprint": "string (optional)",
  "metadata": "object (optional)"
}
```

**Response**: `201 Created`
```json
{
  "id": "uuid",
  "userId": "string",
  "type": "deposit",
  "status": "pending",
  "amount": "100.00",
  "currency": "USD",
  "fee": "3.20",
  "netAmount": "96.80",
  "paymentMethod": "credit_card",
  "fraudScore": null,
  "createdAt": "2025-11-15T10:30:00.000Z",
  "updatedAt": "2025-11-15T10:30:00.000Z"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid input data
- `429 Too Many Requests`: Rate limit exceeded

---

### Process Transaction

Trigger transaction processing (fraud check + provider processing).

**Endpoint**: `POST /transactions/:id/process`

**Path Parameters**:
- `id`: Transaction UUID

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "userId": "string",
  "type": "deposit",
  "status": "success",
  "amount": "100.00",
  "currency": "USD",
  "providerId": "uuid",
  "provider": {
    "id": "uuid",
    "code": "stripe",
    "name": "Stripe",
    "type": "card_processor"
  },
  "externalTransactionId": "stripe_ch_123456",
  "fraudScore": 15,
  "isFlagged": false,
  "processedAt": "2025-11-15T10:30:15.000Z",
  "completedAt": "2025-11-15T10:30:17.000Z"
}
```

**Possible Statuses**:
- `success`: Transaction completed successfully
- `failed`: Transaction failed (check errorCode and errorMessage)
- `processing`: Still processing (retry after delay)

**Error Responses**:
- `400 Bad Request`: Transaction already processed
- `404 Not Found`: Transaction not found
- `500 Internal Server Error`: Processing error

---

### Get Transaction

Retrieve transaction details by ID.

**Endpoint**: `GET /transactions/:id`

**Path Parameters**:
- `id`: Transaction UUID

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "userId": "string",
  "type": "deposit",
  "status": "success",
  "amount": "100.00",
  "currency": "USD",
  "fee": "3.20",
  "netAmount": "96.80",
  "paymentMethod": "credit_card",
  "providerId": "uuid",
  "externalTransactionId": "stripe_ch_123456",
  "fraudScore": 15,
  "isFlagged": false,
  "reconciled": false,
  "createdAt": "2025-11-15T10:30:00.000Z",
  "processedAt": "2025-11-15T10:30:15.000Z",
  "completedAt": "2025-11-15T10:30:17.000Z"
}
```

---

### Get User Transactions

Retrieve all transactions for a specific user.

**Endpoint**: `GET /transactions/user/:userId`

**Path Parameters**:
- `userId`: User ID

**Query Parameters**:
- `limit`: Number of results (default: 50, max: 100)
- `type`: Filter by type (deposit, withdrawal, etc.)
- `status`: Filter by status
- `from`: Date range start (ISO 8601)
- `to`: Date range end (ISO 8601)

**Response**: `200 OK`
```json
[
  {
    "id": "uuid",
    "type": "deposit",
    "status": "success",
    "amount": "100.00",
    "currency": "USD",
    "createdAt": "2025-11-15T10:30:00.000Z"
  },
  ...
]
```

---

### Get User Statistics

Get aggregate statistics for a user's transactions.

**Endpoint**: `GET /transactions/user/:userId/stats`

**Response**: `200 OK`
```json
{
  "totalDeposits": "5000.00",
  "totalWithdrawals": "2000.00",
  "netBalance": "3000.00",
  "transactionCount": 42,
  "successRate": 0.95
}
```

---

## Provider Endpoints

### List Providers

Get all active payment providers.

**Endpoint**: `GET /providers`

**Response**: `200 OK`
```json
[
  {
    "id": "uuid",
    "code": "stripe",
    "name": "Stripe",
    "type": "card_processor",
    "status": "active",
    "supportedCurrencies": ["USD", "EUR", "GBP"],
    "successRate": "95.50",
    "avgProcessingTime": 2000,
    "priority": 100
  },
  ...
]
```

---

## Fraud Detection Endpoints

### Get Fraud Check

Retrieve fraud check details for a transaction.

**Endpoint**: `GET /fraud/transaction/:transactionId`

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "transactionId": "uuid",
  "userId": "string",
  "riskScore": 15,
  "result": "pass",
  "checks": {
    "velocityCheck": {
      "passed": true,
      "score": 0,
      "details": {
        "hourlyTransactions": 2,
        "dailyAmount": "250.00"
      }
    },
    "deviceFingerprint": {
      "passed": true,
      "score": 10,
      "details": {
        "failedTransactions": 0
      }
    },
    "ipAnalysis": {
      "passed": true,
      "score": 0,
      "details": {
        "isTor": false,
        "isProxy": false
      }
    }
  },
  "flags": [],
  "reviewRequired": false,
  "createdAt": "2025-11-15T10:30:02.000Z"
}
```

---

## KYC/Compliance Endpoints

### Create KYC Verification

Initiate KYC verification for a user.

**Endpoint**: `POST /compliance/kyc`

**Request Body**:
```json
{
  "userId": "string (required)",
  "level": "basic|intermediate|advanced (required)"
}
```

**Response**: `201 Created`
```json
{
  "id": "uuid",
  "userId": "string",
  "level": "basic",
  "status": "not_started",
  "createdAt": "2025-11-15T10:30:00.000Z"
}
```

---

### Submit KYC Documents

Submit verification documents.

**Endpoint**: `POST /compliance/kyc/:id/documents`

**Request Body**:
```json
{
  "firstName": "string (required)",
  "lastName": "string (required)",
  "dateOfBirth": "date (required)",
  "nationality": "string (required)",
  "idNumber": "string (required)",
  "idType": "passport|drivers_license|national_id (required)",
  "idExpiryDate": "date (required)",
  "address": {
    "street": "string",
    "city": "string",
    "state": "string",
    "postalCode": "string",
    "country": "string"
  },
  "documents": [
    {
      "type": "id_front",
      "url": "string",
      "uploadedAt": "date"
    }
  ]
}
```

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "status": "pending_review",
  "updatedAt": "2025-11-15T10:35:00.000Z"
}
```

---

### Check KYC Status

Get user's KYC verification status.

**Endpoint**: `GET /compliance/kyc/user/:userId`

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "userId": "string",
  "level": "basic",
  "status": "verified",
  "verificationScore": 85,
  "pepCheck": true,
  "isPep": false,
  "sanctionsCheck": true,
  "onSanctionsList": false,
  "amlCheck": true,
  "amlRiskScore": 25,
  "verifiedAt": "2025-11-15T11:00:00.000Z",
  "expiresAt": "2026-11-15T11:00:00.000Z"
}
```

---

## Reconciliation Endpoints

### Reconcile Provider

Trigger reconciliation for a specific provider and date.

**Endpoint**: `POST /reconciliation/provider/:providerId`

**Request Body**:
```json
{
  "date": "2025-11-15" (ISO date)
}
```

**Response**: `200 OK`
```json
{
  "id": "uuid",
  "providerId": "uuid",
  "reconciliationDate": "2025-11-15",
  "status": "matched",
  "totalTransactions": 150,
  "matchedTransactions": 148,
  "unmatchedTransactions": 2,
  "ourTotalAmount": "15000.00",
  "providerTotalAmount": "14980.00",
  "differenceAmount": "20.00",
  "reconciledAt": "2025-11-16T02:00:00.000Z"
}
```

---

### Get Reconciliation Report

Generate reconciliation report for date range.

**Endpoint**: `GET /reconciliation/report`

**Query Parameters**:
- `startDate`: Start date (ISO 8601)
- `endDate`: End date (ISO 8601)

**Response**: `200 OK`
```json
{
  "totalReconciliations": 90,
  "matched": 85,
  "unmatched": 5,
  "disputed": 0,
  "resolved": 0,
  "totalDifference": "150.00",
  "byProvider": {
    "stripe": {
      "reconciliations": 30,
      "matched": 29,
      "unmatched": 1,
      "totalDifference": "50.00"
    }
  }
}
```

---

## Error Responses

All endpoints may return the following error responses:

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    {
      "field": "amount",
      "message": "amount must be greater than 0.01"
    }
  ]
}
```

### 401 Unauthorized
```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Transaction not found"
}
```

### 429 Too Many Requests
```json
{
  "statusCode": 429,
  "message": "Too many requests from this IP"
}
```

### 500 Internal Server Error
```json
{
  "statusCode": 500,
  "message": "Internal server error"
}
```

---

## Rate Limits

- **General**: 100 requests per minute per IP
- **Transaction Creation**: 10 per minute per user
- **Fraud Checks**: 20 per minute per user

## Webhooks (Coming Soon)

MoneyMatrix will support webhooks for:
- Transaction status updates
- Fraud alerts
- KYC verification results
- Reconciliation reports

---

**API Version**: v1
**Last Updated**: November 15, 2025
