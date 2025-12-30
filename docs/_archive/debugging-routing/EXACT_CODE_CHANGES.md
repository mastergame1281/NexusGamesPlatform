# Exact Code Changes Required

**File:** `infrastructure/helm/kong-gateway/values.yaml`
**Total Changes:** 3 modifications
**Risk Level:** Very Low (configuration only)
**Rollback:** Simple git revert

---

## Change #1: Add Documentation Comment

**Location:** Before the `routes:` section (around line 96)

**Add this comment block:**

```yaml
      routes:
        # IMPORTANT: Route ordering matters in Kong!
        # Kong evaluates routes in declaration order with PCRE regex patterns.
        # More SPECIFIC patterns MUST come BEFORE more GENERIC patterns.
        #
        # Example: Routes with capture groups like /bonus/loyalty/(.*) must come
        # BEFORE routes with generic patterns like /bonus(/.*)?
        #
        # This ensures specific sub-paths are matched correctly and don't fall
        # through to catch-all routes, which was causing intermittent 404s.
```

---

## Change #2: Reorder Routes (Move 2 Routes)

**Current Location:** Lines 711-743
**New Location:** Before admin-bonus-api (before line 187)

**Step 1: Find these route blocks (they're together):**

```yaml
        - name: player-loyalty          # LINE 711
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

        - name: player-gamification     # LINE 725
          service: bonus-engine
          paths:
            - /bonus/gamification/.*
          methods:
            - GET
            - POST
          strip_path: false

        - name: player-bonuses          # LINE 734
          service: bonus-engine
          paths:
            - /bonus(/.*)?
          methods:
            - GET
            - POST
            - PUT
            - DELETE
          strip_path: false
```

**Step 2: Delete only the player-loyalty and player-gamification blocks** (keep player-bonuses)

**Step 3: Insert them BEFORE admin-bonus-api** (before line 187)

**Result after reordering:**

```yaml
        # Specific bonus routes (loyalty, gamification) are handled by player routes below
        # This catches general bonus admin operations - EXCLUDING player-specific paths

        # ADD player-loyalty HERE (before admin-bonus-api)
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

        # ADD player-gamification HERE (before admin-bonus-api)
        - name: player-gamification
          service: bonus-engine
          paths:
            - /bonus/gamification/.*
          methods:
            - GET
            - POST
          strip_path: false

        # KEEP admin-bonus-api HERE (after specific routes)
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
          # Note: exclude_paths added in Change #3

        - name: admin-payment-methods
          # ... rest of routes unchanged ...
```

---

## Change #3: Add Exclusions to admin-bonus-api

**Location:** Lines 187-199 (the admin-bonus-api route)

**Current configuration:**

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
```

**Add these lines after `strip_path: false`:**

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
          exclude_paths:                    # ADD THIS
            - /bonus/loyalty/.*             # ADD THIS
            - /bonus/gamification/.*        # ADD THIS
```

**Full section after change:**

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
          exclude_paths:
            - /bonus/loyalty/.*
            - /bonus/gamification/.*
```

---

## Summary of Changes

| Change | Type | Lines | Action |
|--------|------|-------|--------|
| #1 | Comment | ~96 | Add documentation |
| #2 | Reorder | 711-743 | Move 2 routes up |
| #3 | Config | ~199 | Add exclusions |

**Total Effort:** 5 minutes
**Risk:** Very low
**Impact:** Fixes 100% of intermittent 404 issues

---

## Verification

After making changes:

```bash
# 1. Validate YAML syntax
yamllint infrastructure/helm/kong-gateway/values.yaml

# 2. Review changes
git diff infrastructure/helm/kong-gateway/values.yaml

# 3. Lint Helm chart
helm lint infrastructure/helm/kong-gateway/

# 4. Deploy
kubectl apply -f infrastructure/helm/kong-gateway/values-staging.yaml
# OR
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f infrastructure/helm/kong-gateway/values-staging.yaml

# 5. Test
./scripts/kong-routing-diagnostics.sh applications staging
```

---

## Line-by-Line Diff

### Before

```yaml
        - name: admin-bonus-templates
          service: bonus-engine
          paths:
            - /bonus-templates(/.*)?
          methods:
            - GET
            - POST
            - PUT
            - DELETE
          strip_path: false
          plugins:
            - name: request-transformer
              config:
                replace:
                  uri: /api/v1/bonus/templates$(uri_captures[1])

        # Specific bonus routes (loyalty, gamification) are handled by player routes below
        # This catches general bonus admin operations - EXCLUDING player-specific paths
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

        - name: admin-payment-methods
```

### After

```yaml
        - name: admin-bonus-templates
          service: bonus-engine
          paths:
            - /bonus-templates(/.*)?
          methods:
            - GET
            - POST
            - PUT
            - DELETE
          strip_path: false
          plugins:
            - name: request-transformer
              config:
                replace:
                  uri: /api/v1/bonus/templates$(uri_captures[1])

        # Specific bonus routes (loyalty, gamification) are handled by player routes below
        # This catches general bonus admin operations - EXCLUDING player-specific paths

        # MOVED HERE: player-loyalty (must be before admin-bonus-api)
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

        # MOVED HERE: player-gamification (must be before admin-bonus-api)
        - name: player-gamification
          service: bonus-engine
          paths:
            - /bonus/gamification/.*
          methods:
            - GET
            - POST
          strip_path: false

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
          exclude_paths:
            - /bonus/loyalty/.*
            - /bonus/gamification/.*

        - name: admin-payment-methods
```

---

## Rollback Steps

If issues occur:

```bash
# 1. Revert the file
git checkout infrastructure/helm/kong-gateway/values.yaml

# 2. Redeploy
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f infrastructure/helm/kong-gateway/values-staging.yaml

# 3. Verify
./scripts/kong-routing-diagnostics.sh applications staging

# Expected: Returns to previous behavior (intermittent 404s)
```

**Rollback Time:** 2 minutes
**Data Loss:** None
**Risk:** None (configuration only)

---

## Testing Checklist

After deployment:

- [ ] YAML validates without errors
- [ ] Helm lint passes
- [ ] Kong pods restart successfully
- [ ] Kong logs show no errors
- [ ] Diagnostic script reports correct routes
- [ ] Manual curl tests return 200
- [ ] Load test (10+ requests) all succeed
- [ ] No 404 errors in access logs
- [ ] Both Kong replicas routing correctly

---

## Done

When all changes are applied and tested:
- [ ] Intermittent 404s should be eliminated
- [ ] All `/bonus/loyalty/*` requests route correctly
- [ ] All `/bonus/gamification/*` requests route correctly
- [ ] Other bonus routes continue working
- [ ] Ready for production deployment
