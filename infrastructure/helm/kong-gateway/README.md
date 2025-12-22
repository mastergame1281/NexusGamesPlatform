# Kong Gateway Helm Chart

Kong API Gateway with declarative routing for NexusGames Platform.

## Overview

This chart deploys Kong Gateway in DB-less mode with declarative configuration for routing all three frontends:
- **Admin Portal**: ~103 endpoints
- **Player Portal**: ~76 endpoints
- **Affiliator Portal**: ~37 endpoints

**Total: 216 endpoints**

Kong operates in DB-less mode with auto-reloading declarative configuration, enabling seamless route and plugin updates without service restarts.

## Architecture

- **Kong Mode**: DB-less with declarative config
- **Configuration**: ConfigMap-based, auto-reloads on changes
- **Deployment**: Via ArgoCD for GitOps workflow
- **Routes**: Direct passthrough, no path transformation
- **Backend Services**: 9 microservices (auth, games, bonuses, compliance, etc.)

## Features

### Traffic Management
- **Rate Limiting**: Global and per-endpoint rate limits
- **Request Routing**: 52+ routes covering 216 endpoints
- **Load Balancing**: Round-robin across backend service replicas
- **Path Matching**: Regex-based route pattern matching

### Observability
- **Correlation IDs**: Distributed tracing support
- **Prometheus Metrics**: Full request/response metrics
- **Structured Logging**: JSON logs with request context
- **Admin API**: Port 8001 for configuration management

### Environment Support
- **Base Configuration**: Default values for all environments
- **Staging Overrides**: Higher rate limits, debug logging
- **Production Overrides**: HA setup, Redis rate limiting, strict limits

## Prerequisites

- Kubernetes 1.19+
- Helm 3.0+
- ArgoCD (for GitOps deployment, optional for manual installation)
- kubectl configured to target cluster

## Installation

### Add Kong Helm Repository

```bash
helm repo add kong https://charts.konghq.com
helm repo update
```

### Install Chart (Staging Environment)

```bash
helm install kong-gateway ./infrastructure/helm/kong-gateway \
  --namespace applications \
  --values ./infrastructure/helm/kong-gateway/values-staging.yaml \
  --create-namespace
```

### Install Chart (Production Environment)

```bash
helm install kong-gateway ./infrastructure/helm/kong-gateway \
  --namespace applications \
  --values ./infrastructure/helm/kong-gateway/values-production.yaml \
  --create-namespace
```

### Install via ArgoCD (Recommended)

```bash
# Staging
kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml

# Production
kubectl apply -f infrastructure/argocd/kong-gateway-production.yaml
```

## Configuration

### Environment-Specific Values

| File | Environment | Use Case |
|------|-------------|----------|
| `values.yaml` | Base | Default configuration for all environments |
| `values-staging.yaml` | Staging | Higher rate limits, verbose logging, debug mode |
| `values-production.yaml` | Production | HA deployment, Redis rate limiting, strict limits |

### Key Configuration Sections

#### Backend Services (9 Total)

Configured upstreams for:
- `auth-service`: Authentication and authorization
- `gammatrix-core`: Game engine core functionality
- `bonus-engine`: Player bonus calculations
- `money-matrix`: Financial transactions
- `partner-matrix`: Partner integrations
- `white-label-engine`: Branded portal support
- `aggregator-integration`: Third-party service integration
- `compliance-engine`: Regulatory compliance
- `notification-gateway`: Email and push notifications

#### Routes by Frontend

| Frontend | Routes | Endpoints | Examples |
|----------|--------|-----------|----------|
| Admin Portal | 18 | 103 | Players, bonuses, compliance, reporting |
| Player Portal | 22 | 76 | Auth, games, account, transactions |
| Affiliator Portal | 10 | 37 | Dashboard, referrals, commissions |
| **Total** | **52** | **216** | - |

#### Global Plugins

Three plugins enabled globally across all routes:

1. **rate-limiting**: Protects backends from traffic spikes
   - Staging: 1000 req/min per IP
   - Production: 100 req/min per IP

2. **correlation-id**: Enables distributed tracing
   - Adds `X-Correlation-ID` header to all requests
   - Propagated to backend services

3. **prometheus**: Metrics collection
   - Exposed on admin port `:8001/metrics`
   - Scrape interval: 30 seconds

### Values Structure

```yaml
# Kong image configuration
image:
  repository: kong
  tag: "3.2-alpine"

# Replica count
replicaCount: 1  # Staging: 1, Production: 3+

# Service configuration
service:
  type: ClusterIP
  proxy:
    port: 8000
  admin:
    port: 8001

# Declarative configuration
declarativeConfig:
  upstreams: [9 backend services]
  routes: [52 routes, 216 endpoints]
  plugins: [rate-limiting, correlation-id, prometheus]
```

## Deployment

### Staging Deployment

```bash
# Apply via ArgoCD
kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml

# Monitor rollout
kubectl rollout status deployment/kong-gateway-kong -n applications

# Verify health
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

### Production Deployment

```bash
# Apply via ArgoCD
kubectl apply -f infrastructure/argocd/kong-gateway-production.yaml

# Verify HA status (3+ replicas)
kubectl get pods -n applications -l app.kubernetes.io/name=kong

# Check load balancing
kubectl get endpoints -n applications kong-gateway-kong-proxy
```

### Manual Installation

If not using ArgoCD:

```bash
# Install with custom values
helm install kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-staging.yaml

# Update after changes
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-staging.yaml
```

## Updating Routes and Configuration

### Add New Route

1. **Edit values.yaml:**
```yaml
declarativeConfig:
  routes:
    - name: new-route
      paths: ["/api/v1/new-endpoint"]
      strip_path: true
      service: target-service
```

2. **Commit changes:**
```bash
git add infrastructure/helm/kong-gateway/values.yaml
git commit -m "feat(kong): add new route to /api/v1/new-endpoint"
git push origin staging
```

3. **ArgoCD auto-syncs** (staging) or requires manual sync (production)

4. **Kong reloads** declarative config within 10 seconds

### Modify Rate Limits

```yaml
declarativeConfig:
  plugins:
    - name: rate-limiting
      config:
        minute: 1000  # Staging
        # or 100 for production
```

### Test Configuration Locally

```bash
# Validate Helm syntax
helm lint ./infrastructure/helm/kong-gateway

# Render templates
helm template kong-gateway ./infrastructure/helm/kong-gateway \
  -f values-staging.yaml
```

## Monitoring and Troubleshooting

### Check Kong Health

```bash
# Verify Kong is running
kubectl exec -n applications deployment/kong-gateway-kong -- kong health

# Expected: Kong is healthy
```

### View Prometheus Metrics

```bash
# Port-forward to admin API
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001

# Fetch metrics
curl http://localhost:8001/metrics | grep kong_
```

### Check Configuration Loaded

```bash
# Port-forward to admin API
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001

# View status
curl http://localhost:8001/status
```

### Test Route

```bash
# Port-forward to proxy
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000

# Test auth endpoint
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"test123"}'
```

### View Logs

```bash
# Stream logs
kubectl logs -n applications deployment/kong-gateway-kong -f

# View recent errors
kubectl logs -n applications deployment/kong-gateway-kong --tail=50 | grep -i error
```

## Troubleshooting

### Pod Not Starting

**Symptom:** Pod stuck in `CrashLoopBackOff` or `Pending` state

**Solution:**
```bash
# Describe pod for events
kubectl describe pod -n applications -l app.kubernetes.io/name=kong

# Check resource requests
kubectl get requests -n applications
```

**Common Causes:**
- Insufficient CPU/memory (production needs 500m/256Mi)
- ConfigMap not mounted (check volumes in pod spec)
- Image pull errors (verify image tag exists)

### Route Not Matching (404 Errors)

**Symptom:** Requests return `404 Not Found` even with matching route

**Solution:**
```bash
# Check routes in Kong admin API
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001
curl http://localhost:8001/routes | jq .

# Verify route path regex in values.yaml
cat infrastructure/helm/kong-gateway/values.yaml | grep -A 5 "routes:"
```

**Common Causes:**
- Incorrect path regex (e.g., missing `^` or `$` anchors)
- Route disabled or service doesn't exist
- Strip path enabled but shouldn't be

### Backend Service Unreachable (502 Bad Gateway)

**Symptom:** Requests return `502 Bad Gateway`

**Solution:**
```bash
# Verify backend service exists
kubectl get svc -n applications | grep target-service

# Check backend pod health
kubectl get pods -n applications -l app=target-service

# Verify network connectivity
kubectl exec -n applications deployment/kong-gateway-kong -- \
  curl -v http://target-service:8080/health
```

**Common Causes:**
- Backend service hostname wrong
- Backend service port incorrect
- Backend pod crashed or unhealthy
- Network policy blocks Kong pod

### Configuration Not Reloading

**Symptom:** Route changes not applied after Helm update

**Solution:**
```bash
# Force Kong reload
kubectl exec -n applications deployment/kong-gateway-kong -- \
  kong restart

# Or redeploy Kong pods
kubectl delete pods -n applications -l app.kubernetes.io/name=kong

# Verify ConfigMap updated
kubectl get configmap -n applications kong-gateway-kong -o yaml
```

**Common Causes:**
- ConfigMap not updated (Helm didn't apply)
- Kong pod not reading ConfigMap (check mount path)
- Syntax error in declarative config

### Rate Limiting Blocking Legitimate Traffic

**Symptom:** Requests rejected with `429 Too Many Requests`

**Solution:**
```bash
# Check current limits
cat infrastructure/helm/kong-gateway/values-staging.yaml | grep -A 10 "rate-limiting"

# Increase for staging (e.g., 5000 req/min)
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-staging.yaml \
  --set kong.plugins.rate-limiting.minute=5000
```

**Common Causes:**
- Limit too low for environment
- No user-based rate limiting (IP-based hits all users behind NAT)
- Test load generator hitting limits

### Database Connectivity (Auth Service)

**Symptom:** Auth routes return `503 Service Unavailable`

**Solution:**
```bash
# Check auth-service logs
kubectl logs -n applications deployment/auth-service

# Verify database connection
kubectl port-forward -n applications deployment/auth-service 8080:8080
curl http://localhost:8080/health/db
```

### Admin API Not Responding

**Symptom:** Cannot port-forward or curl admin API (`:8001`)

**Solution:**
```bash
# Verify admin service exists
kubectl get svc -n applications kong-gateway-kong-admin

# Check Kong admin port binding
kubectl exec -n applications deployment/kong-gateway-kong -- \
  netstat -tlnp | grep 8001

# Restart Kong
kubectl rollout restart deployment/kong-gateway-kong -n applications
```

## Upgrade Procedures

### Upgrade Kong Version

```bash
# 1. Update chart dependency in Chart.yaml
# Change: version: "x.y.z" to "a.b.c"

# 2. Update lock file
helm dependency update ./infrastructure/helm/kong-gateway

# 3. Test upgrade in staging
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-staging.yaml \
  --dry-run

# 4. Perform actual upgrade
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-staging.yaml

# 5. Verify health
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

### Upgrade with Minimal Downtime (Production)

```bash
# 1. Ensure 3+ replicas
kubectl get deployment -n applications kong-gateway-kong

# 2. Update with pod disruption budget
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-production.yaml \
  --set podDisruptionBudget.enabled=true

# 3. Monitor rollout
kubectl rollout status deployment/kong-gateway-kong -n applications -w

# 4. Verify all routes still work
./infrastructure/helm/kong-gateway/tests/validate.sh
```

## Rollback Procedures

### Quick Rollback

```bash
# 1. Revert to previous Helm release
helm rollback kong-gateway -n applications

# 2. Verify Kong is healthy
kubectl exec -n applications deployment/kong-gateway-kong -- kong health

# 3. Test critical routes
curl http://localhost:8000/api/v1/auth/login -X POST
```

### Full Rollback with Git

```bash
# 1. Reset to previous commit
git log --oneline -10  # Find target commit
git reset --hard COMMIT_SHA

# 2. Reapply previous values
helm upgrade kong-gateway ./infrastructure/helm/kong-gateway \
  -n applications \
  -f values-staging.yaml

# 3. Verify operation
kubectl rollout status deployment/kong-gateway-kong -n applications
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

### Rollback from ArgoCD

```bash
# In ArgoCD UI:
# 1. Navigate to kong-gateway-staging application
# 2. Click "History" tab
# 3. Select previous revision
# 4. Click "Rollback"
# 5. Confirm and monitor sync

# Or via CLI:
argocd app rollback kong-gateway-staging [REVISION_NUMBER]
```

## Testing

### Run Validation Script

Comprehensive test covering all environments:

```bash
./infrastructure/helm/kong-gateway/tests/validate.sh
```

Tests:
- Chart structure and syntax
- Values file parsing
- Route count verification (52 routes)
- Backend service configuration
- Plugin configuration
- Health endpoint responses

### Manual Endpoint Testing

```bash
# Admin Portal Auth
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com","password":"test123"}'

# Player Portal Registration
curl -X POST http://localhost:8000/api/v1/players/register \
  -H "Content-Type: application/json" \
  -d '{"email":"player@test.com","password":"test123"}'

# Affiliator Dashboard
curl -X GET http://localhost:8000/api/v1/affiliators/dashboard \
  -H "Authorization: Bearer TOKEN"
```

## Performance Tuning

### Staging Environment

```yaml
replicaCount: 1
resources:
  limits:
    cpu: 200m
    memory: 128Mi
  requests:
    cpu: 100m
    memory: 64Mi
```

Suitable for testing and development.

### Production Environment

```yaml
replicaCount: 3
resources:
  limits:
    cpu: 500m
    memory: 256Mi
  requests:
    cpu: 250m
    memory: 128Mi
```

Includes:
- HA with 3+ replicas
- Redis-backed rate limiting
- Pod disruption budgets
- Horizontal pod autoscaling

### Metrics to Monitor

```bash
# Request rate (req/sec)
curl http://localhost:8001/metrics | grep kong_http_requests_total

# Upstream latency (ms)
curl http://localhost:8001/metrics | grep kong_upstream_latency

# Rate limited requests
curl http://localhost:8001/metrics | grep rate_limiting

# Connection count
curl http://localhost:8001/metrics | grep kong_connections
```

## References

- [Kong Gateway Documentation](https://docs.konghq.com/gateway/)
- [Kong Helm Chart Repository](https://github.com/Kong/charts)
- [DB-less and Declarative Config](https://docs.konghq.com/gateway/latest/production/deployment-topologies/db-less-and-declarative-config/)
- [Design Document](../../docs/plans/2025-12-22-kong-gateway-helm-chart-design.md)
- [Quick Start Guide](./QUICKSTART.md)

## Support

For issues or questions:

1. Check [Troubleshooting](#troubleshooting) section
2. Review Kong logs: `kubectl logs -n applications deployment/kong-gateway-kong`
3. Check admin API status: `kubectl port-forward svc/kong-gateway-kong-admin 8001:8001`
4. Run validation: `./infrastructure/helm/kong-gateway/tests/validate.sh`
