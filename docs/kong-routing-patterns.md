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
