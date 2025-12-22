# Tenant Onboarding Guide

## Prerequisites

- Tenant ID (e.g., `casino-royale`)
- Tenant custom domain (e.g., `casino-royale.com`)
- DNS access for tenant domain
- Cluster ingress IP: `kubectl get svc -n ingress-nginx ingress-nginx-controller`

## Steps

### 1. Create Tenant Configuration Files

#### Staging Configuration

File: `infrastructure/helm/tenant-domains/tenants/staging/<tenant-id>.yaml`
```yaml
environment: staging
tenant:
  id: <tenant-id>
  domain: <tenant-domain>
```

#### Production Configuration

File: `infrastructure/helm/tenant-domains/tenants/prod/<tenant-id>.yaml`
```yaml
environment: prod
tenant:
  id: <tenant-id>
  domain: <tenant-domain>
```

### 2. Commit and Push

```bash
git add infrastructure/helm/tenant-domains/tenants/
git commit -m "feat(tenants): onboard <tenant-id>"
git push origin staging
git push origin prod
```

### 3. Configure DNS

Add A records pointing to cluster ingress IP:

**Staging:**
- `staging.<tenant-domain>` → Cluster IP
- `affiliate.staging.<tenant-domain>` → Cluster IP

**Production:**
- `<tenant-domain>` → Cluster IP
- `affiliate.<tenant-domain>` → Cluster IP

### 4. Verify Deployment

```bash
# Check ArgoCD created tenant app
kubectl get applications -n argocd | grep <tenant-id>

# Check certificates issued
kubectl get certificates -n applications | grep <tenant-id>

# Test access
curl -I https://staging.<tenant-domain>
curl -I https://affiliate.staging.<tenant-domain>
```

### 5. Verification Checklist

- [ ] Staging player portal: `https://staging.<tenant-domain>`
- [ ] Staging affiliate portal: `https://affiliate.staging.<tenant-domain>`
- [ ] Staging admin portal: `https://<tenant-id>.staging.nexusgames.xyz`
- [ ] Prod player portal: `https://<tenant-domain>`
- [ ] Prod affiliate portal: `https://affiliate.<tenant-domain>`
- [ ] Prod admin portal: `https://<tenant-id>.prod.nexusgames.xyz`

All should have valid TLS and load correctly.
