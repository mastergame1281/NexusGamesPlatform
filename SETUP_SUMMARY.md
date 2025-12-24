# mmmbet Multi-Tenant Portal Setup Summary

**Setup Date:** December 24, 2025
**Status:** ✅ Ready for Deployment
**Tenant:** mmmbet
**Portals:** Admin Portal, Affiliator Portal

---

## 📋 What Was Created

### 1. **Helm Values Files**
- ✅ `infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml` - Admin portal configuration
- ✅ `infrastructure/helm/frontend-app/values-affiliator-mmmbet-staging.yaml` - Affiliator portal configuration

**Features:**
- Multi-tenant context detection via subdomain
- Resource limits and HPA auto-scaling (1-5 replicas)
- Health checks (liveness & readiness probes)
- Security context (non-root, read-only filesystem)
- WebSocket support for affiliator portal
- TLS/SSL with Let's Encrypt

### 2. **Ingress Configuration**
- ✅ `infrastructure/helm/ingress/values-staging.yaml` - Updated with new portal routes
- ✅ `infrastructure/helm/ingress/templates/frontend-portal-ingress.yaml` - Template for portal ingress

**Routing:**
- `mmmbet.admin.staging.nexusgames.xyz` → admin-portal-mmmbet service
- `affiliate.mmmbet.xyz` → affiliator-portal-mmmbet service
- Both use nginx ingress class with TLS

### 3. **Database Scripts**
- ✅ `scripts/create-mmmbet-affiliate.sql` - SQL script to create affiliate user

### 4. **Documentation**
- ✅ `DEPLOYMENT_GUIDE.md` - Comprehensive deployment guide (5 steps, troubleshooting)
- ✅ `scripts/deploy-mmmbet-portals.sh` - Automated deployment script

---

## 🚀 Quick Start

### Option 1: Automated Deployment

```bash
# Build images and deploy everything
cd G:\nexdev\NexusGamesPlatform
bash scripts/deploy-mmmbet-portals.sh --build --ingress

# Then create affiliate user manually (see Step 4 in guide)
```

### Option 2: Step-by-Step Manual

**Step 1: Build and push Docker images**
```bash
# Admin Portal
cd G:\nexdev\NexusGamesFrontend\nexus-admin-portal
docker build -t nexusgames-staging.azurecr.io/admin-portal:latest .
docker push nexusgames-staging.azurecr.io/admin-portal:latest

# Affiliator Portal
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
docker build -t nexusgames-staging.azurecr.io/affiliator-portal:latest .
docker push nexusgames-staging.azurecr.io/affiliator-portal:latest
```

**Step 2: Deploy to Kubernetes**
```bash
cd G:\nexdev\NexusGamesPlatform\infrastructure

# Admin Portal
helm upgrade --install admin-portal-mmmbet ./helm/frontend-app \
  -n applications \
  -f ./helm/frontend-app/values-admin-mmmbet-staging.yaml \
  --set image.repository=nexusgames-staging.azurecr.io/admin-portal \
  --set image.tag=latest

# Affiliator Portal
helm upgrade --install affiliator-portal-mmmbet ./helm/frontend-app \
  -n applications \
  -f ./helm/frontend-app/values-affiliator-mmmbet-staging.yaml \
  --set image.repository=nexusgames-staging.azurecr.io/affiliator-portal \
  --set image.tag=latest
```

**Step 3: Deploy Ingress**
```bash
helm upgrade --install nexusgames-ingress ./helm/ingress \
  -n applications \
  -f ./helm/ingress/values.yaml \
  -f ./helm/ingress/values-staging.yaml
```

**Step 4: Create Affiliate User**
```bash
# Option A: SQL
PGPASSWORD=<PASSWORD> psql -h <DB_HOST> -U <DB_USER> -d <DB_NAME> \
  -f ./scripts/create-mmmbet-affiliate.sql

# Option B: Manual (Admin Portal)
# 1. Go to https://mmmbet.admin.staging.nexusgames.xyz
# 2. Partners → Create Affiliate
# 3. Email: affiliate@mmmbet.xyz, Code: AFFILIATE_MMMBET
```

**Step 5: Verify**
```bash
# Check pods
kubectl get pods -n applications | grep -E 'admin-portal|affiliator-portal'

# Check ingress
kubectl get ingress -n applications | grep -E 'admin-portal|affiliator-portal'

# Test endpoints
curl https://mmmbet.admin.staging.nexusgames.xyz/health
curl https://affiliate.mmmbet.xyz/health
```

---

## 📊 Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Internet Users                            │
└──────────────────────────┬──────────────────────────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
        ▼                 ▼                 ▼
   ┌─────────┐     ┌──────────────┐   ┌──────────────┐
   │  Admin  │     │  Affiliator  │   │    Player    │
   │ Portal  │     │   Portal     │   │   Portal     │
   └────┬────┘     └──────┬───────┘   └──────┬───────┘
        │                 │                  │
        └─────────────────┼──────────────────┘
                          │
        ┌─────────────────┴──────────────────┐
        │                                    │
        ▼                                    ▼
   ┌──────────────┐            ┌────────────────────┐
   │ Nginx Ingress│            │  Kong API Gateway  │
   │ (mmmbet)     │            │ (api.staging...)   │
   └──────┬───────┘            └─────────┬──────────┘
          │                              │
    ┌─────┴──────────────────────────────┴────┐
    │                                         │
    ▼                                         ▼
 ┌─────────────────┐            ┌──────────────────────┐
 │ Frontend Apps   │            │  Backend Services    │
 ├─────────────────┤            ├──────────────────────┤
 │ - Admin Portal  │            │ - gammatrix-core     │
 │ - Affiliator    │            │ - bonus-engine       │
 │ - Player Portal │            │ - money-matrix       │
 └─────────────────┘            │ - partner-matrix     │
                                │ - other services     │
                                └──────────────────────┘
```

---

## 🔐 Security Features

- ✅ **TLS/SSL Encryption** - All traffic HTTPS with Let's Encrypt certs
- ✅ **Multi-tenant Isolation** - Tenant context via X-Tenant-ID header
- ✅ **Pod Security Context** - Non-root user (101), read-only filesystem
- ✅ **RBAC** - Service accounts with minimal permissions
- ✅ **CORS Configuration** - Restricted cross-origin requests
- ✅ **Rate Limiting** - 200 RPS per IP for frontend portals
- ✅ **Security Headers** - X-Frame-Options, CSP, XSS Protection

---

## 📈 Resource Configuration

### Admin Portal
```yaml
Replicas: 1 (auto-scales 1-5 based on load)
CPU: 100m request / 500m limit
Memory: 128Mi request / 256Mi limit
Port: 8080 (internal), 80 (service)
```

### Affiliator Portal
```yaml
Replicas: 1 (auto-scales 1-5 based on load)
CPU: 100m request / 500m limit
Memory: 128Mi request / 256Mi limit
Port: 8080 (internal), 80 (service)
WebSocket: Enabled (3600s timeout)
```

---

## ✅ Deployment Checklist

Before deploying, ensure you have:

- [ ] Docker registry access (nexusgames-staging.azurecr.io)
- [ ] Kubernetes cluster access (staging)
- [ ] PostgreSQL database access (for affiliate user)
- [ ] DNS management access (for domain records)
- [ ] mmmbet tenant already created in database
- [ ] mmmbet tenant admin account exists
- [ ] Cert-manager installed in cluster
- [ ] Nginx ingress controller installed
- [ ] Kong API Gateway running and accessible

---

## 📝 Configuration Details

### Frontend Apps Detect Tenant By:

1. **Admin Portal** (`nexus-admin-portal`)
   - Subdomain pattern: `{tenant}.admin.staging.nexusgames.xyz`
   - Fallback: JWT token claim or localStorage
   - Admin-only routes require RBAC permission

2. **Affiliator Portal** (`nexus-affiliator-portal`)
   - Subdomain pattern: `affiliate.{tenant}.xyz`
   - Special mapping: `affiliate.mmmbet.xyz` → `mmmbet` tenant
   - WebSocket enabled for real-time updates

3. **Player Portal** (`nexus-player-portal`)
   - Subdomain pattern: `{tenant}.play.staging.nexusgames.xyz` or `{tenant}.xyz`
   - Already deployed at `mmmbet.xyz`

---

## 🔗 API Integration

All three portals call backend services through Kong API Gateway:

```
Frontend Portal → X-Tenant-ID header + JWT token → Kong Gateway → Backend Services
                                                      ↓
                    ┌─────────────────────────────────┼─────────────────────────────┐
                    ▼                                  ▼                             ▼
            gammatrix-core                     bonus-engine                 money-matrix
            (auth, players, admin)          (bonuses, promotions)           (payments)
```

**Key Headers:**
- `Authorization: Bearer {JWT_TOKEN}` - Contains user info, tenantId, roles
- `X-Tenant-ID: mmmbet` - Tenant context validation
- `X-Request-ID: {UUID}` - Request tracing

---

## 🐛 Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| Pod CrashLoopBackOff | Check logs: `kubectl logs -f pod-name -n applications` |
| 502 Bad Gateway | Verify service endpoints: `kubectl get endpoints -n applications` |
| Certificate not issued | Wait for DNS propagation, check cert-manager logs |
| 403 Forbidden on login | Verify tenant exists, check tenant admin user |
| Ingress IP pending | Verify nginx-ingress-controller is running |
| WebSocket connection fails | Enable WebSocket in ingress, check proxy timeouts |

**See DEPLOYMENT_GUIDE.md for detailed troubleshooting.**

---

## 📞 Support Resources

- **Deployment Guide:** `DEPLOYMENT_GUIDE.md`
- **Deployment Script:** `scripts/deploy-mmmbet-portals.sh`
- **Frontend Repos:**
  - Admin: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal`
  - Affiliator: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal`
  - Player: `G:\nexdev\NexusGamesFrontend\nexus-player-portal`
- **Infrastructure:** `G:\nexdev\NexusGamesPlatform\infrastructure`
- **Backend Services:** Running in Kubernetes cluster

---

## 🎯 Next Steps

1. **Build Docker Images** - Push admin-portal and affiliator-portal to registry
2. **Deploy to Kubernetes** - Use Helm charts to deploy portals
3. **Configure Ingress** - Update ingress Helm chart to route traffic
4. **Create Affiliate User** - Add affiliate user to mmmbet tenant
5. **Test Portals** - Verify login and functionality
6. **Monitor** - Check logs and metrics for any issues

---

## 📅 Timeline

| Step | Time | Status |
|------|------|--------|
| Docker image build | 10-15 min | Ready |
| Kubernetes deployment | 5-10 min | Ready |
| Ingress configuration | 2-5 min | Ready |
| TLS certificate issuance | 2-5 min | Automatic |
| DNS propagation | 5-30 min | Depends on provider |
| Affiliate user creation | 2 min | Ready |
| Full end-to-end test | 5-10 min | Manual |

**Total time: 30-75 minutes** (depending on DNS propagation)

---

**Status:** ✅ All setup complete - Ready for deployment!

For detailed instructions, see `DEPLOYMENT_GUIDE.md`.
