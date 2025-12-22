# Migration Guide: Kong-Only to NGINX + Kong Architecture

## Overview

This guide provides step-by-step instructions for migrating from the current **Kong-only** ingress architecture to the new **NGINX + Kong** two-tier routing architecture.

### Current Architecture

```
Internet → Kong Gateway → All Microservices
```

### Target Architecture

```
Internet → NGINX Ingress Controller → ┬─→ gammatrix-core (callbacks)
                                      ├─→ money-matrix (webhooks)
                                      └─→ Kong Gateway → Other Services
```

### Benefits of Migration

1. **Performance:** 30-50% latency reduction for game callbacks
2. **Security:** IP whitelisting for payment webhooks at ingress level
3. **Reliability:** Reduced points of failure for critical paths
4. **Cost:** Lower Kong resource usage (handles less traffic)
5. **Scalability:** Independent scaling of routing tiers

---

## Prerequisites

Before starting the migration, ensure you have:

- [ ] **NGINX Ingress Controller** deployed
- [ ] **cert-manager** installed and configured
- [ ] **Let's Encrypt ClusterIssuer** created
- [ ] **ArgoCD** access with sync permissions
- [ ] **DNS** access to create/modify A records
- [ ] **Staging environment** for testing
- [ ] **Rollback plan** prepared
- [ ] **Monitoring** dashboards ready

---

## Migration Strategy

We will use a **phased rollout** approach:

1. **Phase 0:** Prerequisites and preparation
2. **Phase 1:** Deploy NGINX Ingress in staging (parallel)
3. **Phase 2:** Test and validate staging
4. **Phase 3:** DNS cutover for staging
5. **Phase 4:** Monitor staging for 48 hours
6. **Phase 5:** Deploy to production (parallel)
7. **Phase 6:** Canary DNS cutover for production
8. **Phase 7:** Full production cutover
9. **Phase 8:** Cleanup old configurations

**Total estimated time:** 5-7 days (including monitoring periods)

---

## Phase 0: Prerequisites and Preparation

### Step 0.1: Install NGINX Ingress Controller

If not already installed:

```bash
# Add Helm repository
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update

# Install NGINX Ingress Controller
helm install ingress-nginx ingress-nginx/ingress-nginx \
  --namespace ingress-nginx \
  --create-namespace \
  --set controller.replicaCount=3 \
  --set controller.service.type=LoadBalancer \
  --set controller.metrics.enabled=true \
  --set controller.podAnnotations."prometheus\.io/scrape"=true \
  --set controller.podAnnotations."prometheus\.io/port"=10254 \
  --set controller.config.use-forwarded-headers="true" \
  --set controller.config.compute-full-forwarded-for="true"

# Wait for external IP assignment
kubectl get svc -n ingress-nginx ingress-nginx-controller -w
```

**Expected output:**
```
NAME                                 TYPE           EXTERNAL-IP
ingress-nginx-controller             LoadBalancer   <EXTERNAL-IP>
```

**Note the EXTERNAL-IP** - you'll need it for DNS configuration.

### Step 0.2: Verify cert-manager

```bash
# Check cert-manager is running
kubectl get pods -n cert-manager

# Verify ClusterIssuer exists
kubectl get clusterissuer

# Expected output should include:
# letsencrypt-prod
# letsencrypt-staging
```

If ClusterIssuer doesn't exist, create it:

```bash
cat <<EOF | kubectl apply -f -
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: devops@nexusgames.com
    privateKeySecretRef:
      name: letsencrypt-prod-key
    solvers:
    - http01:
        ingress:
          class: nginx
---
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-staging
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: devops@nexusgames.com
    privateKeySecretRef:
      name: letsencrypt-staging-key
    solvers:
    - http01:
        ingress:
          class: nginx
EOF
```

### Step 0.3: Backup Current Configuration

```bash
# Backup current Kong ingress configurations
kubectl get ingress -n applications -o yaml > backup-kong-ingress-$(date +%Y%m%d).yaml

# Backup Kong services and routes
kubectl get kongservice -A -o yaml > backup-kong-services-$(date +%Y%m%d).yaml
kubectl get kongroute -A -o yaml > backup-kong-routes-$(date +%Y%m%d).yaml

# Backup Kong plugins
kubectl get kongplugin -A -o yaml > backup-kong-plugins-$(date +%Y%m%d).yaml
```

### Step 0.4: Document Current DNS Records

Document existing DNS configuration:

```bash
# Query current DNS records
nslookup api.staging.nexusgames.xyz
nslookup api.prod.nexusgames.xyz

# Save to file
cat > current-dns.txt <<EOF
api.staging.nexusgames.xyz → <CURRENT_IP>
api.prod.nexusgames.xyz → <CURRENT_IP>
EOF
```

---

## Phase 1: Deploy NGINX Ingress in Staging (Parallel)

### Step 1.1: Create DNS Records for New Domains

Create new DNS A records pointing to the NGINX Ingress Controller external IP:

```bash
# Get NGINX external IP
NGINX_IP=$(kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
echo "NGINX Ingress IP: $NGINX_IP"
```

**Create these DNS records:**

| Record Type | Name | Value | TTL |
|-------------|------|-------|-----|
| A | callback.staging.nexusgames.xyz | `$NGINX_IP` | 300 |
| A | webhook.staging.nexusgames.xyz | `$NGINX_IP` | 300 |
| A | api-new.staging.nexusgames.xyz | `$NGINX_IP` | 300 |

**Note:** We use `api-new` initially for testing alongside existing `api` domain.

### Step 1.2: Deploy Ingress Chart via ArgoCD

**Option A: Using ArgoCD UI**

1. Navigate to ArgoCD UI
2. Click "NEW APP"
3. Fill in details:
   - **Application Name:** nexusgames-ingress-staging
   - **Project:** nexusgames
   - **Sync Policy:** Manual (for first deployment)
   - **Repository URL:** https://github.com/nexusgames/NexusGamesPlatform.git
   - **Revision:** staging
   - **Path:** infrastructure/helm/ingress
   - **Helm Values:** values-staging.yaml
   - **Destination Cluster:** in-cluster
   - **Destination Namespace:** applications
4. Click "CREATE"
5. Click "SYNC" → "SYNCHRONIZE"

**Option B: Using ArgoCD CLI**

```bash
# Apply the ArgoCD Application manifest
kubectl apply -f infrastructure/argocd/applications/ingress-staging.yaml

# Trigger sync
argocd app sync nexusgames-ingress-staging

# Watch sync progress
argocd app get nexusgames-ingress-staging --watch
```

**Option C: Using kubectl (without ArgoCD)**

```bash
helm install nexusgames-ingress infrastructure/helm/ingress \
  --namespace applications \
  --create-namespace \
  --values infrastructure/helm/ingress/values-staging.yaml \
  --wait
```

### Step 1.3: Verify Ingress Resources Created

```bash
# List all ingresses
kubectl get ingress -n applications

# Expected output:
# nexusgames-ingress-callbacks    nginx   callback.staging.nexusgames.xyz
# nexusgames-ingress-webhooks     nginx   webhook.staging.nexusgames.xyz
# nexusgames-ingress-kong         nginx   api-new.staging.nexusgames.xyz

# Check detailed status
kubectl describe ingress nexusgames-ingress-callbacks -n applications
kubectl describe ingress nexusgames-ingress-webhooks -n applications
kubectl describe ingress nexusgames-ingress-kong -n applications
```

### Step 1.4: Wait for SSL Certificates

```bash
# Watch certificate provisioning
kubectl get certificate -n applications -w

# Expected output (after 1-2 minutes):
# callback-staging-tls   True
# webhook-staging-tls    True
# api-staging-tls        True

# If stuck, check challenges
kubectl get challenges -A

# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager --tail=100
```

---

## Phase 2: Test and Validate Staging

### Step 2.1: Test Callback Ingress

```bash
# Test SSL certificate
curl -I https://callback.staging.nexusgames.xyz/v1/api/seamless/health

# Expected: 200 OK (or 404 if no health endpoint)

# Test with verbose SSL info
curl -v https://callback.staging.nexusgames.xyz/v1/api/seamless/health 2>&1 | grep "SSL certificate"

# Expected: Valid Let's Encrypt certificate

# Test actual callback (requires auth)
curl -X POST https://callback.staging.nexusgames.xyz/v1/api/seamless/balance \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TEST_TOKEN>" \
  -d '{"playerId": "test-player-123", "currency": "USD"}'

# Expected: JSON response from gammatrix-core
```

### Step 2.2: Test Webhook Ingress

```bash
# Test SSL certificate
curl -I https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/health

# Test webhook endpoint
curl -X POST https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/test \
  -H "Content-Type: application/json" \
  -d '{"provider": "test", "event": "test"}'

# Expected: Response from money-matrix

# Test IP whitelisting (should be disabled in staging)
curl -I https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/health

# Expected: 200 OK (no IP blocking in staging)
```

### Step 2.3: Test Kong Gateway via New Domain

```bash
# Test SSL certificate
curl -I https://api-new.staging.nexusgames.xyz/health

# Test auth endpoint
curl https://api-new.staging.nexusgames.xyz/auth/health

# Expected: Response from auth-service

# Test authenticated request
curl -X POST https://api-new.staging.nexusgames.xyz/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "password": "testpass"}'

# Expected: JWT tokens
```

### Step 2.4: Performance Testing

Run load tests to compare latency:

```bash
# Install k6 if not available
# brew install k6  # macOS
# apt-get install k6  # Ubuntu

# Create load test script
cat > load-test-callbacks.js <<'EOF'
import http from 'k6/http';
import { check, sleep } from 'k6';

export let options = {
  stages: [
    { duration: '1m', target: 100 },  // Ramp up
    { duration: '3m', target: 100 },  // Stay at 100 RPS
    { duration: '1m', target: 0 },    // Ramp down
  ],
};

export default function () {
  const url = 'https://callback.staging.nexusgames.xyz/v1/api/seamless/balance';
  const payload = JSON.stringify({
    playerId: 'test-player-123',
    currency: 'USD'
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer <TEST_TOKEN>'
    },
  };

  let res = http.post(url, payload, params);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'latency < 100ms': (r) => r.timings.duration < 100,
  });

  sleep(1);
}
EOF

# Run load test
k6 run load-test-callbacks.js
```

**Success Criteria:**
- P95 latency < 100ms
- Error rate < 0.1%
- No dropped requests

### Step 2.5: Monitor NGINX Metrics

```bash
# Port-forward to metrics endpoint
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller-metrics 10254:10254 &

# Check metrics
curl http://localhost:10254/metrics | grep nginx_ingress

# Look for:
# - nginx_ingress_controller_requests (request count)
# - nginx_ingress_controller_request_duration_seconds (latency)
# - nginx_ingress_controller_response_size (response sizes)
```

---

## Phase 3: DNS Cutover for Staging

### Step 3.1: Update Game Provider Callback URLs

**In your game provider dashboards (GSC, Relax, etc.):**

Old URL:
```
https://api.staging.nexusgames.xyz/seamless/callback
```

New URL:
```
https://callback.staging.nexusgames.xyz/v1/api/seamless/callback
```

**Update each provider:**
1. Login to provider portal (GSC, Relax, Softswiss)
2. Navigate to Integration Settings
3. Update callback URL
4. Test integration

### Step 3.2: Update Payment Provider Webhook URLs

**In your payment provider dashboards:**

Old URL:
```
https://api.staging.nexusgames.xyz/payments/webhook/stripe
```

New URL:
```
https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/stripe/webhook
```

**Update each provider:**
1. Stripe Dashboard → Developers → Webhooks
2. PayPal Developer → My Apps → Webhooks
3. Skrill Integration Settings
4. Neteller Integration Settings

### Step 3.3: Update API Domain (Final Step)

**Once callbacks and webhooks are working:**

Update DNS record for main API:

| Record Type | Name | Old Value | New Value | TTL |
|-------------|------|-----------|-----------|-----|
| A | api.staging.nexusgames.xyz | `<OLD_IP>` | `$NGINX_IP` | 300 |

**Wait for DNS propagation:**

```bash
# Check DNS propagation
watch -n 5 "nslookup api.staging.nexusgames.xyz"

# Test from different locations
curl https://api.staging.nexusgames.xyz/health
```

---

## Phase 4: Monitor Staging for 48 Hours

### Step 4.1: Set Up Monitoring Dashboard

Create Grafana dashboard or use existing monitoring:

**Key metrics to track:**

1. **Callback Ingress:**
   - Request rate (RPS)
   - P50, P95, P99 latency
   - Error rate (4xx, 5xx)
   - Certificate expiry

2. **Webhook Ingress:**
   - Request rate
   - Success rate
   - IP whitelist hits (if enabled)
   - Certificate expiry

3. **Kong Gateway:**
   - Request rate
   - Latency
   - Kong plugin performance
   - Database connections

4. **NGINX Controller:**
   - Pod CPU/memory usage
   - Connection pool usage
   - SSL handshake time

### Step 4.2: Configure Alerts

```bash
# Example Prometheus alert rules
cat <<EOF | kubectl apply -f -
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: nginx-ingress-alerts
  namespace: monitoring
spec:
  groups:
  - name: nginx-ingress
    interval: 30s
    rules:
    - alert: NginxIngressHighLatency
      expr: |
        histogram_quantile(0.95,
          sum(rate(nginx_ingress_controller_request_duration_seconds_bucket[5m]))
          by (ingress, le)
        ) > 0.5
      for: 5m
      labels:
        severity: warning
      annotations:
        summary: "High latency on {{ \$labels.ingress }}"

    - alert: NginxIngressHighErrorRate
      expr: |
        sum(rate(nginx_ingress_controller_requests{status=~"5.."}[5m]))
        /
        sum(rate(nginx_ingress_controller_requests[5m]))
        > 0.05
      for: 5m
      labels:
        severity: critical
      annotations:
        summary: "High error rate on NGINX ingress"
EOF
```

### Step 4.3: Daily Health Checks

Run daily for 48 hours:

```bash
#!/bin/bash
# daily-health-check.sh

echo "=== NGINX Ingress Health Check $(date) ==="

# Check pod status
echo "NGINX Pods:"
kubectl get pods -n ingress-nginx

# Check ingress status
echo "Ingress Resources:"
kubectl get ingress -n applications

# Check certificate status
echo "Certificates:"
kubectl get certificate -n applications

# Check recent errors
echo "Recent Errors (last 10 minutes):"
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --since=10m | grep -i error | tail -20

# Performance check
echo "Performance Test:"
curl -w "\nTime: %{time_total}s\n" -o /dev/null -s https://callback.staging.nexusgames.xyz/v1/api/seamless/health

echo "=== Health Check Complete ==="
```

### Step 4.4: Monitor Game Provider Callbacks

Check game provider analytics:

- Total callbacks received
- Callback latency
- Error rates
- Player impact (any complaints?)

### Step 4.5: Monitor Payment Webhooks

Check payment provider logs:

- Webhook delivery success rate
- Retry attempts
- Any failures or timeouts

**Decision Point:** If all metrics are healthy for 48 hours, proceed to production. Otherwise, investigate issues before proceeding.

---

## Phase 5: Deploy to Production (Parallel)

### Step 5.1: Create Production DNS Records

**Create new DNS A records for production:**

```bash
# Get NGINX IP (production cluster)
NGINX_IP_PROD=$(kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
```

| Record Type | Name | Value | TTL |
|-------------|------|-------|-----|
| A | callback.prod.nexusgames.xyz | `$NGINX_IP_PROD` | 300 |
| A | webhook.prod.nexusgames.xyz | `$NGINX_IP_PROD` | 300 |
| A | api-new.prod.nexusgames.xyz | `$NGINX_IP_PROD` | 300 |

### Step 5.2: Deploy via ArgoCD

```bash
# Apply production ArgoCD application
kubectl apply -f infrastructure/argocd/applications/ingress-production.yaml

# NOTE: Production is set to manual sync for safety
# Sync manually after review:
argocd app sync nexusgames-ingress-production --dry-run

# Review changes, then apply:
argocd app sync nexusgames-ingress-production
```

### Step 5.3: Verify Production Deployment

```bash
# Check ingress resources
kubectl get ingress -n applications

# Check certificates (will take 1-2 minutes)
kubectl get certificate -n applications -w

# Test endpoints
curl -I https://callback.prod.nexusgames.xyz/v1/api/seamless/health
curl -I https://webhook.prod.nexusgames.xyz/v1/api/paymentprovider/health
curl -I https://api-new.prod.nexusgames.xyz/health
```

---

## Phase 6: Canary DNS Cutover for Production

### Step 6.1: Update 10% of Traffic (Canary)

We'll use **weighted DNS** or **AWS Route 53 weighted routing** for canary rollout:

**Option A: Manual Canary (10% of providers)**

Update callback URLs for **1-2 low-traffic game providers** first:

```
Provider A (10% traffic) → callback.prod.nexusgames.xyz
Provider B-Z (90% traffic) → api.prod.nexusgames.xyz (old)
```

**Option B: Weighted DNS (if using Route 53)**

Create weighted routing:
- 10% weight → callback.prod.nexusgames.xyz
- 90% weight → api.prod.nexusgames.xyz

### Step 6.2: Monitor Canary (24 Hours)

Monitor for 24 hours:

```bash
# Compare metrics between old and new paths
# Old path: api.prod.nexusgames.xyz
# New path: callback.prod.nexusgames.xyz

# Check error rates
# Check latency
# Check player complaints
```

**Success Criteria:**
- Error rate ≤ baseline
- P95 latency improved or equal
- No player complaints
- No game provider issues

---

## Phase 7: Full Production Cutover

### Step 7.1: Update All Game Provider Callbacks

Update remaining game providers (90%):

1. Login to each provider portal
2. Update callback URL to `callback.prod.nexusgames.xyz`
3. Test integration
4. Monitor for issues

### Step 7.2: Update All Payment Provider Webhooks

Update all payment providers:

1. Stripe → `webhook.prod.nexusgames.xyz/v1/api/paymentprovider/stripe/webhook`
2. PayPal → `webhook.prod.nexusgames.xyz/v1/api/paymentprovider/paypal/webhook`
3. Skrill → `webhook.prod.nexusgames.xyz/v1/api/paymentprovider/skrill/webhook`
4. Neteller → `webhook.prod.nexusgames.xyz/v1/api/paymentprovider/neteller/webhook`

### Step 7.3: Update Main API Domain

**Final DNS update:**

| Record Type | Name | Old Value | New Value | TTL |
|-------------|------|-----------|-----------|-----|
| A | api.prod.nexusgames.xyz | `<OLD_IP>` | `$NGINX_IP_PROD` | 300 |

```bash
# Verify DNS propagation
watch -n 5 "nslookup api.prod.nexusgames.xyz"

# Test endpoints
curl https://api.prod.nexusgames.xyz/health
curl https://api.prod.nexusgames.xyz/auth/health
```

### Step 7.4: Monitor Production (72 Hours)

Monitor closely for 72 hours:

- **Hour 0-4:** Every 15 minutes check
- **Hour 4-24:** Every hour check
- **Hour 24-72:** Every 4 hours check

**Monitoring checklist:**

```bash
#!/bin/bash
# production-monitor.sh

echo "=== Production Health Check $(date) ==="

# Traffic distribution
echo "NGINX Ingress Request Rates:"
curl -s http://localhost:10254/metrics | grep nginx_ingress_controller_requests | grep -E '(callback|webhook|api-new)'

# Error rates
echo "Error Rates:"
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --since=1h | grep -c "error"

# Latency
echo "P95 Latency:"
curl -s http://localhost:10254/metrics | grep nginx_ingress_controller_request_duration_seconds | grep 'quantile="0.95"'

# Game provider health
echo "Game Provider Callback Health:"
curl -w "\nTime: %{time_total}s\n" -o /dev/null -s https://callback.prod.nexusgames.xyz/v1/api/seamless/health

# Payment provider health
echo "Payment Provider Webhook Health:"
curl -w "\nTime: %{time_total}s\n" -o /dev/null -s https://webhook.prod.nexusgames.xyz/v1/api/paymentprovider/health

echo "=== Check Complete ==="
```

---

## Phase 8: Cleanup Old Configurations

**Only after 72 hours of successful production operation:**

### Step 8.1: Remove Old Ingress/Kong Configurations

```bash
# Backup before cleanup
kubectl get ingress -n applications -o yaml > backup-before-cleanup-$(date +%Y%m%d).yaml

# Remove old ingress resources (if any pointing to Kong for callbacks/webhooks)
# BE CAREFUL: Only remove old callback/webhook routes, not the main Kong gateway

# Review what will be deleted
kubectl get ingress -n applications | grep -E "(old|legacy)"

# Delete old ingress (example - adjust based on your setup)
# kubectl delete ingress <old-callback-ingress> -n applications
# kubectl delete ingress <old-webhook-ingress> -n applications
```

### Step 8.2: Update Kong Configuration

Remove callback and webhook routes from Kong (they're now direct):

```bash
# List Kong routes
kubectl get kongroute -A

# Delete old callback routes (example)
# kubectl delete kongroute gammatrix-callback-route -n applications

# Verify Kong is only handling general API traffic
kubectl get kongroute -A
```

### Step 8.3: Remove Temporary DNS Records

Remove temporary testing records:

| Action | Record |
|--------|--------|
| DELETE | api-new.staging.nexusgames.xyz |
| DELETE | api-new.prod.nexusgames.xyz |

### Step 8.4: Update Documentation

Update internal documentation:

- [ ] Update runbooks with new ingress architecture
- [ ] Update incident response procedures
- [ ] Update onboarding documentation
- [ ] Update architecture diagrams
- [ ] Update API documentation with new URLs

---

## Rollback Procedures

### Immediate Rollback (During Migration)

If critical issues occur during migration:

**Step 1: Revert DNS**

```bash
# Revert DNS records to old IP
# callback.staging.nexusgames.xyz → <OLD_IP>
# webhook.staging.nexusgames.xyz → <OLD_IP>
# api.staging.nexusgames.xyz → <OLD_IP>
```

**Step 2: Revert Provider URLs**

- Game providers → old callback URL
- Payment providers → old webhook URL

**Step 3: Remove NGINX Ingress**

```bash
# Delete ArgoCD application
argocd app delete nexusgames-ingress-staging

# Or via Helm
helm uninstall nexusgames-ingress -n applications
```

### Helm Rollback

If issues found after deployment:

```bash
# List releases
helm history nexusgames-ingress -n applications

# Rollback to previous version
helm rollback nexusgames-ingress -n applications

# Rollback to specific revision
helm rollback nexusgames-ingress 2 -n applications
```

### ArgoCD Rollback

```bash
# View history
argocd app history nexusgames-ingress-staging

# Rollback to previous version
argocd app rollback nexusgames-ingress-staging

# Rollback to specific revision
argocd app rollback nexusgames-ingress-staging 3
```

---

## Troubleshooting

### Issue: SSL Certificates Not Provisioning

**Symptoms:**
- Ingress shows "default-fake-certificate"
- HTTPS requests fail with certificate error

**Solution:**

```bash
# Check certificate status
kubectl describe certificate callback-staging-tls -n applications

# Check ACME challenges
kubectl get challenges -A
kubectl describe challenge <challenge-name> -n applications

# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager --tail=100

# Common fixes:
# 1. Verify DNS points to NGINX external IP
nslookup callback.staging.nexusgames.xyz

# 2. Check ClusterIssuer configuration
kubectl get clusterissuer letsencrypt-prod -o yaml

# 3. Manually trigger certificate renewal
kubectl delete certificate callback-staging-tls -n applications
# Will be recreated automatically by cert-manager

# 4. Check rate limits (Let's Encrypt)
# If hitting rate limits, use letsencrypt-staging issuer for testing
```

### Issue: 502 Bad Gateway

**Symptoms:**
- Requests to callback/webhook endpoints return 502
- NGINX logs show "upstream error"

**Solution:**

```bash
# Check backend service
kubectl get svc -n applications gammatrix-core
kubectl get endpoints -n applications gammatrix-core

# Should show pod IPs in endpoints
# If empty, check pod status

# Check backend pods
kubectl get pods -n applications -l app=gammatrix-core
kubectl describe pod <gammatrix-pod> -n applications

# Check pod logs
kubectl logs -n applications -l app=gammatrix-core --tail=50

# Verify service selector matches pod labels
kubectl get svc gammatrix-core -n applications -o yaml | grep selector
kubectl get pod <gammatrix-pod> -n applications -o yaml | grep labels

# Check NGINX ingress logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=100 | grep 502
```

### Issue: High Latency

**Symptoms:**
- P95 latency > 200ms
- Slower than expected performance

**Solution:**

```bash
# Check NGINX pod resources
kubectl top pods -n ingress-nginx

# If CPU/memory high, scale up:
kubectl scale deployment ingress-nginx-controller -n ingress-nginx --replicas=5

# Check connection pooling
kubectl get configmap ingress-nginx-controller -n ingress-nginx -o yaml | grep -A5 "upstream-keepalive"

# Increase if needed:
kubectl patch configmap ingress-nginx-controller -n ingress-nginx --type merge -p '
{
  "data": {
    "upstream-keepalive-connections": "200",
    "upstream-keepalive-timeout": "90"
  }
}'

# Check backend service performance
kubectl logs -n applications -l app=gammatrix-core --tail=100 | grep -i "slow\|latency"
```

### Issue: IP Whitelisting Blocking Traffic

**Symptoms:**
- Payment provider webhooks return 403
- Legitimate traffic blocked

**Solution:**

```bash
# Check current whitelist
kubectl get ingress nexusgames-ingress-webhooks -n applications -o yaml | grep -A20 "whitelist-source-range"

# Add missing IP ranges to values file
# Edit: infrastructure/helm/ingress/values-production.yaml

webhooks:
  ipWhitelist:
    cidrs:
      - "54.187.174.169/32"  # Add new IP
      - ...

# Apply update
helm upgrade nexusgames-ingress infrastructure/helm/ingress \
  --namespace applications \
  --values infrastructure/helm/ingress/values-production.yaml

# Or via ArgoCD
argocd app sync nexusgames-ingress-production
```

### Issue: Kong Gateway Not Receiving Traffic

**Symptoms:**
- Requests to api.{env}.nexusgames.xyz fail
- Kong metrics show no traffic

**Solution:**

```bash
# Check Kong ingress
kubectl get ingress nexusgames-ingress-kong -n applications
kubectl describe ingress nexusgames-ingress-kong -n applications

# Check Kong service
kubectl get svc kong-proxy -n applications
kubectl get endpoints kong-proxy -n applications

# Check Kong pods
kubectl get pods -n applications -l app=kong
kubectl logs -n applications -l app=kong --tail=100

# Test Kong directly (bypass ingress)
kubectl port-forward -n applications svc/kong-proxy 8000:8000 &
curl http://localhost:8000/health

# If works, issue is with ingress routing
# If doesn't work, issue is with Kong
```

---

## Validation Checklist

Before marking migration as complete, verify:

### Staging

- [ ] NGINX Ingress Controller deployed and healthy
- [ ] Three ingress resources created (callbacks, webhooks, kong)
- [ ] SSL certificates provisioned and valid
- [ ] Callback endpoint responding (gammatrix-core)
- [ ] Webhook endpoint responding (money-matrix)
- [ ] Kong gateway endpoint responding
- [ ] Load testing shows improved latency
- [ ] No errors in NGINX logs
- [ ] Game provider callbacks working
- [ ] Payment provider webhooks working
- [ ] Monitored for 48 hours successfully

### Production

- [ ] NGINX Ingress Controller deployed and healthy
- [ ] Three ingress resources created
- [ ] SSL certificates provisioned and valid
- [ ] Canary rollout successful (24 hours)
- [ ] Full rollout successful (72 hours)
- [ ] All game providers updated
- [ ] All payment providers updated
- [ ] No increase in error rates
- [ ] Latency improved or equal
- [ ] No player complaints
- [ ] No provider complaints
- [ ] Monitoring dashboards updated
- [ ] Alerts configured
- [ ] Documentation updated
- [ ] Team trained on new architecture

---

## Post-Migration Tasks

### Week 1

- [ ] Daily health checks
- [ ] Review metrics and dashboards
- [ ] Gather team feedback
- [ ] Document any issues encountered

### Week 2

- [ ] Cleanup old configurations
- [ ] Remove temporary DNS records
- [ ] Update Kong configuration
- [ ] Archive backup files

### Month 1

- [ ] Performance review meeting
- [ ] Cost analysis (Kong resource reduction)
- [ ] Identify optimization opportunities
- [ ] Plan future enhancements

---

## Support and Escalation

### Migration Support Team

- **DevOps Lead:** [Name] - [Email] - [Phone]
- **Platform Engineer:** [Name] - [Email] - [Phone]
- **On-Call Engineer:** [Rotation] - [Slack: #ops-oncall]

### Escalation Path

1. **L1 - DevOps Engineer** → Fix configuration issues
2. **L2 - Platform Lead** → Architecture decisions
3. **L3 - Engineering Manager** → Business impact decisions

### Communication Channels

- **Slack:** #platform-migration
- **Email:** platform-team@nexusgames.io
- **War Room:** [Zoom link] (during cutover windows)

---

## Appendix

### A. Complete Command Reference

```bash
# NGINX Ingress Management
kubectl get svc -n ingress-nginx
kubectl get pods -n ingress-nginx
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx

# Ingress Resources
kubectl get ingress -n applications
kubectl describe ingress <ingress-name> -n applications
kubectl get ingress <ingress-name> -n applications -o yaml

# Certificates
kubectl get certificate -n applications
kubectl describe certificate <cert-name> -n applications
kubectl get secret <cert-secret> -n applications -o yaml

# Helm Operations
helm list -n applications
helm history nexusgames-ingress -n applications
helm upgrade nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --values ./infrastructure/helm/ingress/values-staging.yaml
helm rollback nexusgames-ingress -n applications

# ArgoCD Operations
argocd app list
argocd app get nexusgames-ingress-staging
argocd app sync nexusgames-ingress-staging
argocd app rollback nexusgames-ingress-staging
argocd app delete nexusgames-ingress-staging
```

### B. Health Check Scripts

See: `infrastructure/scripts/health-check-ingress.sh`

### C. Load Testing Scripts

See: `infrastructure/scripts/load-test-*.js`

### D. Rollback Scripts

See: `infrastructure/scripts/rollback-ingress.sh`

---

**Migration Guide Version:** 1.0
**Last Updated:** 2025-12-22
**Maintained By:** NexusGames Platform Team
**Review Date:** After each migration
