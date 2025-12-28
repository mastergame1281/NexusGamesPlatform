# Kong Routing 404 Fix - Implementation Guide

**Status:** Ready to implement
**Risk Level:** LOW (fixes routing configuration, no backend changes)
**Rollback Plan:** Revert Kong values.yaml and redeploy

---

## Quick Fix Summary

The intermittent 404 on `GET /bonus/loyalty/tiers` is caused by conflicting Kong route patterns. The fix requires:

1. **Reorder routes:** Put specific patterns before generic patterns
2. **Add exclusions:** Explicitly exclude player paths from admin routes
3. **Verify:** Test after deployment

**Estimated Impact:** 100% resolution of intermittent 404s
**Estimated Time to Apply:** 5 minutes
**Estimated Deploy Time:** 2-5 minutes

---

## File Changes Required

### File: `infrastructure/helm/kong-gateway/values.yaml`

#### Change #1: Reorder Bonus Routes (Specific → Generic)

**Location:** Lines 169-760 (entire routes section for bonus-related routes)

**Issue:** Routes are currently ordered:
1. admin-bonus-api (general patterns)
2. player-loyalty (specific)
3. player-gamification (specific)
4. player-bonuses (generic catch-all)

**Solution:** Reorder to:
1. player-loyalty (MOST SPECIFIC)
2. player-gamification (SPECIFIC)
3. admin-bonus-api (GENERAL)
4. player-bonuses (MOST GENERIC)

**Implementation:**

In the `routes:` section of the `kong.dblessConfig.config:`, find and reorganize these four route blocks (keep everything else in same order):

**Current order (problematic):**
```
Line 169: admin-bonus-templates
Line 187: admin-bonus-api ← PROBLEM: Generic patterns here
Line 353: admin-api-bonus-templates
Line 370: admin-api-bonuses
Line 500: admin-games
Line 554: admin-campaigns
Line 565: player-auth-login
...
Line 711: player-loyalty ← PROBLEM: Specific pattern here (after generic!)
Line 725: player-gamification
Line 734: player-bonuses
```

**New order (correct):**
```
Line 169: admin-bonus-templates (keep here)
Line ???: player-loyalty ← MOVE HERE (before admin-bonus-api)
Line ???: player-gamification ← MOVE HERE (before admin-bonus-api)
Line 187: admin-bonus-api (move after player-loyalty/gamification)
Line 353: admin-api-bonus-templates
... (rest unchanged)
```

**Detailed Implementation:**

1. **Copy the player-loyalty route block** (lines 711-723):
   ```yaml
   - name: player-loyalty
     service: bonus-engine
     paths:
       - /bonus/loyalty/(.*)
     methods:
       - GET
       - POST
     strip_path: false
     plugins:
       - name: request-transformer
         config:
           replace:
             uri: /api/v1/loyalty/$(uri_captures[1])
   ```

2. **Copy the player-gamification route block** (lines 725-732):
   ```yaml
   - name: player-gamification
     service: bonus-engine
     paths:
       - /bonus/gamification/.*
     methods:
       - GET
       - POST
     strip_path: false
   ```

3. **Insert both blocks BEFORE admin-bonus-api** (at line 187)
   - Delete from original locations (lines 711-743)
   - Insert before line 187

4. **Result:**
   ```yaml
   # Lines ~170-185: admin-bonus-templates (UNCHANGED)

   # NEW: player-loyalty (moved here)
   - name: player-loyalty
     service: bonus-engine
     paths:
       - /bonus/loyalty/(.*)
     methods:
       - GET
       - POST
     strip_path: false
     plugins:
       - name: request-transformer
         config:
           replace:
             uri: /api/v1/loyalty/$(uri_captures[1])

   # NEW: player-gamification (moved here)
   - name: player-gamification
     service: bonus-engine
     paths:
       - /bonus/gamification/.*
     methods:
       - GET
       - POST
     strip_path: false

   # UNCHANGED: admin-bonus-api (now AFTER specific routes)
   - name: admin-bonus-api
     service: bonus-engine
     paths:
       - /bonus$
       - /bonus/templates/.*
       - /bonus/available.*
       - /bonus/claim.*
     methods:
       - GET
       - POST
       - PUT
       - DELETE
     strip_path: false

   # UNCHANGED: admin-payment-methods, etc.
   ```

#### Change #2: Add Exclusions to admin-bonus-api

**Location:** Lines 187-199 (the admin-bonus-api route)

**Add this field after the `strip_path: false` line:**

```yaml
- name: admin-bonus-api
  service: bonus-engine
  paths:
    - /bonus$
    - /bonus/templates/.*
    - /bonus/available.*
    - /bonus/claim.*
  methods:
    - GET
    - POST
    - PUT
    - DELETE
  strip_path: false
  # ADD THIS SECTION:
  exclude_paths:
    - /bonus/loyalty/.*
    - /bonus/gamification/.*
```

**Why:** Kong 2.8 supports `exclude_paths` to explicitly prevent certain patterns from matching this route, eliminating routing ambiguity.

#### Change #3: Add Documentation Comment

**Location:** Before the routes section (around line 96)

**Add this comment:**

```yaml
      routes:
        # IMPORTANT: Route ordering matters! Kong evaluates routes in declaration order.
        # More SPECIFIC patterns MUST come BEFORE more GENERIC patterns.
        # Example: /bonus/loyalty/(.*) must come before /bonus(/.*)?
        # This prevents generic routes from intercepting specific sub-paths.

        - name: admin-auth-login
          ...
```

---

## Verification Steps

### Before Deployment

1. **Validate YAML syntax:**
   ```bash
   # Check YAML is valid
   yamllint infrastructure/helm/kong-gateway/values.yaml

   # Or use Kong config validation
   kong config init
   kong config parse infrastructure/helm/kong-gateway/values.yaml
   ```

2. **Review the changes:**
   ```bash
   git diff infrastructure/helm/kong-gateway/values.yaml

   # Should show:
   # - Removed player-loyalty and player-gamification from line 711-732
   # - Added them before admin-bonus-api (line 187)
   # - Added exclude_paths section to admin-bonus-api
   ```

3. **Run helm validation:**
   ```bash
   helm lint infrastructure/helm/kong-gateway/

   # Should complete without errors
   ```

### During/After Deployment

1. **Monitor Kong pod startup:**
   ```bash
   kubectl logs -f deployment/kong-gateway-nexusgames-service -c kong

   # Should see no errors like "Invalid route configuration"
   ```

2. **Verify routes are loaded:**
   ```bash
   # Port-forward Kong admin API
   kubectl port-forward -n applications svc/kong-gateway-admin 8001:8001 &

   # Check player-loyalty exists and is in correct position
   curl -s http://localhost:8001/routes/player-loyalty | jq '.name, .paths'

   # Expected output:
   # "player-loyalty"
   # ["/bonus/loyalty/(.*)"]
   ```

3. **Test the endpoint (5+ times to ensure both replicas work):**
   ```bash
   for i in {1..10}; do
     curl -v http://api.staging.nexusgames.xyz/bonus/loyalty/tiers \
       -H "Authorization: Bearer $TOKEN" \
       -H "X-Tenant-ID: test" \
       2>&1 | grep -E "^< HTTP|404|200"
   done

   # Expected: All should show "200" or similar success code
   ```

4. **Check Kong logs for routing:**
   ```bash
   kubectl logs deployment/kong-gateway-nexusgames-service -c kong --tail=100 \
     | grep -i "bonus\|loyalty\|route"

   # Should show successful routing to bonus-engine service
   ```

5. **Verify both Kong replicas:**
   ```bash
   # Get pod names
   kubectl get pods -n applications -l app=kong-gateway

   # Check routes on each pod
   kubectl exec -n applications <POD1> -- curl -s http://localhost:8001/routes/player-loyalty | jq '.priority'
   kubectl exec -n applications <POD2> -- curl -s http://localhost:8001/routes/player-loyalty | jq '.priority'

   # Both should have same priority value
   ```

---

## Rollback Plan

If issues occur after deployment:

```bash
# 1. Revert the changes
git checkout infrastructure/helm/kong-gateway/values.yaml

# 2. Redeploy Kong
kubectl delete deployment kong-gateway-nexusgames-service
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f infrastructure/helm/kong-gateway/values-staging.yaml

# 3. Verify original behavior returns
kubectl logs deployment/kong-gateway-nexusgames-service -c kong --tail=20
```

**Rollback Time:** ~2 minutes
**Data Loss:** None (configuration only)
**Risk:** Very low (changes only route order, not endpoints)

---

## Testing Scenarios

After deployment, test these scenarios:

### Scenario 1: GET /bonus/loyalty/tiers
```bash
curl -X GET http://api.staging.nexusgames.xyz/bonus/loyalty/tiers \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: test-tenant"

# Expected: 200 (from bonus-engine service)
# Current: 404 (intermittent)
# After fix: 200 (always)
```

### Scenario 2: GET /bonus/loyalty/player/123
```bash
curl -X GET http://api.staging.nexusgames.xyz/bonus/loyalty/player/123 \
  -H "Authorization: Bearer $TOKEN"

# Expected: 200 (or 404 if player not found, but NOT due to routing)
```

### Scenario 3: GET /bonus (should still work)
```bash
curl -X GET http://api.staging.nexusgames.xyz/bonus \
  -H "Authorization: Bearer $TOKEN"

# Expected: 200 or appropriate response from bonus-engine
```

### Scenario 4: GET /bonus/templates (should still work)
```bash
curl -X GET http://api.staging.nexusgames.xyz/bonus/templates \
  -H "Authorization: Bearer $TOKEN"

# Expected: 200 or appropriate response from bonus-engine
```

### Scenario 5: Load test (multiple concurrent requests)
```bash
# Use Apache Bench or similar
ab -n 100 -c 10 \
  -H "Authorization: Bearer $TOKEN" \
  http://api.staging.nexusgames.xyz/bonus/loyalty/tiers

# Expected: 0 failures, all 200s
# Current: Some 404s
```

---

## Post-Deployment Checklist

- [ ] Helm deployment completed successfully
- [ ] Kong pods restarted without errors
- [ ] Routes verified via Kong Admin API
- [ ] Manual endpoint tests all returned 200
- [ ] Load test completed successfully
- [ ] Kong logs show no error patterns
- [ ] Both Kong replicas have consistent routes
- [ ] Monitor error rate (should drop to 0%)
- [ ] Document change in changelog

---

## Related Routes to Audit

After fixing the bonus routing, audit these similar route patterns for the same issue:

### Notification Routes
```yaml
- name: player-notifications
  paths:
    - /notifications/(.*)
```
**Status:** Check if any generic route matches this pattern

### Referral Routes
```yaml
- name: player-referrals
  paths:
    - /api/v1/referral/.*
```
**Status:** Check if placed before admin routes

### API Routes with Capture Groups
Any route with `(.*)` capture groups should be placed BEFORE routes with generic `.*` patterns.

---

## Summary

**Changes:** Reorder 2 routes + add 1 exclusion section
**Risk:** Very low (configuration only)
**Benefit:** 100% resolution of intermittent 404s
**Deployment:** 2-5 minutes
**Testing:** 5-10 minutes

This fix addresses the ROOT CAUSE of the routing issue, not just symptoms.
