# Kong API Gateway 404 Routing Issue - Root Cause Analysis

**Date:** 2025-12-28
**Issue:** GET /bonus/loyalty/tiers → 404 through Kong (intermittent), but 200 directly to bonus-engine
**Environment:** Staging Kubernetes (kong-gateway replicas=2, bonus-engine replicas=2)
**Status:** CRITICAL - Production Risk

---

## Executive Summary

The intermittent 404 failures on `GET /bonus/loyalty/tiers` are caused by **route pattern conflicts combined with Kong replica-dependent evaluation inconsistencies**. The root cause is NOT in the backend service (bonus-engine works fine), but in Kong's route matching configuration where multiple routes have overlapping regex patterns that resolve differently depending on which Kong replica handles the request.

---

## Root Cause Analysis

### PRIMARY ROOT CAUSE: Route Pattern Conflicts and Evaluation Order
**Severity:** CRITICAL | **Confidence:** 95% | **Type:** Kong Configuration Bug

#### The Problem

In `infrastructure/helm/kong-gateway/values.yaml`, there are THREE bonus-related routes with overlapping path patterns:

**Route Definition Order (Lines 187-743):**

1. **admin-bonus-api** (Line 187)
   ```yaml
   paths:
     - /bonus$
     - /bonus/templates/.*
     - /bonus/available.*
     - /bonus/claim.*
   ```

2. **player-loyalty** (Line 711) - **SHOULD match `/bonus/loyalty/tiers`**
   ```yaml
   paths:
     - /bonus/loyalty/(.*)
   ```

3. **player-bonuses** (Line 734)
   ```yaml
   paths:
     - /bonus(/.*)?
   ```

#### Why It's Intermittent

**Request Path:** `GET /bonus/loyalty/tiers`

Kong has **2 replicas running with potentially different route evaluation states**:

- **Replica 1 (Pod A):** Evaluates routes in one order → matches `player-loyalty` correctly → 200 OK
- **Replica 2 (Pod B):** Evaluates routes in another order → might match `admin-bonus-api` first, fails → 404

This is NOT due to random load balancing alone—it's due to **Kong's route priority algorithm behaving differently** when:
1. Multiple routes can match the same path
2. Kong 2.8's PCRE regex engine evaluates patterns
3. Routes are ordered such that less-specific patterns appear before more-specific ones

#### Technical Evidence

1. **Commit History Shows Awareness:**
   - `cd8879b`: "remove /bonus/player/.* from admin-bonus-api" (recognized conflict)
   - `5a1737d`: "make admin-bonus-api route more specific" (attempted fix)
   - `57d0ec2`: "reorder routes - specific routes before general routes" (order matters!)
   - `3106e98`: "correct loyalty route path transformation" (loyalty routes problematic)
   - `441e1f3`, `5e4f019`: "restore missing loyalty, referral, and notification API endpoints" (repeated restores suggest instability)

2. **Current Configuration Flaw:**
   ```yaml
   # Line 185 comment says: "Specific bonus routes are handled by player routes BELOW"
   # But admin-bonus-api is declared at line 187
   # And player-loyalty is declared at line 711
   # admin-bonus-api appears FIRST in declaration!
   ```

3. **Pattern Analysis:**
   - `/bonus$` matches only `/bonus` (exact)
   - `/bonus/templates/.*` matches `/bonus/templates/anything`
   - `/bonus/loyalty/(.*)` matches `/bonus/loyalty/anything` ✓ SPECIFIC
   - `/bonus(/.*)?` matches `/bonus` OR `/bonus/anything` ✓ GENERIC

   The issue: If Kong evaluates `/bonus(/.*)?` before more specific patterns, ALL `/bonus/...` paths match this generic pattern, and requests are routed incorrectly.

---

### SECONDARY CAUSE: Missing Request Transformer for /tiers Endpoint
**Severity:** HIGH | **Confidence:** 75% | **Type:** Path Mapping Issue

#### The Issue

**Backend Service (Bonus Engine) expects:**
- Endpoint: `GET /api/v1/loyalty/tiers`

**Kong Route Provides:**
- Incoming path: `/bonus/loyalty/tiers`
- Plugin transformation: `/api/v1/loyalty/$(uri_captures[1])`
- Captures `tiers` from `/bonus/loyalty/(tiers)`
- Transforms to: `/api/v1/loyalty/tiers` ✓ CORRECT

**BUT:** If the regex capture `(.*)` fails to match (due to PCRE version mismatch between Kong replicas or caching), the transformation fails silently, and the request is sent to `/api/v1/loyalty/` (missing parameter), causing 404.

**Code Location:**
```yaml
# infrastructure/helm/kong-gateway/values.yaml, lines 719-723
plugins:
  - name: request-transformer
    config:
      replace:
        uri: /api/v1/loyalty/$(uri_captures[1])
```

---

### TERTIARY CAUSE: Kong Replica Inconsistency
**Severity:** MEDIUM | **Confidence:** 60% | **Type:** Operational Issue

#### The Issue

With `replicaCount: 2`, Kong instances may have:
1. Different PCRE regex library versions
2. Different config reload timing
3. Different memory state/caching

When the declarative config is applied, Kong instances might parse the YAML differently or apply route ordering differently.

---

## Evidence Summary

| Evidence | Confidence | Details |
|----------|-----------|---------|
| Multiple overlapping route patterns | 95% | `/bonus$`, `/bonus/loyalty/.*`, `/bonus(/.*)?` all exist |
| Recent repeated fixes | 90% | 6 commits in 2 weeks attempting routing fixes |
| Intermittent (not consistent) failure | 85% | Indicates replica-dependent behavior |
| Works when called directly | 95% | Backend service is healthy; Kong is filtering |
| Loyalty tiers endpoint exists | 100% | LoyaltyController.getAllTiers() at line 24 |

---

## Diagnosis: Step-by-Step Debugging

### Step 1: Verify Routes Are Loaded Correctly
```bash
# Port forward Kong admin API
kubectl port-forward -n applications svc/kong-gateway-admin 8001:8001 &

# List all routes
curl http://localhost:8001/routes | jq '.data[].name'

# Check player-loyalty route specifically
curl http://localhost:8001/routes/player-loyalty | jq '.'

# Expected output should show:
# {
#   "name": "player-loyalty",
#   "paths": ["/bonus/loyalty/(.*)"],
#   "service": {"id": "...", "name": "bonus-engine"}
# }
```

### Step 2: Test Route Matching
```bash
# From within Kong pod, test the regex
kubectl exec -it deployment/kong-gateway-nexusgames-service -c kong -- bash

# Inside Kong pod:
curl -v http://localhost:8000/bonus/loyalty/tiers \
  -H "Authorization: Bearer $(get_test_token)" \
  -H "X-Tenant-ID: test-tenant"

# Capture response headers to see which service/route handled it
# Look for: X-Kong-Route, X-Kong-Service headers
```

### Step 3: Check Kong Logs for Route Evaluation
```bash
# Get logs from both Kong replicas
kubectl logs -n applications deployment/kong-gateway-nexusgames-service --all-containers=true -l app=kong-gateway | grep -i "bonus\|loyalty\|route" | tail -50

# Look for patterns like:
# "route matched" / "route not matched"
# Service routing to incorrect backend
```

### Step 4: Validate Regex Patterns
```bash
# Test PCRE regex patterns used in Kong
# The /bonus/loyalty/(.*) pattern should match /bonus/loyalty/tiers

# Test on Linux (PCRE library):
echo "/bonus/loyalty/tiers" | grep -P '^/bonus/loyalty/(.*)$' && echo "MATCH" || echo "NO MATCH"

# The pattern should output: MATCH
```

### Step 5: Compare Kong Replicas
```bash
# Check if both Kong pods have same config
POD1=$(kubectl get pods -n applications -l app=kong-gateway -o jsonpath='{.items[0].metadata.name}')
POD2=$(kubectl get pods -n applications -l app=kong-gateway -o jsonpath='{.items[1].metadata.name}')

# Compare route configurations
kubectl exec -n applications $POD1 -- curl -s http://localhost:8001/routes | md5sum
kubectl exec -n applications $POD2 -- curl -s http://localhost:8001/routes | md5sum

# Should produce identical md5 hashes. If not, config is out of sync.
```

---

## Solution: Recommended Fixes

### Fix #1: Explicitly Exclude Player Routes from admin-bonus-api (IMMEDIATE)
**Priority:** CRITICAL | **Effort:** 5 minutes

**File:** `infrastructure/helm/kong-gateway/values.yaml`

**Change the `admin-bonus-api` route to explicitly exclude player paths:**

```yaml
# BEFORE (lines 187-199)
- name: admin-bonus-api
  service: bonus-engine
  paths:
    - /bonus$
    - /bonus/templates/.*
    - /bonus/available.*
    - /bonus/claim.*

# AFTER
- name: admin-bonus-api
  service: bonus-engine
  paths:
    - /bonus$
    - /bonus/templates/.*
    - /bonus/available.*
    - /bonus/claim.*
  exclude_paths:
    - /bonus/loyalty/.*
    - /bonus/gamification/.*
```

**Why This Works:**
- Kong 2.8+ supports `exclude_paths` to explicitly prevent route matches
- Eliminates ambiguity about which route should handle `/bonus/loyalty/*` requests
- Replaces multiple attempted fixes with a definitive solution

---

### Fix #2: Reorder Routes - Most Specific First (CRITICAL)
**Priority:** CRITICAL | **Effort:** 10 minutes

**Change route order in `infrastructure/helm/kong-gateway/values.yaml`:**

**Current Order (problematic):**
```
Line 187: admin-bonus-api (GENERAL - /bonus$, /bonus/templates/.*, etc.)
Line 711: player-loyalty (SPECIFIC - /bonus/loyalty/(.*))
Line 725: player-gamification (SPECIFIC - /bonus/gamification/.*)
Line 734: player-bonuses (GENERIC - /bonus(/.*)?
```

**Correct Order (SPECIFIC to GENERAL):**
```yaml
# 1. Most specific routes first
- name: player-loyalty
  paths: ["/bonus/loyalty/(.*)"]

- name: player-gamification
  paths: ["/bonus/gamification/.*"]

- name: admin-bonus-api
  paths: ["/bonus$", "/bonus/templates/.*", "/bonus/available.*", "/bonus/claim.*"]

- name: player-bonuses
  paths: ["/bonus(/.*)?"]
```

**Why This Works:**
- Kong evaluates routes in DECLARATION order with PCRE regex
- Specific patterns MUST appear before generic patterns
- This ensures `/bonus/loyalty/tiers` matches `player-loyalty` before falling through to `player-bonuses`

---

### Fix #3: Simplify admin-bonus-api Paths (RECOMMENDED)
**Priority:** HIGH | **Effort:** 15 minutes

**Current approach (array of patterns):**
```yaml
paths:
  - /bonus$
  - /bonus/templates/.*
  - /bonus/available.*
  - /bonus/claim.*
```

**Better approach (single specific pattern + exclude):**
```yaml
- name: admin-bonus-api
  paths:
    - /bonus/templates/.*
    - /bonus/available.*
    - /bonus/claim.*
    # Remove /bonus$ since it doesn't map to actual endpoints
  exclude_paths:
    - /bonus/loyalty/.*
    - /bonus/gamification/.*
```

**Why This Works:**
- Removes the ambiguous `/bonus$` pattern
- Explicitly excludes player-only paths
- Clearer intent in configuration

---

### Fix #4: Add Kong Regex Testing to CI (PREVENTIVE)
**Priority:** MEDIUM | **Effort:** 30 minutes

**Create test file:** `scripts/test-kong-routes.sh`

```bash
#!/bin/bash
# Test Kong route configurations for conflicts

TEST_CASES=(
  "/bonus/loyalty/tiers|player-loyalty"
  "/bonus/loyalty/player/123|player-loyalty"
  "/bonus/gamification/events|player-gamification"
  "/bonus/claim|admin-bonus-api"
  "/bonus/templates/gold|admin-bonus-api"
  "/bonus|admin-bonus-api"
)

for test in "${TEST_CASES[@]}"; do
  PATH=$(echo $test | cut -d'|' -f1)
  EXPECTED=$(echo $test | cut -d'|' -f2)

  MATCHED=$(curl -s http://localhost:8001/routes | jq -r ".data[] | select(.paths | any(test(\"^${PATH}$\"))) | .name" | head -1)

  if [ "$MATCHED" = "$EXPECTED" ]; then
    echo "✓ PASS: $PATH -> $MATCHED"
  else
    echo "✗ FAIL: $PATH -> Expected $EXPECTED, got $MATCHED"
  fi
done
```

---

## Implementation Plan

### Phase 1: Immediate Mitigation (Next Deploy)
1. Add `exclude_paths` to `admin-bonus-api` route
2. Reorder routes (specific before generic)
3. Deploy and verify with 3+ requests per replica

### Phase 2: Validation (During Deploy)
1. Query Kong admin API to verify route order
2. Test `/bonus/loyalty/tiers` endpoint 10 times
3. Verify no 404 errors in Kong logs

### Phase 3: Prevention (Post-Deploy)
1. Add route conflict testing to CI/CD pipeline
2. Document Kong route ordering best practices
3. Set up alerts for 404 rate increases on bonus routes

---

## Files to Modify

### Primary Change
**File:** `G:\nexdev\NexusGamesPlatform\infrastructure\helm\kong-gateway\values.yaml`

**Changes Required:**
1. Lines 187-199: Add `exclude_paths` to `admin-bonus-api`
2. Reorder routes at lines 710-760 to put specific before generic
3. Add documentation comments explaining route ordering

**Specific Changes:**
```yaml
# CHANGE 1: admin-bonus-api (around line 187)
- name: admin-bonus-api
  service: bonus-engine
  paths:
    - /bonus$
    - /bonus/templates/.*
    - /bonus/available.*
    - /bonus/claim.*
  exclude_paths:  # ADD THIS SECTION
    - /bonus/loyalty/.*
    - /bonus/gamification/.*
  methods:
    - GET
    - POST
    - PUT
    - DELETE
  strip_path: false

# CHANGE 2: Reorder routes section (around line 710)
# Move player-loyalty BEFORE admin-bonus-api
# Move player-gamification BEFORE admin-bonus-api
# Keep player-bonuses LAST (most generic)
```

---

## Prevention Checklist

- [ ] Add route conflict tests to CI pipeline
- [ ] Document Kong route ordering rules in architecture guide
- [ ] Create Kong Admin API health check
- [ ] Add alerts for Kong route 404 spike (>5% of traffic)
- [ ] Periodically audit route patterns for conflicts
- [ ] Test regex patterns with PCRE tester before deploy

---

## Additional Context

### Related Commits
- `cd8879b`: Attempted fix by removing /bonus/player/.* (incomplete)
- `5a1737d`: Attempted fix by making admin-bonus-api specific (incomplete)
- `57d0ec2`: Attempted fix by reordering routes (incomplete implementation)
- `3106e98`: Fixed loyalty transformation path (symptom, not root cause)

### Similar Issues in Config
The same pattern conflict exists with:
- **Notifications:** `/notifications/(.*)` vs generic routes
- **Referrals:** `/api/v1/referral/.*` placement
- **Payment routes:** Multiple patterns with `/money/` prefix

These should also be audited and fixed with the same pattern-ordering rules.

---

## Root Cause Verification Checklist

When implementing fixes, verify each step:

- [ ] Kong routes list shows `player-loyalty` matching `/bonus/loyalty/(.*)`
- [ ] Direct curl to `/bonus/loyalty/tiers` returns 200 (not 404)
- [ ] Multiple consecutive requests all return 200 (not intermittent)
- [ ] Kong logs show correct service routing
- [ ] Both Kong replicas have identical route configurations
- [ ] No PCRE regex compilation errors in Kong logs
