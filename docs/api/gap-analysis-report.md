---
title: Kong API Gateway Gap Analysis Report
version: 1.0.0
generated: 2025-01-13
scope: Frontend → Kong → Backend Route Analysis
---

# Kong API Gateway Gap Analysis Report

This report identifies gaps between Frontend API calls, Kong routes, and Backend endpoints.

---

## Executive Summary

| Category | Count |
|----------|-------|
| Services Documented | 11 |
| Services Actually Exist | 11 (casino-engine is monorepo) |
| Kong Routes Configured | 77 |
| Backend Endpoints Scanned | ~895 |
| Critical Gaps Found | 1 (analytics-platform no endpoints) |
| Missing Kong Routes | 50+ endpoints |
| Documentation Mismatches | 5 |

---

## 1. Service Location Clarifications

### casino-engine Monorepo Services

The following services exist under `agents/casino-engine/services/`:

| Service | Path | Endpoints | Status |
|---------|------|-----------|--------|
| **game-catalog** | `casino-engine/services/game-catalog/` | 22 | Active |
| **aggregator-integration** | `casino-engine/services/aggregator-integration/` | 48 | Active |
| session-service | `casino-engine/services/session-service/` | 3 | Active |
| free-rounds | `casino-engine/services/free-rounds/` | 3 | Active |
| provider-integration | `casino-engine/services/provider-integration/` | 16 | Active |
| content-service | `casino-engine/services/content-service/` | 2 | Health only |
| lobby-service | `casino-engine/services/lobby-service/` | 2 | Health only |

**Note**: Kong routes point to `game-catalog-nexusgames-service` and `aggregator-integration-nexusgames-service`. Verify these K8s services exist and route to the casino-engine pods correctly.

### analytics-platform
- **Status**: Directory EXISTS but NO HTTP controllers found
- **Kong Routes Pointing Here**: 1 (`admin-analytics`)
- **Impact**: Analytics API will return 404
- **Resolution**: Implement analytics API endpoints

---

## 2. Backend Services Inventory

### Services WITH HTTP Endpoints

| Service | Endpoint Count | Status |
|---------|---------------|--------|
| auth-service | 73 | Active |
| gammatrix-core | 139+ | Active |
| money-matrix | 170+ | Active |
| bonus-engine | 63 | Active |
| partner-matrix | 184 | Active |
| white-label-engine | 94 | Active |
| compliance-engine | 54 | Active |
| notification-gateway | 22 | Active |
| **casino-engine/game-catalog** | 22 | Active |
| **casino-engine/aggregator-integration** | 48 | Active |
| casino-engine/session-service | 3 | Active |
| casino-engine/free-rounds | 3 | Active |
| casino-engine/provider-integration | 16 | Active |
| **Total** | **~895** | |

### Services WITHOUT HTTP Endpoints

| Service | Status |
|---------|--------|
| analytics-platform | Directory exists, no controllers |
| casino-engine/content-service | Health endpoints only |
| casino-engine/lobby-service | Health endpoints only |

---

## 3. Documentation vs Kong Config Mismatches

### 3.1 Service Routing Errors

| Route | Doc Says | Kong Routes To | Correct Service | Action |
|-------|----------|---------------|-----------------|--------|
| `player-notifications` | bonus-engine | notification-gateway | notification-gateway | Fix doc |
| `affiliate-tenants` | white-label-engine | partner-matrix | white-label-engine | Fix Kong |
| `admin-compliance-kyc` | gammatrix-core | compliance-engine | compliance-engine | Fix doc |

### 3.2 Transform Path Mismatches (Kong adds /api/v1/ prefix)

Several Kong routes transform to `/api/v1/...` but documentation shows without prefix:

| Kong Route | Kong Transform | Doc Shows |
|------------|---------------|-----------|
| affiliate-dashboard | `/api/v1/partners/dashboard/...` | `/partners/dashboard/...` |
| affiliate-campaigns | `/api/v1/campaigns/...` | `/campaigns/...` |
| affiliate-commissions | `/api/v1/commissions/...` | `/commissions/...` |
| affiliate-payouts | `/api/v1/payouts/...` | `/payouts/...` |
| affiliate-reports | `/api/v1/reports/...` | `/reports/...` |
| affiliate-analytics | `/api/v1/analytics/...` | `/analytics/...` |
| affiliate-marketing | `/api/v1/marketing/...` | `/marketing/...` |
| affiliate-fraud | `/api/v1/fraud/...` | `/fraud/...` |
| affiliate-tenants | `/api/v1/tenants/...` | `/api/v1/tenants/...` |
| affiliate-self-service | `/api/v1/affiliates/...` | `/affiliates/...` |
| affiliate-tracking | `/api/v1/tracking/...` | `/tracking/...` |

**Action**: Update documentation to reflect actual Kong transforms

---

## 4. Missing Kong Routes (Backend Exists, No Kong Route)

### 4.1 partner-matrix - Missing Routes

#### Communication Module
```
Backend: /api/v1/communication/...
Endpoints:
- POST /messages
- GET /messages/:affiliateId
- PATCH /messages/:id/read
- POST /notifications
- GET /notifications/:affiliateId
- PATCH /notifications/:id/read
- PATCH /notifications/:affiliateId/read-all
```

#### Agent System
```
Backend: /api/v1/agents/...
Endpoints:
- POST /
- GET /
- GET /:id
- GET /:id/hierarchy
- GET /:id/performance/:period
- POST /:id/credit/allocate
- POST /:id/credit/release
- PATCH /:id/credit/limit
- POST /:id/credit/cascade
- POST /credit/transfer
- GET /:id/credit/summary
- POST /:id/credit/settlement
```

#### Payment Processing
```
Backend: /api/v1/payments/...
Endpoints:
- POST /
- PATCH /:id/process
- PATCH /:id/complete
- GET /affiliate/:affiliateId
- GET /history/:affiliateId
```

#### Postback System
```
Backend: /api/v1/postback/...
Endpoints:
- GET /config
- PUT /config
- POST /test
- GET /logs
- GET /stats

Admin Postback:
- GET /overview
- GET /logs
- GET /failed
- PUT /affiliates/:affiliateId/config
- DELETE /affiliates/:affiliateId/config
- GET /affiliates/:affiliateId/stats
```

#### Integration Module
```
Backend: /api/v1/integration/...
Endpoints:
- POST /player-registration
- POST /player-activity
```

#### Internal APIs (service-to-service)
```
Backend: /internal/...
Endpoints:
- POST /affiliates
- GET /affiliates/:affiliateId
- GET /affiliates/:affiliateId/claims
- GET /health
```

### 4.2 white-label-engine - Missing Routes

#### Billing Module
```
Backend: /api/v1/billing/...
Endpoints:
- GET /plan
- PUT /plan
- GET /subscription
- POST /subscription
- POST /subscription/upgrade
- POST /subscription/cancel
- GET /invoices
- POST /invoices/generate
- GET /usage
- POST /usage/record
```

#### Onboarding Module
```
Backend: /api/v1/onboarding/...
Endpoints:
- POST /start
- POST /:tenantId/verify-email
- POST /:tenantId/branding
- POST /:tenantId/payment
- POST /:tenantId/skip-payment
- POST /:tenantId/complete
- GET /:tenantId/status
```

#### Provisioning Module
```
Backend: /api/v1/provisioning/...
Endpoints:
- POST /:tenantId
- GET /:tenantId/status
```

### 4.3 compliance-engine - Missing Granular Routes

Currently only has catch-all `/compliance/.*` route. Missing specific routes for:

#### AML Module
```
Backend: /aml/...
Endpoints:
- POST /evaluate
- GET /alerts
- GET /alerts/statistics
- GET /alerts/:id
- PUT /alerts/:id/status
- PUT /alerts/:id/assign
- POST /screening/player
- POST /screening/pep
- POST /screening/sanctions
- GET /screening/player/:playerId
- PUT /screening/:id/status
- POST /sof/check-required
- POST /sof/request
- POST /sof/:id/declaration
- POST /sof/:id/document
- PUT /sof/:id/review
- GET /sof/player/:playerId
- GET /sof/pending
- GET /sof/:id
- POST /sof/can-transact
```

#### KYC Module
```
Backend: /kyc/...
Endpoints:
- POST /initialize
- POST /:id/document
- GET /verifications
- GET /verifications/pending-deadline
- GET /:id
- GET /:id/sync
- PUT /:id/review
- GET /player/:playerId
- GET /player/:playerId/verified
- POST /webhook/:provider
```

#### Responsible Gaming Module
```
Backend: /responsible-gaming/...
Endpoints:
- GET /status/:playerId
- GET /can-play/:playerId
- GET /limits/:playerId
- POST /limits
- PUT /limits/:playerId/:limitType
- DELETE /limits/:playerId/:limitType
- POST /limits/check-deposit
- POST /limits/record-deposit
- POST /cooling-off
- POST /self-exclusion
- POST /self-exclusion/acknowledge
- GET /exclusions/:playerId
- GET /exclusions/:playerId/active
- POST /gamstop/check
- GET /gamstop/blocked/:playerId
- GET /gamstop/required/:jurisdiction
```

### 4.4 notification-gateway - Missing Routes

#### Verification Module
```
Backend: /verification/...
Endpoints:
- POST /send
- POST /verify
- POST /resend
- DELETE /:contact/:purpose
- GET /contacts
- GET /check/:contact
- DELETE /contacts/:contact
- POST /contacts/:contact/primary
```

#### Consent Module
```
Backend: /consent/...
Endpoints:
- GET /player/:playerId
- GET /player/:playerId/history
- POST /player/:playerId
- POST /player/:playerId/withdraw-all
```

---

## 5. Kong Routes Without Backend Implementation

These routes exist in Kong but may not have corresponding backend endpoints:

| Route | Service | Issue |
|-------|---------|-------|
| `/analytics/*` | analytics-platform | No API controllers implemented |

**Note**: game-catalog and aggregator-integration routes should work - services exist under `casino-engine/services/`. Verify K8s service discovery is configured correctly.

---

## 6. Recommended Actions

### Priority 1 - Critical (Blocking)

1. **Verify K8s Service Discovery for casino-engine**
   - game-catalog and aggregator-integration exist under `casino-engine/services/`
   - Verify these K8s services exist and route correctly:
     - `game-catalog-nexusgames-service.applications.svc.cluster.local:3000`
     - `aggregator-integration-nexusgames-service.applications.svc.cluster.local:3000`
   - If using single casino-engine deployment, update Kong service URLs

2. **Implement analytics-platform API**
   - Directory exists but has no HTTP controllers
   - Kong route `admin-analytics` will return 404
   - Add API endpoints or remove route

3. **Fix affiliate-tenants Route**
   - Current: Routes to partner-matrix
   - Should: Route to white-label-engine
   ```yaml
   - name: affiliate-tenants
     service: white-label-engine  # Not partner-matrix
     paths: ["/partner/tenants/(.*)"]
   ```

### Priority 2 - High (Functionality)

3. **Add Missing Kong Routes for Active Features**
   - Partner-matrix: Agent system, Communication, Postback
   - White-label-engine: Billing, Onboarding, Provisioning
   - Notification-gateway: Verification, Consent

4. **Update Documentation**
   - Fix notifications service reference (bonus-engine → notification-gateway)
   - Fix compliance-kyc service reference (gammatrix-core → compliance-engine)
   - Add /api/v1/ prefix to affiliate route transforms

### Priority 3 - Medium (Compliance)

5. **Add Granular Compliance Routes**
   - Replace catch-all `/compliance/.*` with specific AML, KYC, RG routes
   - Enables per-endpoint rate limiting and access control

---

## 7. Route Coverage Matrix

### Player Portal Routes

| Feature | Frontend | Kong | Backend | Status |
|---------|----------|------|---------|--------|
| Auth (login/register) | Yes | Yes | Yes | OK |
| Profile | Yes | Yes | Yes | OK |
| Wallet | Yes | Yes | Yes | OK |
| Transactions | Yes | Yes | Yes | OK |
| Betting | Yes | Yes | Yes | OK |
| Referrals | Yes | Yes | Yes | OK |
| Bonuses | Yes | Yes | Yes | OK |
| Loyalty/Gamification | Yes | Yes | Yes | OK |
| Notifications | Yes | Yes | Yes | OK |
| Payments | Yes | Yes | Yes | OK |
| Casino Games | Yes | Yes | Yes (casino-engine) | OK |
| Game Launch | Yes | Yes | Yes (casino-engine) | OK |

### Affiliate Portal Routes

| Feature | Frontend | Kong | Backend | Status |
|---------|----------|------|---------|--------|
| Auth | Yes | Yes | Yes | OK |
| Dashboard | Yes | Yes | Yes | OK |
| Analytics | Yes | Yes | Yes | OK |
| Commissions | Yes | Yes | Yes | OK |
| Payouts | Yes | Yes | Yes | OK |
| Reports | Yes | Yes | Yes | OK |
| Marketing | Yes | Yes | Yes | OK |
| Tracking | Yes | Yes | Yes | OK |
| Fraud | Yes | Yes | Yes | OK |
| Tiers | Yes | Yes | Yes | OK |
| Tenants | Yes | Yes | **Wrong** | MISCONFIGURED |
| Agent System | No | No | Yes | UNEXPOSED |
| Postback | No | No | Yes | UNEXPOSED |

### Admin Portal Routes

| Feature | Frontend | Kong | Backend | Status |
|---------|----------|------|---------|--------|
| Auth | Yes | Yes | Yes | OK |
| Roles | Yes | Yes | Yes | OK |
| Players | Yes | Yes | Yes | OK |
| Wallets | Yes | Yes | Yes | OK |
| Transactions | Yes | Yes | Yes | OK |
| Partners | Yes | Yes | Yes | OK |
| Withdrawals | Yes | Yes | Yes | OK |
| Bonuses/Campaigns | Yes | Yes | Yes | OK |
| Disputes | Yes | Yes | Yes | OK |
| Provider Health | Yes | Yes | Yes | OK |
| Approval Queue | Yes | Yes | Yes | OK |
| Tenants | Yes | Yes | Yes | OK |
| Games | Yes | Yes | Yes (casino-engine) | OK |
| **Analytics** | Yes | Yes | **NO** | NO ENDPOINTS |
| Compliance | Yes | Yes | Yes | OK |

---

## 8. Appendix: Backend Endpoint Counts by Controller

### auth-service (73 endpoints)
- Auth: login, register, logout, refresh, password management
- Roles: CRUD operations
- KYC integration
- MFA (TOTP, OTP)
- OAuth2 providers
- Internal/service-to-service APIs

### gammatrix-core (139+ endpoints)
- Players: CRUD, status, verification
- Wallets: balance, transactions, reserves
- Betting: rounds, stats, history
- Bonus proxy (forwards to bonus-engine)
- Responsible gaming integration
- KYC compliance integration
- Internal wallet operations

### money-matrix (170+ endpoints)
- Payments: deposit, withdrawal, methods
- Disputes: management, resolution
- AML: screening, alerts
- Reconciliation: reports, settlements
- Provider health monitoring
- Admin approval workflows
- Transaction reports

### bonus-engine (63 endpoints)
- Bonus templates: CRUD
- Player bonuses: claim, forfeit
- Campaigns: management
- Gamification: achievements, progress
- Loyalty: tiers, points
- Wagering: requirements, tracking
- GraphQL endpoint

### partner-matrix (184 endpoints)
- Auth: affiliate login/register
- Affiliates: CRUD, KYC, hierarchy
- Commissions: deals, calculations
- Payouts: requests, processing
- Marketing: materials, links
- Tracking: clicks, impressions
- Fraud: alerts, verification
- Reporting: dashboard, analytics
- Agents: credit system
- Postback: configuration, logs
- Tiers: management

### white-label-engine (94 endpoints)
- Tenants: CRUD, config, branding
- Domains: management, SSL, verification
- Webhooks: config, testing, logs
- API keys: generation, revocation
- Billing: plans, subscriptions, invoices
- Onboarding: workflow
- Provisioning: deployment
- Admin: dashboard, batch operations

### compliance-engine (54 endpoints)
- AML: evaluation, alerts, screening
- KYC: initialization, documents, review
- Responsible Gaming: limits, exclusions
- GAMSTOP: integration

### notification-gateway (22 endpoints)
- Notifications: CRUD, read status
- Consent: preferences, history
- Verification: email/SMS codes
- Health: liveness, readiness

### casino-engine/game-catalog (22 endpoints)
- Games: list, featured, new, popular, by provider, by category, by id, status, featured flag, by slug, launch
- Categories: list, root, by id, by slug, by parent
- Providers: list, stats, by id, by code
- Recommendations: player, similar, trending

### casino-engine/aggregator-integration (48 endpoints)
- Launch: game, super-lobby, product, history, freeround ops, betscales, wagering
- Free-rounds: list, player, by id, create, bulk, cancel, stats
- Sync: products, status, by product, all, preview, mapping
- Reconciliation: run, resolve, unreconciled, stats, scheduler
- Callback: balance, withdraw, deposit, pushbetdata (seamless wallet)
- Catalog: jobs, build, summary

### casino-engine/provider-integration (16 endpoints)
- Wallet: balance, debit, credit, refund
- RNG: random-number, random-float, random-bytes, shuffle, generate-seed, audit-logs
- Reconciliation: run, stats, unreconciled, manual, round ops

### casino-engine/session-service (3 endpoints)
- Sessions: launch, get, end

### casino-engine/free-rounds (3 endpoints)
- Allocations: create, player list, use

---

*Report generated: 2025-01-13*
*Source: Microservice controller scanning + Kong config analysis*
