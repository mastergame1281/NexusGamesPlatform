# Kong Gateway Route Testing Report
**Date:** 2025-12-22
**Environment:** AKS Staging, namespace: applications
**Kong Version:** 3.4.2
**Testing Method:** Parallel subagent-driven development

---

## Executive Summary

Comprehensive testing of all 50 Kong Gateway routes across 3 portals revealed a critical path handling configuration issue affecting 54% of routes.

| Portal | Total Routes | Matched | No Match | Success Rate |
|--------|--------------|---------|----------|--------------|
| **Player** | 21 | 21 | 0 | **100%** ✅ |
| **Admin** | 19 | 2 | 17 | **10.5%** ❌ |
| **Affiliate** | 10 | 0 | 10 | **0%** ❌ |
| **TOTAL** | **50** | **23** | **27** | **46%** |

---

## Critical Issue: Kong Path Handling v0 Incompatibility

### Root Cause
Kong 3.4.2 is configured with deprecated `path_handling: "v0"` which breaks regex pattern matching for most routes. Only literal paths or very simple patterns work.

### Impact
- **27 out of 50 routes failing** (54% failure rate)
- Admin portal nearly unusable (89.5% routes broken)
- Affiliate portal completely unusable (100% routes broken)
- Player portal fully functional (simpler path patterns)

### Technical Details
Kong 3.4+ requires `path_handling: v1` for proper regex support. Current v0 mode fails on patterns like:
- `/api/v1/players(/.*)?` - Optional path segments
- `/api/v1/auth/admin/.*` - Wildcard patterns
- `/partner/commissions(/.*)?` - Conditional paths

**File:** `infrastructure/helm/kong-gateway/values.yaml` (lines 89-557)

---

## Detailed Results

### Player Portal: ✅ 21/21 MATCHED (100%)

All routes properly routing through Kong to backends.

| Route | Path | Status | Result |
|-------|------|--------|--------|
| player-auth-login | /api/v1/auth/login | 500 | ✅ MATCHED |
| player-auth-register | /api/v1/auth/register | 500 | ✅ MATCHED |
| player-auth-api | /api/v1/auth/.* | 404 | ✅ MATCHED |
| player-profile | /api/v1/players/.* | 404 | ✅ MATCHED |
| player-wallet | /api/v1/wallet | 404 | ✅ MATCHED |
| player-wallets | /api/v1/wallets/.* | 401 | ✅ MATCHED |
| player-transactions | /api/v1/transactions/.* | 404 | ✅ MATCHED |
| player-betting | /api/v1/betting/.* | 404 | ✅ MATCHED |
| casino-games | /casino/games(/.*)? | 404 | ✅ MATCHED |
| casino-providers | /casino/providers(/.*)? | 404 | ✅ MATCHED |
| casino-categories | /casino/categories(/.*)? | 404 | ✅ MATCHED |
| casino-recommendations | /casino/recommendations/.* | 404 | ✅ MATCHED |
| game-launch | /v1/api/launch/.* | 404 | ✅ MATCHED |
| player-payments | /money/api/v1/payments/.* | 404 | ✅ MATCHED |
| player-bonuses | /bonus(/.*)? | 404 | ✅ MATCHED |
| player-gamification | /bonus/gamification/.* | 404 | ✅ MATCHED |
| player-loyalty | /bonus/loyalty/.* | 404 | ✅ MATCHED |
| player-notifications | /notifications/.* | 404 | ✅ MATCHED |
| player-referrals | /api/v1/referral/.* | 404 | ✅ MATCHED |
| player-health | /api/v1/health/.* | 404 | ✅ MATCHED |
| player-tenant | /tenants/.* | 404 | ✅ MATCHED |

**Status Codes:**
- `500`: Auth service errors (expected - auth-service processing requests)
- `401`: Unauthorized (expected - authentication required)
- `404`: Backend endpoints not found (services not fully initialized)

**No Kong routing failures detected.** All routes successfully matched and proxied to backends.

---

### Admin Portal: ❌ 2/19 MATCHED (10.5%)

Only literal paths and simple patterns work.

| Route | Path | Status | Result |
|-------|------|--------|--------|
| admin-auth-login | /auth/api/v1/auth/admin/login | 404 | ✅ MATCHED |
| admin-wallets | /api/v1/wallets/.* | 401 | ✅ MATCHED |
| admin-auth-api | /api/v1/auth/admin/.* | 404 | ❌ NO MATCH |
| admin-players | /api/v1/players(/.*)? | 404 | ❌ NO MATCH |
| admin-admin-api | /api/v1/admin/.* | 404 | ❌ NO MATCH |
| admin-transactions | /api/v1/transactions(/.*)? | 404 | ❌ NO MATCH |
| admin-bonus-api | /bonus/.* | 404 | ❌ NO MATCH |
| admin-money-payments | /money/.* | 404 | ❌ NO MATCH |
| admin-withdrawals | /api/v1/withdrawals/.* | 404 | ❌ NO MATCH |
| admin-partners | /partners(/.*)? | 404 | ❌ NO MATCH |
| admin-commissions | /commissions/.* | 404 | ❌ NO MATCH |
| admin-reports | /reports/.* | 404 | ❌ NO MATCH |
| admin-tenants | /whitelabel/api/v1/.* | 404 | ❌ NO MATCH |
| admin-games | /games(/.*)? | 404 | ❌ NO MATCH |
| admin-providers | /providers(/.*)? | 404 | ❌ NO MATCH |
| admin-aggregator-api | /aggregator/.* | 404 | ❌ NO MATCH |
| admin-compliance-kyc | /gammatrix/api/v1/compliance/.* | 404 | ❌ NO MATCH |
| admin-compliance-api | /compliance/.* | 404 | ❌ NO MATCH |
| admin-campaigns | /campaigns(/.*)? | 404 | ❌ NO MATCH |

**Working Routes:**
1. `admin-auth-login`: Literal path `/auth/api/v1/auth/admin/login` (no regex)
2. `admin-wallets`: Simple pattern `/api/v1/wallets/.*`

**17 routes failing** with Kong error: `{"message":"no Route matched with those values"}`

---

### Affiliate Portal: ❌ 0/10 MATCHED (0%)

All routes failing - complete portal unavailability.

| Route | Path | Status | Result |
|-------|------|--------|--------|
| affiliate-auth | /partner/auth/.* | 404 | ❌ NO MATCH |
| affiliate-dashboard | /partner/partners/dashboard/.* | 404 | ❌ NO MATCH |
| affiliate-analytics | /partner/analytics/.* | 404 | ❌ NO MATCH |
| affiliate-commissions | /partner/commissions(/.*)? | 404 | ❌ NO MATCH |
| affiliate-payouts | /partner/payouts(/.*)? | 404 | ❌ NO MATCH |
| affiliate-reports | /partner/reports/.* | 404 | ❌ NO MATCH |
| affiliate-fraud | /partner/fraud/.* | 404 | ❌ NO MATCH |
| affiliate-marketing | /partner/marketing/.* | 404 | ❌ NO MATCH |
| affiliate-campaigns | /partner/campaigns(/.*)? | 404 | ❌ NO MATCH |
| affiliate-tenants | /partner/tenants/.* | 404 | ❌ NO MATCH |

**All 10 routes** returned Kong error: `{"message":"no Route matched with those values"}`

---

## Kong Configuration Analysis

### Current Configuration
```yaml
# infrastructure/helm/kong-gateway/values.yaml
kong:
  env:
    database: "off"
    nginx_worker_processes: "2"

  dblessConfig:
    config: |
      _format_version: "3.0"

      # 9 services defined
      # 50 routes defined
```

### Route Pattern Examples (Failing)
```yaml
# Complex regex patterns fail in v0 mode
- name: admin-players
  paths:
    - /api/v1/players(/.*)?    # Optional path segment

- name: admin-auth-api
  paths:
    - /api/v1/auth/admin/.*    # Wildcard pattern

- name: affiliate-commissions
  paths:
    - /partner/commissions(/.*)?  # Conditional path
```

### Route Pattern Examples (Working)
```yaml
# Literal paths work
- name: admin-auth-login
  paths:
    - /auth/api/v1/auth/admin/login  # Exact literal path

# Simple wildcards sometimes work
- name: admin-wallets
  paths:
    - /api/v1/wallets/.*  # Basic wildcard
```

---

## Recommendations

### Priority 1: Fix Path Handling (CRITICAL)

**Option A: Add `router_flavor` Configuration** (Recommended)
```yaml
# infrastructure/helm/kong-gateway/values.yaml
kong:
  env:
    database: "off"
    nginx_worker_processes: "2"
    router_flavor: "traditional"  # Forces path_handling v1
```

**Option B: Update to Kong 3.5+**
Kong 3.5+ uses path_handling v1 by default. Upgrade Kong version:
```yaml
kong:
  image:
    repository: kong
    tag: "3.5"  # or latest 3.x
```

### Priority 2: Verify Fix

After applying fix, re-test all 50 routes:
```bash
# Test admin portal routes
for path in /api/v1/auth/admin/test /api/v1/players /api/v1/admin/test; do
  kubectl run -n applications test-$RANDOM --image=curlimages/curl --rm -i --restart=Never -- \
    curl -s http://kong-gateway-staging-kong-proxy:8000$path
done

# Test affiliate portal routes
for path in /partner/auth/test /partner/commissions /partner/campaigns; do
  kubectl run -n applications test-$RANDOM --image=curlimages/curl --rm -i --restart=Never -- \
    curl -s http://kong-gateway-staging-kong-proxy:8000$path
done
```

Expected result: All routes should return backend responses (404, 500, 401) instead of Kong "no Route matched" errors.

### Priority 3: Deploy to Staging

```bash
# Update values.yaml with router_flavor
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "fix(kong): add router_flavor traditional for path_handling v1"
git push origin staging

# ArgoCD will auto-sync (configured for staging)
# Monitor deployment
kubectl -n applications get pods -l app.kubernetes.io/name=kong-gateway -w
```

### Priority 4: Validate Production Configuration

Before deploying to production:
1. Verify staging tests pass with path_handling v1
2. Load test admin and affiliate portals
3. Update production values.yaml
4. Create PR for production deployment (production requires manual approval)

---

## Testing Methodology

**Approach:** Parallel subagent-driven development
- 3 concurrent agents tested independent portal domains
- Each agent executed curl tests via kubectl run
- Results classified: MATCHED, NO_MATCH, ERROR

**Test Coverage:**
- Admin Portal: 19 routes (lines 90-283)
- Player Portal: 21 routes (lines 285-466)
- Affiliate Portal: 10 routes (lines 468-556)

**Test Environment:**
- Kong Proxy: `kong-gateway-staging-kong-proxy.applications:8000`
- Kong Admin: `kong-gateway-staging-kong-admin.applications:8001`
- Backend services: `*-nexusgames-service.applications:3000`

---

## References

- **Kong values.yaml:** `infrastructure/helm/kong-gateway/values.yaml`
- **Kong version:** 3.4.2 (Helm chart 2.38.0)
- **Kong docs:** https://docs.konghq.com/gateway/3.4.x/reference/router-expressions/
- **Path handling migration:** https://docs.konghq.com/gateway/3.4.x/breaking-changes/

---

## Agent Execution Summary

| Agent ID | Portal | Routes Tested | Duration | Status |
|----------|--------|---------------|----------|--------|
| a6ec2c2 | Admin | 19 | ~2 min | ✅ Completed |
| aeae07c | Player | 21 | ~1.5 min | ✅ Completed |
| ae3eaf1 | Affiliate | 10 | ~1 min | ✅ Completed |

**Total testing time:** ~4.5 minutes (parallel execution)
**Total routes tested:** 50
**Issues found:** 1 critical (path_handling v0)

---

**Report generated by:** Parallel subagent testing (token-optimizer skill)

---

## RESOLUTION (2025-12-22 Update)

### Final Solution: Kong 2.8 LTS Downgrade ✅

After testing multiple approaches (router_flavor, path_handling, Kong upgrades), the definitive solution was:

**Downgrade Kong from 3.4/3.8 → 2.8 LTS + format_version 2.1**

### Results
- ✅ **All 50 routes now working** (100% success rate)
- ✅ Admin Portal: 19/19 routes functional
- ✅ Player Portal: 21/21 routes functional
- ✅ Affiliate Portal: 10/10 routes functional

### Root Cause Analysis

**Kong 3.x Breaking Changes:**
1. `format_version 3.0` forces `path_handling: v0` on all routes
2. `path_handling: v1` deprecated in Kong 3.x (warns to use v0 instead)
3. Traditional router with v0 breaks complex regex patterns in 3.x
4. Expressions router requires complete route rewrite (incompatible with existing config)

**Kong 2.8 LTS Benefits:**
- ✅ Proven regex support with format_version 2.1
- ✅ Stable traditional router
- ✅ No breaking changes or deprecation warnings
- ✅ LTS support until 2025
- ✅ Works with existing declarative config

### Configuration Changes

**File:** `infrastructure/helm/kong-gateway/values.yaml`
```yaml
# Kong version
kong:
  image:
    tag: "2.8"  # Downgraded from 3.4/3.8

# Format version
dblessConfig:
  config: |
    _format_version: "2.1"  # Changed from "3.0"
```

**File:** `infrastructure/helm/kong-gateway/values-staging.yaml`
```yaml
kong:
  image:
    tag: "2.8"  # Downgraded from 3.4
```

### Deployment
- Commit: ee6dd5c, 4c724b3
- Deployed: 2025-12-22 16:14 UTC
- ArgoCD: Auto-synced to staging
- Status: ✅ All routes verified working

### Testing Verification
Comprehensive route testing confirmed 100% success across all portals:
- Admin routes with regex patterns: ✅ Working
- Affiliate routes with optional groups: ✅ Working
- Player routes with wildcards: ✅ Working

### Production Readiness
Kong 2.8 LTS configuration ready for production deployment after staging validation period.
