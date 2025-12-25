# Admin Portal - Quick Reference Card

## 🚀 Portal Status: LIVE ✅

```
URL:        https://mmmbet.admin.staging.nexusgames.xyz/
Status:     200 OK
TLS:        ✅ Valid (Let's Encrypt)
Uptime:     5+ hours
Pods:       2/2 Running
Replicas:   2 (Auto-scales 1-5)
```

---

## 📋 Quick Access

**Frontend Repository**
```
Location: G:\nexdev\NexusGamesFrontend\nexus-admin-portal
Framework: React 18 + Vite
Build: npm run build
Dev: npm run dev
```

**Kubernetes Resources**
```
Namespace: applications
Service: admin-portal-frontend-app
Deployment: admin-portal-frontend-app (2 pods)
Ingress: nexusgames-ingress-staging-admin-portal
```

**API Gateway**
```
Base URL: https://api.staging.nexusgames.xyz/
Default Header: X-Tenant-ID: mmmbet
Auth: Bearer {JWT_TOKEN}
```

---

## 🔑 Key Technical Details

| Aspect | Value |
|--------|-------|
| **Tenant** | mmmbet |
| **Service Name** | admin-portal-frontend-app |
| **Service Port** | 80 (internal), 8080 (container) |
| **Pods Running** | 2 (stable for 5+ hours) |
| **TLS Certificate** | admin-mmmbet-staging-tls |
| **Load Balancer IP** | 20.109.148.47 |
| **Container Port** | 8080 |
| **Docker Image** | nexusgames-staging.azurecr.io/admin-portal:latest |

---

## 🧪 Quick Testing

### **Browser Test**
```
1. Open: https://mmmbet.admin.staging.nexusgames.xyz/
2. Login: Use mmmbet admin credentials
3. Check: Dashboard loads
4. Verify: Green lock icon (HTTPS)
```

### **API Test**
```bash
# Health check
curl https://mmmbet.admin.staging.nexusgames.xyz/health

# Expected: 200 OK
```

### **DevTools Check**
```
1. Open Browser DevTools (F12)
2. Go to Network tab
3. Check any API request
4. Headers should include:
   - Authorization: Bearer {TOKEN}
   - X-Tenant-ID: mmmbet
```

---

## 🔧 Common Commands

```bash
# Check pod status
kubectl get pods -n applications -l app.kubernetes.io/name=admin-portal-frontend-app

# View pod logs
kubectl logs deployment/admin-portal-frontend-app -n applications --tail=50

# Get service info
kubectl get svc admin-portal-frontend-app -n applications

# Check ingress status
kubectl get ingress nexusgames-ingress-staging-admin-portal -n applications

# Port-forward for local testing
kubectl port-forward svc/admin-portal-frontend-app 8080:80 -n applications
# Then test: curl http://localhost:8080/health
```

---

## 🏗️ Architecture Flow

```
User Browser (HTTPS)
        ↓
Nginx Ingress Gateway (20.109.148.47:443)
        ↓
Service: admin-portal-frontend-app:80
        ↓
2 Pods (10.0.16.77:8080, 10.0.16.88:8080)
        ↓
React App + Vite
        ↓
Kong API Gateway (https://api.staging.nexusgames.xyz)
        ↓
Backend Services (gammatrix-core, money-matrix, etc.)
```

---

## 👥 Admin Roles

```
SUPER_ADMIN       → Full access to all tenants
TENANT_ADMIN      → Full access to mmmbet tenant only
ADMIN             → Limited to viewing dashboard, players, games
SUPPORT           → Dashboard + Player support features
FINANCE           → Financial reports and analytics
COMPLIANCE        → Compliance checks and AML
```

---

## 🔐 Security Headers

All requests automatically include:
```
Authorization: Bearer {JWT_TOKEN}
X-Tenant-ID: mmmbet
Content-Type: application/json
```

Backend validates:
- JWT signature and expiration
- X-Tenant-ID matches JWT tenantId
- User role has permission for route

---

## 🐛 Troubleshooting

| Issue | Check |
|-------|-------|
| 503 Bad Gateway | Pods running? `kubectl get pods -n applications` |
| 401 Unauthorized | Token valid? Try logging in again |
| 403 Forbidden | Admin role assigned? Check user roles in DB |
| Slow loading | Check network tab in DevTools for API latency |
| SSL error | Certificate valid? Check: `kubectl get cert -n applications` |

---

## 📞 Support Resources

- **Detailed Summary:** `ADMIN_PORTAL_SUMMARY.md`
- **Deployment Guide:** `DEPLOYMENT_GUIDE.md`
- **Multi-Tenancy:** `docs/architecture/MULTI_TENANCY.md`
- **Frontend Code:** `NexusGamesFrontend/nexus-admin-portal`

---

## ✅ Deployment Checklist

- [x] Portal deployed and live
- [x] TLS certificates issued
- [x] Service endpoints active
- [x] Pods running (2 replicas)
- [x] Ingress routes configured
- [x] API connections working
- [x] Multi-tenant context active
- [x] Admin authentication working
- [x] RBAC enforcement active
- [x] Health checks passing

---

**Status:** ✅ **READY FOR FRONTEND DEVELOPMENT**

Next: Review frontend code and enhance features as needed.
