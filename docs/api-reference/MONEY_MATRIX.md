# Money Matrix API Reference

## Overview
Payment processing, wallet management, transactions, withdrawals, and compliance for iGaming platform.

**Base URL:** `/api/v1`

---

## Payment Methods

### GET /payments/methods/deposit
Get available deposit payment methods by currency.

**Public endpoint** (no auth required)

**Query Parameters:**
- `currency`: Currency code (e.g., BDT, USD)
- `country`: Country code (optional, e.g., BD)

**Response:** `200 OK`
```json
[
  {
    "id": "string",
    "name": "bKash",
    "type": "MOBILE_MONEY",
    "currency": "BDT",
    "minAmount": 100,
    "maxAmount": 50000,
    "processingTime": "Instant",
    "fees": {
      "percent": 2.5,
      "fixed": 0
    }
  }
]
```

---

### GET /payments/methods/withdrawal
Get available withdrawal payment methods by currency.

**Public endpoint**

**Query Parameters:**
- `currency`: Currency code
- `country`: Country code (optional)

**Response:** `200 OK`

---

### GET /payments/pay2local/options
Get available Pay2Local bank types and service types.

**Public endpoint**

**Response:** `200 OK`
```json
{
  "bankTypes": [
    {
      "code": "Bkash",
      "name": "bKash",
      "icon": "bkash",
      "active": true
    }
  ],
  "serviceTypes": [
    {
      "code": "p2c_qr",
      "name": "QR Code Payment",
      "description": "Pay via QR code",
      "supportedBanks": ["Bkash", "Nagad"]
    }
  ],
  "currency": "BDT"
}
```

---

## Payments

### POST /payments/deposit
Initiate a deposit.

**Auth:** Bearer token required

**Headers:**
- `X-Forwarded-For`: Client IP
- `User-Agent`: Client user agent

**Request Body:**
```json
{
  "amount": 1000,
  "currency": "BDT",
  "paymentMethodId": "string",
  "returnUrl": "string",
  "metadata": {}
}
```

**Response:** `201 Created`
```json
{
  "transactionId": "string",
  "status": "PENDING",
  "redirectUrl": "string",
  "amount": 1000,
  "currency": "BDT"
}
```

---

### POST /payments/withdrawal
Initiate a withdrawal.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "amount": 1000,
  "currency": "BDT",
  "paymentMethodId": "string",
  "accountDetails": {
    "accountNumber": "string",
    "accountHolder": "string"
  }
}
```

**Response:** `201 Created`

---

### GET /payments/deposit/preview
Get deposit preview with fees and validation.

**Auth:** Bearer token required

**Query Parameters:**
- `amount`: Deposit amount
- `currency`: Currency code
- `paymentMethodId`: Payment method ID

**Response:** `200 OK`
```json
{
  "amount": 1000,
  "currency": "BDT",
  "fee": {
    "percent": "2.5",
    "fixed": "0",
    "total": "25"
  },
  "netAmount": "975",
  "paymentMethod": {
    "id": "string",
    "name": "bKash",
    "type": "MOBILE_MONEY"
  },
  "limits": {
    "min": "100",
    "max": "50000"
  },
  "processingTime": "Instant",
  "isValid": true
}
```

---

### GET /payments/withdrawal/preview
Get withdrawal preview with fees.

**Auth:** Bearer token required

**Query Parameters:**
- `amount`: Withdrawal amount
- `currency`: Currency code
- `paymentMethodId`: Payment method ID

**Response:** `200 OK`

---

### GET /payments/:transactionId/status
Get payment status.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "transactionId": "string",
  "status": "PENDING|PROCESSING|COMPLETED|FAILED",
  "amount": 1000,
  "currency": "BDT",
  "createdAt": "ISO8601",
  "completedAt": "ISO8601"
}
```

---

### GET /payments/history
Get user's payment history (redirects to /transactions/me).

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Results per page
- `type`: Filter by deposit/withdrawal

**Response:** `200 OK`

---

## Pay2Local Integration

### GET /payments/pay2local/status/:requestId
Check Pay2Local payment status.

**Auth:** Bearer token required

**Query Parameters:**
- `currency`: Currency code (default: BDT)

**Response:** `200 OK`
```json
{
  "requestId": "string",
  "status": "PENDING|COMPLETED|FAILED",
  "requestType": "string",
  "bankType": "Bkash",
  "serviceType": "p2c_qr",
  "amount": 1000,
  "currency": "BDT",
  "notes": "string"
}
```

---

### POST /payments/pay2local/h2h/submit
Submit H2H (Hand-to-Hand) transaction for Pay2Local.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "merchantPaymentId": "string",
  "transactionId": "string",
  "customerNumber": "string"
}
```

**Response:** `200 OK`
```json
{
  "success": true,
  "status": "string",
  "message": "string",
  "requestedAmount": 0,
  "merchantPaymentId": "string",
  "agentNumber": "string"
}
```

---

## Wallet Management

### GET /wallet
Get current player's wallet balance.

**Auth:** Bearer token required

**Query Parameters:**
- `currency` (optional): Filter by specific currency

**Response:** `200 OK`
```json
{
  "success": true,
  "data": {
    "balance": 5000,
    "currency": "BDT",
    "availableBalance": 4800,
    "lockedBalance": 200
  }
}
```

---

## Transactions

### GET /transactions/me
Get current user's transactions.

**Auth:** Bearer token required

**Query Parameters:**
- `limit`: Results per page (default: 50)

**Response:** `200 OK`
```json
[
  {
    "id": "string",
    "type": "DEPOSIT|WITHDRAWAL|BET|WIN|REFUND",
    "amount": 1000,
    "currency": "BDT",
    "status": "COMPLETED",
    "createdAt": "ISO8601",
    "metadata": {}
  }
]
```

---

### GET /transactions/me/stats
Get current user's transaction statistics.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "totalDeposits": 10000,
  "totalWithdrawals": 5000,
  "totalBets": 8000,
  "totalWins": 6000,
  "netPosition": 1000
}
```

---

### GET /transactions
Get all transactions with pagination (admin).

**Auth:** Bearer token required
**Roles:** `admin`

**Query Parameters:**
- `limit`: Results per page (default: 50)
- `offset`: Pagination offset

**Response:** `200 OK`

---

### POST /transactions
Create a new transaction.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "userId": "string",
  "type": "DEPOSIT|WITHDRAWAL|BET|WIN",
  "amount": 1000,
  "currency": "BDT",
  "metadata": {}
}
```

**Response:** `201 Created`

---

### GET /transactions/:id
Get transaction by ID.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### POST /transactions/:id/process
Process a pending transaction.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### POST /transactions/:id/refund
Refund a transaction.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "amount": 1000,
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /transactions/:id/cancel
Cancel a pending transaction.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "reason": "string"
}
```

**Response:** `200 OK`

---

### GET /transactions/user/:userId
Get transactions for a specific user.

**Auth:** Bearer token required
**Roles:** `admin`

**Query Parameters:**
- `limit`: Results per page
- `type`: Filter by type
- `status`: Filter by status

**Response:** `200 OK`

---

### GET /transactions/user/:userId/stats
Get user transaction statistics.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

## Withdrawal Approval

### GET /withdrawals/pending
Get pending withdrawals for approval.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `limit`: Results per page (default: 50)
- `offset`: Pagination offset

**Response:** `200 OK`

---

### PUT /withdrawals/:id/status
Approve or reject a withdrawal.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "status": "APPROVED|REJECTED",
  "reason": "string"
}
```

**Response:** `200 OK`

---

### GET /withdrawals/:id
Get withdrawal details.

**Auth:** Bearer token required

**Response:** `200 OK`

---

## Withdrawal Approval Queue

### GET /approval-queue
Get withdrawal approval queue with filters.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `page`: Page number
- `limit`: Results per page
- `status`: Filter by status
- `tenantId`: Filter by tenant

**Response:** `200 OK`

---

### GET /approval-queue/stats
Get queue statistics.

**Auth:** Bearer token required
**Roles:** `admin`

**Query Parameters:**
- `tenantId`: Optional tenant filter

**Response:** `200 OK`

---

### GET /approval-queue/pending
Get pending approvals for review.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### GET /approval-queue/overdue
Get overdue SLA approvals.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### GET /approval-queue/my-assignments
Get approvals assigned to current user.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Query Parameters:**
- `assignedTo`: User ID
- `page`: Page number
- `limit`: Results per page

**Response:** `200 OK`

---

### GET /approval-queue/user/:userId
Get approvals for specific user/player.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### GET /approval-queue/:id
Get approval by ID.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### POST /approval-queue/:id/approve
Approve a withdrawal.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "approvedBy": "string",
  "notes": "string"
}
```

**Response:** `200 OK`

---

### POST /approval-queue/:id/reject
Reject a withdrawal.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "rejectedBy": "string",
  "reason": "string",
  "notes": "string"
}
```

**Response:** `200 OK`

---

### POST /approval-queue/:id/escalate
Escalate a withdrawal to senior approval.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "escalatedBy": "string",
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /approval-queue/:id/assign
Assign withdrawal to a reviewer.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "assignedTo": "string",
  "assignedBy": "string"
}
```

**Response:** `200 OK`

---

### POST /approval-queue/:id/comment
Add comment to approval.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "comment": "string",
  "isInternal": true
}
```

**Response:** `200 OK`

---

### POST /approval-queue/:id/cancel
Cancel a pending approval.

**Auth:** Bearer token required
**Roles:** `admin`

**Query Parameters:**
- `cancelledBy`: User ID

**Request Body:**
```json
{
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /approval-queue/check-sla
Check and escalate overdue approvals.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`
```json
{
  "escalatedCount": 0
}
```

---

## Total Endpoints: 47
