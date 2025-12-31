# Production ArgoCD Enablement Design

**Date:** 2025-12-31
**Status:** Approved
**Author:** Claude (AI-assisted)

## Overview

Enable ArgoCD deployments to the production AKS cluster while:
- Excluding frontend apps (moving to Azure Container Apps)
- Disabling tenant-domains ApplicationSet (now database-managed)
- Deploying ArgoCD separately in production cluster (private cluster isolation)

## Architecture

Each cluster manages itself with its own ArgoCD instance:

```
┌─────────────────────────────────┐    ┌─────────────────────────────────┐
│      STAGING CLUSTER            │    │      PRODUCTION CLUSTER         │
│   (nexusgames-staging-aks)      │    │    (nexusgames-prod-aks)        │
├─────────────────────────────────┤    ├─────────────────────────────────┤
│  ArgoCD (staging)               │    │  ArgoCD (production)            │
│    ├── nexusgames-infra         │    │    ├── nexusgames-infra         │
│    ├── nexusgames-services      │    │    ├── nexusgames-services      │
│    ├── frontend-apps            │    │    ├── shared-config            │
│    ├── tenant-domains (disabled)│    │    └── kong-gateway             │
│    ├── shared-config            │    │                                 │
│    └── kong-gateway             │    │  (No frontend-apps)             │
│                                 │    │  (No tenant-domains)            │
│  Git branch: staging            │    │  Git branch: prod               │
└─────────────────────────────────┘    └─────────────────────────────────┘
```

**Benefits:**
- Complete isolation between environments
- No cross-network dependencies (production is private cluster)
- Each cluster is self-contained
- Simpler security model

## Production Environment Details

| Resource | Name |
|----------|------|
| AKS Cluster | `nexusgames-prod-aks` |
| Resource Group | `nexusgames-production-rg` |
| PostgreSQL | `nexusgames-prod-psql.postgres.database.azure.com` |
| ACR | `nexusgamesprodacr.azurecr.io` |
| Key Vault | `nexusgames-prod2-kv` |
| Workload Identity | `nexusgames-prod-workload-id` |
| Workload Identity Client ID | `d50ef654-fc96-4c38-9a58-1699eb89f266` |
| Network | `10.1.0.0/16` (private cluster) |
| Git Branch | `prod` |
| Namespace | `applications` |

## Files to Create

### 1. `infrastructure/helm/shared-config/values-prod.yaml`

Production External Secrets configuration with Key Vault integration.

```yaml
environment: prod

serviceAccount:
  name: nexusgames-sa
  annotations:
    azure.workload.identity/client-id: "d50ef654-fc96-4c38-9a58-1699eb89f266"
    azure.workload.identity/use: "true"

externalSecrets:
  enabled: true
  secretStoreName: azure-keyvault
  keyVaultName: nexusgames-prod2-kv

appConfig:
  logLevel: warn
  enableMetrics: true
```

### 2. `infrastructure/argocd/applications/prod-shared-config.yaml`

ArgoCD Application to deploy shared config to production.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: prod-shared-config
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: "-1"
  finalizers:
    - resources-finalizer.argocd.argoproj.io
spec:
  project: default
  source:
    repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
    targetRevision: prod
    path: infrastructure/helm/shared-config
    helm:
      valueFiles:
        - values-prod.yaml
  destination:
    server: https://kubernetes.default.svc
    namespace: applications
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

### 3. `infrastructure/argocd/applications/kong-gateway-prod.yaml`

ArgoCD Application to deploy Kong Gateway to production.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: kong-gateway-prod
  namespace: argocd
  finalizers:
    - resources-finalizer.argocd.argoproj.io
  labels:
    app.kubernetes.io/name: kong-gateway
    app.kubernetes.io/component: api-gateway
    environment: prod
spec:
  project: default
  source:
    repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
    targetRevision: prod
    path: infrastructure/helm/kong-gateway
    helm:
      valueFiles:
        - values.yaml
        - values-production.yaml
  destination:
    server: https://kubernetes.default.svc
    namespace: applications
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
      allowEmpty: false
    syncOptions:
      - CreateNamespace=true
      - PrunePropagationPolicy=foreground
      - PruneLast=true
    retry:
      limit: 5
      backoff:
        duration: 5s
        factor: 2
        maxDuration: 3m
  ignoreDifferences:
    - group: ""
      kind: ConfigMap
      name: kong-declarative-config
      jsonPointers:
        - /data
```

### 4. `infrastructure/argocd/bootstrap/README.md`

Production ArgoCD bootstrap instructions.

## Files to Modify

### 1. `infrastructure/argocd/applicationsets/nexusgames-infra.yaml`

Add production environment to the generator:

```yaml
generators:
  - matrix:
      generators:
        - list:
            elements:
              - env: staging
                branch: staging
              - env: prod
                branch: prod
        - list:
            elements:
              - name: kafka
                path: infrastructure/helm/services/kafka
              - name: redis
                path: infrastructure/helm/services/redis
```

### 2. `infrastructure/argocd/applicationsets/nexusgames-services.yaml`

Add production environment to the generator:

```yaml
generators:
  - matrix:
      generators:
        - list:
            elements:
              - env: staging
                branch: staging
                namespace: applications
                acr: nexusgamesstagingacr
                envReplicas: "1"
              - env: prod
                branch: prod
                namespace: applications
                acr: nexusgamesprodacr
                envReplicas: "2"
```

### 3. `infrastructure/argocd/applicationsets/tenant-domains.yaml`

Comment out entire file (keep for potential rollback):

```yaml
# DISABLED: Tenant domains now managed by database
# Kept for potential rollback if needed
# Last active: 2025-12-31
#
# apiVersion: argoproj.io/v1alpha1
# kind: ApplicationSet
# metadata:
#   name: tenant-domains
#   namespace: argocd
# ... (rest of file commented)
```

## Files Not Changed

| File | Reason |
|------|--------|
| `frontend-apps.yaml` | Production frontends → Azure Container Apps |
| `kong-gateway/values-production.yaml` | Already exists with correct config |

## Deployment Steps

### Step 1: Create/Modify Files

Apply all file changes listed above.

### Step 2: Merge to `prod` Branch

```bash
git checkout -b feature/production-argocd-enablement
git add .
git commit -m "feat(argocd): enable production deployments"
git push origin feature/production-argocd-enablement
# Create PR and merge to prod branch
```

### Step 3: Bootstrap ArgoCD in Production Cluster

```bash
# Get production cluster credentials
az aks get-credentials \
  --resource-group nexusgames-production-rg \
  --name nexusgames-prod-aks \
  --admin

# Create ArgoCD namespace
kubectl create namespace argocd

# Install ArgoCD
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Wait for ArgoCD to be ready
kubectl wait --for=condition=available --timeout=300s deployment/argocd-server -n argocd
```

### Step 4: Configure ArgoCD Repository

```bash
# Get ArgoCD admin password
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d

# Port forward to ArgoCD
kubectl port-forward svc/argocd-server -n argocd 8080:443

# Login to ArgoCD CLI
argocd login localhost:8080 --insecure

# Add repository (if private)
argocd repo add https://github.com/hasansg1980/NexusGamesPlatform.git \
  --username <username> \
  --password <token>
```

### Step 5: Apply ApplicationSets and Applications

```bash
# Apply External Secrets Operator first
kubectl apply -f infrastructure/argocd/applications/external-secrets-operator.yaml

# Apply shared config (creates service account and secrets)
kubectl apply -f infrastructure/argocd/applications/prod-shared-config.yaml

# Apply ApplicationSets
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-infra.yaml
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-services.yaml

# Apply Kong Gateway
kubectl apply -f infrastructure/argocd/applications/kong-gateway-prod.yaml
```

### Step 6: Verify Deployments

```bash
# Check ArgoCD applications
argocd app list

# Check all pods are running
kubectl get pods -n applications
kubectl get pods -n infrastructure

# Check services
kubectl get svc -n applications
```

## Rollback Plan

### If production deployment fails:

1. **Disable ApplicationSets in ArgoCD:**
   ```bash
   argocd app delete nexusgames-services-prod --cascade=false
   argocd app delete nexusgames-infra-prod --cascade=false
   ```

2. **Re-enable tenant-domains if needed:**
   Uncomment `tenant-domains.yaml`

3. **Revert git changes:**
   ```bash
   git revert <commit-hash>
   ```

## Security Considerations

- Production cluster is private (no public API endpoint)
- Workload Identity used for Key Vault access (no stored credentials)
- Separate ArgoCD instances prevent cross-environment access
- All secrets managed via External Secrets Operator from Key Vault

## Monitoring

After deployment, verify:
- [ ] All ArgoCD applications show "Synced" and "Healthy"
- [ ] All pods in `applications` namespace are Running
- [ ] External Secrets are syncing from Key Vault
- [ ] Kong Gateway is routing traffic correctly
- [ ] Services can connect to PostgreSQL database
