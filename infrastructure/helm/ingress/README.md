# NexusGames Ingress Helm Chart

This Helm chart manages all ingress configurations for the NexusGamesPlatform, implementing a two-tier routing architecture with NGINX Ingress Controller and Kong API Gateway.

## Architecture Overview

```
Internet Traffic
    ↓
NGINX Ingress Controller (SSL/TLS Termination)
    ↓
    ├─→ Direct Route: callback.{env}.nexusgames.xyz → gammatrix-core (game callbacks)
    ├─→ Direct Route: webhook.{env}.nexusgames.xyz → money-matrix (payment webhooks)
    └─→ Kong Gateway: api.{env}.nexusgames.xyz → Kong → Microservices (all other traffic)
```

## Components

This chart creates **three separate Ingress resources**:

### 1. Callback Ingress (`callback-ingress.yaml`)
- **Purpose:** Direct routing for game provider callbacks
- **Path:** `/v1/api/seamless/*`
- **Destination:** `gammatrix-core:3001`
- **Optimized for:** Low latency (<50ms target)
- **Features:**
  - Aggressive timeouts (5s connect, 10s read/write)
  - High throughput (500 RPS per IP)
  - No IP whitelisting (providers use dynamic IPs)

### 2. Webhook Ingress (`webhook-ingress.yaml`)
- **Purpose:** Direct routing for payment provider webhooks
- **Path:** `/v1/api/paymentprovider/*`
- **Destination:** `money-matrix:3003`
- **Optimized for:** Security and reliability
- **Features:**
  - IP whitelisting (payment provider IPs only)
  - Moderate rate limiting (100 RPS per IP)
  - Security headers
  - Extended timeouts (30s)

### 3. Kong Gateway Ingress (`kong-ingress.yaml`)
- **Purpose:** Feature-rich API gateway for all other traffic
- **Path:** `/*`
- **Destination:** `kong-proxy:8000`
- **Features:**
  - CORS handling
  - Large body size support (50MB)
  - Extended timeouts (60s)
  - Rate limiting (200 RPS per IP)

## Installation

### Prerequisites

1. **NGINX Ingress Controller** must be installed:
   ```bash
   helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
   helm repo update

   helm install ingress-nginx ingress-nginx/ingress-nginx \
     --namespace ingress-nginx \
     --create-namespace \
     --set controller.replicaCount=3 \
     --set controller.metrics.enabled=true \
     --set controller.podAnnotations."prometheus\.io/scrape"=true
   ```

2. **cert-manager** must be installed for SSL/TLS:
   ```bash
   kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml
   ```

3. **Let's Encrypt ClusterIssuer** must be configured:
   ```bash
   kubectl apply -f infrastructure/k8s/cert-manager/cluster-issuer.yaml
   ```

### Deploy to Staging

```bash
helm install nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --create-namespace \
  --values ./infrastructure/helm/ingress/values-staging.yaml
```

### Deploy to Production

```bash
helm install nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --create-namespace \
  --values ./infrastructure/helm/ingress/values-production.yaml
```

### Upgrade Existing Deployment

```bash
# Staging
helm upgrade nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --values ./infrastructure/helm/ingress/values-staging.yaml

# Production
helm upgrade nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --values ./infrastructure/helm/ingress/values-production.yaml
```

## Configuration

### Values Structure

```yaml
# Enable/disable each ingress component
callbacks:
  enabled: true
  hosts: [callback.staging.nexusgames.xyz]
  # ... configuration

webhooks:
  enabled: true
  hosts: [webhook.staging.nexusgames.xyz]
  # ... configuration

kong:
  enabled: true
  hosts: [api.staging.nexusgames.xyz]
  # ... configuration
```

### Environment-Specific Values

| File | Environment | Cert Issuer | IP Whitelist | Rate Limits |
|------|-------------|-------------|--------------|-------------|
| `values-staging.yaml` | Staging | letsencrypt-staging | Disabled | Relaxed (testing) |
| `values-production.yaml` | Production | letsencrypt-prod | Strict | Conservative |

## DNS Configuration

Before deploying, ensure DNS records point to the NGINX Ingress Controller load balancer:

```bash
# Get the external IP of NGINX Ingress
kubectl get svc -n ingress-nginx ingress-nginx-controller

# Create DNS A records:
# callback.staging.nexusgames.xyz → <NGINX_EXTERNAL_IP>
# webhook.staging.nexusgames.xyz → <NGINX_EXTERNAL_IP>
# api.staging.nexusgames.xyz → <NGINX_EXTERNAL_IP>
```

## SSL/TLS Certificates

Certificates are automatically provisioned by cert-manager using Let's Encrypt:

```bash
# Check certificate status
kubectl get certificate -n applications

# Describe certificate (troubleshooting)
kubectl describe certificate callback-staging-tls -n applications

# View certificate secret
kubectl get secret callback-staging-tls -n applications -o yaml
```

### Certificate Renewal

- **Automatic renewal:** 30 days before expiry
- **Let's Encrypt rate limits:** 50 certificates per domain per week
- **Staging issuer:** Use for testing to avoid rate limits

## Monitoring

### Check Ingress Status

```bash
# List all ingresses
kubectl get ingress -n applications

# Describe specific ingress
kubectl describe ingress nexusgames-ingress-callbacks -n applications

# View ingress YAML
kubectl get ingress nexusgames-ingress-callbacks -n applications -o yaml
```

### NGINX Ingress Logs

```bash
# View NGINX controller logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx --tail=100 -f

# View access logs for specific ingress
kubectl exec -n ingress-nginx <nginx-pod> -- tail -f /var/log/nginx/callback-staging.log
```

### Metrics

NGINX Ingress Controller exports Prometheus metrics:

```bash
# Port-forward to metrics endpoint
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller-metrics 10254:10254

# Access metrics
curl http://localhost:10254/metrics
```

## Troubleshooting

### Issue: Certificate Not Provisioning

**Symptoms:** Ingress shows "default-fake-certificate"

**Solution:**
```bash
# Check certificate status
kubectl describe certificate callback-staging-tls -n applications

# Check ACME challenges
kubectl get challenges -A

# Delete certificate to retry
kubectl delete certificate callback-staging-tls -n applications
```

### Issue: 502 Bad Gateway

**Symptoms:** Requests fail with 502 error

**Solution:**
```bash
# Check backend service
kubectl get svc -n applications gammatrix-core
kubectl get endpoints -n applications gammatrix-core

# Check backend pods
kubectl get pods -n applications -l app=gammatrix-core
kubectl logs -n applications -l app=gammatrix-core --tail=50
```

### Issue: IP Whitelisting Blocking Legitimate Traffic

**Symptoms:** 403 Forbidden from payment providers

**Solution:**
```bash
# Check current whitelist
kubectl get ingress nexusgames-ingress-webhooks -n applications -o yaml | grep whitelist

# Update IP whitelist in values file and upgrade
helm upgrade nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --values ./infrastructure/helm/ingress/values-production.yaml
```

### Issue: Rate Limiting Too Aggressive

**Symptoms:** Legitimate requests being rate limited

**Solution:**
```bash
# Check NGINX rate limit settings
kubectl get ingress nexusgames-ingress-callbacks -n applications -o yaml | grep limit-rps

# Adjust in values file:
callbacks:
  rateLimit:
    rps: 1000  # Increase from 500

# Apply changes
helm upgrade nexusgames-ingress ./infrastructure/helm/ingress \
  --namespace applications \
  --values ./infrastructure/helm/ingress/values-staging.yaml
```

## ArgoCD Integration

This chart is designed to be deployed via ArgoCD for GitOps:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: nexusgames-ingress-staging
  namespace: argocd
spec:
  project: nexusgames
  source:
    repoURL: https://github.com/nexusgames/infrastructure
    targetRevision: main
    path: infrastructure/helm/ingress
    helm:
      valueFiles:
        - values-staging.yaml
  destination:
    server: https://kubernetes.default.svc
    namespace: applications
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

## Testing

### Test Callback Endpoint

```bash
# Test SSL certificate
curl -I https://callback.staging.nexusgames.xyz/v1/api/seamless/health

# Test routing to gammatrix-core
curl -X POST https://callback.staging.nexusgames.xyz/v1/api/seamless/balance \
  -H "Content-Type: application/json" \
  -d '{"playerId": "test-123"}'
```

### Test Webhook Endpoint

```bash
# Test SSL certificate
curl -I https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/health

# Test routing to money-matrix
curl -X POST https://webhook.staging.nexusgames.xyz/v1/api/paymentprovider/test \
  -H "Content-Type: application/json" \
  -d '{"provider": "test"}'
```

### Test Kong Gateway

```bash
# Test SSL certificate
curl -I https://api.staging.nexusgames.xyz/health

# Test routing through Kong
curl https://api.staging.nexusgames.xyz/auth/health
```

## Performance Tuning

### Callback Ingress (Low Latency)

```yaml
callbacks:
  connectTimeout: "3"    # Aggressive timeout
  sendTimeout: "5"       # Fast response expected
  readTimeout: "5"
  rateLimit:
    rps: 1000           # High throughput
```

### Webhook Ingress (Reliability)

```yaml
webhooks:
  connectTimeout: "10"   # More patient
  sendTimeout: "30"      # Allow processing time
  readTimeout: "30"
  ipWhitelist:
    enabled: true       # Security first
```

### Kong Gateway (Feature-Rich)

```yaml
kong:
  maxBodySize: "50m"    # Support large uploads
  sendTimeout: "60"     # Long-running operations
  readTimeout: "60"
```

## Security Considerations

1. **IP Whitelisting:** Enabled for payment webhooks in production
2. **Rate Limiting:** Per-IP limits at NGINX level (Kong has additional limits)
3. **TLS 1.2+:** Enforced via NGINX configuration
4. **HSTS:** Enabled in production with 1-year max-age
5. **Security Headers:** X-Frame-Options, X-Content-Type-Options, etc.

## Rollback

If issues occur after deployment:

```bash
# List revisions
helm history nexusgames-ingress -n applications

# Rollback to previous revision
helm rollback nexusgames-ingress -n applications

# Rollback to specific revision
helm rollback nexusgames-ingress 2 -n applications
```

## Support

For issues or questions:
- **Documentation:** [docs/architecture/ROUTING.md](../../../docs/architecture/ROUTING.md)
- **DevOps Team:** devops@nexusgames.io
- **Slack:** #platform-ops

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2025-12-22 | Initial release with NGINX-first architecture |
