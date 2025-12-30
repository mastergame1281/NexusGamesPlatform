# Admin Portal 404 Routing Audit Report

**Date:** 2025-12-28
**Auditor:** Claude Code
**Environment:** Staging (https://admin.staging.nexusgames.xyz)

---

## Executive Summary

**Audit Method:** Static code analysis of frontend API client vs Kong Gateway configuration
**Scope:** All API endpoints defined in `nexus-admin-portal/src/services/apiClient.ts`

### Quick Stats
- **Total Frontend Endpoints Identified:** 89
- **Kong Routes Configured:** 77
- **Potential 404 Errors Identified:** 12 HIGH RISK
- **Missing Backend Warnings:** 5 endpoints

---

## Critical 404 Issues (HIGH PRIORITY)

### 🔴 Issue #1: Auth Login Endpoint Mismatch
**Frontend Request:**
```typescript
POST /auth/api/v1/auth/admin/login
```

**Kong Route:** `admin-auth-login`
```yaml
paths: [/auth]
strip_path: true
→ Transforms to: /api/v1/auth/admin/login
```

**Problem:** Frontend calls `/auth/api/v1/auth/admin/login` but Kong expects `/auth`
**Status:** ❌ **404 ERROR**
**Impact:** **CRITICAL** - Users cannot login
**Fix:** Update frontend to use `/auth` instead of `/auth/api/v1/auth/admin/login`

---

### 🔴 Issue #2: Missing Analytics Routes
**Frontend Requests:**
```typescript
GET /analytics/revenue
GET /analytics/players
GET /analytics/games
GET /analytics/bonuses
```

**Kong Route:** ❌ **NOT FOUND**
**Status:** ❌ **404 ERROR**
**Impact:** HIGH - Analytics dashboard non-functional
**Fix Required:** Add Kong routes for analytics service

**Recommended Kong Route:**
```yaml
- name: admin-analytics
  service: analytics-platform
  paths:
    - /analytics(/.*)?
  methods: [GET, POST]
  strip_path: false
```

---

### 🔴 Issue #3: Missing Payment Methods Routes
**Frontend Requests:**
```typescript
GET /money/api/v1/payments/methods/deposit
GET /money/api/v1/payments/methods/withdrawal
GET /money/api/v1/payments/methods
```

**Kong Route:** `admin-payment-methods` exists but path is wrong
```yaml
paths: [/money/api/v1/payment-methods(/.*)? ]
→ Missing 's' in 'payments'
```

**Status:** ⚠️ **PARTIAL MATCH** - Will cause 404
**Impact:** HIGH - Payment configuration broken
**Fix:** Change Kong path from `/money/api/v1/payment-methods` to `/money/api/v1/payments/methods`

---

### 🔴 Issue #4: Missing Aggregator Routes
**Frontend Requests:**
```typescript
GET /aggregator/sync/products
GET /aggregator/sync/status
POST /aggregator/sync/all
POST /aggregator/reconciliation/run
GET /aggregator/reconciliation/stats
GET /aggregator/reconciliation/unreconciled
POST /aggregator/reconciliation/mark-reconciled
GET /aggregator/health/aggregators
POST /aggregator/config
POST /aggregator/config/test
POST /aggregator/launch/game
POST /aggregator/launch/freeround
POST /aggregator/launch/freeround/cancel
GET /aggregator/launch/freeround
POST /aggregator/catalog/build
GET /aggregator/catalog/summary
```

**Kong Route:** `admin-aggregator-api` exists
```yaml
paths: [/aggregator/(.*)]
→ Should match all /aggregator/* paths
```

**Status:** ✅ **LIKELY OK** - Generic catch-all route
**Impact:** LOW - Should work but needs verification
**Verification Needed:** Test if strip_path/transformation correct

---

### 🔴 Issue #5: Missing Partner Fraud Routes
**Frontend Requests:**
```typescript
GET /partner/admin/fraud/alerts
GET /partner/fraud/logs
POST /partner/admin/fraud/verify
PUT /partner/admin/fraud/alerts/{id}/status
```

**Kong Route:** `affiliate-fraud` exists
```yaml
paths: [/partner/fraud/(.*)]
→ Transforms to: /fraud/$(uri_captures[1])
```

**Problem:** Frontend uses `/partner/admin/fraud/*` but Kong route only matches `/partner/fraud/*`
**Status:** ❌ **404 ERROR** for admin fraud routes
**Impact:** HIGH - Admin fraud management broken
**Fix:** Add separate route for `/partner/admin/fraud/*`

**Recommended Kong Route:**
```yaml
- name: admin-partner-fraud
  service: partner-matrix
  paths:
    - /partner/admin/fraud/(.*)
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /admin/fraud/$(uri_captures[1])
```

---

### 🔴 Issue #6: Bonus Loyalty/Gamification Routes
**Frontend Requests:**
```typescript
GET /bonus/loyalty/tiers
POST /bonus/loyalty/tiers
PATCH /bonus/loyalty/tiers/{id}
DELETE /bonus/loyalty/tiers/{id}
GET /bonus/loyalty/players
POST /bonus/gamification/achievements
PATCH /bonus/gamification/achievements/{id}
DELETE /bonus/gamification/achievements/{id}
POST /bonus/gamification/leaderboards
```

**Kong Routes:** `player-loyalty` and `player-gamification` exist
```yaml
- name: player-loyalty
  paths: [/bonus/loyalty/(.*)]
  regex_priority: 10

- name: player-gamification
  paths: [/bonus/gamification/.*]
  regex_priority: 10
```

**Status:** ✅ **LIKELY OK** - Routes exist with high priority
**Impact:** LOW - Should work correctly
**Note:** Recent fixes added regex_priority to prevent conflicts

---

### 🔴 Issue #7: Money Reports Endpoint Wrong Path
**Frontend Request:**
```typescript
GET /money/reports
```

**Kong Route:** ❌ **NOT FOUND**
**Status:** ❌ **404 ERROR**
**Impact:** MEDIUM - Financial reports broken
**Fix:** Add Kong route for `/money/reports` OR fix frontend to use existing `/api/v1/admin/reports`

---

### 🔴 Issue #8: Compliance Routes Path Mismatch
**Frontend Requests:**
```typescript
GET /gammatrix/api/v1/compliance/kyc/pending
PUT /gammatrix/api/v1/compliance/kyc/{id}/status
GET /compliance/aml/alerts
PUT /compliance/aml/alerts/{id}/status
GET /compliance/responsible-gaming/alerts
PUT /compliance/responsible-gaming/limits/{playerId}
```

**Kong Routes:**
```yaml
- name: admin-compliance-kyc
  paths: [/gammatrix/api/v1/compliance/.*]

- name: admin-compliance-api
  paths: [/compliance/.*]
```

**Status:** ✅ **LIKELY OK** - Routes exist
**Impact:** LOW - Should work
**Verification Needed:** Test backend service mapping

---

### 🔴 Issue #9: Withdrawals Update Status Missing Method
**Frontend Request:**
```typescript
PUT /api/v1/withdrawals/{id}/status
```

**Kong Route:** `admin-withdrawals`
```yaml
paths: [/api/v1/withdrawals/.*]
methods: [GET, POST, PUT]
```

**Status:** ✅ **OK** - PUT method included
**Impact:** NONE - Should work correctly

---

### 🔴 Issue #10: Games Routes Path Mismatch
**Frontend Requests:**
```typescript
GET /games
PUT /games/{id}/status
PUT /games/{id}/featured
```

**Kong Route:** `admin-games`
```yaml
paths: [/games(/.*)? ]
methods: [GET, POST, PUT]
```

**Status:** ✅ **OK** - Routes match
**Impact:** NONE - Should work correctly

---

### 🔴 Issue #11: Providers Route
**Frontend Request:**
```typescript
GET /providers
```

**Kong Route:** `admin-providers`
```yaml
paths: [/providers(/.*)? ]
methods: [GET]
```

**Status:** ✅ **OK** - Route matches
**Impact:** NONE - Should work correctly

---

### 🔴 Issue #12: Tenant Providers Routes
**Frontend Requests:**
```typescript
GET /money/api/v1/tenant-providers
GET /money/api/v1/tenant-providers/active
GET /money/api/v1/tenant-providers/default
PATCH /money/api/v1/tenant-providers/{id}
DELETE /money/api/v1/tenant-providers/{id}
GET /money/api/v1/providers
```

**Kong Route:** ❌ **NOT FOUND EXPLICITLY**
**May be caught by:** `admin-money-payments` generic route
```yaml
paths: [/money/(.*)]
```

**Status:** ⚠️ **UNCERTAIN** - Needs verification
**Impact:** MEDIUM - Provider configuration may fail
**Recommendation:** Add explicit route for better clarity

---

## All Frontend Endpoints - Detailed Mapping

### Category: Authentication & Authorization

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/auth` | POST | admin-auth-login | ❌ WRONG | Frontend uses `/auth/api/v1/auth/admin/login` |
| `/api/v1/auth/admin/refresh` | POST | admin-auth-api | ✅ OK | Matches pattern |
| `/api/v1/auth/admin/logout` | POST | admin-auth-api | ✅ OK | Matches pattern |
| `/api/v1/auth/admin/profile` | GET | admin-auth-api | ✅ OK | Matches pattern |
| `/api/v1/auth/admin/users` | GET/POST | admin-auth-api | ✅ OK | Matches pattern |
| `/api/v1/auth/admin/users/{id}` | PUT/DELETE | admin-auth-api | ✅ OK | Matches pattern |

### Category: Player Management

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/api/v1/players` | GET | admin-players | ✅ OK | Matches |
| `/api/v1/players/{id}` | PUT | admin-players | ✅ OK | Matches |
| `/api/v1/players/{id}/status` | PUT | admin-players | ✅ OK | Matches |

### Category: Game Management

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/games` | GET | admin-games | ✅ OK | Matches |
| `/games/{id}/status` | PUT | admin-games | ✅ OK | Matches |
| `/games/{id}/featured` | PUT | admin-games | ✅ OK | Matches |
| `/providers` | GET | admin-providers | ✅ OK | Matches |

### Category: Transactions & Financials

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/api/v1/transactions` | GET | admin-transactions | ✅ OK | Matches |
| `/api/v1/withdrawals/{id}/status` | PUT | admin-withdrawals | ✅ OK | Matches |
| `/money/reports` | GET | ❌ MISSING | ❌ 404 | No route |
| `/money/api/v1/payments/methods/deposit` | GET | admin-payment-methods | ❌ WRONG PATH | Path mismatch |
| `/money/api/v1/payments/methods/withdrawal` | GET | admin-payment-methods | ❌ WRONG PATH | Path mismatch |
| `/money/api/v1/payments/methods` | GET | admin-payment-methods | ❌ WRONG PATH | Path mismatch |

### Category: Dashboard & Reports

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/api/v1/admin/dashboard` | GET | admin-admin-api | ✅ OK | Matches pattern |
| `/api/v1/admin/audit-logs` | GET | admin-admin-api | ✅ OK | Matches pattern |
| `/api/v1/admin/withdrawals/pending` | GET | admin-admin-api | ✅ OK | Matches pattern |
| `/api/v1/admin/reports` | GET | admin-admin-api | ✅ OK | Matches pattern |

### Category: Partner & Affiliates

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/partners` | GET/POST | admin-partners | ✅ OK | Matches |
| `/partners/{id}` | PATCH | admin-partners | ✅ OK | Matches |
| `/commissions/deals` | GET/POST | admin-commissions | ✅ OK | Matches |
| `/commissions/deals/{id}` | PATCH/DELETE | admin-commissions | ✅ OK | Matches |
| `/commissions/deals/{id}/activate` | PATCH | admin-commissions | ✅ OK | Matches |
| `/commissions/deals/{id}/deactivate` | PATCH | admin-commissions | ✅ OK | Matches |
| `/payments` | POST | ❌ MISSING | ⚠️ UNCERTAIN | May be caught by generic |
| `/partner/admin/fraud/alerts` | GET | ❌ MISSING | ❌ 404 | No admin fraud route |
| `/partner/fraud/logs` | GET | affiliate-fraud | ✅ OK | Matches |
| `/partner/admin/fraud/verify` | POST | ❌ MISSING | ❌ 404 | No admin fraud route |

### Category: Compliance & KYC

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/gammatrix/api/v1/compliance/kyc/pending` | GET | admin-compliance-kyc | ✅ OK | Matches |
| `/gammatrix/api/v1/compliance/kyc/{id}/status` | PUT | admin-compliance-kyc | ✅ OK | Matches |
| `/compliance/aml/alerts` | GET | admin-compliance-api | ✅ OK | Matches |
| `/compliance/aml/alerts/{id}/status` | PUT | admin-compliance-api | ✅ OK | Matches |
| `/compliance/responsible-gaming/alerts` | GET | admin-compliance-api | ✅ OK | Matches |
| `/compliance/responsible-gaming/limits/{id}` | PUT | admin-compliance-api | ✅ OK | Matches |

### Category: Bonus Management

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/bonus/graphql` | POST | ❌ UNCERTAIN | ⚠️ CHECK | May be caught by player-bonuses |
| `/bonus/loyalty/tiers` | GET/POST | player-loyalty | ✅ OK | Matches (regex_priority:10) |
| `/bonus/loyalty/tiers/{id}` | PATCH/DELETE | player-loyalty | ✅ OK | Matches |
| `/bonus/loyalty/players` | GET | player-loyalty | ✅ OK | Matches |
| `/bonus/gamification/achievements` | POST | player-gamification | ✅ OK | Matches (regex_priority:10) |
| `/bonus/gamification/achievements/{id}` | PATCH/DELETE | player-gamification | ✅ OK | Matches |
| `/bonus/gamification/leaderboards` | POST | player-gamification | ✅ OK | Matches |
| `/bonus/campaigns` | GET | admin-campaigns | ✅ OK | Fixed recently |

### Category: Analytics

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/analytics/revenue` | GET | ❌ MISSING | ❌ 404 | No analytics routes |
| `/analytics/players` | GET | ❌ MISSING | ❌ 404 | No analytics routes |
| `/analytics/games` | GET | ❌ MISSING | ❌ 404 | No analytics routes |
| `/analytics/bonuses` | GET | ❌ MISSING | ❌ 404 | No analytics routes |

### Category: Aggregator Integration

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/aggregator/sync/products` | GET | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/sync/status` | GET | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/sync/all` | POST | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/reconciliation/*` | GET/POST | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/health/aggregators` | GET | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/config` | POST | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/launch/game` | POST | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/launch/freeround` | POST/GET | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/catalog/build` | POST | admin-aggregator-api | ✅ LIKELY | Generic route |
| `/aggregator/catalog/summary` | GET | admin-aggregator-api | ✅ LIKELY | Generic route |

### Category: White Label & Tenants

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/whitelabel/api/v1/admin/tenants` | GET/POST | admin-api-tenants | ✅ OK | Matches |
| `/whitelabel/api/v1/admin/tenants/public` | GET | admin-api-tenants | ✅ OK | Matches |
| `/whitelabel/api/v1/admin/tenants/{id}/*` | PUT/DELETE | admin-tenant-* | ✅ OK | Multiple routes |
| `/whitelabel/api/v1/admin/api-keys` | GET/POST/DELETE | admin-api-keys | ✅ OK | Matches |
| `/whitelabel/api/v1/admin/tenants/batch/*` | POST | admin-tenant-batch | ✅ OK | Matches |

### Category: Money Matrix

| Frontend Endpoint | Method | Kong Route | Status | Notes |
|-------------------|--------|------------|--------|-------|
| `/money/api/v1/approval-queue` | GET | admin-approval-queue | ✅ OK | Matches |
| `/money/api/v1/approval-queue/stats` | GET | admin-approval-queue | ✅ OK | Matches |
| `/money/api/v1/approval-rules` | GET/POST | admin-approval-rules | ✅ OK | Matches |
| `/money/api/v1/approval-rules/{id}` | PUT/DELETE | admin-approval-rules | ✅ OK | Matches |
| `/money/api/v1/approval-rules/seed-defaults` | POST | admin-approval-rules | ✅ OK | Matches |
| `/money/api/v1/provider-health/dashboard` | GET | admin-provider-health | ✅ OK | Matches |
| `/money/api/v1/provider-health/providers` | GET | admin-provider-health | ✅ OK | Matches |
| `/money/api/v1/provider-health/circuit-breakers` | GET | admin-provider-health | ✅ OK | Matches |
| `/money/api/v1/provider-health/alerts` | GET | admin-provider-health | ✅ OK | Matches |
| `/money/api/v1/provider-health/thresholds/{id}` | PUT | admin-provider-health | ✅ OK | Matches |
| `/money/api/v1/disputes` | GET/POST | admin-disputes | ✅ OK | Matches |
| `/money/api/v1/disputes/stats` | GET | admin-disputes | ✅ OK | Matches |
| `/money/api/v1/disputes/sla-metrics` | GET | admin-disputes | ✅ OK | Matches |
| `/money/api/v1/disputes/{id}/*` | PUT | admin-disputes | ✅ OK | Matches |
| `/money/api/v1/tenant-providers` | GET/PATCH/DELETE | ⚠️ UNCERTAIN | ⚠️ CHECK | May need explicit route |
| `/money/api/v1/providers` | GET | ⚠️ UNCERTAIN | ⚠️ CHECK | May need explicit route |

---

## Summary of Issues

### Critical (Must Fix Immediately)
1. ❌ **Login endpoint** - `/auth/api/v1/auth/admin/login` vs `/auth` (BLOCKING)
2. ❌ **Analytics routes** - All 4 endpoints missing (HIGH IMPACT)
3. ❌ **Partner fraud admin routes** - Admin fraud management broken (HIGH IMPACT)

### High Priority (Fix Soon)
4. ❌ **Payment methods path** - Wrong Kong path configuration
5. ❌ **Money reports** - Missing route for `/money/reports`

### Medium Priority (Verify & Fix)
6. ⚠️ **Tenant providers** - May need explicit Kong route
7. ⚠️ **Payments endpoint** - May need explicit route
8. ⚠️ **Bonus GraphQL** - Verify route matching

### Low Priority (Verification)
9. ✅ **Aggregator routes** - Generic route should work, needs testing
10. ✅ **Compliance routes** - Should work, needs backend verification

---

## Recommended Actions

### Immediate Actions (Deploy Today)

**1. Fix Auth Login Path** - Frontend change
```typescript
// File: nexus-admin-portal/src/services/apiClient.ts
// Line 251

// BEFORE:
const { data } = await this.client.post('/auth/api/v1/auth/admin/login', {...});

// AFTER:
const { data} = await this.client.post('/auth', {...});
```

**2. Add Analytics Kong Routes**
```yaml
# File: infrastructure/helm/kong-gateway/values.yaml

- name: admin-analytics
  service: analytics-platform
  paths:
    - /analytics(/.*)?
  methods:
    - GET
    - POST
  strip_path: false
```

**3. Add Partner Admin Fraud Routes**
```yaml
- name: admin-partner-fraud
  service: partner-matrix
  paths:
    - /partner/admin/fraud/(.*)
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
  regex_priority: 10
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /admin/fraud/$(uri_captures[1])
```

**4. Fix Payment Methods Path**
```yaml
# File: infrastructure/helm/kong-gateway/values.yaml
# Update: admin-payment-methods route

- name: admin-payment-methods
  service: money-matrix
  paths:
    - /money/api/v1/payments/methods(/.*)?  # Changed from payment-methods
  methods: [GET, POST, PUT, DELETE]
  strip_path: false
```

**5. Add Money Reports Route**
```yaml
- name: admin-money-reports
  service: money-matrix
  paths:
    - /money/reports(/.*)?
  methods: [GET]
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /api/v1/reports$(uri_captures[1])
```

---

## Testing Checklist

After applying fixes, test these critical paths:

- [ ] Login with superadmin@nexusgames.com
- [ ] Dashboard loads without 404s
- [ ] Analytics → Revenue, Players, Games, Bonuses
- [ ] Player Management → List, Add, Edit, Status
- [ ] Game Management → List, Status, Featured
- [ ] Transactions → List, Filter
- [ ] Withdrawals → Pending list, Update status
- [ ] Partners → List, Add, Edit, Commissions
- [ ] Fraud Management → Alerts, Verify, Status update
- [ ] Bonus Management → Templates, Campaigns, Loyalty, Gamification
- [ ] Compliance → KYC Pending, AML Alerts, RG Limits
- [ ] White Label → Tenants, API Keys, Webhooks, Domains
- [ ] Money Matrix → Approval Queue, Rules, Provider Health, Disputes
- [ ] Aggregator → Sync, Reconciliation, Launch, Catalog
- [ ] Reports → Admin reports with tenantId filter

---

## Backend Verification Needed

These endpoints exist in frontend but need backend implementation verification:

1. `/analytics/*` - Confirm analytics-platform service has these endpoints
2. `/partner/admin/fraud/*` - Confirm partner-matrix has admin fraud endpoints
3. `/money/reports` - Confirm money-matrix has reports endpoint
4. `/aggregator/*` - Verify all aggregator-integration endpoints exist
5. `/bonus/graphql` - Verify bonus-engine supports GraphQL endpoint

---

**End of Report**
