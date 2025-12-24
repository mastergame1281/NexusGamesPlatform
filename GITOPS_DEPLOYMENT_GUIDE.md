# GitOps Deployment Guide - NexusGames mmmbet Portals

**Setup Date:** December 24, 2025
**Workflow:** ArgoCD (GitOps)
**Status:** ✅ Ready for GitOps Sync

---

## Overview

This guide covers deploying all three mmmbet portals using **ArgoCD** with a GitOps workflow:

| Portal | Domain | Service | Type |
|--------|--------|---------|------|
| **Admin** | `mmmbet.admin.staging.nexusgames.xyz` | admin-portal-mmmbet | Tenant Admin |
| **Affiliator** | `affiliate.mmmbet.xyz` | affiliator-portal-mmmbet | Affiliate |
| **Player** | `staging.mmmbet.xyz` | player-portal-mmmbet | Player |

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Step 1: Build Docker Images](#step-1-build-docker-images)
3. [Step 2: Push ArgoCD Applications to Git](#step-2-push-argocd-applications-to-git)
4. [Step 3: Sync via ArgoCD](#step-3-sync-via-argocd)
5. [Step 4: Create Affiliate User](#step-4-create-affiliate-user)
6. [Monitoring & Troubleshooting](#monitoring--troubleshooting)
7. [GitOps Best Practices](#gitops-best-practices)

---

## Prerequisites

### Required
- Docker (v20.10+)
- kubectl (v1.24+)
- Git access to platform repository
- Docker registry access (nexusgames-staging.azurecr.io)
- ArgoCD installed in cluster (argocd namespace)
- PostgreSQL access (for affiliate user creation)

### Verify Setup
```bash
# Check ArgoCD
kubectl get pods -n argocd

# Check git repo
git remote -v

# Check docker registry
docker login nexusgames-staging.azurecr.io
```

---

## Step 1: Build Docker Images

### Build All Three Portal Images

```bash
# Admin Portal
cd G:\nexdev\NexusGamesFrontend\nexus-admin-portal
docker build -t nexusgames-staging.azurecr.io/admin-portal:latest .
docker push nexusgames-staging.azurecr.io/admin-portal:latest

# Affiliator Portal
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
docker build -t nexusgames-staging.azurecr.io/affiliator-portal:latest .
docker push nexusgames-staging.azurecr.io/affiliator-portal:latest

# Player Portal (if not already built)
cd G:\nexdev\NexusGamesFrontend\nexus-player-portal
docker build -t nexusgames-staging.azurecr.io/player-portal:latest .
docker push nexusgames-staging.azurecr.io/player-portal:latest
```

### Verify Images in Registry
```bash
az acr repository list --resource-group <RG> --name nexusgames-staging | grep -E 'admin-portal|affiliator-portal|player-portal'
```

---

## Step 2: Push ArgoCD Applications to Git

### Add ArgoCD Application Files to Repository

```bash
# Navigate to repo
cd G:\nexdev\NexusGamesPlatform

# Stage the ArgoCD application files
git add infrastructure/argocd/applications/admin-portal-mmmbet.yaml
git add infrastructure/argocd/applications/affiliator-portal-mmmbet.yaml
git add infrastructure/argocd/applications/player-portal-mmmbet.yaml
git add infrastructure/argocd/applications/nexusgames-ingress.yaml

# Stage Helm values
git add infrastructure/helm/frontend-app/values-admin-mmmbet-staging.yaml
git add infrastructure/helm/frontend-app/values-affiliator-mmmbet-staging.yaml
git add infrastructure/helm/frontend-app/values-player-mmmbet-staging.yaml

# Stage ingress config
git add infrastructure/helm/ingress/values-staging.yaml

# Verify staged files
git status

# Commit with descriptive message
git commit -m "feat: add mmmbet portal deployments via ArgoCD

- Admin portal: mmmbet.admin.staging.nexusgames.xyz
- Affiliator portal: affiliate.mmmbet.xyz
- Player portal: staging.mmmbet.xyz
- Includes Helm values and ArgoCD Application manifests
- Configured for automated sync with self-healing"

# Push to staging branch
git push origin staging
```

---

## Step 3: Sync via ArgoCD

### Option A: Using ArgoCD CLI

```bash
# Login to ArgoCD
argocd login argocd.staging.nexusgames.xyz --username admin --password <PASSWORD>

# Create/Update Admin Portal Application
argocd app create admin-portal-mmmbet \
  --repo https://github.com/nexusgames/nexusgames-platform \
  --path infrastructure/helm/frontend-app \
  --dest-server https://kubernetes.default.svc \
  --dest-namespace applications \
  --values values-admin-mmmbet-staging.yaml \
  --sync-policy automated \
  --auto-prune \
  --self-heal

# Create/Update Affiliator Portal Application
argocd app create affiliator-portal-mmmbet \
  --repo https://github.com/nexusgames/nexusgames-platform \
  --path infrastructure/helm/frontend-app \
  --dest-server https://kubernetes.default.svc \
  --dest-namespace applications \
  --values values-affiliator-mmmbet-staging.yaml \
  --sync-policy automated \
  --auto-prune \
  --self-heal

# Create/Update Player Portal Application
argocd app create player-portal-mmmbet \
  --repo https://github.com/nexusgames/nexusgames-platform \
  --path infrastructure/helm/frontend-app \
  --dest-server https://kubernetes.default.svc \
  --dest-namespace applications \
  --values values-player-mmmbet-staging.yaml \
  --sync-policy automated \
  --auto-prune \
  --self-heal

# Create/Update Ingress Application
argocd app create nexusgames-ingress \
  --repo https://github.com/nexusgames/nexusgames-platform \
  --path infrastructure/helm/ingress \
  --dest-server https://kubernetes.default.svc \
  --dest-namespace applications \
  --values values.yaml \
  --values values-staging.yaml \
  --sync-policy automated \
  --auto-prune \
  --self-heal

# Verify applications are created
argocd app list | grep -E 'admin-portal|affiliator-portal|player-portal|nexusgames-ingress'

# Sync all applications
argocd app sync admin-portal-mmmbet
argocd app sync affiliator-portal-mmmbet
argocd app sync player-portal-mmmbet
argocd app sync nexusgames-ingress

# Monitor sync status
argocd app wait admin-portal-mmmbet
argocd app wait affiliator-portal-mmmbet
argocd app wait player-portal-mmmbet
argocd app wait nexusgames-ingress
```

### Option B: Using ArgoCD Web UI

1. **Open ArgoCD Dashboard**
   - URL: `https://argocd.staging.nexusgames.xyz`
   - Login with admin credentials

2. **Create Applications**
   - Click "New App"
   - Fill in fields:
     - **Application Name:** `admin-portal-mmmbet`
     - **Project:** `default`
     - **Repository URL:** `https://github.com/nexusgames/nexusgames-platform`
     - **Revision:** `staging`
     - **Path:** `infrastructure/helm/frontend-app`
     - **Destination Server:** `https://kubernetes.default.svc`
     - **Destination Namespace:** `applications`
     - **Helm Values:** `values-admin-mmmbet-staging.yaml`

3. **Configure Sync Policy**
   - Enable "Auto-Sync"
   - Enable "Prune"
   - Enable "Self-Heal"
   - Click "Create"

4. **Repeat for other applications**
   - `affiliator-portal-mmmbet` with `values-affiliator-mmmbet-staging.yaml`
   - `player-portal-mmmbet` with `values-player-mmmbet-staging.yaml`
   - `nexusgames-ingress` with `values.yaml` + `values-staging.yaml`

### Option C: Using kubectl (Apply YAML directly)

```bash
# Apply all ArgoCD Application manifests
kubectl apply -f infrastructure/argocd/applications/admin-portal-mmmbet.yaml
kubectl apply -f infrastructure/argocd/applications/affiliator-portal-mmmbet.yaml
kubectl apply -f infrastructure/argocd/applications/player-portal-mmmbet.yaml
kubectl apply -f infrastructure/argocd/applications/nexusgames-ingress.yaml

# Verify applications were created
kubectl get applications -n argocd

# Watch sync progress
kubectl get applications -n argocd -w
```

---

## Step 4: Create Affiliate User

### Using SQL Script

```bash
# Connect to database and run script
PGPASSWORD=<PASSWORD> psql \
  -h <DB_HOST> \
  -U <DB_USER> \
  -d <DB_NAME> \
  -f G:\nexdev\NexusGamesPlatform\scripts\create-mmmbet-affiliate.sql

# Verify affiliate created
PGPASSWORD=<PASSWORD> psql \
  -h <DB_HOST> \
  -U <DB_USER> \
  -d <DB_NAME> \
  -c "SELECT id, email, code, status FROM \"Affiliate\" WHERE \"tenantId\" = 'mmmbet';"
```

### Using Admin Portal (Manual)

1. Navigate to `https://mmmbet.admin.staging.nexusgames.xyz`
2. Login with mmmbet tenant admin credentials
3. Go to **Partners → Create Affiliate**
4. Fill in form:
   - Email: `affiliate@mmmbet.xyz`
   - Company: `MMM Bet Affiliate Program`
   - Code: `AFFILIATE_MMMBET`
5. Click Save

---

## Monitoring & Troubleshooting

### Monitor ArgoCD Applications

```bash
# Get application status
argocd app get admin-portal-mmmbet
argocd app get affiliator-portal-mmmbet
argocd app get player-portal-mmmbet
argocd app get nexusgames-ingress

# Watch all applications
argocd app list --watch

# Get sync history
argocd app history admin-portal-mmmbet

# View resources managed by app
argocd app resources admin-portal-mmmbet
```

### Monitor Kubernetes Resources

```bash
# Get all deployments
kubectl get deployments -n applications | grep -E 'admin|affiliator|player'

# Get all pods
kubectl get pods -n applications | grep -E 'admin|affiliator|player'

# Get ingress status
kubectl get ingress -n applications | grep -E 'admin|affiliator|player'

# Check pod logs
kubectl logs -f deployment/admin-portal-mmmbet -n applications
kubectl logs -f deployment/affiliator-portal-mmmbet -n applications
kubectl logs -f deployment/player-portal-mmmbet -n applications

# Describe deployment
kubectl describe deployment admin-portal-mmmbet -n applications
```

### Common Issues & Solutions

#### Issue: Application shows "OutOfSync"

**Cause:** Local cluster state differs from Git

**Solution:**
```bash
# Auto-sync will fix this, but you can manually sync
argocd app sync admin-portal-mmmbet

# Or refresh the application
argocd app refresh admin-portal-mmmbet
```

#### Issue: Pod in CrashLoopBackOff

**Cause:** Application failed to start

**Solution:**
```bash
# Check logs
kubectl logs <POD_NAME> -n applications

# Describe pod for error details
kubectl describe pod <POD_NAME> -n applications

# Check if image exists
docker pull nexusgames-staging.azurecr.io/admin-portal:latest

# If image missing, rebuild and push
cd G:\nexdev\NexusGamesFrontend\nexus-admin-portal
docker build -t nexusgames-staging.azurecr.io/admin-portal:latest .
docker push nexusgames-staging.azurecr.io/admin-portal:latest

# ArgoCD will auto-pick up new image on next sync
```

#### Issue: Ingress not getting IP

**Cause:** Nginx ingress controller not ready

**Solution:**
```bash
# Check ingress controller
kubectl get pods -n ingress-nginx

# If missing, reinstall
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm upgrade --install ingress-nginx ingress-nginx/ingress-nginx \
  -n ingress-nginx --create-namespace

# Re-sync ingress application
argocd app sync nexusgames-ingress
```

#### Issue: Certificate not issued

**Cause:** cert-manager issue or DNS not resolving

**Solution:**
```bash
# Check cert-manager
kubectl get pods -n cert-manager

# Check certificate status
kubectl describe certificate admin-mmmbet-staging-tls -n applications

# Check DNS resolution
nslookup mmmbet.admin.staging.nexusgames.xyz

# Force certificate renewal
kubectl delete certificate admin-mmmbet-staging-tls -n applications
# cert-manager will recreate it

# Re-sync ingress application
argocd app sync nexusgames-ingress
```

---

## GitOps Best Practices

### 1. **Branch Strategy**

```
main (production)
└── staging (development)
    └── feature/portal-updates
```

Always push to `staging` branch, which ArgoCD watches.

```bash
# Create feature branch for changes
git checkout -b feature/portal-updates

# Make changes
git add .
git commit -m "feat: update portal configurations"

# Push to staging (ArgoCD watches this)
git push origin staging
```

### 2. **Helm Values Organization**

Keep values organized by environment and tenant:

```
infrastructure/helm/frontend-app/
├── values.yaml                          # Base defaults
├── values-admin-mmmbet-staging.yaml     # Admin portal - staging
├── values-affiliator-mmmbet-staging.yaml # Affiliator - staging
└── values-player-mmmbet-staging.yaml    # Player - staging
```

### 3. **ArgoCD Sync Policies**

- **Automated Sync:** Automatically sync when Git changes
- **Prune:** Delete resources not in Git
- **Self-Heal:** Revert manual changes to cluster

```yaml
syncPolicy:
  automated:
    prune: true      # Delete resources removed from Git
    selfHeal: true   # Revert manual kubectl changes
```

### 4. **Rollback Strategy**

If something breaks, you can easily rollback:

```bash
# View sync history
argocd app history admin-portal-mmmbet

# Rollback to previous sync
argocd app rollback admin-portal-mmmbet 1  # Sync ID 1

# Or rollback via Git
git revert <COMMIT_SHA>
git push origin staging
# ArgoCD will auto-sync new commit
```

### 5. **Monitoring Deployments**

```bash
# Watch all portals sync
watch -n 2 'kubectl get deployments,ingress -n applications | grep -E "admin|affiliator|player"'

# Monitor logs in real-time
kubectl logs -f -l app.kubernetes.io/name=admin-portal-mmmbet -n applications

# Alert on failures
argocd app wait admin-portal-mmmbet --timeout 5m
```

### 6. **Secrets Management**

For sensitive data (database passwords, API keys):

```bash
# Use Sealed Secrets or External Secrets
# Example with ExternalSecrets Operator
apiVersion: external-secrets.io/v1beta1
kind: SecretStore
metadata:
  name: vault-backend
spec:
  provider:
    vault:
      server: "https://vault.staging.nexusgames.xyz"
```

Store in Git safely, never hardcode secrets.

---

## Workflow Summary

### Daily Workflow

1. **Code Change:**
   ```bash
   git checkout -b feature/update-portal
   # Edit values.yaml files
   git add .
   git commit -m "Update portal config"
   git push origin feature/update-portal
   ```

2. **Review & Test:**
   - Create Pull Request on GitHub
   - Code review before merge
   - Test in staging environment

3. **Deploy to Production:**
   ```bash
   git checkout staging
   git pull
   # Changes sync automatically via ArgoCD
   ```

4. **Monitor:**
   ```bash
   argocd app list
   kubectl logs -f deployment/admin-portal-mmmbet -n applications
   ```

---

## Quick Reference Commands

```bash
# ArgoCD Commands
argocd app list                              # List all apps
argocd app get admin-portal-mmmbet          # Get app status
argocd app sync admin-portal-mmmbet         # Manual sync
argocd app refresh admin-portal-mmmbet      # Refresh from Git
argocd app rollback admin-portal-mmmbet 1   # Rollback
argocd app delete admin-portal-mmmbet       # Delete app

# Kubernetes Commands
kubectl get applications -n argocd          # List all ArgoCD apps
kubectl get deployments -n applications     # List deployments
kubectl get pods -n applications            # List pods
kubectl logs -f <POD> -n applications       # Follow pod logs
kubectl describe pod <POD> -n applications  # Pod details
kubectl delete deployment <NAME> -n applications # Delete deployment

# Git Commands
git status                                  # Check changes
git add .                                   # Stage changes
git commit -m "message"                     # Commit
git push origin staging                     # Push to staging
git log --oneline                           # View commit history
```

---

## Deployment Timeline

| Step | Time | Notes |
|------|------|-------|
| Build Docker images | 10-15 min | Parallel builds possible |
| Push to Git repo | 1-2 min | Requires Git access |
| ArgoCD sync | 2-5 min | Automated |
| Pod startup | 1-2 min | Health checks |
| TLS certificate | 2-5 min | Let's Encrypt |
| DNS propagation | 5-30 min | Depends on DNS provider |
| Affiliate user creation | 1 min | SQL script or manual |
| **Total** | **30-75 min** | DNS usually longest step |

---

## Success Criteria

- ✅ All Docker images built and pushed
- ✅ ArgoCD applications created and syncing
- ✅ Pods running without errors
- ✅ Ingress routes created with TLS certificates
- ✅ DNS records resolving
- ✅ Admin portal accessible: `https://mmmbet.admin.staging.nexusgames.xyz`
- ✅ Affiliator portal accessible: `https://affiliate.mmmbet.xyz`
- ✅ Player portal accessible: `https://staging.mmmbet.xyz`
- ✅ Login works with correct credentials
- ✅ API calls including X-Tenant-ID header

---

**Status:** ✅ Ready for GitOps deployment!

For issues, check troubleshooting section or review logs with `kubectl logs` and `argocd app get`.
