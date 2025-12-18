# Partner Matrix API Reference

## Overview
Affiliate management system with commission tracking, deal management, tracking, and analytics.

**Base URL:** `/api/v1`

**Auth:** All endpoints require Bearer token with `tenantId` claim

---

## Affiliate Management

### POST /affiliates
Register new affiliate.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "email": "string",
  "companyName": "string",
  "contactPerson": "string",
  "phone": "string",
  "website": "string",
  "type": "AFFILIATE|SUB_AFFILIATE",
  "parentId": "string"
}
```

**Response:** `201 Created`

---

### GET /affiliates
Get all affiliates with filters.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`, `support`

**Query Parameters:**
- `status`: Filter by status (ACTIVE, PENDING, SUSPENDED, TERMINATED)
- `type`: Filter by type (AFFILIATE, SUB_AFFILIATE)
- `parentId`: Filter by parent affiliate
- `search`: Search by name/email
- `tenantId`: Filter by tenant (super admin only)

**Response:** `200 OK`
```json
[
  {
    "id": "string",
    "email": "string",
    "companyName": "string",
    "type": "AFFILIATE",
    "status": "ACTIVE",
    "apiKey": "string",
    "createdAt": "ISO8601"
  }
]
```

---

### GET /affiliates/:id
Get affiliate by ID.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### PATCH /affiliates/:id
Update affiliate.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`, or self

**Request Body:**
```json
{
  "companyName": "string",
  "contactPerson": "string",
  "phone": "string",
  "website": "string",
  "status": "ACTIVE|SUSPENDED"
}
```

**Response:** `200 OK`

---

### POST /affiliates/:id/activate
Activate affiliate.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`

---

### POST /affiliates/:id/suspend
Suspend affiliate.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /affiliates/:id/terminate
Terminate affiliate.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Request Body:**
```json
{
  "reason": "string"
}
```

**Response:** `200 OK`

---

### POST /affiliates/:id/regenerate-api-key
Regenerate API key for affiliate.

**Auth:** Bearer token required
**Roles:** `admin`, `operator`

**Response:** `200 OK`
```json
{
  "apiKey": "string"
}
```

---

## KYC Management

### POST /affiliates/:id/kyc/submit
Submit KYC documents for affiliate.

**Auth:** Bearer token required

**Request Body:**
```json
{
  "documentType": "BUSINESS_LICENSE|TAX_ID|BANK_STATEMENT",
  "documentUrl": "string",
  "additionalInfo": {}
}
```

**Response:** `200 OK`

---

### POST /affiliates/:id/kyc/approve
Approve affiliate KYC.

**Auth:** Bearer token required
**Roles:** `admin`, `compliance`

**Request Body:**
```json
{
  "reviewerId": "string",
  "notes": "string"
}
```

**Response:** `200 OK`

---

### POST /affiliates/:id/kyc/reject
Reject affiliate KYC.

**Auth:** Bearer token required
**Roles:** `admin`, `compliance`

**Request Body:**
```json
{
  "reviewerId": "string",
  "reason": "string"
}
```

**Response:** `200 OK`

---

### GET /affiliates/:id/kyc/status
Get KYC status for affiliate.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "status": "PENDING|APPROVED|REJECTED",
  "submittedAt": "ISO8601",
  "reviewedAt": "ISO8601",
  "reviewerId": "string",
  "notes": "string"
}
```

---

## Affiliate Hierarchy

### GET /affiliates/:id/hierarchy
Get affiliate hierarchy (upline and downline).

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /affiliates/:id/upline
Get upline affiliates.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /affiliates/:id/downline
Get downline affiliates.

**Auth:** Bearer token required

**Query Parameters:**
- `depth`: Hierarchy depth (default: 3)

**Response:** `200 OK`

---

### GET /affiliates/:id/network-stats
Get network statistics for affiliate.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "totalSubAffiliates": 0,
  "totalPlayers": 0,
  "networkVolume": 0,
  "networkCommission": 0
}
```

---

## Commission Management

### POST /commissions/calculate
Calculate commission for player activity.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "playerId": "string",
  "activity": {
    "deposits": 1000,
    "bets": 5000,
    "revenue": 500
  },
  "period": "2024-01"
}
```

**Response:** `200 OK`

---

### GET /commissions
Get commissions with filters.

**Auth:** Bearer token required

**Query Parameters:**
- `affiliateId`: Filter by affiliate
- `playerId`: Filter by player
- `status`: Filter by status (PENDING, APPROVED, PAID)
- `startDate`: Start date (ISO8601)
- `endDate`: End date (ISO8601)
- `page`: Page number (default: 1)
- `limit`: Results per page (default: 20)

**Response:** `200 OK`

---

### GET /commissions/summary/:affiliateId/:period
Get commission summary for affiliate.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "affiliateId": "string",
  "period": "2024-01",
  "totalCommission": 5000,
  "pendingCommission": 1000,
  "paidCommission": 4000,
  "playerCount": 50,
  "revenue": 10000
}
```

---

### PATCH /commissions/:id/approve
Approve commission.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### POST /commissions/approve-batch
Approve multiple commissions.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "commissionIds": ["string"]
}
```

**Response:** `200 OK`

---

## Commission Deals

### GET /commissions/deals
Get all commission deals with filters.

**Auth:** Bearer token required

**Query Parameters:**
- `affiliateId`: Filter by affiliate
- `dealType`: Filter by deal type (REV_SHARE, CPA, HYBRID)
- `isActive`: Filter by active status
- `page`: Page number
- `limit`: Results per page

**Response:** `200 OK`

---

### POST /commissions/deals
Create commission deal.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "affiliateId": "string",
  "dealType": "REV_SHARE|CPA|HYBRID",
  "revSharePercentage": 30,
  "cpaAmount": 100,
  "minPlayers": 10,
  "tiers": [],
  "startDate": "ISO8601",
  "endDate": "ISO8601"
}
```

**Response:** `201 Created`

---

### GET /commissions/deals/affiliate/:affiliateId
Get deals for specific affiliate.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /commissions/deals/affiliate/:affiliateId/active
Get active deal for affiliate.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /commissions/deals/:id
Get deal by ID.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### PATCH /commissions/deals/:id
Update deal.

**Auth:** Bearer token required
**Roles:** `admin`

**Request Body:**
```json
{
  "revSharePercentage": 35,
  "isActive": true
}
```

**Response:** `200 OK`

---

### DELETE /commissions/deals/:id
Deactivate deal.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### PATCH /commissions/deals/:id/activate
Activate deal.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

### PATCH /commissions/deals/:id/deactivate
Deactivate deal.

**Auth:** Bearer token required
**Roles:** `admin`

**Response:** `200 OK`

---

## Tracking

### POST /tracking/click
Track affiliate click.

**Public endpoint**

**Headers:**
- `X-Tenant-ID`: Tenant identifier

**Request Body:**
```json
{
  "affiliateId": "string",
  "campaignId": "string",
  "referrer": "string",
  "landingPage": "string",
  "utmParams": {}
}
```

**Response:** `200 OK`
```json
{
  "clickId": "string",
  "tracked": true
}
```

---

### POST /tracking/impression
Track impression.

**Public endpoint**

**Headers:**
- `X-Tenant-ID`: Tenant identifier

**Request Body:**
```json
{
  "affiliateId": "string",
  "campaignId": "string",
  "materialId": "string"
}
```

**Response:** `200 OK`

---

### POST /tracking/registration
Track player registration.

**Public endpoint**

**Headers:**
- `X-Tenant-ID`: Tenant identifier

**Request Body:**
```json
{
  "affiliateId": "string",
  "playerId": "string",
  "clickId": "string",
  "ip": "string",
  "userAgent": "string"
}
```

**Response:** `200 OK`

---

### POST /tracking/deposit
Track player deposit.

**Public endpoint**

**Headers:**
- `X-Tenant-ID`: Tenant identifier

**Request Body:**
```json
{
  "affiliateId": "string",
  "playerId": "string",
  "ip": "string",
  "userAgent": "string",
  "depositData": {
    "amount": 1000,
    "currency": "BDT"
  }
}
```

**Response:** `200 OK`

---

### GET /tracking/attribution/:playerId
Get player attribution.

**Auth:** Bearer token required

**Response:** `200 OK`
```json
{
  "playerId": "string",
  "affiliateId": "string",
  "clickId": "string",
  "registeredAt": "ISO8601",
  "firstDepositAt": "ISO8601",
  "utmParams": {}
}
```

---

### GET /tracking/click/:clickId
Get click details.

**Auth:** Bearer token required

**Response:** `200 OK`

---

### GET /tracking/stats/:affiliateId
Get tracking statistics for affiliate.

**Auth:** Bearer token required

**Query Parameters:**
- `period`: Time period (day, week, month)

**Response:** `200 OK`
```json
{
  "clicks": 1000,
  "impressions": 5000,
  "registrations": 50,
  "deposits": 30,
  "conversionRate": 5.0,
  "ctr": 2.0
}
```

---

## Total Endpoints: 42
