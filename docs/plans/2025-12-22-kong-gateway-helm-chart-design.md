# Kong Gateway Helm Chart Design

**Date:** 2025-12-22
**Status:** Approved
**Owner:** Platform Team

## Overview

Design for a dedicated Kong Gateway Helm chart to manage API routing for all NexusGames frontends (Admin Portal, Player Portal, and Affiliator Portal). Kong will run in DB-less mode with declarative configuration, managed via GitOps (ArgoCD).

**Endpoints Coverage:**
- Admin Portal: ~103 endpoints
- Player Portal: ~76 endpoints
- Affiliator Portal: ~37 endpoints
- **Total: ~216 endpoints**

## Architecture

### Traffic Flow

```
Frontend Applications (browser)
├── Admin Portal (admin.nexusgames.xyz)
├── Player Portal (play.nexusgames.xyz)
└── Affiliator Portal (affiliates.nexusgames.xyz)
    ↓
NGINX Ingress Controller (api.staging.nexusgames.xyz)
    ↓ SSL termination, CORS
Kong Gateway Proxy Service (kong-gateway-kong-proxy:8000)
    ↓ Route matching, rate limiting, metrics, request correlation
Backend Microservices
├── auth-service (player/admin/affiliate auth)
├── gammatrix-core (players, wallets, transactions, betting)
├── bonus-engine (bonuses, loyalty, gamification)
├── money-matrix (payments, withdrawals)
├── partner-matrix (affiliates, commissions, fraud)
├── white-label-engine (tenants, domains)
├── aggregator-integration (games, providers, launch)
├── compliance-engine (KYC, AML, RG)
└── notification-gateway (notifications, websockets)
```

### Key Decisions

1. **Kong in DB-less mode**: Declarative configuration via ConfigMap, no database needed
2. **Dedicated Helm chart**: `infrastructure/helm/kong-gateway/` separate from ingress chart
3. **Official Kong Helm chart dependency**: Leverage Kong's maintained chart, provide config only
4. **Direct passthrough routing**: No path transformation, routes pass through unchanged
5. **Minimal plugins**: rate-limiting, correlation-id, prometheus (no auth duplication)
6. **Service per microservice**: One Kong service per backend for granular control
7. **Environment overrides**: Single values.yaml with staging/production overrides

## Chart Structure

```
infrastructure/helm/kong-gateway/
├── Chart.yaml                    # Chart metadata + Kong dependency
├── values.yaml                   # Default config + declarative routing
├── values-staging.yaml           # Staging overrides
├── values-production.yaml        # Production overrides
└── templates/
    └── _helpers.tpl             # Template helpers
```

### Chart.yaml

```yaml
apiVersion: v2
name: kong-gateway
description: Kong API Gateway with declarative routing for NexusGames Platform
type: application
version: 1.0.0
appVersion: "3.4"

dependencies:
  - name: kong
    version: "2.38.0"
    repository: https://charts.konghq.com
```

## Configuration Structure

### values.yaml (Base Configuration)

#### Kong Chart Settings

```yaml
# Kong deployment configuration
kong:
  env:
    database: "off"  # DB-less mode
    declarative_config: /kong_dbless/kong.yaml
    nginx_worker_processes: "2"

  image:
    repository: kong
    tag: "3.4"

  proxy:
    enabled: true
    type: ClusterIP
    http:
      enabled: true
      servicePort: 8000
      containerPort: 8000

  admin:
    enabled: true
    type: ClusterIP
    http:
      enabled: true
      servicePort: 8001
      containerPort: 8001

  resources:
    limits:
      cpu: 1000m
      memory: 1Gi
    requests:
      cpu: 500m
      memory: 512Mi

  replicaCount: 2
```

#### Declarative Configuration

```yaml
declarativeConfig:
  _format_version: "3.0"

  # Backend services
  services:
    - name: auth-service
      url: http://auth-service-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: gammatrix-core
      url: http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 60000
      write_timeout: 60000

    - name: bonus-engine
      url: http://bonus-engine-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: money-matrix
      url: http://money-matrix-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 10000
      read_timeout: 60000
      write_timeout: 60000

    - name: partner-matrix
      url: http://partner-matrix-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: white-label-engine
      url: http://white-label-engine-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: aggregator-integration
      url: http://aggregator-integration-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: compliance-engine
      url: http://compliance-engine-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000

    - name: notification-gateway
      url: http://notification-gateway-nexusgames-service.applications.svc.cluster.local:3000
      retries: 3
      connect_timeout: 5000
      read_timeout: 30000
      write_timeout: 30000
```

## Route Mappings (All Frontends)

This section defines all routes for Admin Portal, Player Portal, and Affiliator Portal.

### Admin Portal Routes (~103 endpoints)

Routes organized by backend service, covering 103 admin portal endpoints:

```yaml
  routes:
    # ========================================
    # Auth Service (4 endpoints)
    # ========================================
    - name: auth-admin-login
      service: auth-service
      paths: [/auth/api/v1/auth/admin/login]
      methods: [POST]
      strip_path: false

    - name: auth-admin-api
      service: auth-service
      paths: [/api/v1/auth/admin/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Gammatrix Core (Players, Wallets, Admin)
    # ========================================
    - name: gammatrix-players
      service: gammatrix-core
      paths: [/api/v1/players(/.*)?]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    - name: gammatrix-wallets
      service: gammatrix-core
      paths: [/api/v1/wallets/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    - name: gammatrix-admin
      service: gammatrix-core
      paths: [/api/v1/admin/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    - name: gammatrix-transactions
      service: gammatrix-core
      paths: [/api/v1/transactions(/.*)?]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Bonus Engine (Bonuses, Templates, Campaigns)
    # ========================================
    - name: bonus-engine-api
      service: bonus-engine
      paths: [/bonus/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Money Matrix (Payments, Withdrawals)
    # ========================================
    - name: money-matrix-payments
      service: money-matrix
      paths: [/money/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    - name: money-matrix-withdrawals
      service: money-matrix
      paths: [/api/v1/withdrawals/.*]
      methods: [GET, POST, PUT]
      strip_path: false

    # ========================================
    # Partner Matrix (Affiliates, Commissions)
    # ========================================
    - name: partner-matrix-partners
      service: partner-matrix
      paths: [/partners(/.*)?]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    - name: partner-matrix-commissions
      service: partner-matrix
      paths: [/commissions/.*]
      methods: [GET, POST, PUT, PATCH, DELETE]
      strip_path: false

    - name: partner-matrix-reports
      service: partner-matrix
      paths: [/reports/.*]
      methods: [GET]
      strip_path: false

    # ========================================
    # White Label Engine (Tenants)
    # ========================================
    - name: white-label-tenants
      service: white-label-engine
      paths: [/whitelabel/api/v1/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Aggregator Integration (Games, Free Rounds)
    # ========================================
    - name: aggregator-games
      service: aggregator-integration
      paths: [/games(/.*)?]
      methods: [GET, POST, PUT]
      strip_path: false

    - name: aggregator-providers
      service: aggregator-integration
      paths: [/providers(/.*)?]
      methods: [GET]
      strip_path: false

    - name: aggregator-free-rounds
      service: aggregator-integration
      paths: [/aggregator/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Compliance Engine (KYC, AML, RG)
    # ========================================
    - name: compliance-kyc
      service: compliance-engine
      paths: [/gammatrix/api/v1/compliance/.*]
      methods: [GET, POST, PUT]
      strip_path: false

    - name: compliance-api
      service: compliance-engine
      paths: [/compliance/.*]
      methods: [GET, POST, PUT]
      strip_path: false

    # ========================================
    # Campaigns (if separate from bonus-engine)
    # ========================================
    - name: campaigns-api
      service: bonus-engine
      paths: [/campaigns(/.*)?]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false
```

### Player Portal Routes (~76 endpoints)

Routes for player-facing portal covering authentication, games, wallet, bonuses, and transactions:

```yaml
  routes:
    # ========================================
    # Player Authentication (5 endpoints)
    # ========================================
    - name: player-auth-login
      service: auth-service
      paths: [/api/v1/auth/login]
      methods: [POST]
      strip_path: false

    - name: player-auth-register
      service: auth-service
      paths: [/api/v1/auth/register]
      methods: [POST]
      strip_path: false

    - name: player-auth-api
      service: auth-service
      paths: [/api/v1/auth/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Player Profile (3 endpoints)
    # ========================================
    - name: player-profile
      service: gammatrix-core
      paths: [/api/v1/players/.*]
      methods: [GET, PUT, POST]
      strip_path: false

    # ========================================
    # Wallet Operations (6 endpoints)
    # ========================================
    - name: player-wallet
      service: gammatrix-core
      paths: [/api/v1/wallet]
      methods: [GET]
      strip_path: false

    - name: player-wallets
      service: gammatrix-core
      paths: [/api/v1/wallets/.*]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Transactions & Betting (6 endpoints)
    # ========================================
    - name: player-transactions
      service: gammatrix-core
      paths: [/api/v1/transactions/.*]
      methods: [GET]
      strip_path: false

    - name: player-betting
      service: gammatrix-core
      paths: [/api/v1/betting/.*]
      methods: [GET]
      strip_path: false

    # ========================================
    # Game Catalog (8 endpoints)
    # ========================================
    - name: casino-games
      service: aggregator-integration
      paths: [/casino/games(/.*)?]
      methods: [GET]
      strip_path: false

    - name: casino-providers
      service: aggregator-integration
      paths: [/casino/providers(/.*)?]
      methods: [GET]
      strip_path: false

    - name: casino-categories
      service: aggregator-integration
      paths: [/casino/categories(/.*)?]
      methods: [GET]
      strip_path: false

    - name: casino-recommendations
      service: aggregator-integration
      paths: [/casino/recommendations/.*]
      methods: [GET]
      strip_path: false

    # ========================================
    # Game Launch (1 endpoint)
    # ========================================
    - name: game-launch
      service: aggregator-integration
      paths: [/v1/api/launch/.*]
      methods: [POST]
      strip_path: false

    # ========================================
    # Payments (10 endpoints)
    # ========================================
    - name: player-payments
      service: money-matrix
      paths: [/money/api/v1/payments/.*]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Bonuses (9 endpoints)
    # ========================================
    - name: player-bonuses
      service: bonus-engine
      paths: [/bonus(/.*)?]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Gamification (5 endpoints)
    # ========================================
    - name: player-gamification
      service: bonus-engine
      paths: [/bonus/gamification/.*]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Loyalty (3 endpoints)
    # ========================================
    - name: player-loyalty
      service: bonus-engine
      paths: [/bonus/loyalty/.*]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Notifications (4 endpoints)
    # ========================================
    - name: player-notifications
      service: notification-gateway
      paths: [/notifications/.*]
      methods: [GET, PATCH, DELETE]
      strip_path: false

    # ========================================
    # Referrals (4 endpoints)
    # ========================================
    - name: player-referrals
      service: gammatrix-core
      paths: [/api/v1/referral/.*]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Health & Tenant (5 endpoints)
    # ========================================
    - name: player-health
      service: gammatrix-core
      paths: [/api/v1/health/.*]
      methods: [GET]
      strip_path: false

    - name: player-tenant
      service: white-label-engine
      paths: [/tenants/.*]
      methods: [GET]
      strip_path: false
```

### Affiliator Portal Routes (~37 endpoints)

Routes for affiliate/partner portal covering commissions, analytics, and fraud detection:

```yaml
  routes:
    # ========================================
    # Affiliate Authentication (5 endpoints)
    # ========================================
    - name: affiliate-auth
      service: partner-matrix
      paths: [/partner/auth/.*]
      methods: [GET, POST, PUT, DELETE]
      strip_path: false

    # ========================================
    # Dashboard & Analytics (6 endpoints)
    # ========================================
    - name: affiliate-dashboard
      service: partner-matrix
      paths: [/partner/partners/dashboard/.*]
      methods: [GET]
      strip_path: false

    - name: affiliate-analytics
      service: partner-matrix
      paths: [/partner/analytics/.*]
      methods: [GET]
      strip_path: false

    # ========================================
    # Commissions (4 endpoints)
    # ========================================
    - name: affiliate-commissions
      service: partner-matrix
      paths: [/partner/commissions(/.*)?]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Payouts (4 endpoints)
    # ========================================
    - name: affiliate-payouts
      service: partner-matrix
      paths: [/partner/payouts(/.*)?]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Reports (3 endpoints)
    # ========================================
    - name: affiliate-reports
      service: partner-matrix
      paths: [/partner/reports/.*]
      methods: [GET]
      strip_path: false

    # ========================================
    # Fraud Detection (5 endpoints)
    # ========================================
    - name: affiliate-fraud
      service: partner-matrix
      paths: [/partner/fraud/.*]
      methods: [GET, POST, PUT]
      strip_path: false

    # ========================================
    # Marketing (3 endpoints)
    # ========================================
    - name: affiliate-marketing
      service: partner-matrix
      paths: [/partner/marketing/.*]
      methods: [GET, POST]
      strip_path: false

    # ========================================
    # Campaigns (5 endpoints - planned)
    # ========================================
    - name: affiliate-campaigns
      service: partner-matrix
      paths: [/partner/campaigns(/.*)?]
      methods: [GET, POST, PUT]
      strip_path: false

    # ========================================
    # Affiliate Tenants (2 endpoints)
    # ========================================
    - name: affiliate-tenants
      service: white-label-engine
      paths: [/partner/tenants/.*]
      methods: [GET]
      strip_path: false
```

## Global Plugins

```yaml
  plugins:
    - name: rate-limiting
      config:
        minute: 1000
        hour: 10000
        policy: local

    - name: correlation-id
      config:
        header_name: X-Request-ID
        generator: uuid
        echo_downstream: false

    - name: prometheus
      config:
        per_consumer: false
```

## Environment Overrides

### values-staging.yaml

```yaml
kong:
  image:
    tag: "3.4"

  resources:
    limits:
      cpu: 500m
      memory: 512Mi
    requests:
      cpu: 250m
      memory: 256Mi

  replicaCount: 2

declarativeConfig:
  plugins:
    - name: rate-limiting
      config:
        minute: 5000
        hour: 100000
        policy: local

    - name: correlation-id
      config:
        header_name: X-Request-ID
        generator: uuid
        echo_downstream: true  # Return request ID for debugging

    - name: prometheus
      config:
        per_consumer: false
```

### values-production.yaml

```yaml
kong:
  image:
    tag: "3.4"

  resources:
    limits:
      cpu: 2000m
      memory: 2Gi
    requests:
      cpu: 1000m
      memory: 1Gi

  replicaCount: 3  # HA setup

declarativeConfig:
  plugins:
    - name: rate-limiting
      config:
        minute: 1000
        hour: 10000
        policy: redis  # Distributed rate limiting
        redis_host: redis-service.applications.svc.cluster.local
        redis_port: 6379

    - name: correlation-id
      config:
        header_name: X-Request-ID
        generator: uuid
        echo_downstream: false

    - name: prometheus
      config:
        per_consumer: false
```

## NGINX Ingress Integration

Update existing ingress chart to route to Kong:

**infrastructure/helm/ingress/values-staging.yaml:**

```yaml
kong:
  enabled: true
  certIssuer: letsencrypt-staging

  hosts:
    - api.staging.nexusgames.xyz

  tls:
    enabled: true
    secretName: api-staging-tls

  paths:
    - path: /
      pathType: Prefix
      serviceName: kong-gateway-kong-proxy  # Changed from api-gateway-nexusgames-service
      servicePort: 8000
```

## ArgoCD Deployment

### ArgoCD Application Manifest

**infrastructure/argocd/kong-gateway-staging.yaml:**

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: kong-gateway-staging
  namespace: argocd
spec:
  project: nexusgames

  source:
    repoURL: <your-git-repo-url>
    targetRevision: staging
    path: infrastructure/helm/kong-gateway
    helm:
      valueFiles:
        - values.yaml
        - values-staging.yaml

  destination:
    server: https://kubernetes.default.svc
    namespace: applications

  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true

  ignoreDifferences:
    - group: ""
      kind: ConfigMap
      jsonPointers:
        - /data/kong.yml
```

### Deployment Workflow

1. Commit chart changes to git (staging branch)
2. ArgoCD detects changes automatically
3. ArgoCD syncs changes to cluster
4. Kong auto-reloads declarative config from updated ConfigMap
5. No downtime - Kong reloads seamlessly

## Testing & Validation

### Post-Deployment Tests

1. **Check Kong health:**
```bash
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

2. **Verify declarative config loaded:**
```bash
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001
curl http://localhost:8001/status
# Expected: database: off, configuration_hash: <hash>
```

3. **Test route matching:**
```bash
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000

# Test auth endpoint
curl -X POST http://localhost:8000/auth/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com","password":"test123"}'
```

4. **Verify backend routing:**
```bash
kubectl logs -n applications deployment/kong-gateway-kong --tail=50
# Should show: route matched, service: auth-service, upstream: auth-service-nexusgames-service:3000
```

5. **End-to-end test from all portals:**

   **Admin Portal:**
   - Point frontend to `https://api.staging.nexusgames.xyz`
   - Login via admin portal UI
   - Verify all 103 endpoints work

   **Player Portal:**
   - Test game launch, wallet operations, bonuses
   - Verify all 76 endpoints work

   **Affiliator Portal:**
   - Test dashboard, commissions, reports
   - Verify all 37 endpoints work

## Monitoring

### Prometheus Metrics

Kong exposes metrics at `:8001/metrics`:

```bash
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001
curl http://localhost:8001/metrics
```

**Key metrics to monitor:**
- `kong_http_requests_total` - Request count by route
- `kong_latency_bucket` - Latency distribution
- `kong_bandwidth_bytes` - Traffic volume
- `kong_upstream_target_health` - Backend service health

### Logging

```bash
# Kong access logs
kubectl logs -n applications deployment/kong-gateway-kong -f

# Filter by route name
kubectl logs -n applications deployment/kong-gateway-kong --tail=100 | grep "route.name"
```

## Troubleshooting

| Issue | Symptom | Solution |
|-------|---------|----------|
| 404 Not Found | Route not matching | Check route path regex in `declarativeConfig`, verify with `deck validate` |
| 502 Bad Gateway | Can't reach backend | Verify service URL (Kubernetes DNS), check backend pod health |
| Config not reloading | Changes not applied | Check ConfigMap: `kubectl get cm -n applications -l app=kong` |
| 429 Rate Limited | Too many requests | Adjust `rate-limiting` plugin config in values file |
| High latency | Slow responses | Check `read_timeout` and backend service performance |

### Validate Config Before Deploy

```bash
# Extract declarative config from values.yaml
yq eval '.declarativeConfig' values.yaml > /tmp/kong.yaml

# Validate syntax
deck validate --state /tmp/kong.yaml
```

## Migration Plan

### Step 1: Deploy Kong Gateway

```bash
# Add to ArgoCD
kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml

# Verify deployment
kubectl get pods -n applications -l app=kong
```

### Step 2: Update NGINX Ingress

```bash
# Update ingress values in git
git checkout staging
# Edit infrastructure/helm/ingress/values-staging.yaml
git add .
git commit -m "feat(ingress): route to Kong gateway"
git push origin staging

# ArgoCD will auto-sync
```

### Step 3: Delete Old API Gateway

```bash
# Once Kong is verified working
kubectl delete deployment api-gateway-nexusgames-service -n applications
kubectl delete svc api-gateway-nexusgames-service -n applications
```

## Success Criteria

- [ ] Kong deployed via ArgoCD successfully
- [ ] All 216 endpoints route correctly across all frontends:
  - [ ] Admin Portal: 103 endpoints working
  - [ ] Player Portal: 76 endpoints working
  - [ ] Affiliator Portal: 37 endpoints working
- [ ] No 404 errors on known routes
- [ ] Rate limiting works as configured per environment
- [ ] Prometheus metrics exposed and scraped
- [ ] Request tracing with X-Request-ID works across all services
- [ ] Config changes via git trigger ArgoCD sync automatically
- [ ] Zero downtime when updating routes
- [ ] All three frontends work end-to-end:
  - [ ] Admin portal: Full CRUD operations on all resources
  - [ ] Player portal: Game launch, payments, bonuses functional
  - [ ] Affiliator portal: Dashboard, commissions, reports accessible

## Future Enhancements

1. **Per-route plugins**: Add route-specific rate limits for heavy endpoints (e.g., game launch, payment processing)
2. **Redis for rate limiting**: Use distributed rate limiting in production with Redis cluster
3. **Request/response transformers**: Add headers, modify payloads if needed for legacy compatibility
4. **IP restrictions**: Whitelist/blacklist IPs for admin endpoints and fraud prevention
5. **GraphQL routes**: Add routing for GraphQL federation if implementing unified GraphQL API
6. **WebSocket routing**: Add WebSocket support for real-time notifications and live updates
7. **Canary routing**: Route percentage of traffic to new service versions for gradual rollouts
8. **Circuit breaker**: Add resilience plugin for failing upstream services to prevent cascading failures
9. **API versioning**: Support multiple API versions simultaneously (v1, v2) with version-specific routing
10. **Geographic routing**: Route requests to region-specific backends based on client location

## References

- [Kong Helm Chart Documentation](https://github.com/Kong/charts)
- [Kong DB-less Mode](https://docs.konghq.com/gateway/latest/production/deployment-topologies/db-less-and-declarative-config/)
- [Kong Declarative Config Format](https://docs.konghq.com/gateway/latest/production/deployment-topologies/db-less-and-declarative-config/#the-declarative-configuration-format)
- [Admin Portal Backend Endpoints](G:\nexdev\NexusGamesFrontend\nexus-admin-portal\docs\BACKEND_ENDPOINTS.md)
- [Player Portal API Endpoints](G:\nexdev\NexusGamesFrontend\nexus-player-portal\docs\API_ENDPOINTS.md)
- [Affiliator Portal Backend Endpoints](G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\docs\BACKEND_ENDPOINTS.md)
- [Platform Architecture Overview](G:\nexdev\NexusGamesPlatform\docs\architecture\OVERVIEW.md)
