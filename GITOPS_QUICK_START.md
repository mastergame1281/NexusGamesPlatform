# GitOps Quick Start - mmmbet Portals

**Updated:** December 24, 2025
**Domains:**
- Admin: `mmmbet.admin.staging.nexusgames.xyz`
- Affiliate: `affiliate.mmmbet.xyz`
- Player: `staging.mmmbet.xyz`

---

## ⚡ One-Command Deployment

```bash
# 1. Build images
docker build -t nexusgames-staging.azurecr.io/admin-portal:latest \
  G:\nexdev\NexusGamesFrontend\nexus-admin-portal && \
docker push nexusgames-staging.azurecr.io/admin-portal:latest && \
docker build -t nexusgames-staging.azurecr.io/affiliator-portal:latest \
  G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal && \
docker push nexusgames-staging.azurecr.io/affiliator-portal:latest && \
docker build -t nexusgames-staging.azurecr.io/player-portal:latest \
  G:\nexdev\NexusGamesFrontend\nexus-player-portal && \
docker push nexusgames-staging.azurecr.io/player-portal:latest

# 2. Push to Git (ArgoCD auto-syncs)
cd G:\nexdev\NexusGamesPlatform && \
git add infrastructure/argocd/ infrastructure/helm/ && \
git commit -m "feat: deploy mmmbet portals via ArgoCD" && \
git push origin staging

# 3. Monitor
kubectl get applications -n argocd -w
```

That's it! ArgoCD handles the rest.

---

## 📋 Step-by-Step

### Step 1: Build Docker Images (10 min)

```bash
# Admin Portal
cd G:\nexdev\NexusGamesFrontend\nexus-admin-portal
docker build -t nexusgames-staging.azurecr.io/admin-portal:latest .
docker push nexusgames-staging.azurecr.io/admin-portal:latest

# Affiliator Portal
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
docker build -t nexusgames-staging.azurecr.io/affiliator-portal:latest .
docker push nexusgames-staging.azurecr.io/affiliator-portal:latest

# Player Portal
cd G:\nexdev\NexusGamesFrontend\nexus-player-portal
docker build -t nexusgames-staging.azurecr.io/player-portal:latest .
docker push nexusgames-staging.azurecr.io/player-portal:latest
```

### Step 2: Push Configuration to Git (2 min)

```bash
cd G:\nexdev\NexusGamesPlatform

# Stage all changes
git add infrastructure/argocd/
git add infrastructure/helm/

# Commit
git commit -m "feat: add mmmbet portals (admin, affiliator, player)

- Admin: mmmbet.admin.staging.nexusgames.xyz
- Affiliate: affiliate.mmmbet.xyz
- Player: staging.mmmbet.xyz"

# Push to staging branch (ArgoCD watches this)
git push origin staging
```

### Step 3: Verify ArgoCD Sync (5 min)

```bash
# Watch applications sync
kubectl get applications -n argocd -w

# Or using ArgoCD CLI
argocd app list | grep -E 'admin|affiliator|player'

# Check status
argocd app get admin-portal-mmmbet
argocd app get affiliator-portal-mmmbet
argocd app get player-portal-mmmbet
```

### Step 4: Create Affiliate User (1 min)

```bash
# Option A: SQL Script
PGPASSWORD=<PWD> psql -h <HOST> -U <USER> -d <DB> \
  -f G:\nexdev\NexusGamesPlatform\scripts\create-mmmbet-affiliate.sql

# Option B: Manual (Go to https://mmmbet.admin.staging.nexusgames.xyz)
# Partners → Create Affiliate → Email: affiliate@mmmbet.xyz
```

### Step 5: Test Portals (5 min)

```bash
# Check pods are running
kubectl get pods -n applications | grep -E 'admin|affiliator|player'

# Check ingress routes
kubectl get ingress -n applications | grep -E 'admin|affiliator|player'

# Test endpoints
curl -v https://mmmbet.admin.staging.nexusgames.xyz/health
curl -v https://affiliate.mmmbet.xyz/health
curl -v https://staging.mmmbet.xyz/health
```

---

## 🔄 Making Changes (GitOps Workflow)

### Edit Configuration

```bash
# Make changes to Helm values
vim infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml

# Commit and push
git add infrastructure/helm/
git commit -m "Update admin portal resources"
git push origin staging

# ArgoCD automatically syncs the change (~1-2 min)
```

### Update Docker Image

```bash
# Rebuild and push image
cd G:\nexdev\NexusGamesFrontend\nexus-admin-portal
docker build -t nexusgames-staging.azurecr.io/admin-portal:v1.1 .
docker push nexusgames-staging.azurecr.io/admin-portal:v1.1

# Update Helm values to new version
vim infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml
# Change: image.tag: "v1.1"

# Push changes
git add infrastructure/helm/
git commit -m "Update admin-portal to v1.1"
git push origin staging

# ArgoCD syncs automatically
```

### Rollback Changes

```bash
# View deployment history
git log --oneline | head -10

# Revert last commit
git revert HEAD
git push origin staging

# Or reset to specific commit
git reset --hard <COMMIT_SHA>
git push origin staging -f

# ArgoCD will sync the previous state
```

---

## 🎯 File Locations

```
infrastructure/
├── argocd/applications/
│   ├── admin-portal-mmmbet.yaml
│   ├── affiliator-portal-mmmbet.yaml
│   ├── player-portal-mmmbet.yaml
│   └── nexusgames-ingress.yaml
└── helm/
    ├── frontend-app/
    │   ├── values-admin-mmmbet-staging.yaml
    │   ├── values-affiliator-mmmbet-staging.yaml
    │   └── values-player-mmmbet-staging.yaml
    └── ingress/
        └── values-staging.yaml

scripts/
└── create-mmmbet-affiliate.sql
```

---

## ✅ Monitoring

```bash
# List all applications
argocd app list

# Get application status
argocd app get admin-portal-mmmbet

# Watch pods
kubectl get pods -n applications -w

# View logs
kubectl logs -f deployment/admin-portal-mmmbet -n applications

# Manual sync (if needed)
argocd app sync admin-portal-mmmbet
```

---

## 📞 Quick Troubleshooting

| Issue | Command |
|-------|---------|
| App stuck "OutOfSync" | `argocd app sync admin-portal-mmmbet` |
| Pod not starting | `kubectl describe pod <POD> -n applications` |
| Check image exists | `docker pull nexusgames-staging.azurecr.io/admin-portal:latest` |
| Cert not issued | `kubectl describe cert -n applications` |
| DNS not resolving | `nslookup mmmbet.admin.staging.nexusgames.xyz` |
| View app resources | `argocd app resources admin-portal-mmmbet` |

---

## 🚀 Key Advantages of GitOps

✅ **All infrastructure as code in Git**
✅ **Automatic deployment on commit**
✅ **Easy rollbacks (revert Git commit)**
✅ **Audit trail (Git history)**
✅ **No manual kubectl commands**
✅ **Self-healing (ArgoCD fixes drift)**
✅ **Single source of truth (Git)**

---

## 📚 Full Documentation

For detailed information, see:
- `GITOPS_DEPLOYMENT_GUIDE.md` - Complete deployment guide
- `DEPLOYMENT_GUIDE.md` - Traditional deployment (without ArgoCD)
- `SETUP_SUMMARY.md` - Architecture overview

---

**Status:** ✅ Ready to deploy via ArgoCD!
