# NexusGames Multi-Tenant Portal Deployment Guide

**Date:** December 24, 2024
**Tenant:** mmmbet
**Portals:** Admin Portal, Affiliator Portal
**Environment:** Staging

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Step 1: Build Docker Images](#step-1-build-docker-images)
4. [Step 2: Deploy to Kubernetes](#step-2-deploy-to-kubernetes)
5. [Step 3: Configure Ingress Routes](#step-3-configure-ingress-routes)
6. [Step 4: Create Affiliate User](#step-4-create-affiliate-user)
7. [Step 5: Verify Deployment](#step-5-verify-deployment)
8. [Troubleshooting](#troubleshooting)

---

## Overview

This guide covers deploying two new frontend applications for the mmmbet tenant:

| Portal | Domain | Service | Image |
|--------|--------|---------|-------|
| **Admin** | `mmmbet.admin.staging.nexusgames.xyz` | `admin-portal-mmmbet` | `nexusgames/admin-portal:latest` |
| **Affiliator** | `affiliate.mmmbet.xyz` | `affiliator-portal-mmmbet` | `nexusgames/affiliator-portal:latest` |

Both portals are configured with:
- ✅ Nginx ingress routing
- ✅ SSL/TLS with Let's Encrypt
- ✅ Multi-tenant context via subdomain
- ✅ X-Tenant-ID header injection
- ✅ Kong API Gateway backend routing

---

## Prerequisites

### Required Software
- Docker (v20.10+)
- kubectl (v1.24+)
- Helm (v3.10+)
- PostgreSQL client tools (optional, for database setup)

### Required Access
- Docker registry access (nexusgames-staging.azurecr.io)
- Kubernetes cluster access (staging cluster)
- PostgreSQL database access (for affiliate user creation)
- DNS/Domain management access

### Verify Access
```bash
# Check Kubernetes access
kubectl get nodes

# Check Helm access
helm list -n applications

# Check Docker registry access
docker login nexusgames-staging.azurecr.io
```

---

## Step 1: Build Docker Images

### Build Admin Portal

```bash
# Navigate to admin portal
cd G:\nexdev\NexusGamesFrontend\nexus-admin-portal

# Build Docker image
docker build -t nexusgames/admin-portal:latest .

# Tag for Azure Container Registry
docker tag nexusgames/admin-portal:latest \
  nexusgames-staging.azurecr.io/admin-portal:latest

# Push to registry
docker push nexusgames-staging.azurecr.io/admin-portal:latest
```

### Build Affiliator Portal

```bash
# Navigate to affiliator portal
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal

# Build Docker image
docker build -t nexusgames/affiliator-portal:latest .

# Tag for Azure Container Registry
docker tag nexusgames/affiliator-portal:latest \
  nexusgames-staging.azurecr.io/affiliator-portal:latest

# Push to registry
docker push nexusgames-staging.azurecr.io/affiliator-portal:latest
```

### Verify Images

```bash
# List pushed images
docker images | grep -E 'admin-portal|affiliator-portal'

# Or check in registry
az acr repository list --resource-group <RG> --name nexusgames-staging
```

---

## Step 2: Deploy to Kubernetes

### Install/Upgrade Admin Portal Helm Chart

```bash
# Navigate to infrastructure repo
cd G:\nexdev\NexusGamesPlatform\infrastructure

# Install admin portal
helm upgrade --install admin-portal-mmmbet \
  ./helm/frontend-app \
  --namespace applications \
  --values ./helm/frontend-app/values-admin-mmmbet-staging.yaml \
  --set image.repository=nexusgames-staging.azurecr.io/admin-portal \
  --set image.tag=latest

# Verify deployment
kubectl get deployment -n applications | grep admin-portal
kubectl get pods -n applications | grep admin-portal
```

### Install/Upgrade Affiliator Portal Helm Chart

```bash
# Install affiliator portal
helm upgrade --install affiliator-portal-mmmbet \
  ./helm/frontend-app \
  --namespace applications \
  --values ./helm/frontend-app/values-affiliator-mmmbet-staging.yaml \
  --set image.repository=nexusgames-staging.azurecr.io/affiliator-portal \
  --set image.tag=latest

# Verify deployment
kubectl get deployment -n applications | grep affiliator-portal
kubectl get pods -n applications | grep affiliator-portal
```

### Verify Pod Status

```bash
# Check if pods are running
kubectl get pods -n applications -l app.kubernetes.io/name=admin-portal-mmmbet
kubectl get pods -n applications -l app.kubernetes.io/name=affiliator-portal-mmmbet

# Check pod logs if issues
kubectl logs -n applications -l app.kubernetes.io/name=admin-portal-mmmbet
kubectl logs -n applications -l app.kubernetes.io/name=affiliator-portal-mmmbet

# Describe pod for detailed info
kubectl describe pod -n applications <POD_NAME>
```

---

## Step 3: Configure Ingress Routes

### Update Ingress Helm Chart

```bash
# Navigate to infrastructure repo
cd G:\nexdev\NexusGamesPlatform\infrastructure

# Upgrade ingress with new frontend portals
helm upgrade --install nexusgames-ingress \
  ./helm/ingress \
  --namespace applications \
  --values ./helm/ingress/values.yaml \
  --values ./helm/ingress/values-staging.yaml

# Verify ingress resources created
kubectl get ingress -n applications

# Check specific ingress
kubectl describe ingress -n applications \
  nexusgames-ingress-admin-portal

kubectl describe ingress -n applications \
  nexusgames-ingress-affiliator-portal
```

### Verify Ingress Routes

```bash
# Get ingress IPs
kubectl get ingress -n applications -o wide

# Check ingress status
kubectl get ingress -n applications \
  -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.status.loadBalancer.ingress[0].ip}{"\n"}{end}'

# Verify TLS certificates are ready
kubectl get certificate -n applications | grep -E 'admin-mmmbet|affiliator-mmmbet'
```

---

## Step 4: Create Affiliate User

### Option A: Using Direct SQL

```bash
# Connect to PostgreSQL
PGPASSWORD=<PASSWORD> psql \
  -h <DB_HOST> \
  -U <DB_USER> \
  -d <DB_NAME> \
  -f ./scripts/create-mmmbet-affiliate.sql

# Verify affiliate was created
PGPASSWORD=<PASSWORD> psql \
  -h <DB_HOST> \
  -U <DB_USER> \
  -d <DB_NAME> \
  -c "SELECT id, email, code, status FROM \"Affiliate\" WHERE \"tenantId\" = 'mmmbet';"
```

### Option B: Using Kubernetes Pod

```bash
# Create a temporary pod with PostgreSQL client
kubectl run psql-temp --rm -i --restart=Never \
  --image=postgres:15 \
  -n applications \
  -- psql "postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB>" \
  -f /dev/stdin < ./scripts/create-mmmbet-affiliate.sql
```

### Option C: Using Admin Panel (Manual)

1. Navigate to: `https://mmmbet.admin.staging.nexusgames.xyz`
2. Login as tenant admin
3. Go to: Partners → Create Affiliate
4. Fill in:
   - Email: `affiliate@mmmbet.xyz`
   - Company: `MMM Bet Affiliate Program`
   - Code: `AFFILIATE_MMMBET`
5. Save

---

## Step 5: Verify Deployment

### Check Services

```bash
# Get all services
kubectl get svc -n applications | grep -E 'admin-portal|affiliator-portal'

# Check service endpoints
kubectl get endpoints -n applications admin-portal-mmmbet
kubectl get endpoints -n applications affiliator-portal-mmmbet
```

### Test HTTP Connectivity

```bash
# Port-forward to test locally (if not DNS resolvable yet)
kubectl port-forward -n applications \
  svc/admin-portal-mmmbet 8080:80 &

kubectl port-forward -n applications \
  svc/affiliator-portal-mmmbet 8081:80 &

# Test connectivity
curl -v http://localhost:8080/health
curl -v http://localhost:8081/health

# Kill port-forwards
pkill -f 'port-forward'
```

### Test DNS Resolution

```bash
# Verify DNS records exist
nslookup mmmbet.admin.staging.nexusgames.xyz
nslookup affiliate.mmmbet.xyz

# Check DNS propagation
dig mmmbet.admin.staging.nexusgames.xyz
dig affiliate.mmmbet.xyz
```

### Full End-to-End Test

```bash
# Test admin portal
curl -v https://mmmbet.admin.staging.nexusgames.xyz/health

# Test affiliator portal
curl -v https://affiliate.mmmbet.xyz/health

# Check certificate
curl -I https://mmmbet.admin.staging.nexusgames.xyz \
  | grep -i 'certificate'

curl -I https://affiliate.mmmbet.xyz \
  | grep -i 'certificate'
```

### Browser Testing

1. **Admin Portal:**
   - URL: `https://mmmbet.admin.staging.nexusgames.xyz`
   - Login: Use mmmbet tenant admin credentials
   - Verify: Dashboard, players, games, bonuses accessible

2. **Affiliator Portal:**
   - URL: `https://affiliate.mmmbet.xyz`
   - Login: Use affiliate account created in Step 4
   - Verify: Dashboard, commissions, payouts accessible

---

## Troubleshooting

### Issue: Pod CrashLoopBackOff

**Symptoms:**
```bash
kubectl get pods -n applications
# admin-portal-mmmbet-xxx   0/1   CrashLoopBackOff   3   10s
```

**Solution:**
```bash
# Check logs
kubectl logs -n applications admin-portal-mmmbet-xxx

# Common issues:
# 1. Image not found → verify image pushed to registry
# 2. Port already in use → check service port configuration
# 3. Health check failing → verify app startup time (increase initialDelaySeconds)

# Adjust health check timeout
kubectl patch deployment admin-portal-mmmbet -n applications \
  -p '{"spec":{"template":{"spec":{"containers":[{"name":"admin-portal","livenessProbe":{"initialDelaySeconds":30}}]}}}}'
```

### Issue: Ingress Not Getting IP

**Symptoms:**
```bash
kubectl get ingress -n applications
# admin-portal   nginx   ...   <pending>   60s
```

**Solution:**
```bash
# Check ingress controller
kubectl get pods -n ingress-nginx

# Check ingress events
kubectl describe ingress admin-portal-mmmbet -n applications

# Verify ingress class exists
kubectl get ingressclass

# If missing, ensure nginx-ingress-controller is installed
helm list -n ingress-nginx
```

### Issue: Certificate Not Issued

**Symptoms:**
```bash
kubectl get certificate -n applications
# admin-mmmbet-staging-tls   False   FailedIssuance   10m
```

**Solution:**
```bash
# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager

# Check certificate status
kubectl describe certificate admin-mmmbet-staging-tls -n applications

# Verify cluster issuer exists
kubectl get clusterissuer | grep letsencrypt

# Common issues:
# 1. DNS not resolvable → wait for DNS to propagate
# 2. Rate limit hit → use staging issuer for testing
# 3. ACME challenge failed → check ingress annotation for challenge path
```

### Issue: 502 Bad Gateway

**Symptoms:**
```
Browser: 502 Bad Gateway
```

**Solution:**
```bash
# Check backend service is running
kubectl get svc -n applications admin-portal-mmmbet

# Check service endpoints
kubectl get endpoints -n applications admin-portal-mmmbet

# Verify pod is healthy
kubectl logs -n applications admin-portal-mmmbet-xxx

# Check ingress routes to correct service
kubectl get ingress admin-portal-mmmbet -n applications -o yaml | grep serviceName
```

### Issue: 403 Forbidden at Admin Portal

**Symptoms:**
```
Browser: 403 Forbidden when trying to login
```

**Solution:**
```bash
# Verify tenant context is being passed
# Check browser DevTools → Network tab → X-Tenant-ID header

# Verify mmmbet tenant exists in database
PGPASSWORD=<PWD> psql -h <HOST> -U <USER> -d <DB> \
  -c "SELECT id, slug, status FROM \"Tenant\" WHERE id = 'mmmbet';"

# Check admin user has correct tenantId
PGPASSWORD=<PWD> psql -h <HOST> -U <USER> -d <DB> \
  -c "SELECT id, email, \"tenantId\" FROM \"User\" WHERE email LIKE '%admin%' AND \"tenantId\" = 'mmmbet';"
```

### Issue: Affiliate Portal Not Detecting Tenant

**Symptoms:**
```
Affiliate redirects to wrong domain or shows "No Tenant" error
```

**Solution:**
```bash
# Check tenant detection logic
# 1. Verify subdomain mapping in affiliate-portal app
# 2. Check VITE_API_BASE_URL env var

# Update if needed
helm set affiliator-portal-mmmbet \
  -n applications \
  image.tag=<NEW_TAG> \
  --reuse-values

# Force pod restart
kubectl rollout restart deployment/affiliator-portal-mmmbet -n applications
```

---

## Quick Reference Commands

```bash
# View deployment status
kubectl get deployments -n applications

# View pods
kubectl get pods -n applications

# View services
kubectl get svc -n applications

# View ingresses
kubectl get ingress -n applications

# View certificates
kubectl get certificate -n applications

# Follow logs
kubectl logs -f deployment/admin-portal-mmmbet -n applications

# Shell into pod
kubectl exec -it <POD_NAME> -n applications -- /bin/sh

# Restart deployment
kubectl rollout restart deployment/admin-portal-mmmbet -n applications

# Check resource usage
kubectl top pods -n applications

# Get all resources
kubectl get all -n applications

# Delete deployment
kubectl delete deployment admin-portal-mmmbet -n applications

# Apply Helm values
helm upgrade admin-portal-mmmbet ./helm/frontend-app \
  -n applications \
  -f ./helm/frontend-app/values-admin-mmmbet-staging.yaml
```

---

## Post-Deployment Checklist

- [ ] Docker images successfully built and pushed
- [ ] Helm deployments created for both portals
- [ ] Pods are in Running state (not CrashLoopBackOff)
- [ ] Services have endpoints configured
- [ ] Ingress resources created with correct routes
- [ ] DNS records point to ingress IP
- [ ] TLS certificates issued (green lock in browser)
- [ ] Admin portal accessible at `mmmbet.admin.staging.nexusgames.xyz`
- [ ] Affiliator portal accessible at `affiliate.mmmbet.xyz`
- [ ] Admin login works with mmmbet credentials
- [ ] Affiliate login works with created affiliate account
- [ ] API calls include X-Tenant-ID header
- [ ] No 502/503 errors in browser
- [ ] Health checks passing (`/health` endpoint)
- [ ] Logs show no errors

---

## Support & Rollback

### If Deployment Fails

```bash
# Rollback to previous version
helm rollback admin-portal-mmmbet -n applications
helm rollback affiliator-portal-mmmbet -n applications

# Delete resources completely
helm uninstall admin-portal-mmmbet -n applications
helm uninstall affiliator-portal-mmmbet -n applications

# Delete ingress separately if needed
kubectl delete ingress admin-portal-mmmbet -n applications
kubectl delete ingress affiliator-portal-mmmbet -n applications
```

### Get Help

**Check logs:**
```bash
kubectl logs -n applications <POD_NAME> --tail=100
kubectl logs -n ingress-nginx <INGRESS_CONTROLLER_POD>
kubectl logs -n cert-manager <CERT_MANAGER_POD>
```

**Describe resources:**
```bash
kubectl describe deployment admin-portal-mmmbet -n applications
kubectl describe ingress admin-portal-mmmbet -n applications
kubectl describe certificate admin-mmmbet-staging-tls -n applications
```

---

## Notes

- Both portals use `nginx` ingress class
- TLS certificates auto-renew via cert-manager
- Rate limiting: 200 RPS per IP
- Max body size: 10MB
- WebSocket support enabled for affiliator portal
- All traffic redirected to HTTPS
- CORS headers configured for Kong API Gateway access

---

**Last Updated:** December 24, 2024
