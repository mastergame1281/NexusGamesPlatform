# 🚀 Deploy mmmbet Portals via ArgoCD - NOW!

**Status:** ✅ Docker images already in AKS
**Action:** Just push config to Git, ArgoCD handles the rest

---

## ⚡ ONE-STEP DEPLOYMENT

```bash
cd G:\nexdev\NexusGamesPlatform

# Stage all configuration files
git add infrastructure/argocd/applications/
git add infrastructure/helm/frontend-app/values-*-mmmbet-*.yaml
git add infrastructure/helm/ingress/values-staging.yaml

# Commit
git commit -m "feat: deploy mmmbet portals via ArgoCD

- Admin Portal: mmmbet.admin.staging.nexusgames.xyz
- Affiliator Portal: affiliate.mmmbet.xyz
- Player Portal: staging.mmmbet.xyz
- Uses existing AKS images"

# Push to staging (ArgoCD watches this branch)
git push origin staging

# Done! ArgoCD will auto-sync within 1-2 minutes
```

---

## ✅ Verify Deployment

```bash
# Watch ArgoCD sync
kubectl get applications -n argocd -w

# Once synced, verify all resources created
kubectl get all -n applications | grep -E 'admin|affiliator|player'

# Check ingress routes
kubectl get ingress -n applications

# Test endpoints
curl -v https://mmmbet.admin.staging.nexusgames.xyz/health
curl -v https://affiliate.mmmbet.xyz/health
curl -v https://staging.mmmbet.xyz/health
```

---

## 🎯 What Gets Deployed

| Component | Status |
|-----------|--------|
| Admin Portal Deployment | ✅ From existing `nexusgames-staging.azurecr.io/admin-portal` image |
| Affiliator Portal Deployment | ✅ From existing `nexusgames-staging.azurecr.io/affiliator-portal` image |
| Player Portal Deployment | ✅ From existing `nexusgames-staging.azurecr.io/player-portal` image |
| Services (ClusterIP) | ✅ Expose ports internally |
| Ingress Routes | ✅ Route external traffic to services |
| TLS Certificates | ✅ Auto-issued by cert-manager |

---

## 📋 Step-by-Step (If You Prefer)

### Step 1: Push to Git (1 minute)

```bash
cd G:\nexdev\NexusGamesPlatform
git add infrastructure/argocd/
git add infrastructure/helm/frontend-app/values-*.yaml
git add infrastructure/helm/ingress/values-staging.yaml
git commit -m "Deploy mmmbet portals via ArgoCD"
git push origin staging
```

### Step 2: Monitor Sync (2-5 minutes)

```bash
# Watch applications deploy
kubectl get applications -n argocd

# Example output (all should show "Synced" and "Healthy"):
# NAME                        SYNC STATUS   HEALTH STATUS
# admin-portal-mmmbet         Synced        Healthy
# affiliator-portal-mmmbet    Synced        Healthy
# player-portal-mmmbet        Synced        Healthy
# nexusgames-ingress          Synced        Healthy
```

### Step 3: Create Affiliate User (1 minute)

```bash
# Option A: Using SQL script
PGPASSWORD=<PASSWORD> psql \
  -h <DB_HOST> \
  -U <DB_USER> \
  -d <DB_NAME> \
  -f ./scripts/create-mmmbet-affiliate.sql

# Option B: Using Admin Portal (Manual)
# 1. Go to https://mmmbet.admin.staging.nexusgames.xyz
# 2. Login with mmmbet admin credentials
# 3. Partners → Create Affiliate
# 4. Email: affiliate@mmmbet.xyz, Code: AFFILIATE_MMMBET
```

### Step 4: Test (2 minutes)

```bash
# Get ingress IPs
kubectl get ingress -n applications

# Test each portal
curl -v https://mmmbet.admin.staging.nexusgames.xyz
curl -v https://affiliate.mmmbet.xyz
curl -v https://staging.mmmbet.xyz

# Login with credentials
# Admin: mmmbet tenant admin user
# Affiliate: affiliate@mmmbet.xyz
# Player: any player on mmmbet tenant
```

---

## 📊 Portals Summary

| Portal | Domain | Service | Status |
|--------|--------|---------|--------|
| **Admin** | `mmmbet.admin.staging.nexusgames.xyz` | admin-portal-mmmbet | ✅ Ready |
| **Affiliator** | `affiliate.mmmbet.xyz` | affiliator-portal-mmmbet | ✅ Ready |
| **Player** | `staging.mmmbet.xyz` | player-portal-mmmbet | ✅ Ready |

---

## 🔍 Verify Everything Is Working

```bash
# 1. Check pods running
kubectl get pods -n applications | grep -E 'admin|affiliator|player'

# 2. Check services
kubectl get svc -n applications | grep -E 'admin|affiliator|player'

# 3. Check ingress
kubectl get ingress -n applications | grep -E 'admin|affiliator|player'

# 4. Check certificates
kubectl get certificate -n applications | grep mmmbet

# 5. View logs
kubectl logs -f deployment/admin-portal-mmmbet -n applications
kubectl logs -f deployment/affiliator-portal-mmmbet -n applications
kubectl logs -f deployment/player-portal-mmmbet -n applications
```

---

## 🎯 Files Created

All files are ready to commit:

```
✅ infrastructure/argocd/applications/
   ├── admin-portal-mmmbet.yaml
   ├── affiliator-portal-mmmbet.yaml
   ├── player-portal-mmmbet.yaml
   └── nexusgames-ingress.yaml

✅ infrastructure/helm/frontend-app/
   ├── values-admin-mmmbet-staging.yaml
   ├── values-affiliator-mmmbet-staging.yaml
   └── values-player-mmmbet-staging.yaml

✅ infrastructure/helm/ingress/
   └── values-staging.yaml (UPDATED with new routes)

✅ scripts/
   └── create-mmmbet-affiliate.sql
```

---

## 🚀 Timeline

| Step | Time |
|------|------|
| Git commit & push | 1 min |
| ArgoCD sync | 2-5 min |
| Pods startup | 1-2 min |
| TLS certificates | 2-5 min |
| DNS propagation | 5-30 min |
| Affiliate user creation | 1 min |
| **Total** | **10-45 min** |

---

## ✅ Success Checklist

After deployment:

- [ ] All 4 ArgoCD applications show "Synced" and "Healthy"
- [ ] All pods running (3 deployments: admin, affiliator, player)
- [ ] All services have ClusterIP assigned
- [ ] All ingress routes have IPs assigned
- [ ] TLS certificates issued (not pending)
- [ ] Can access admin portal: `https://mmmbet.admin.staging.nexusgames.xyz`
- [ ] Can access affiliator portal: `https://affiliate.mmmbet.xyz`
- [ ] Can access player portal: `https://staging.mmmbet.xyz`
- [ ] Can login to all three portals
- [ ] API calls work (check network tab in browser)

---

## 🐛 If Something Goes Wrong

```bash
# Check ArgoCD application status
argocd app get admin-portal-mmmbet

# Manually sync if stuck
argocd app sync admin-portal-mmmbet

# Check pod logs
kubectl logs deployment/admin-portal-mmmbet -n applications

# Describe pod for errors
kubectl describe pod <POD_NAME> -n applications

# Check ingress status
kubectl describe ingress admin-portal-mmmbet -n applications

# Check certificate status
kubectl describe certificate admin-mmmbet-staging-tls -n applications
```

---

## 🎓 How It Works

```
1. You push to Git
   ↓
2. ArgoCD detects changes
   ↓
3. ArgoCD reads Helm values from Git
   ↓
4. ArgoCD runs: helm upgrade --install admin-portal-mmmbet ./helm/frontend-app \
                  -n applications \
                  -f values-admin-mmmbet-staging.yaml
   ↓
5. Helm deploys to AKS using existing Docker images
   ↓
6. Ingress routes traffic to your portals
   ↓
7. Users can access all three portals
```

**That's it! No manual commands needed after the initial Git push.**

---

## 💡 Key Points

✅ **Docker images already in AKS** - No build needed
✅ **All configuration in Git** - Version controlled
✅ **ArgoCD handles deployment** - Automatic sync
✅ **Easy to update** - Just edit files and `git push`
✅ **Easy to rollback** - Just `git revert`
✅ **Self-healing** - ArgoCD fixes any manual changes

---

## 🏁 Ready?

```bash
# Just do this:
cd G:\nexdev\NexusGamesPlatform
git add infrastructure/argocd/ infrastructure/helm/
git commit -m "Deploy mmmbet portals"
git push origin staging

# Then wait ~5 minutes and your portals are live!
```

**That's literally it. ArgoCD does the rest. 🎉**

For monitoring, run: `kubectl get applications -n argocd -w`

For issues, see troubleshooting in GITOPS_DEPLOYMENT_GUIDE.md
