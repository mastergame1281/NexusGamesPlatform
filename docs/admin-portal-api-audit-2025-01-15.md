# Admin Portal API Audit Report
**Date:** 2025-01-15
**Tenant:** mmmbet
**Total Issues Found:** 9 API Errors + 1 Frontend Bug

---

## Executive Summary

| Category | Count |
|----------|-------|
| 500 Internal Server Errors | 4 |
| 400 Bad Request Errors | 2 |
| 404 Not Found | 1 |
| 403 Forbidden | 1 |
| 503 Service Unavailable | 1 |
| Frontend Bugs | 1 |

---

## Detailed Specifications

### 1. Player Transactions Endpoint (500 Error)

**Endpoint:** `GET /api/v1/transactions`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
  X-Tenant-ID: mmmbet

Query Parameters:
  playerId: string (UUID)
  page: number (0-indexed)
  limit: number (default: 20)
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "playerId": "uuid",
      "type": "DEPOSIT" | "WITHDRAWAL" | "BET" | "WIN",
      "amount": 100.00,
      "currency": "USD",
      "status": "COMPLETED" | "PENDING" | "FAILED",
      "createdAt": "2025-01-15T10:00:00Z"
    }
  ],
  "meta": {
    "page": 0,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

**Current Error:** 500 Internal Server Error
**Recommended Fix:** Debug server-side - likely database query issue or null reference when playerId filter applied

---

### 2. Free Rounds Endpoint (404 Error)

**Endpoint:** `GET /aggregator/launch/freeround`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
  X-Tenant-ID: mmmbet

Query Parameters:
  page: number
  limit: number
  tenantId: string
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "playerId": "uuid",
      "gameId": "string",
      "rounds": 10,
      "status": "ACTIVE" | "USED" | "EXPIRED",
      "expiresAt": "2025-02-15T00:00:00Z",
      "createdAt": "2025-01-15T10:00:00Z"
    }
  ],
  "meta": {
    "page": 0,
    "limit": 20,
    "total": 50
  }
}
```

**Current Error:** 404 Not Found
**Recommended Fix:** Implement endpoint in aggregator service or verify route registration

---

### 3. Financial Transactions Endpoint (500 Error)

**Endpoint:** `GET /api/v1/transactions`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
  X-Tenant-ID: mmmbet

Query Parameters:
  page: number
  limit: number
  startDate: ISO8601 string
  endDate: ISO8601 string
  tenantId: string
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "type": "DEPOSIT" | "WITHDRAWAL",
      "amount": 500.00,
      "currency": "USD",
      "playerId": "uuid",
      "playerEmail": "player@email.com",
      "status": "COMPLETED",
      "createdAt": "2025-01-15T10:00:00Z"
    }
  ],
  "meta": {
    "page": 0,
    "limit": 20,
    "total": 1000,
    "totalPages": 50
  }
}
```

**Current Error:** 500 Internal Server Error
**Recommended Fix:** Debug date range filtering - possibly invalid date parsing or query timeout on large datasets

---

### 4. Pending Withdrawals Endpoint (500 Error)

**Endpoint:** `GET /api/v1/admin/withdrawals/pending`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
  X-Tenant-ID: mmmbet
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "playerId": "uuid",
      "amount": 100.00,
      "currency": "USD",
      "status": "PENDING",
      "requestedAt": "2025-01-15T10:00:00Z",
      "paymentMethod": "BANK_TRANSFER"
    }
  ],
  "total": 5
}
```

**Current Error:** 500 Internal Server Error
**Recommended Fix:** Debug server-side exception - check database connection and query

---

### 5. Approval Queue Endpoint (400 Error)

**Endpoint:** `GET /money/api/v1/approval-queue`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>

Query Parameters:
  page: number (ISSUE: Frontend sends 0, backend expects >= 1)
  limit: number
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "type": "WITHDRAWAL",
      "amount": 500.00,
      "playerId": "uuid",
      "status": "PENDING_APPROVAL",
      "createdAt": "2025-01-15T10:00:00Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 10
  }
}
```

**Current Error:** 400 Bad Request - "page must not be less than 1"
**Recommended Fix:**
- Option A (Backend): Accept 0-indexed pagination, convert internally
- Option B (Frontend): Send page=1 instead of page=0

---

### 6. Approval Rules Endpoint (500 Error)

**Endpoint:** `GET /money/api/v1/approval-rules`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "High Value Withdrawal",
      "condition": "amount > 1000",
      "requiredApprovers": 2,
      "active": true
    }
  ]
}
```

**Current Error:** 500 Internal Server Error
**Recommended Fix:** Debug server-side - check service initialization and database schema

---

### 7. Disputes Endpoint (400 Error)

**Endpoint:** `GET /money/api/v1/disputes`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>

Query Parameters:
  page: number (ISSUE: Backend says "property page should not exist")
  limit: number
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "playerId": "uuid",
      "transactionId": "uuid",
      "reason": "Unauthorized charge",
      "status": "OPEN" | "RESOLVED" | "REJECTED",
      "createdAt": "2025-01-15T10:00:00Z"
    }
  ],
  "total": 25
}
```

**Current Error:** 400 Bad Request - "property page should not exist"
**Recommended Fix:**
- Option A (Backend): Add pagination support with page and limit params
- Option B (Frontend): Remove pagination params, use different pagination scheme expected by backend (e.g., cursor-based)

---

### 8. Fraud Alerts Endpoint (403 Error)

**Endpoint:** `GET /partner/admin/fraud/alerts`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
  X-Tenant-ID: mmmbet

Query Parameters:
  page: number
  limit: number
  tenantId: string
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "playerId": "uuid",
      "alertType": "SUSPICIOUS_ACTIVITY" | "DUPLICATE_ACCOUNT" | "BONUS_ABUSE",
      "severity": "LOW" | "MEDIUM" | "HIGH",
      "status": "NEW" | "INVESTIGATING" | "RESOLVED",
      "createdAt": "2025-01-15T10:00:00Z"
    }
  ],
  "meta": {
    "page": 0,
    "limit": 20,
    "total": 100
  }
}
```

**Current Error:** 403 Forbidden
**Recommended Fix:** Grant fraud:read or equivalent permission to admin role, or verify JWT contains required scopes

---

### 9. KYC Compliance Endpoint (503 Error)

**Endpoint:** `GET /gammatrix/api/v1/compliance/kyc/pending`

**Request:**
```
Headers:
  Authorization: Bearer <jwt_token>
```

**Expected Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "playerId": "uuid",
      "documentType": "ID_CARD" | "PASSPORT" | "PROOF_OF_ADDRESS",
      "status": "PENDING_REVIEW",
      "submittedAt": "2025-01-15T10:00:00Z"
    }
  ],
  "total": 15
}
```

**Current Error:** 503 Service Unavailable - "name resolution failed"
**Recommended Fix:**
- Verify GamMatrix service is deployed and running
- Check DNS configuration for gammatrix service hostname
- Verify service discovery/Kubernetes service configuration

---

## Frontend Bug

### Dashboard NaN% Display Issue

**Location:** Dashboard revenue/registration comparison percentages
**Symptom:** Shows "NaN%" instead of actual percentage values
**Root Cause:** Frontend calculation issue - likely dividing by zero or receiving null values from the API
**Fix:** Add null/zero checks before percentage calculation

---

## Priority Matrix

| Priority | Endpoint | Error | Fix Effort | Owner |
|----------|----------|-------|------------|-------|
| Critical | /gammatrix/api/v1/compliance/kyc/pending | 503 | Infrastructure - service not reachable | DevOps |
| High | /api/v1/transactions (player) | 500 | Backend debugging | Money-Matrix |
| High | /api/v1/transactions (financial) | 500 | Backend debugging | Money-Matrix |
| High | /api/v1/admin/withdrawals/pending | 500 | Backend debugging | Money-Matrix |
| High | /money/api/v1/approval-rules | 500 | Backend debugging | Money-Matrix |
| Medium | /aggregator/launch/freeround | 404 | Implement endpoint | Aggregator |
| Medium | /partner/admin/fraud/alerts | 403 | RBAC configuration | Partner-Matrix |
| Low | /money/api/v1/approval-queue | 400 | Pagination convention fix | Money-Matrix |
| Low | /money/api/v1/disputes | 400 | Pagination convention fix | Money-Matrix |

---

## Recommended Action Items

1. **Immediate (Critical):** Investigate GamMatrix service connectivity - check K8s deployment status and DNS
2. **This Sprint (High):** Debug all 500 errors in Money-Matrix service
3. **Next Sprint (Medium):** Implement free rounds endpoint, fix fraud alerts RBAC
4. **Backlog (Low):** Standardize pagination convention across all services (0-indexed vs 1-indexed)
