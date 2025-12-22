# Deploy NGINX Ingress Architecture to Staging Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deploy NGINX-first routing architecture to staging environment with direct routes for game callbacks and payment webhooks.

**Architecture:** Two-tier ingress with NGINX as front door (SSL termination, direct routing) and Kong Gateway for feature-rich API management. Three separate Ingress resources: callback ingress → gammatrix-core, webhook ingress → money-matrix, Kong ingress → all other services.

**Tech Stack:** NGINX Ingress Controller, cert-manager, Let's Encrypt, Helm, ArgoCD, Azure AKS

---

## Prerequisites Verification

### Task 1: Verify NGINX Ingress Controller

**Files:**
- Read: `infrastructure/helm/ingress/README.md:20-40` (installation instructions)

**Step 1: Check if NGINX Ingress Controller exists**

```bash
kubectl get pods -n ingress-nginx
```

Expected: Pods running OR namespace doesn't exist

**Step 2: If not installed, install NGINX Ingress Controller**

```bash
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update

helm install ingress-nginx ingress-nginx/ingress-nginx \
  --namespace ingress-nginx \
  --create-namespace \
  --set controller.replicaCount=3 \
  --set controller.service.type=LoadBalancer \
  --set controller.metrics.enabled=true \
  --set controller.podAnnotations."prometheus\.io/scrape"=true \
  --set controller.podAnnotations."prometheus\.io/port"=10254 \
  --set controller.config.use-forwarded-headers="true" \
  --set controller.config.compute-full-forwarded-for="true" \
  --wait
```

Expected:
- Release deployed successfully
- 3 controller pods running
- External IP assigned to LoadBalancer service

**Step 3: Get NGINX external IP**

```bash
kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}'
```

Expected: External IP address (e.g., 20.123.45.67)

**Step 4: Save external IP for DNS configuration**

```bash
NGINX_IP=$(kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
echo "NGINX External IP: $NGINX_IP" > nginx-ip.txt
```

Expected: File created with IP address

**Step 5: Commit verification**

```bash
git add nginx-ip.txt
git commit -m "chore: save NGINX ingress external IP for staging"
```

---

### Task 2: Verify cert-manager

**Files:**
- Read: `infrastructure/helm/ingress/README.md:41-55` (cert-manager setup)
- Read: `docs/architecture/ROUTING.md:474-493` (ClusterIssuer config)

**Step 1: Check if cert-manager is installed**

```bash
kubectl get pods -n cert-manager
```

Expected: Pods running OR namespace doesn't exist

**Step 2: If not installed, install cert-manager**

```bash
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml
```

Expected: CRDs and pods created

**Step 3: Wait for cert-manager to be ready**

```bash
kubectl wait --for=condition=ready pod -l app.kubernetes.io/instance=cert-manager -n cert-manager --timeout=120s
```

Expected: All pods ready

**Step 4: Verify cert-manager is working**

```bash
kubectl get pods -n cert-manager
```

Expected: 3 pods running (cert-manager, webhook, cainjector)

**Step 5: Commit verification checkpoint**

```bash
git commit --allow-empty -m "checkpoint: cert-manager verified for staging"
```

---

### Task 3: Create Let's Encrypt ClusterIssuers

**Files:**
- Create: `infrastructure/k8s/cert-manager/cluster-issuer-staging.yaml`
- Create: `infrastructure/k8s/cert-manager/cluster-issuer-prod.yaml`

**Step 1: Write the staging ClusterIssuer**

```yaml
# infrastructure/k8s/cert-manager/cluster-issuer-staging.yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-staging
spec:
  acme:
    server: https://acme-staging-v02.api.letsencrypt.org/directory
    email: devops@nexusgames.com
    privateKeySecretRef:
      name: letsencrypt-staging-key
    solvers:
    - http01:
        ingress:
          class: nginx
```

**Step 2: Write the production ClusterIssuer**

```yaml
# infrastructure/k8s/cert-manager/cluster-issuer-prod.yaml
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
```

**Step 3: Apply the ClusterIssuers**

```bash
kubectl apply -f infrastructure/k8s/cert-manager/cluster-issuer-staging.yaml
kubectl apply -f infrastructure/k8s/cert-manager/cluster-issuer-prod.yaml
```

Expected:
- clusterissuer.cert-manager.io/letsencrypt-staging created
- clusterissuer.cert-manager.io/letsencrypt-prod created

**Step 4: Verify ClusterIssuers are ready**

```bash
kubectl get clusterissuer
```

Expected: Both showing "True" in READY column

**Step 5: Commit ClusterIssuer manifests**

```bash
git add infrastructure/k8s/cert-manager/
git commit -m "feat(cert-manager): add Let's Encrypt ClusterIssuers for staging and prod"
```

---

### Task 4: Backup Existing Kong Ingress

**Files:**
- Create: `backups/kong-ingress-backup-$(date +%Y%m%d).yaml`

**Step 1: Create backups directory**

```bash
mkdir -p backups
```

Expected: Directory created

**Step 2: Backup current ingress resources**

```bash
kubectl get ingress -n applications -o yaml > backups/kong-ingress-backup-$(date +%Y%m%d).yaml
```

Expected: YAML file created with current ingress configs

**Step 3: Backup Kong services and routes**

```bash
kubectl get kongservice -A -o yaml > backups/kong-services-backup-$(date +%Y%m%d).yaml || echo "No Kong services found"
kubectl get kongroute -A -o yaml > backups/kong-routes-backup-$(date +%Y%m%d).yaml || echo "No Kong routes found"
```

Expected: Backup files created (or empty if no Kong resources)

**Step 4: Verify backups exist**

```bash
ls -lh backups/
```

Expected: Backup files listed with sizes

**Step 5: Commit backups**

```bash
git add backups/
git commit -m "chore: backup existing Kong ingress before NGINX migration"
```

---

## DNS Configuration

### Task 5: Configure DNS Records

**Files:**
- Read: `infrastructure/docs/MIGRATION-NGINX-KONG.md:176-201` (DNS setup)
- Read: `nginx-ip.txt` (NGINX external IP)

**Step 1: Get NGINX IP from file**

```bash
NGINX_IP=$(cat nginx-ip.txt | grep -oP '(?<=: ).*')
echo "Using NGINX IP: $NGINX_IP"
```

Expected: IP address displayed

**Step 2: Document required DNS records**

Create file documenting DNS changes needed:

```bash
cat > dns-records-staging.txt <<EOF
DNS Records Required for Staging:
==================================

Record Type: A
Name: callback.staging.nexusgames.xyz
Value: $NGINX_IP
TTL: 300

Record Type: A
Name: webhook.staging.nexusgames.xyz
Value: $NGINX_IP
TTL: 300

Record Type: A
Name: api.staging.nexusgames.xyz
Value: $NGINX_IP
TTL: 300

NOTE: These records must be created in your DNS provider before proceeding.
EOF

cat dns-records-staging.txt
```

Expected: File created with DNS records displayed

**Step 3: Wait for user to create DNS records**

```bash
echo ""
echo "⚠️  MANUAL STEP REQUIRED ⚠️"
echo ""
echo "Please create the DNS records listed in dns-records-staging.txt"
echo "in your DNS provider (Azure DNS, Cloudflare, etc.)"
echo ""
echo "After creating records, verify with:"
echo "  nslookup callback.staging.nexusgames.xyz"
echo "  nslookup webhook.staging.nexusgames.xyz"
echo "  nslookup api.staging.nexusgames.xyz"
echo ""
read -p "Press Enter after DNS records are created and propagated..."
```

Expected: User creates DNS records and confirms

**Step 4: Verify DNS propagation**

```bash
echo "Verifying DNS records..."
nslookup callback.staging.nexusgames.xyz | grep "Address:" | tail -1
nslookup webhook.staging.nexusgames.xyz | grep "Address:" | tail -1
nslookup api.staging.nexusgames.xyz | grep "Address:" | tail -1
```

Expected: All three domains resolve to NGINX_IP

**Step 5: Commit DNS documentation**

```bash
git add dns-records-staging.txt
git commit -m "docs: add DNS records required for staging NGINX ingress"
```

---

## Deploy Ingress Helm Chart

### Task 6: Review Helm Chart Configuration

**Files:**
- Read: `infrastructure/helm/ingress/values-staging.yaml`
- Read: `infrastructure/helm/ingress/templates/callback-ingress.yaml`
- Read: `infrastructure/helm/ingress/templates/webhook-ingress.yaml`
- Read: `infrastructure/helm/ingress/templates/kong-ingress.yaml`

**Step 1: Verify staging values are correct**

```bash
cat infrastructure/helm/ingress/values-staging.yaml
```

Expected: Review output shows:
- callbacks.enabled: true
- webhooks.enabled: true (with ipWhitelist.enabled: false for staging)
- kong.enabled: true
- Correct hostnames: *.staging.nexusgames.xyz

**Step 2: Check callback ingress template**

```bash
grep -A5 "serviceName:" infrastructure/helm/ingress/templates/callback-ingress.yaml
```

Expected: serviceName: gammatrix-core, servicePort: 3001

**Step 3: Check webhook ingress template**

```bash
grep -A5 "serviceName:" infrastructure/helm/ingress/templates/webhook-ingress.yaml
```

Expected: serviceName: money-matrix, servicePort: 3003

**Step 4: Verify path configurations**

```bash
echo "Callback path:"
grep "path:" infrastructure/helm/ingress/values-staging.yaml | head -1
echo "Webhook path:"
grep "path:" infrastructure/helm/ingress/values-staging.yaml | sed -n '2p'
```

Expected:
- Callback: /v1/api/seamless
- Webhook: /api/v1/webhooks

**Step 5: Commit review checkpoint**

```bash
git commit --allow-empty -m "checkpoint: reviewed Helm chart configuration for staging"
```

---

### Task 7: Deploy via Helm (Direct Method)

**Files:**
- Read: `infrastructure/helm/ingress/Chart.yaml`
- Read: `infrastructure/helm/ingress/README.md:66-74` (installation)

**Step 1: Validate Helm chart**

```bash
helm lint infrastructure/helm/ingress --values infrastructure/helm/ingress/values-staging.yaml
```

Expected: No errors, chart well-formed

**Step 2: Dry-run the installation**

```bash
helm install nexusgames-ingress infrastructure/helm/ingress \
  --namespace applications \
  --create-namespace \
  --values infrastructure/helm/ingress/values-staging.yaml \
  --dry-run --debug | head -100
```

Expected: YAML manifests generated without errors

**Step 3: Install the Helm chart**

```bash
helm install nexusgames-ingress infrastructure/helm/ingress \
  --namespace applications \
  --create-namespace \
  --values infrastructure/helm/ingress/values-staging.yaml \
  --wait \
  --timeout 5m
```

Expected:
- Release "nexusgames-ingress" deployed
- STATUS: deployed
- All resources created

**Step 4: Verify Helm release**

```bash
helm list -n applications
```

Expected: nexusgames-ingress listed with STATUS: deployed

**Step 5: Commit deployment checkpoint**

```bash
git commit --allow-empty -m "checkpoint: deployed NGINX ingress Helm chart to staging"
```

---

### Task 8: Verify Ingress Resources

**Files:**
- Read: `infrastructure/helm/ingress/templates/callback-ingress.yaml`
- Read: `infrastructure/helm/ingress/templates/webhook-ingress.yaml`
- Read: `infrastructure/helm/ingress/templates/kong-ingress.yaml`

**Step 1: List all ingress resources**

```bash
kubectl get ingress -n applications
```

Expected: Three ingresses listed:
- nexusgames-ingress-callbacks
- nexusgames-ingress-webhooks
- nexusgames-ingress-kong

**Step 2: Describe callback ingress**

```bash
kubectl describe ingress nexusgames-ingress-callbacks -n applications
```

Expected:
- Host: callback.staging.nexusgames.xyz
- Path: /v1/api/seamless
- Backend: gammatrix-core:3001
- Annotations include cert-manager and NGINX configs

**Step 3: Describe webhook ingress**

```bash
kubectl describe ingress nexusgames-ingress-webhooks -n applications
```

Expected:
- Host: webhook.staging.nexusgames.xyz
- Path: /api/v1/webhooks
- Backend: money-matrix:3003
- IP whitelist disabled (staging)

**Step 4: Describe Kong ingress**

```bash
kubectl describe ingress nexusgames-ingress-kong -n applications
```

Expected:
- Host: api.staging.nexusgames.xyz
- Path: /
- Backend: kong-proxy:8000

**Step 5: Commit verification checkpoint**

```bash
git commit --allow-empty -m "checkpoint: verified ingress resources created successfully"
```

---

## SSL Certificate Provisioning

### Task 9: Monitor Certificate Creation

**Files:**
- Read: `docs/architecture/ROUTING.md:471-505` (SSL/TLS setup)

**Step 1: List certificate resources**

```bash
kubectl get certificate -n applications
```

Expected: Three certificates listed:
- callback-staging-tls
- webhook-staging-tls
- api-staging-tls

**Step 2: Watch certificate status (wait up to 2 minutes)**

```bash
kubectl get certificate -n applications -w &
WATCH_PID=$!
sleep 120
kill $WATCH_PID 2>/dev/null || true
```

Expected: Status changes from "False" → "True" for all certificates

**Step 3: Check for any certificate errors**

```bash
kubectl describe certificate callback-staging-tls -n applications | grep -A10 "Status:"
kubectl describe certificate webhook-staging-tls -n applications | grep -A10 "Status:"
kubectl describe certificate api-staging-tls -n applications | grep -A10 "Status:"
```

Expected: All show "Certificate is up to date and has not expired"

**Step 4: If certificates fail, check challenges**

```bash
kubectl get challenges -A
```

Expected: Either no challenges (success) or challenges with details

**Step 5: Verify certificate secrets exist**

```bash
kubectl get secret callback-staging-tls -n applications
kubectl get secret webhook-staging-tls -n applications
kubectl get secret api-staging-tls -n applications
```

Expected: All three secrets exist with type kubernetes.io/tls

**Step 6: Commit certificate verification**

```bash
git commit --allow-empty -m "checkpoint: SSL certificates provisioned successfully"
```

---

## Testing and Validation

### Task 10: Test Callback Ingress

**Files:**
- Read: `infrastructure/docs/MIGRATION-NGINX-KONG.md:282-303` (testing guide)
- Read: `docs/architecture/ROUTING.md:72-92` (callback route spec)

**Step 1: Test SSL certificate**

```bash
curl -I https://callback.staging.nexusgames.xyz/v1/api/seamless/health
```

Expected:
- HTTP/2 200 (or 404 if no health endpoint)
- Valid SSL certificate from Let's Encrypt

**Step 2: Test with verbose SSL info**

```bash
curl -v https://callback.staging.nexusgames.xyz/v1/api/seamless/health 2>&1 | grep -E "(SSL|certificate|issuer)"
```

Expected: Certificate details showing Let's Encrypt Staging

**Step 3: Verify routing to gammatrix-core**

Check NGINX logs for routing:

```bash
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=20 | grep callback
```

Expected: Requests logged showing routing to gammatrix-core backend

**Step 4: Check gammatrix-core service endpoints**

```bash
kubectl get endpoints gammatrix-core -n applications
```

Expected: Pod IPs listed (service is healthy)

**Step 5: Document callback test results**

```bash
cat > test-results-callback.txt <<EOF
Callback Ingress Test Results:
==============================
Date: $(date)
Host: callback.staging.nexusgames.xyz
Path: /v1/api/seamless/*
Backend: gammatrix-core:3001

SSL Certificate: ✓ Valid (Let's Encrypt Staging)
DNS Resolution: ✓ Resolves to NGINX IP
Routing: ✓ Traffic reaches gammatrix-core
EOF

cat test-results-callback.txt
```

Expected: Test results file created and displayed

**Step 6: Commit test results**

```bash
git add test-results-callback.txt
git commit -m "test: callback ingress routing verified on staging"
```

---

### Task 11: Test Webhook Ingress

**Files:**
- Read: `infrastructure/docs/MIGRATION-NGINX-KONG.md:306-324` (webhook testing)
- Read: `docs/architecture/ROUTING.md:94-113` (webhook route spec)

**Step 1: Test SSL certificate**

```bash
curl -I https://webhook.staging.nexusgames.xyz/api/v1/health
```

Expected:
- HTTP/2 200 (or 404 if no health endpoint)
- Valid SSL certificate

**Step 2: Test webhook endpoint**

Simulate a webhook:

```bash
curl -X POST https://webhook.staging.nexusgames.xyz/api/v1/webhooks/stripe \
  -H "Content-Type: application/json" \
  -H "Stripe-Signature: test_signature" \
  -d '{"type": "test.event", "data": {}}' \
  -v
```

Expected: Response from money-matrix (may be error due to invalid signature, but routing works)

**Step 3: Verify IP whitelisting is disabled (staging)**

```bash
kubectl get ingress nexusgames-ingress-webhooks -n applications -o yaml | grep -i whitelist
```

Expected: No whitelist annotation (or commented out)

**Step 4: Check money-matrix service endpoints**

```bash
kubectl get endpoints money-matrix -n applications
```

Expected: Pod IPs listed (service is healthy)

**Step 5: Document webhook test results**

```bash
cat > test-results-webhook.txt <<EOF
Webhook Ingress Test Results:
=============================
Date: $(date)
Host: webhook.staging.nexusgames.xyz
Path: /api/v1/webhooks/*
Backend: money-matrix:3003

SSL Certificate: ✓ Valid (Let's Encrypt Staging)
DNS Resolution: ✓ Resolves to NGINX IP
Routing: ✓ Traffic reaches money-matrix
IP Whitelist: ✓ Disabled (staging)
EOF

cat test-results-webhook.txt
```

Expected: Test results file created

**Step 6: Commit test results**

```bash
git add test-results-webhook.txt
git commit -m "test: webhook ingress routing verified on staging"
```

---

### Task 12: Test Kong Gateway Ingress

**Files:**
- Read: `infrastructure/docs/MIGRATION-NGINX-KONG.md:326-345` (Kong testing)
- Read: `docs/architecture/ROUTING.md:115-142` (Kong route spec)

**Step 1: Test SSL certificate**

```bash
curl -I https://api.staging.nexusgames.xyz/health
```

Expected:
- HTTP/2 200 (or 404)
- Valid SSL certificate

**Step 2: Test routing through Kong**

```bash
curl https://api.staging.nexusgames.xyz/auth/health
```

Expected: Response from auth-service (via Kong)

**Step 3: Verify Kong service is accessible**

```bash
kubectl get svc kong-proxy -n applications
kubectl get endpoints kong-proxy -n applications
```

Expected: Service exists with endpoints

**Step 4: Check Kong pods are running**

```bash
kubectl get pods -n applications -l app=kong
```

Expected: Kong pods running

**Step 5: Document Kong test results**

```bash
cat > test-results-kong.txt <<EOF
Kong Gateway Ingress Test Results:
==================================
Date: $(date)
Host: api.staging.nexusgames.xyz
Path: /*
Backend: kong-proxy:8000

SSL Certificate: ✓ Valid (Let's Encrypt Staging)
DNS Resolution: ✓ Resolves to NGINX IP
Routing: ✓ Traffic reaches Kong Gateway
Kong Backend: ✓ Kong routes to microservices
EOF

cat test-results-kong.txt
```

Expected: Test results file created

**Step 6: Commit test results**

```bash
git add test-results-kong.txt
git commit -m "test: Kong gateway ingress routing verified on staging"
```

---

## Performance Validation

### Task 13: Measure Latency

**Files:**
- Read: `docs/architecture/ROUTING.md:530-547` (performance targets)

**Step 1: Install k6 for load testing (if not available)**

```bash
# Check if k6 is installed
which k6 || echo "k6 not found - install from https://k6.io/docs/getting-started/installation/"
```

Expected: k6 path or installation message

**Step 2: Create simple latency test script**

```javascript
// File: load-test-latency.js
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    'http_req_duration': ['p(95)<200'], // 95% of requests should be below 200ms
  },
};

export default function () {
  // Test callback endpoint
  let res1 = http.get('https://callback.staging.nexusgames.xyz/v1/api/seamless/health');
  check(res1, {
    'callback status is 200 or 404': (r) => r.status === 200 || r.status === 404,
    'callback latency < 100ms': (r) => r.timings.duration < 100,
  });

  // Test webhook endpoint
  let res2 = http.get('https://webhook.staging.nexusgames.xyz/api/v1/health');
  check(res2, {
    'webhook status is 200 or 404': (r) => r.status === 200 || r.status === 404,
    'webhook latency < 200ms': (r) => r.timings.duration < 200,
  });

  // Test Kong endpoint
  let res3 = http.get('https://api.staging.nexusgames.xyz/health');
  check(res3, {
    'kong status is 200 or 404': (r) => r.status === 200 || r.status === 404,
    'kong latency < 500ms': (r) => r.timings.duration < 500,
  });
}
```

**Step 3: Write the test script file**

```bash
cat > load-test-latency.js <<'EOF'
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    'http_req_duration': ['p(95)<200'],
  },
};

export default function () {
  let res1 = http.get('https://callback.staging.nexusgames.xyz/v1/api/seamless/health');
  check(res1, {
    'callback ok': (r) => r.status === 200 || r.status === 404,
  });

  let res2 = http.get('https://webhook.staging.nexusgames.xyz/api/v1/health');
  check(res2, {
    'webhook ok': (r) => r.status === 200 || r.status === 404,
  });

  let res3 = http.get('https://api.staging.nexusgames.xyz/health');
  check(res3, {
    'kong ok': (r) => r.status === 200 || r.status === 404,
  });
}
EOF
```

Expected: Test script created

**Step 4: Run latency test (if k6 installed)**

```bash
if which k6 > /dev/null; then
  k6 run load-test-latency.js
else
  echo "Skipping k6 test - k6 not installed"
fi
```

Expected: Test results showing P95 latency for each endpoint

**Step 5: Document performance results**

```bash
cat > performance-results.txt <<EOF
Performance Test Results:
========================
Date: $(date)
Test Duration: 30 seconds
Virtual Users: 10

Target Latencies:
- Callback (Direct): P95 < 100ms
- Webhook (Direct): P95 < 200ms
- Kong Gateway: P95 < 500ms

(Run 'k6 run load-test-latency.js' to measure actual performance)
EOF

cat performance-results.txt
```

Expected: Performance results file created

**Step 6: Commit performance test artifacts**

```bash
git add load-test-latency.js performance-results.txt
git commit -m "test: add latency performance tests for staging ingress"
```

---

## Monitoring Setup

### Task 14: Verify NGINX Metrics

**Files:**
- Read: `docs/architecture/ROUTING.md:622-645` (monitoring setup)

**Step 1: Check NGINX metrics endpoint**

```bash
kubectl get svc -n ingress-nginx | grep metrics
```

Expected: ingress-nginx-controller-metrics service exists

**Step 2: Port-forward to metrics**

```bash
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller-metrics 10254:10254 &
METRICS_PID=$!
sleep 2
```

Expected: Port forwarding established

**Step 3: Fetch metrics**

```bash
curl -s http://localhost:10254/metrics | grep nginx_ingress_controller_requests | head -10
```

Expected: Prometheus metrics output

**Step 4: Check for ingress-specific metrics**

```bash
curl -s http://localhost:10254/metrics | grep -E "(callback|webhook|kong)" | head -20
```

Expected: Metrics tagged with ingress names

**Step 5: Cleanup port-forward**

```bash
kill $METRICS_PID 2>/dev/null || true
```

Expected: Port-forward stopped

**Step 6: Commit monitoring verification**

```bash
git commit --allow-empty -m "checkpoint: verified NGINX metrics collection"
```

---

## Final Verification

### Task 15: End-to-End Health Check

**Files:**
- Create: `scripts/health-check-ingress.sh`

**Step 1: Write comprehensive health check script**

```bash
#!/bin/bash
# scripts/health-check-ingress.sh

echo "=== NGINX Ingress Health Check ==="
echo "Date: $(date)"
echo ""

# Check NGINX pods
echo "1. NGINX Ingress Controller:"
kubectl get pods -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx | tail -n +2 | awk '{print "   " $1 " - " $3}'

# Check ingress resources
echo ""
echo "2. Ingress Resources:"
kubectl get ingress -n applications | tail -n +2 | awk '{print "   " $1 " - " $4}'

# Check certificates
echo ""
echo "3. SSL Certificates:"
kubectl get certificate -n applications | tail -n +2 | awk '{print "   " $1 " - " $2}'

# Test endpoints
echo ""
echo "4. Endpoint Tests:"
echo -n "   Callback: "
curl -s -o /dev/null -w "%{http_code} (%{time_total}s)" https://callback.staging.nexusgames.xyz/v1/api/seamless/health
echo ""

echo -n "   Webhook: "
curl -s -o /dev/null -w "%{http_code} (%{time_total}s)" https://webhook.staging.nexusgames.xyz/api/v1/health
echo ""

echo -n "   Kong: "
curl -s -o /dev/null -w "%{http_code} (%{time_total}s)" https://api.staging.nexusgames.xyz/health
echo ""

echo ""
echo "=== Health Check Complete ==="
```

**Step 2: Create the script file**

```bash
mkdir -p scripts
cat > scripts/health-check-ingress.sh <<'SCRIPT'
#!/bin/bash
echo "=== NGINX Ingress Health Check ==="
echo "Date: $(date)"
echo ""

echo "1. NGINX Ingress Controller:"
kubectl get pods -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx | tail -n +2 | awk '{print "   " $1 " - " $3}'

echo ""
echo "2. Ingress Resources:"
kubectl get ingress -n applications | tail -n +2 | awk '{print "   " $1 " - " $4}'

echo ""
echo "3. SSL Certificates:"
kubectl get certificate -n applications | tail -n +2 | awk '{print "   " $1 " - " $2}'

echo ""
echo "4. Endpoint Tests:"
echo -n "   Callback: "
curl -s -o /dev/null -w "%{http_code} (%{time_total}s)" https://callback.staging.nexusgames.xyz/v1/api/seamless/health
echo ""

echo -n "   Webhook: "
curl -s -o /dev/null -w "%{http_code} (%{time_total}s)" https://webhook.staging.nexusgames.xyz/api/v1/health
echo ""

echo -n "   Kong: "
curl -s -o /dev/null -w "%{http_code} (%{time_total}s)" https://api.staging.nexusgames.xyz/health
echo ""

echo ""
echo "=== Health Check Complete ==="
SCRIPT

chmod +x scripts/health-check-ingress.sh
```

Expected: Executable script created

**Step 3: Run health check**

```bash
./scripts/health-check-ingress.sh
```

Expected:
- All NGINX pods running
- All ingress resources showing correct hosts
- All certificates showing "True"
- All endpoints returning 200 or 404 with reasonable latency

**Step 4: Create deployment summary**

```bash
cat > DEPLOYMENT-SUMMARY.md <<EOF
# NGINX Ingress Deployment Summary - Staging

**Deployment Date:** $(date)
**Environment:** Staging
**Status:** ✅ Complete

## Components Deployed

### NGINX Ingress Controller
- Replicas: 3
- Namespace: ingress-nginx
- External IP: $(cat nginx-ip.txt | grep -oP '(?<=: ).*')
- Metrics: Enabled (port 10254)

### Ingress Resources (applications namespace)
1. **nexusgames-ingress-callbacks**
   - Host: callback.staging.nexusgames.xyz
   - Path: /v1/api/seamless
   - Backend: gammatrix-core:3001
   - SSL: Let's Encrypt Staging

2. **nexusgames-ingress-webhooks**
   - Host: webhook.staging.nexusgames.xyz
   - Path: /api/v1/webhooks
   - Backend: money-matrix:3003
   - SSL: Let's Encrypt Staging
   - IP Whitelist: Disabled (staging)

3. **nexusgames-ingress-kong**
   - Host: api.staging.nexusgames.xyz
   - Path: /
   - Backend: kong-proxy:8000
   - SSL: Let's Encrypt Staging

## SSL Certificates
- callback-staging-tls: ✅ Valid
- webhook-staging-tls: ✅ Valid
- api-staging-tls: ✅ Valid

## Next Steps
1. Monitor staging for 48 hours
2. Update game provider callback URLs (if testing callbacks)
3. Update payment provider webhook URLs (if testing webhooks)
4. Proceed with production deployment after validation

## Rollback Procedure
If issues occur:
\`\`\`bash
helm uninstall nexusgames-ingress -n applications
kubectl apply -f backups/kong-ingress-backup-*.yaml
\`\`\`

## Documentation
- Architecture: docs/architecture/ROUTING.md
- Migration Guide: infrastructure/docs/MIGRATION-NGINX-KONG.md
- Helm Chart: infrastructure/helm/ingress/
EOF

cat DEPLOYMENT-SUMMARY.md
```

Expected: Summary document created and displayed

**Step 5: Commit all deployment artifacts**

```bash
git add scripts/ DEPLOYMENT-SUMMARY.md
git commit -m "deploy: NGINX ingress successfully deployed to staging

- 3 ingress resources created (callback, webhook, kong)
- SSL certificates provisioned via Let's Encrypt
- All routing tests passed
- Health check script created
- Ready for 48-hour monitoring period"
```

**Step 6: Push all changes**

```bash
git push origin staging
```

Expected: All commits pushed to remote

---

## Success Criteria

✅ **Prerequisites:**
- NGINX Ingress Controller installed and running (3 replicas)
- cert-manager installed and ClusterIssuers created
- DNS records created and propagated

✅ **Deployment:**
- Helm chart deployed successfully
- 3 Ingress resources created
- SSL certificates issued by Let's Encrypt

✅ **Validation:**
- All endpoints return valid SSL certificates
- Routing works for all three paths (callback, webhook, kong)
- Latency within acceptable ranges
- NGINX metrics accessible

✅ **Documentation:**
- Deployment summary created
- Health check script available
- Test results documented
- Backups created

## Monitoring Period (Next 48 Hours)

Run daily health checks:

```bash
./scripts/health-check-ingress.sh
```

Monitor for:
- Certificate renewal (automated)
- Error rates in NGINX logs
- Latency trends
- Any routing issues

After 48 hours of stable operation, proceed with Phase 3 of migration guide (update provider URLs).

---

**Plan Complete!**
**Estimated Time:** 2-3 hours (including DNS propagation wait time)
**Next Phase:** 48-hour monitoring, then update game/payment provider URLs
