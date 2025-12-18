# NetworkPolicy Quick Start Guide

Fast-track guide to deploying NetworkPolicies for NexusGames platform.

## 30-Second Overview

Zero-trust network security for Kubernetes:
- Default deny all traffic
- Explicit allow rules only
- PCI DSS compliant for Money Matrix
- Namespace isolation enforced

## File Structure

```
infrastructure/k8s/base/policies/
├── default-deny.yaml              # Deny all baseline
├── namespaces/                    # Namespace-level rules
│   ├── applications.yaml
│   ├── gateway.yaml
│   ├── monitoring.yaml
│   ├── kafka.yaml
│   └── redis.yaml
├── services/                      # Service-specific rules
│   ├── auth-service.yaml
│   ├── money-matrix.yaml         # PCI DSS critical
│   ├── gammatrix-core.yaml
│   └── api-gateway.yaml
└── kustomization.yaml            # Kustomize config

infrastructure/k8s/overlays/production/policies/
├── money-matrix-production.yaml   # Production payment IPs
├── auth-service-production.yaml   # Production OAuth IPs
├── gammatrix-core-production.yaml # Production game provider IPs
└── kustomization.yaml
```

## Prerequisites (5 minutes)

```bash
# 1. Verify CNI supports NetworkPolicy
kubectl get pods -n kube-system | grep -E 'calico|cilium|azure-npm'

# 2. Label namespaces
kubectl label namespace applications kubernetes.io/metadata.name=applications --overwrite
kubectl label namespace gateway kubernetes.io/metadata.name=gateway --overwrite
kubectl label namespace monitoring kubernetes.io/metadata.name=monitoring --overwrite
kubectl label namespace kafka kubernetes.io/metadata.name=kafka --overwrite
kubectl label namespace redis kubernetes.io/metadata.name=redis --overwrite
kubectl label namespace data kubernetes.io/metadata.name=data --overwrite
kubectl label namespace kube-system kubernetes.io/metadata.name=kube-system --overwrite

# 3. Label application pods
kubectl label pods -n applications -l app app.kubernetes.io/component=service --overwrite
```

## Development/Staging Deployment (2 minutes)

```bash
# Navigate to policies directory
cd infrastructure/k8s/base/policies

# Validate policies
./validate-policies.sh

# Preview changes
kubectl apply -k . --dry-run=server

# Apply to cluster
kubectl apply -k .

# Verify deployment
kubectl get networkpolicies -A

# Test connectivity
./test-policies.sh
```

## Production Deployment (15 minutes)

### Step 1: Update Production IPs (10 minutes)

Edit these files with actual production IPs:

```bash
# 1. Money Matrix payment gateways
vim overlays/production/policies/money-matrix-production.yaml
# Update: Stripe, PayPal, payment processor IPs

# 2. Auth Service OAuth providers
vim overlays/production/policies/auth-service-production.yaml
# Update: Azure AD, Google, Facebook IP ranges

# 3. GamMatrix game providers
vim overlays/production/policies/gammatrix-core-production.yaml
# Update: Evolution Gaming, Pragmatic Play, NetEnt IPs
```

### Step 2: Validate Production Overlay (2 minutes)

```bash
# Build production overlay
kubectl kustomize infrastructure/k8s/overlays/production/policies/

# Validate against production cluster
kubectl apply -k infrastructure/k8s/overlays/production/policies/ --dry-run=server
```

### Step 3: Apply to Production (3 minutes)

```bash
# Apply production policies
kubectl apply -k infrastructure/k8s/overlays/production/policies/

# Verify
kubectl get networkpolicies -n applications -o yaml | grep -A5 "ipBlock"

# Test critical flows immediately
kubectl exec -n applications deployment/money-matrix -- curl -I https://api.stripe.com
kubectl exec -n applications deployment/auth-service -- curl -I https://login.microsoftonline.com
```

## Common Tasks

### Add New Service

```bash
# 1. Create policy file
cat > infrastructure/k8s/base/policies/services/new-service.yaml <<EOF
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: new-service
  namespace: applications
spec:
  podSelector:
    matchLabels:
      app: new-service
  policyTypes:
    - Ingress
    - Egress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: gateway
        - podSelector:
            matchLabels:
              app: api-gateway
      ports:
        - protocol: TCP
          port: 8080
  egress:
    # Add required egress rules here
EOF

# 2. Add to kustomization
vim infrastructure/k8s/base/policies/kustomization.yaml
# Add: - services/new-service.yaml

# 3. Apply
kubectl apply -k infrastructure/k8s/base/policies/
```

### Whitelist New IP

```bash
# For production payment gateway:
vim infrastructure/k8s/overlays/production/policies/money-matrix-production.yaml

# Add new IP block:
# - to:
#     - ipBlock:
#         cidr: X.X.X.X/32
#   ports:
#     - protocol: TCP
#       port: 443

kubectl apply -k infrastructure/k8s/overlays/production/policies/
```

### Troubleshoot Connection Issues

```bash
# Check if policy exists
kubectl get networkpolicy <policy-name> -n <namespace>

# Describe policy rules
kubectl describe networkpolicy <policy-name> -n <namespace>

# Check pod labels match
kubectl get pod <pod-name> -n <namespace> --show-labels

# Test connectivity from pod
kubectl exec -n <namespace> deployment/<service> -- curl -v http://<target>:8080
```

## Emergency Rollback

```bash
# Remove all NetworkPolicies
kubectl delete networkpolicies -n applications --all
kubectl delete networkpolicies -n gateway --all
kubectl delete networkpolicies -n kafka --all
kubectl delete networkpolicies -n redis --all

# Or rollback to previous version
kubectl rollout undo -k infrastructure/k8s/base/policies/
```

## Key Security Rules

### Money Matrix (PCI DSS Critical)

**Allowed:**
- Ingress: ONLY from api-gateway
- Egress: PostgreSQL, Kafka (SSL only), whitelisted payment IPs

**Blocked:**
- General internet access
- Direct service-to-service calls
- Non-SSL data connections

### API Gateway

**Allowed:**
- Ingress: Public internet (0.0.0.0/0)
- Egress: All application services

**Purpose:** Single entry point for external traffic

### Auth Service

**Allowed:**
- Ingress: api-gateway, other services (token validation)
- Egress: PostgreSQL, Redis, OAuth providers

**Purpose:** Authentication and session management

### GamMatrix Core

**Allowed:**
- Ingress: api-gateway, casino-engine, bonus-engine
- Egress: PostgreSQL, Redis, Kafka, money-matrix, game providers

**Purpose:** Core gaming logic and game provider integration

## Monitoring

```bash
# View policy enforcement logs (if CNI supports)
kubectl logs -n kube-system -l app=azure-npm

# Check for policy drops (Calico)
kubectl logs -n kube-system -l k8s-app=calico-node

# Monitor with Prometheus (if exporter installed)
# Query: rate(networkpolicy_drop_count_total[5m])
```

## Testing Checklist

After deployment, verify:

- [ ] DNS resolution works in all namespaces
- [ ] API Gateway can reach application services
- [ ] Money Matrix can reach PostgreSQL and Kafka
- [ ] Money Matrix CANNOT reach public internet
- [ ] Services can reach Redis and Kafka
- [ ] Monitoring can scrape metrics from all namespaces
- [ ] Unauthorized pods are blocked from Money Matrix

## Common Errors and Fixes

### "Connection timeout" or "Connection refused"

**Cause:** NetworkPolicy blocking traffic

**Fix:**
1. Check pod labels: `kubectl get pod <pod> --show-labels`
2. Check namespace labels: `kubectl get namespace <ns> --show-labels`
3. Verify policy allows connection: `kubectl describe networkpolicy <policy>`

### "Money Matrix payment processing failed"

**Cause:** Payment gateway IP not whitelisted

**Fix:**
1. Get current payment gateway IPs from provider docs
2. Update `overlays/production/policies/money-matrix-production.yaml`
3. Apply: `kubectl apply -k infrastructure/k8s/overlays/production/policies/`

### "OAuth login not working"

**Cause:** OAuth provider IP not whitelisted

**Fix:**
1. Check provider IP ranges (Azure AD, Google, etc.)
2. Update `overlays/production/policies/auth-service-production.yaml`
3. Apply: `kubectl apply -k infrastructure/k8s/overlays/production/policies/`

## Documentation

- **Full Documentation**: [README.md](README.md)
- **Production Checklist**: [PRODUCTION-CHECKLIST.md](PRODUCTION-CHECKLIST.md)
- **Production IPs**: [overlays/production/policies/README.md](../../overlays/production/policies/README.md)

## Scripts

- **validate-policies.sh**: Validates YAML syntax and policy completeness
- **test-policies.sh**: Tests live connectivity with policies applied

## Support

- **Slack**: #platform-security
- **Email**: security@nexusgames.io
- **On-call**: +X-XXX-XXX-XXXX

## PCI DSS Compliance

Money Matrix NetworkPolicy meets PCI DSS requirements:
- Network segmentation (Req 1.2.1)
- Deny-all baseline (Req 1.2.1)
- Explicit allow rules (Req 1.3)
- No general internet access from CDE (Req 1.3.4)
- Audit logging configured (Req 10)

## Next Steps

1. Complete [PRODUCTION-CHECKLIST.md](PRODUCTION-CHECKLIST.md)
2. Run validation script: `./validate-policies.sh`
3. Update production IPs in overlay
4. Test in staging environment
5. Deploy to production during maintenance window
6. Monitor for 24 hours post-deployment
7. Schedule quarterly policy review
