# Production NetworkPolicy Overlay

Production-specific IP whitelists and configurations for NexusGames platform.

## Overview

This overlay applies production payment gateway, OAuth provider, and game provider IP addresses to the base NetworkPolicy configuration.

## Structure

```
overlays/production/policies/
├── kustomization.yaml                 # Overlay configuration
├── money-matrix-production.yaml       # Production payment gateway IPs
├── auth-service-production.yaml       # Production OAuth provider IPs
├── gammatrix-core-production.yaml     # Production game provider IPs
└── README.md                          # This file
```

## IP Address Sources

### Payment Gateways (Money Matrix)

**Stripe** (as of 2025):
- Webhook IPs: `3.18.12.63/32`, `3.130.192.231/32`, `13.235.14.237/32`
- API IPs: `54.187.174.169/32`, `54.187.205.235/32`, `54.187.216.72/32`
- Source: https://stripe.com/docs/ips

**PayPal IPN**:
- IP ranges: `173.0.80.0/20`, `64.4.240.0/20`
- Source: https://developer.paypal.com/docs/api-basics/notifications/ipn/IPNIntro/#ipn-protocol-and-architecture

**Azure Payment Gateway** (example):
- Replace with actual payment processor IPs

### OAuth Providers (Auth Service)

**Azure AD**:
- IP ranges: `40.126.0.0/18`, `20.190.128.0/18`
- Source: Azure IP ranges JSON

**Google OAuth**:
- IP ranges: `142.250.0.0/15`, `172.217.0.0/16`
- Source: Google Cloud IP ranges

**Facebook Login**:
- IP ranges: `157.240.0.0/16`, `31.13.0.0/16`
- Source: Facebook AS32934

### Game Providers (GamMatrix Core)

**Evolution Gaming**:
- IP ranges: `185.150.196.0/22`, `104.20.0.0/20` (CDN)
- Source: Evolution Gaming integration docs

**Pragmatic Play**:
- IP range: `91.213.84.0/22`
- Source: Pragmatic Play technical documentation

**NetEnt**:
- IP range: `185.35.60.0/22`
- Source: NetEnt platform integration guide

### Audit Logging

**Azure Monitor/Log Analytics**:
- IP ranges: `20.42.0.0/16`, `52.167.0.0/16`
- Source: Azure Monitor service tags

## Deployment

### Validate Configuration

```bash
# Build and preview the overlay
kubectl kustomize infrastructure/k8s/overlays/production/policies/

# Validate against cluster
kubectl apply -k infrastructure/k8s/overlays/production/policies/ --dry-run=server
```

### Apply to Production

```bash
# Apply production overlay
kubectl apply -k infrastructure/k8s/overlays/production/policies/

# Verify policies are updated
kubectl get networkpolicies -n applications -o yaml | grep -A10 "ipBlock"
```

## Maintenance

### Updating IP Addresses

1. **Payment Gateway IPs**: Check provider documentation quarterly
   - Stripe: https://stripe.com/docs/ips
   - PayPal: https://developer.paypal.com/api/rest/ipn/

2. **OAuth Provider IPs**: Update when providers announce changes
   - Azure AD: Download latest Azure IP ranges JSON
   - Google: Check Google Cloud IP ranges

3. **Game Provider IPs**: Coordinate with provider technical contacts
   - Request IP whitelist documentation
   - Subscribe to provider technical bulletins

### Testing After Updates

```bash
# Test Money Matrix payment gateway connectivity
kubectl exec -n applications deployment/money-matrix -- \
  curl -I https://api.stripe.com

# Test Auth Service OAuth connectivity
kubectl exec -n applications deployment/auth-service -- \
  curl -I https://login.microsoftonline.com

# Test GamMatrix game provider connectivity
kubectl exec -n applications deployment/gammatrix-core -- \
  curl -I https://api.evolutiongaming.com
```

## Troubleshooting

### Payment Processing Failures

If payments fail after policy update:

1. Check Money Matrix logs:
   ```bash
   kubectl logs -n applications deployment/money-matrix --tail=100
   ```

2. Verify IP whitelist includes all payment gateway IPs:
   ```bash
   kubectl describe networkpolicy money-matrix -n applications
   ```

3. Test connectivity from pod:
   ```bash
   kubectl exec -n applications deployment/money-matrix -- \
     curl -v https://api.stripe.com
   ```

### OAuth Login Failures

If user logins fail:

1. Check auth service logs:
   ```bash
   kubectl logs -n applications deployment/auth-service --tail=100
   ```

2. Verify OAuth provider IPs are whitelisted:
   ```bash
   kubectl describe networkpolicy auth-service -n applications
   ```

3. Test OAuth endpoint connectivity:
   ```bash
   kubectl exec -n applications deployment/auth-service -- \
     curl -I https://login.microsoftonline.com
   ```

### Game Loading Failures

If games fail to load:

1. Check GamMatrix logs:
   ```bash
   kubectl logs -n applications deployment/gammatrix-core --tail=100 | grep "provider"
   ```

2. Verify game provider IPs:
   ```bash
   kubectl describe networkpolicy gammatrix-core -n applications
   ```

3. Test provider connectivity:
   ```bash
   kubectl exec -n applications deployment/gammatrix-core -- \
     curl -I https://api.evolutiongaming.com
   ```

## IP Range Verification

Before updating production, verify IP ranges are current:

```bash
# Check if IP belongs to expected provider (using whois)
whois 54.187.174.169 | grep -i organization

# Verify IP is reachable
curl -I --connect-timeout 5 https://54.187.174.169

# Check DNS resolution
nslookup api.stripe.com
```

## Emergency Rollback

If policies cause production issues:

```bash
# Rollback to base policies (broader access)
kubectl apply -k infrastructure/k8s/base/policies/

# Or delete specific policy to allow all egress temporarily
kubectl delete networkpolicy money-matrix -n applications
```

## Compliance Notes

- All IP changes must be documented in change log
- IP whitelists reviewed quarterly for PCI DSS compliance
- Provider IP changes require security approval
- Audit trail maintained for all policy modifications

## Contact Information

- **Payment Gateway IPs**: payments-team@nexusgames.io
- **OAuth Provider IPs**: auth-team@nexusgames.io
- **Game Provider IPs**: gaming-ops@nexusgames.io
- **Policy Changes**: security@nexusgames.io

## Change Log

| Date       | Service       | Change                        | Approved By |
|------------|---------------|-------------------------------|-------------|
| 2025-12-18 | Money Matrix  | Initial production IPs        | Security    |
| 2025-12-18 | Auth Service  | Added Azure AD IP ranges      | Security    |
| 2025-12-18 | GamMatrix     | Added Evolution Gaming IPs    | Gaming Ops  |
