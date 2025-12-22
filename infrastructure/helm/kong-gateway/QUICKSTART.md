# Kong Gateway Quick Start

Get Kong Gateway running in 5 minutes.

## Prerequisites

- `kubectl` configured for staging cluster
- `helm` 3.0+
- ArgoCD access
- Git repository access

## Quick Deploy (Staging)

### Step 1: Deploy via ArgoCD

```bash
kubectl apply -f infrastructure/argocd/kong-gateway-staging.yaml
```

**Expected output:**
```
application.argoproj.io/kong-gateway-staging created
```

### Step 2: Wait for Deployment

```bash
kubectl wait --for=condition=available --timeout=300s \
  deployment/kong-gateway-kong -n applications
```

**Expected output:**
```
deployment.apps/kong-gateway-kong condition met
```

### Step 3: Verify Pods Ready

```bash
kubectl get pods -n applications -l app.kubernetes.io/name=kong
```

**Expected output:**
```
NAME                              READY   STATUS    RESTARTS   AGE
kong-gateway-kong-xxx             2/2     Running   0          30s
kong-gateway-kong-yyy             2/2     Running   0          25s
```

## Quick Deploy (Production)

### Step 1: Update repo reference

Edit `infrastructure/argocd/kong-gateway-production.yaml`:

```bash
# Change targetRevision to your main branch
sed -i 's/staging/main/' infrastructure/argocd/kong-gateway-production.yaml
```

### Step 2: Deploy Application

```bash
kubectl apply -f infrastructure/argocd/kong-gateway-production.yaml
```

### Step 3: Manually Sync (Production requires approval)

```bash
argocd app sync kong-gateway-production
```

## Verify Deployment

### Check Kong Health

```bash
kubectl exec -n applications deployment/kong-gateway-kong -- kong health
```

**Expected output:**
```
Kong is healthy
```

### Check Services Loaded

```bash
POD=$(kubectl get pods -n applications -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n applications $POD -- curl -s http://localhost:8001/services | jq '.data | length'
```

**Expected output:**
```
9
```

### Check Routes Loaded

```bash
POD=$(kubectl get pods -n applications -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n applications $POD -- curl -s http://localhost:8001/routes | jq '.data | length'
```

**Expected output:**
```
50
```

### Check Status

```bash
POD=$(kubectl get pods -n applications -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n applications $POD -- curl -s http://localhost:8001/status | jq '.'
```

**Expected output:**
```json
{
  "database": {
    "reachable": false
  },
  "memory": {
    "lua_shared_dicts": {
      "kong": { "allocated_slabs": 1, "capacity": 5242880 }
    }
  },
  "configuration_hash": "abc123...",
  "plugins": {
    "enabled_in_cluster": [...],
    "running": "3.4"
  }
}
```

## Test Routes

### Admin Portal Route

```bash
# Port-forward to Kong
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000 &
PF_PID=$!

# Test admin login
curl -X POST http://localhost:8000/auth/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com","password":"test123"}'

kill $PF_PID
```

**Expected output:**
```json
{
  "token": "...",
  "user": {...}
}
```
(or auth service response)

### Player Portal Route

```bash
# Port-forward
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000 &
PF_PID=$!

# Test player register
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"player@test.com","password":"test123","username":"testplayer"}'

kill $PF_PID
```

**Expected output:**
```json
{
  "id": "...",
  "email": "player@test.com",
  "token": "..."
}
```
(or auth service response)

### Affiliator Route

```bash
# Port-forward
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000 &
PF_PID=$!

# Test affiliate dashboard
curl -X GET http://localhost:8000/partner/partners/dashboard/123 \
  -H "Authorization: Bearer YOUR_TOKEN"

kill $PF_PID
```

**Expected output:**
```json
{
  "partners": [...],
  "stats": {...}
}
```
(or partner service response)

## Monitor Deployment

### View Logs

```bash
kubectl logs -n applications deployment/kong-gateway-kong -f
```

### View Metrics

```bash
# Port-forward to admin API
kubectl port-forward -n applications svc/kong-gateway-kong-admin 8001:8001 &

# Get metrics
curl http://localhost:8001/metrics | head -50

# Kill port-forward
pkill -f "port-forward.*8001:8001"
```

### Watch Deployment Status

```bash
watch kubectl get deployment -n applications kong-gateway-kong
```

## Troubleshooting

### Pod Won't Start

```bash
# Check pod events
kubectl describe pod -n applications -l app.kubernetes.io/name=kong

# Check logs for startup errors
kubectl logs -n applications -l app.kubernetes.io/name=kong --previous
```

**Common issues:**
- `ImagePullBackOff`: Kong image not available, check registry
- `CrashLoopBackOff`: Check config syntax, verify ConfigMap exists
- `Pending`: Check node resources, labels/taints

### Route Not Matching (404)

```bash
# Check route configuration
POD=$(kubectl get pods -n applications -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n applications $POD -- curl -s http://localhost:8001/routes | jq '.data[] | {name, paths, methods}'

# Tail logs for routing errors
kubectl logs -n applications deployment/kong-gateway-kong -f | grep "no Route found"
```

**Common issues:**
- Path regex doesn't match request URL (check `values.yaml` route paths)
- Route name conflicts
- Service not responding (check backend service health)

### Config Not Reloading

```bash
# Check if ConfigMap is mounted
kubectl get configmap -n applications -l app.kubernetes.io/name=kong

# Verify config in pod
POD=$(kubectl get pods -n applications -l app.kubernetes.io/name=kong -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n applications $POD -- cat /kong_dbless/kong.yaml | head -20

# Restart Kong to reload
kubectl rollout restart deployment/kong-gateway-kong -n applications
```

### High Memory Usage

```bash
# Check resource usage
kubectl top pods -n applications -l app.kubernetes.io/name=kong

# Increase limits in values-staging.yaml or values-production.yaml
# Then ArgoCD will auto-sync
```

### Rate Limit Errors (429)

```bash
# Check rate limit config in values.yaml:
# declarativeConfig.plugins.name: rate-limiting

# For staging: minute: 5000, hour: 100000
# For production: minute: 1000, hour: 10000

# Adjust and commit, ArgoCD syncs automatically
```

## Next Steps

- [ ] Run validation script: `./infrastructure/helm/kong-gateway/tests/validate.sh`
- [ ] Test all three frontend portals
- [ ] Set up Prometheus scraping for Kong metrics at `:8001/metrics`
- [ ] Configure alerts for rate limit violations
- [ ] Plan production deployment after staging success
- [ ] See [README.md](README.md) for full documentation
- [ ] See [Design Document](../../docs/plans/2025-12-22-kong-gateway-implementation.md)
