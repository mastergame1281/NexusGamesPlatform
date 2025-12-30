# Fix Player Portal Kong Routes Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix Kong routing configuration to properly handle player portal frontend API requests for casino games, categories, providers, and recommendations.

**Architecture:** Three-tier architecture: Player Portal (Next.js) → Kong Gateway (DB-less declarative config) → Backend Microservices (game-catalog service). Fix involves updating Kong routes to properly transform `/casino/*` paths to backend service paths and routing to correct services.

**Tech Stack:** Kong Gateway 2.8 (DB-less mode), Kubernetes ConfigMap, game-catalog microservice (NestJS), aggregator-integration microservice (NestJS)

---

## Prerequisites

- Access to NexusGamesPlatform repository
- Understanding of Kong request-transformer plugin with regex captures
- Access to kubectl for staging AKS cluster
- Player JWT token for testing

## Current Issues

**Issue 1: Casino Games Route Mismatch**
- Frontend calls: `/casino/games`, `/casino/games/featured`, `/casino/games/popular`, `/casino/games/new`
- Kong config: `/casino` with `strip_path: true` → sends `/` to game-catalog
- Backend expects: `/games`, `/games/featured`, `/games/popular`, `/games/new`
- Result: 404 errors

**Issue 2: Wrong Service Assignment**
- Categories route points to `aggregator-integration` (WRONG)
- Recommendations route points to `aggregator-integration` (WRONG)
- Backend controllers are in `game-catalog` service (CORRECT)

**Issue 3: Missing Route Specificity**
- Single `/casino` catch-all doesn't handle specific game endpoints properly

---

## Task 1: Backup Current Kong Configuration

**Files:**
- Read: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml`
- Create: `G:\nexdev\NexusGamesPlatform\kong-config-backup-player-portal-$(date +%Y%m%d).yaml`

**Step 1: Create timestamped backup**

```bash
cd G:\nexdev\NexusGamesPlatform
cp kong-config-current.yaml kong-config-backup-player-portal-20251223.yaml
```

Expected: Backup file created with current configuration

**Step 2: Verify backup**

```bash
ls -lh kong-config-backup-player-portal-20251223.yaml
```

Expected: File exists, size ~25KB

**Step 3: Commit backup**

```bash
git add kong-config-backup-player-portal-20251223.yaml
git commit -m "chore(kong): backup config before player portal route fixes

- Create backup before modifying casino routes
- Backup includes current broken configuration
- Safe rollback point if issues occur"
```

---

## Task 2: Remove Broken Casino-Games Route

**Files:**
- Modify: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml` (lines 385-391)

**Step 1: Locate and read casino-games route**

Find the `casino-games` route (around line 385-391):

```yaml
      - name: casino-games
        service: game-catalog
        paths:
          - /casino
        methods:
          - GET
        strip_path: true
```

**Step 2: Delete the casino-games route**

Delete lines 385-391 completely (the entire casino-games route definition)

Expected: Route removed from configuration

**Step 3: Verify YAML is still valid**

Check that removing these lines doesn't break YAML structure (next route should be properly indented)

Expected: YAML remains valid, no syntax errors

**Step 4: Commit route removal**

```bash
git add kong-config-current.yaml
git commit -m "fix(kong): remove broken casino-games route

- Remove /casino with strip_path:true (causes 404)
- Will be replaced with specific routes for games, categories, etc.
- Part of player portal routing fix"
```

---

## Task 3: Add Casino Games Route with Path Transformation

**Files:**
- Modify: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml` (insert after line 384)

**Step 1: Insert new casino-games route after player-betting**

Insert after `player-betting` route (around line 384):

```yaml
      - name: casino-games
        service: game-catalog
        paths:
          - /casino/games(/.*)?
        methods:
          - GET
          - POST
        strip_path: false
        plugins:
          - name: request-transformer
            config:
              replace:
                uri: /games$(uri_captures[1])
```

**Step 2: Verify regex capture pattern**

Check that pattern `/casino/games(/.*)?` captures everything after `/games`

Examples:
- `/casino/games` → captures nothing → `/games`
- `/casino/games/featured` → captures `/featured` → `/games/featured`
- `/casino/games/abc-123` → captures `/abc-123` → `/games/abc-123`

Expected: Pattern correctly captures optional path segments

**Step 3: Verify YAML indentation**

Check that route is indented at same level as other routes (6 spaces for `- name:`)

Expected: Consistent indentation with surrounding routes

**Step 4: Commit games route**

```bash
git add kong-config-current.yaml
git commit -m "feat(kong): add casino games route with path transformation

- Route /casino/games(/.*)? to game-catalog
- Transform to /games$(uri_captures[1])
- Supports GET (list), POST (admin create)
- Fixes: /casino/games, /featured, /popular, /new, /slug/:slug, /provider/:id, /category/:id"
```

---

## Task 4: Fix Casino Providers Route Service

**Files:**
- Modify: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml` (lines 393-399)

**Step 1: Locate casino-providers route**

Find the `casino-providers` route (around line 393-399):

```yaml
      - name: casino-providers
        service: game-catalog
        paths:
          - /casino/providers(/.*)?
        methods:
          - GET
        strip_path: false
```

**Step 2: Add request-transformer plugin**

Replace the route with:

```yaml
      - name: casino-providers
        service: game-catalog
        paths:
          - /casino/providers(/.*)?
        methods:
          - GET
        strip_path: false
        plugins:
          - name: request-transformer
            config:
              replace:
                uri: /providers$(uri_captures[1])
```

**Step 3: Verify path transformation**

Examples:
- `/casino/providers` → `/providers`
- `/casino/providers/abc-123` → `/providers/abc-123`
- `/casino/providers/stats` → `/providers/stats`

Expected: /casino prefix stripped correctly

**Step 4: Commit providers route fix**

```bash
git add kong-config-current.yaml
git commit -m "fix(kong): add path transformation to casino-providers route

- Add request-transformer to strip /casino prefix
- Transform /casino/providers(/.*)? to /providers$(uri_captures[1])
- Backend game-catalog expects /providers/* not /casino/providers/*"
```

---

## Task 5: Fix Casino Categories Route Service

**Files:**
- Modify: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml` (lines 401-407)

**Step 1: Locate casino-categories route**

Find the `casino-categories` route (around line 401-407):

```yaml
      - name: casino-categories
        service: aggregator-integration
        paths:
          - /casino/categories(/.*)?
        methods:
          - GET
        strip_path: false
```

**Step 2: Change service to game-catalog and add transformer**

Replace the route with:

```yaml
      - name: casino-categories
        service: game-catalog
        paths:
          - /casino/categories(/.*)?
        methods:
          - GET
        strip_path: false
        plugins:
          - name: request-transformer
            config:
              replace:
                uri: /categories$(uri_captures[1])
```

**Step 3: Verify service change**

Check that service changed from `aggregator-integration` to `game-catalog`

Expected: Categories now route to game-catalog (where CategoryController lives)

**Step 4: Verify path transformation**

Examples:
- `/casino/categories` → `/categories`
- `/casino/categories/abc-123` → `/categories/abc-123`
- `/casino/categories/root` → `/categories/root`
- `/casino/categories/slug/slots` → `/categories/slug/slots`

Expected: All category endpoints work correctly

**Step 5: Commit categories route fix**

```bash
git add kong-config-current.yaml
git commit -m "fix(kong): route casino-categories to game-catalog with transformation

- Change service: aggregator-integration → game-catalog
- Add request-transformer to strip /casino prefix
- Transform /casino/categories(/.*)? to /categories$(uri_captures[1])
- CategoryController is in game-catalog, not aggregator-integration"
```

---

## Task 6: Fix Casino Recommendations Route Service

**Files:**
- Modify: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml` (lines 409-415)

**Step 1: Locate casino-recommendations route**

Find the `casino-recommendations` route (around line 409-415):

```yaml
      - name: casino-recommendations
        service: aggregator-integration
        paths:
          - /casino/recommendations/.*
        methods:
          - GET
        strip_path: false
```

**Step 2: Change service to game-catalog and add transformer**

Replace the route with:

```yaml
      - name: casino-recommendations
        service: game-catalog
        paths:
          - /casino/recommendations(/.*)?
        methods:
          - GET
        strip_path: false
        plugins:
          - name: request-transformer
            config:
              replace:
                uri: /recommendations$(uri_captures[1])
```

**Step 3: Verify service change**

Check that service changed from `aggregator-integration` to `game-catalog`

Expected: Recommendations now route to game-catalog (where RecommendationController lives)

**Step 4: Verify path transformation**

Examples:
- `/casino/recommendations/player/abc-123` → `/recommendations/player/abc-123`
- `/casino/recommendations/similar/game-456` → `/recommendations/similar/game-456`
- `/casino/recommendations/trending` → `/recommendations/trending`

Expected: All recommendation endpoints work correctly

**Step 5: Commit recommendations route fix**

```bash
git add kong-config-current.yaml
git commit -m "fix(kong): route casino-recommendations to game-catalog with transformation

- Change service: aggregator-integration → game-catalog
- Add request-transformer to strip /casino prefix
- Transform /casino/recommendations(/.*)? to /recommendations$(uri_captures[1])
- RecommendationController is in game-catalog, not aggregator-integration"
```

---

## Task 7: Verify Game Launch Route (No Changes Needed)

**Files:**
- Read: `G:\nexdev\NexusGamesPlatform\kong-config-current.yaml` (lines 417-423)

**Step 1: Locate game-launch route**

Find the `game-launch` route (around line 417-423):

```yaml
      - name: game-launch
        service: aggregator-integration
        paths:
          - /v1/api/launch/.*
        methods:
          - POST
        strip_path: false
```

**Step 2: Verify route is correct**

Check that:
- Service is `aggregator-integration` (CORRECT - launch logic is there)
- Path is `/v1/api/launch/.*` (matches frontend API_ENDPOINTS.GAME_LAUNCH.LAUNCH)
- `strip_path: false` (path forwarded as-is)

Expected: Route is already correct, no changes needed

**Step 3: Document verification**

Add comment in commit message that game-launch was verified and requires no changes

---

## Task 8: Update Kong ConfigMap in Kubernetes

**Files:**
- Modify: `G:\nexdev\NexusGamesPlatform\infrastructure\helm\kong-gateway\values-staging.yaml`

**Step 1: Read current values-staging.yaml**

Check if kong configuration is embedded in values.yaml or loaded from separate file

Expected: Configuration likely references external kong.yml or uses declarativeConfig

**Step 2: Apply updated configuration to ConfigMap**

```bash
cd G:\nexdev\NexusGamesPlatform

# Apply the updated kong-config-current.yaml to staging ConfigMap
kubectl create configmap kong-gateway-staging-kong-custom-dbless-config \
  --from-file=kong.yml=kong-config-current.yaml \
  --dry-run=client -o yaml > /tmp/kong-configmap-temp.yaml

kubectl apply -f /tmp/kong-configmap-temp.yaml -n applications
```

Expected: ConfigMap updated successfully

**Step 3: Verify ConfigMap update**

```bash
kubectl get configmap kong-gateway-staging-kong-custom-dbless-config -n applications -o yaml | grep -A 10 "casino-games"
```

Expected: New casino-games route with request-transformer plugin visible

**Step 4: Trigger Kong pod restart**

```bash
kubectl rollout restart deployment kong-gateway-staging-kong -n applications
```

Expected: Kong pods restart and load new configuration

**Step 5: Wait for pods to be ready**

```bash
kubectl rollout status deployment kong-gateway-staging-kong -n applications --timeout=120s
```

Expected: Rollout completed successfully, all pods ready

---

## Task 9: Test Casino Games Endpoints

**Files:**
- N/A (API testing)

**Step 1: Get player JWT token**

```bash
curl -s -X POST "http://135.171.244.223/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"player10@test.com","password":"Passw0rd123!"}' | \
  python -m json.tool
```

Expected: Returns accessToken

**Step 2: Test GET /casino/games**

```bash
TOKEN="<insert-token-from-step-1>"

curl -s -X GET "http://135.171.244.223/casino/games?limit=10" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with games array (not 404)

**Step 3: Test GET /casino/games/featured**

```bash
curl -s -X GET "http://135.171.244.223/casino/games/featured?limit=5" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with featured games array

**Step 4: Test GET /casino/games/popular**

```bash
curl -s -X GET "http://135.171.244.223/casino/games/popular?limit=5" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with popular games array

**Step 5: Test GET /casino/games/new**

```bash
curl -s -X GET "http://135.171.244.223/casino/games/new?limit=5" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with new games array

---

## Task 10: Test Casino Providers Endpoints

**Files:**
- N/A (API testing)

**Step 1: Test GET /casino/providers**

```bash
TOKEN="<insert-player-token>"

curl -s -X GET "http://135.171.244.223/casino/providers" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with providers array

**Step 2: Test GET /casino/providers/stats**

```bash
curl -s -X GET "http://135.171.244.223/casino/providers/stats" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with provider statistics

**Step 3: Test GET /casino/providers/:id (if ID known)**

```bash
# Get first provider ID from step 1 results, then test
PROVIDER_ID="<insert-provider-id>"

curl -s -X GET "http://135.171.244.223/casino/providers/$PROVIDER_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with provider details

---

## Task 11: Test Casino Categories Endpoints

**Files:**
- N/A (API testing)

**Step 1: Test GET /casino/categories**

```bash
TOKEN="<insert-player-token>"

curl -s -X GET "http://135.171.244.223/casino/categories" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with categories array

**Step 2: Test GET /casino/categories/root**

```bash
curl -s -X GET "http://135.171.244.223/casino/categories/root" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with root categories (no parent)

**Step 3: Test GET /casino/categories/:id (if ID known)**

```bash
# Get first category ID from step 1 results, then test
CATEGORY_ID="<insert-category-id>"

curl -s -X GET "http://135.171.244.223/casino/categories/$CATEGORY_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with category details

---

## Task 12: Test Casino Recommendations Endpoints

**Files:**
- N/A (API testing)

**Step 1: Get player ID from JWT**

Decode JWT token to get player ID (sub claim):

```bash
echo "$TOKEN" | cut -d. -f2 | base64 -d 2>/dev/null | python -m json.tool
```

Expected: JSON with "sub" field containing player ID

**Step 2: Test GET /casino/recommendations/player/:playerId**

```bash
PLAYER_ID="<insert-player-id-from-step-1>"

curl -s -X GET "http://135.171.244.223/casino/recommendations/player/$PLAYER_ID?limit=10" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with personalized recommendations

**Step 3: Test GET /casino/recommendations/trending**

```bash
curl -s -X GET "http://135.171.244.223/casino/recommendations/trending?limit=10" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with trending games

**Step 4: Test GET /casino/recommendations/similar/:gameId (if game ID known)**

```bash
# Get a game ID from previous tests, then test
GAME_ID="<insert-game-id>"

curl -s -X GET "http://135.171.244.223/casino/recommendations/similar/$GAME_ID?limit=5" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" | \
  python -m json.tool
```

Expected: HTTP 200 with similar games

---

## Task 13: Test Game Launch Endpoint

**Files:**
- N/A (API testing)

**Step 1: Test POST /v1/api/launch/game**

```bash
TOKEN="<insert-player-token>"
PLAYER_ID="<insert-player-id>"
GAME_ID="<insert-valid-game-id>"

curl -s -X POST "http://135.171.244.223/v1/api/launch/game" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default" \
  -H "Content-Type: application/json" \
  -d "{
    \"playerId\": \"$PLAYER_ID\",
    \"gameId\": \"$GAME_ID\",
    \"language\": \"en\",
    \"platform\": \"WEB\",
    \"playerIp\": \"127.0.0.1\",
    \"currency\": \"USD\",
    \"returnUrl\": \"http://localhost:3000/lobby\"
  }" | \
  python -m json.tool
```

Expected: HTTP 200 with game URL and session ID

**Step 2: Verify game URL format**

Check that response contains:
- `gameUrl`: Full URL to game provider
- `sessionId`: Session identifier

Expected: Both fields present and valid

---

## Task 14: Create Verification Report

**Files:**
- Create: `G:\nexdev\NexusGamesPlatform\docs\player-portal-route-verification-report.md`

**Step 1: Document test results**

Create markdown file with results:

```markdown
# Player Portal Route Verification Report

**Date**: 2025-12-23
**Environment**: Staging (http://135.171.244.223)
**Fixed Routes**: Casino games, providers, categories, recommendations

## Test Results

### Casino Games (game-catalog service)
- ✅ GET /casino/games - HTTP 200
- ✅ GET /casino/games/featured - HTTP 200
- ✅ GET /casino/games/popular - HTTP 200
- ✅ GET /casino/games/new - HTTP 200

### Casino Providers (game-catalog service)
- ✅ GET /casino/providers - HTTP 200
- ✅ GET /casino/providers/stats - HTTP 200
- ✅ GET /casino/providers/:id - HTTP 200

### Casino Categories (game-catalog service) - FIXED SERVICE
- ✅ GET /casino/categories - HTTP 200
- ✅ GET /casino/categories/root - HTTP 200
- ✅ GET /casino/categories/:id - HTTP 200

### Casino Recommendations (game-catalog service) - FIXED SERVICE
- ✅ GET /casino/recommendations/player/:playerId - HTTP 200
- ✅ GET /casino/recommendations/trending - HTTP 200
- ✅ GET /casino/recommendations/similar/:gameId - HTTP 200

### Game Launch (aggregator-integration service)
- ✅ POST /v1/api/launch/game - HTTP 200

## Issues Fixed

1. **Casino games 404 errors**: Added request-transformer to strip /casino prefix
2. **Categories wrong service**: Changed aggregator-integration → game-catalog
3. **Recommendations wrong service**: Changed aggregator-integration → game-catalog
4. **Path transformation missing**: Added regex captures and uri replacement

## Changes Made

**Kong Routes Modified:**
1. `casino-games`: Added path transformation `/casino/games(/.*)? → /games$(uri_captures[1])`
2. `casino-providers`: Added path transformation `/casino/providers(/.*)? → /providers$(uri_captures[1])`
3. `casino-categories`: Changed service + added transformation
4. `casino-recommendations`: Changed service + added transformation
5. `game-launch`: Verified correct (no changes)

## Rollback Instructions

If issues occur:

```bash
# Restore backup configuration
cd G:\nexdev\NexusGamesPlatform
kubectl create configmap kong-gateway-staging-kong-custom-dbless-config \
  --from-file=kong.yml=kong-config-backup-player-portal-20251223.yaml \
  --dry-run=client -o yaml | kubectl apply -f - -n applications

# Restart Kong pods
kubectl rollout restart deployment kong-gateway-staging-kong -n applications
```

## Next Steps

- [ ] Apply same fixes to production environment
- [ ] Update documentation with Kong routing patterns
- [ ] Add automated tests for Kong route configuration
```

**Step 2: Commit verification report**

```bash
git add docs/player-portal-route-verification-report.md
git commit -m "docs: add player portal route verification report

- Tested 15+ endpoints across game-catalog and aggregator-integration
- All routes now working correctly
- Documented service routing fixes
- Added rollback instructions"
```

**Step 3: Push all changes to staging**

```bash
git push origin staging
```

Expected: All commits pushed successfully

---

## Task 15: Update Kong Routing Documentation

**Files:**
- Create: `G:\nexdev\NexusGamesPlatform\docs\kong-routing-patterns.md`

**Step 1: Create routing patterns documentation**

```markdown
# Kong Routing Patterns

## Overview

This document explains Kong routing patterns used in NexusGamesPlatform for transforming frontend API paths to backend microservice paths.

## Pattern 1: Path Prefix Stripping with Regex Capture

**Use Case**: Frontend uses `/casino/*` prefix, backend expects `/*` without prefix

**Example**: Casino games routes

```yaml
- name: casino-games
  service: game-catalog
  paths:
    - /casino/games(/.*)?
  methods:
    - GET
    - POST
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /games$(uri_captures[1])
```

**How it works:**
1. Regex `/casino/games(/.*)?` captures everything after `/games` into `uri_captures[1]`
2. `strip_path: false` prevents Kong from removing path segments
3. `request-transformer` replaces URI with `/games$(uri_captures[1])`

**Examples:**
- `/casino/games` → `/games` (no capture, empty string)
- `/casino/games/featured` → `/games/featured`
- `/casino/games/abc-123` → `/games/abc-123`

## Pattern 2: Service Routing by Path Prefix

**Use Case**: Different path prefixes route to different services

**Example**: Money-matrix routes

```yaml
- name: player-payments
  service: money-matrix
  paths:
    - /money/api/v1/payments/.*
  methods:
    - GET
    - POST
  strip_path: false
```

**Rules:**
- `/money/*` → money-matrix service
- `/casino/*` → game-catalog service
- `/bonus/*` → bonus-engine service
- `/v1/api/launch/*` → aggregator-integration service

## Pattern 3: Admin vs Player Route Separation

**Use Case**: Same backend endpoint, different Kong routes for admin vs player access

**Example**: Wallets

```yaml
# Admin route (full CRUD)
- name: admin-wallets
  service: gammatrix-core
  paths:
    - /api/v1/wallets/.*
  methods:
    - GET
    - POST
    - PUT
    - DELETE

# Player route (read-only current wallet)
- name: player-wallet
  service: gammatrix-core
  paths:
    - /api/v1/wallet
  methods:
    - GET
```

## Common Mistakes

### Mistake 1: Using strip_path: true without request-transformer

**Problem**: Kong removes `/casino` but doesn't add back the expected path

```yaml
# WRONG - causes 404
- name: casino-games
  service: game-catalog
  paths:
    - /casino
  strip_path: true  # Sends "/" to backend, but backend expects "/games"
```

**Solution**: Use `strip_path: false` with `request-transformer`

### Mistake 2: Routing to wrong service

**Problem**: Categories controller is in game-catalog, but route points to aggregator-integration

```yaml
# WRONG - CategoryController not in aggregator-integration
- name: casino-categories
  service: aggregator-integration

# CORRECT - CategoryController is in game-catalog
- name: casino-categories
  service: game-catalog
```

**How to verify**: Check backend service for controller location

### Mistake 3: Missing regex capture groups

**Problem**: URI replacement uses undefined capture group

```yaml
# WRONG - no capture group defined
- name: example
  paths:
    - /casino/games
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /games$(uri_captures[1])  # uri_captures[1] is undefined!

# CORRECT - capture group defined
- name: example
  paths:
    - /casino/games(/.*)?  # Captures everything after /games
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /games$(uri_captures[1])
```

## Testing Kong Routes

**Method 1: Direct curl testing**

```bash
TOKEN="<jwt-token>"

curl -v -X GET "http://135.171.244.223/casino/games" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: default"
```

**Method 2: Kong admin API inspection**

```bash
# Port-forward Kong admin API
kubectl port-forward -n applications svc/kong-gateway-staging-kong-admin 8001:8001 &

# List all routes
curl -s http://localhost:8001/routes | python -m json.tool

# Get specific route
curl -s http://localhost:8001/routes/casino-games | python -m json.tool
```

**Method 3: Check Kong logs**

```bash
# Follow Kong proxy logs
kubectl logs -f -n applications deployment/kong-gateway-staging-kong -c proxy

# Look for request processing
# Example log: "GET /casino/games HTTP/1.1" 200
```

## Troubleshooting

**404 Not Found**
- Check route path matches frontend request path exactly
- Verify service name is correct
- Check backend service is running: `kubectl get pods -n applications`

**502 Bad Gateway**
- Backend service is down or unreachable
- Check service URL in Kong config matches Kubernetes service name
- Verify backend pod is ready: `kubectl get pods -n applications`

**Path not transformed correctly**
- Check regex capture groups are defined correctly
- Verify request-transformer uri replacement uses correct capture index
- Test regex at https://regex101.com/

## References

- Kong request-transformer plugin: https://docs.konghq.com/hub/kong-inc/request-transformer/
- Kong DB-less configuration: https://docs.konghq.com/gateway/latest/production/deployment-topologies/db-less-and-declarative-config/
```

**Step 2: Commit routing documentation**

```bash
git add docs/kong-routing-patterns.md
git commit -m "docs: add Kong routing patterns guide

- Document regex capture pattern for path transformation
- Explain service routing by prefix
- Common mistakes and troubleshooting
- Testing methods for Kong routes"
```

**Step 3: Push documentation**

```bash
git push origin staging
```

---

## Success Criteria

- ✅ All casino games endpoints return HTTP 200 (not 404)
- ✅ Categories route to game-catalog service (not aggregator-integration)
- ✅ Recommendations route to game-catalog service (not aggregator-integration)
- ✅ Path transformations correctly strip /casino prefix
- ✅ Game launch endpoint still works (no regression)
- ✅ Configuration backed up before changes
- ✅ Verification report created with test results
- ✅ Routing patterns documented for future reference

## Rollback Plan

If critical issues occur:

1. **Restore backup configuration**:
```bash
kubectl create configmap kong-gateway-staging-kong-custom-dbless-config \
  --from-file=kong.yml=kong-config-backup-player-portal-20251223.yaml \
  --dry-run=client -o yaml | kubectl apply -f - -n applications
```

2. **Restart Kong pods**:
```bash
kubectl rollout restart deployment kong-gateway-staging-kong -n applications
kubectl rollout status deployment kong-gateway-staging-kong -n applications
```

3. **Verify rollback**:
```bash
curl -s http://135.171.244.223/api/v1/health/live
```

4. **Git revert commits**:
```bash
git revert HEAD~6..HEAD  # Revert last 6 commits
git push origin staging
```

## Related Skills

- @superpowers:verification-before-completion - Run verification commands before claiming success
- @superpowers:systematic-debugging - If endpoints return unexpected errors
- @superpowers:root-cause-tracing - If issues occur deep in request chain
