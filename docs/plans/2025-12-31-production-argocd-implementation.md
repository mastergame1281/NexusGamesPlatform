# Production ArgoCD Enablement - Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable ArgoCD deployments to production AKS cluster with separate ArgoCD instance, excluding frontend-apps and disabling tenant-domains.

**Architecture:** Production cluster (nexusgames-prod-aks) runs its own ArgoCD instance for isolation. ApplicationSets deploy infrastructure and backend services. External Secrets sync from nexusgames-prod2-kv Key Vault via Workload Identity.

**Tech Stack:** ArgoCD, Helm, Kubernetes, Azure Key Vault, External Secrets Operator

**Reference Design:** `docs/plans/2025-12-31-production-argocd-enablement-design.md`

---

## Task 1: Create Production Shared Config Values

**Files:**
- Create: `infrastructure/helm/shared-config/values-prod.yaml`

**Step 1: Create the production values file**

```yaml
# Production environment configuration
# Key Vault: nexusgames-prod2-kv
# Workload Identity: nexusgames-prod-workload-id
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

**Step 2: Validate YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/helm/shared-config/values-prod.yaml'))"`
Expected: No output (valid YAML)

**Step 3: Commit**

```bash
git add infrastructure/helm/shared-config/values-prod.yaml
git commit -m "feat(shared-config): add production values with Key Vault config"
```

---

## Task 2: Create Production Shared Config ArgoCD Application

**Files:**
- Create: `infrastructure/argocd/applications/prod-shared-config.yaml`

**Step 1: Create the ArgoCD Application manifest**

```yaml
# infrastructure/argocd/applications/prod-shared-config.yaml
# Deploys shared infrastructure resources for production environment
# - ServiceAccount with Workload Identity
# - ConfigMaps for shared configuration
# - ExternalSecrets for secret sync from Key Vault
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: prod-shared-config
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-wave: "-1"  # Deploy BEFORE services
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

**Step 2: Validate YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/argocd/applications/prod-shared-config.yaml'))"`
Expected: No output (valid YAML)

**Step 3: Commit**

```bash
git add infrastructure/argocd/applications/prod-shared-config.yaml
git commit -m "feat(argocd): add production shared-config application"
```

---

## Task 3: Create Production Kong Gateway ArgoCD Application

**Files:**
- Create: `infrastructure/argocd/applications/kong-gateway-prod.yaml`
- Reference: `infrastructure/argocd/applications/kong-gateway-staging.yaml`

**Step 1: Create the Kong Gateway Application manifest**

```yaml
# infrastructure/argocd/applications/kong-gateway-prod.yaml
# ArgoCD Application for Kong Gateway Production Deployment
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

**Step 2: Validate YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/argocd/applications/kong-gateway-prod.yaml'))"`
Expected: No output (valid YAML)

**Step 3: Commit**

```bash
git add infrastructure/argocd/applications/kong-gateway-prod.yaml
git commit -m "feat(argocd): add production Kong Gateway application"
```

---

## Task 4: Create Production ArgoCD Bootstrap README

**Files:**
- Create: `infrastructure/argocd/bootstrap/README.md`

**Step 1: Create bootstrap directory and README**

```markdown
# Production ArgoCD Bootstrap

Instructions for bootstrapping ArgoCD in the production AKS cluster.

## Prerequisites

- Azure CLI authenticated
- kubectl installed
- Access to production AKS cluster

## Step 1: Get Cluster Credentials

```bash
az aks get-credentials \
  --resource-group nexusgames-production-rg \
  --name nexusgames-prod-aks \
  --admin
```

## Step 2: Install ArgoCD

```bash
# Create namespace
kubectl create namespace argocd

# Install ArgoCD
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Wait for ArgoCD to be ready
kubectl wait --for=condition=available --timeout=300s deployment/argocd-server -n argocd
```

## Step 3: Get Admin Password

```bash
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
```

## Step 4: Access ArgoCD UI

```bash
kubectl port-forward svc/argocd-server -n argocd 8080:443
# Open https://localhost:8080
# Username: admin
# Password: (from Step 3)
```

## Step 5: Configure Repository (if private)

```bash
argocd login localhost:8080 --insecure
argocd repo add https://github.com/hasansg1980/NexusGamesPlatform.git \
  --username <github-username> \
  --password <github-token>
```

## Step 6: Apply Applications

Order matters - apply in this sequence:

```bash
# 1. External Secrets Operator (for Key Vault sync)
kubectl apply -f infrastructure/argocd/applications/external-secrets-operator.yaml

# 2. Shared Config (creates ServiceAccount and syncs secrets)
kubectl apply -f infrastructure/argocd/applications/prod-shared-config.yaml

# Wait for secrets to sync
kubectl wait --for=condition=Ready externalsecret/nexusgames-shared-secrets -n applications --timeout=120s

# 3. Infrastructure (Kafka, Redis)
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-infra.yaml

# 4. Backend Services
kubectl apply -f infrastructure/argocd/applicationsets/nexusgames-services.yaml

# 5. Kong Gateway
kubectl apply -f infrastructure/argocd/applications/kong-gateway-prod.yaml
```

## Step 7: Verify Deployment

```bash
# Check all ArgoCD applications
argocd app list

# Check pods
kubectl get pods -n applications
kubectl get pods -n infrastructure

# Check External Secrets
kubectl get externalsecrets -n applications
```

## Troubleshooting

### External Secrets not syncing
```bash
kubectl describe externalsecret nexusgames-shared-secrets -n applications
kubectl logs -n external-secrets -l app.kubernetes.io/name=external-secrets
```

### Pods not starting
```bash
kubectl describe pod <pod-name> -n applications
kubectl logs <pod-name> -n applications
```

### ArgoCD sync issues
```bash
argocd app get <app-name>
argocd app sync <app-name> --force
```
```

**Step 2: Commit**

```bash
mkdir -p infrastructure/argocd/bootstrap
git add infrastructure/argocd/bootstrap/README.md
git commit -m "docs(argocd): add production bootstrap instructions"
```

---

## Task 5: Enable Production in nexusgames-infra ApplicationSet

**Files:**
- Modify: `infrastructure/argocd/applicationsets/nexusgames-infra.yaml:13-18`

**Step 1: Read current file to confirm line numbers**

Run: `head -25 infrastructure/argocd/applicationsets/nexusgames-infra.yaml`

**Step 2: Uncomment production environment**

Change from:
```yaml
          - list:
              elements:
                - env: staging
                  branch: staging
                # - env: prod
                #   branch: prod
```

To:
```yaml
          - list:
              elements:
                - env: staging
                  branch: staging
                - env: prod
                  branch: prod
```

**Step 3: Update file header comment**

Change line 2 from:
```yaml
# ApplicationSet for infrastructure services (kafka, redis)
```

To:
```yaml
# ApplicationSet for infrastructure services (kafka, redis) - staging and production
```

**Step 4: Validate YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/argocd/applicationsets/nexusgames-infra.yaml'))"`
Expected: No output (valid YAML)

**Step 5: Commit**

```bash
git add infrastructure/argocd/applicationsets/nexusgames-infra.yaml
git commit -m "feat(argocd): enable production in nexusgames-infra ApplicationSet"
```

---

## Task 6: Enable Production in nexusgames-services ApplicationSet

**Files:**
- Modify: `infrastructure/argocd/applicationsets/nexusgames-services.yaml:13-27`

**Step 1: Read current file to confirm structure**

Run: `head -30 infrastructure/argocd/applicationsets/nexusgames-services.yaml`

**Step 2: Uncomment and configure production environment**

Change from:
```yaml
          - list:
              elements:
                - env: staging
                  branch: staging
                  namespace: applications
                  acr: nexusgamesstagingacr
                  envReplicas: "1"
                # Prod environment - uncomment when prod cluster is ready
                # - env: prod
                #   branch: prod
                #   namespace: nexusgames-prod
                #   acr: nexusgamesprodacr
                #   clusterUrl: https://prod-cluster-url  # Add prod cluster URL
```

To:
```yaml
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

**Step 3: Update file header comment**

Change line 2 from:
```yaml
# ApplicationSet for all NexusGames services across environments
```

To:
```yaml
# ApplicationSet for all NexusGames backend services - staging and production
```

**Step 4: Validate YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/argocd/applicationsets/nexusgames-services.yaml'))"`
Expected: No output (valid YAML)

**Step 5: Commit**

```bash
git add infrastructure/argocd/applicationsets/nexusgames-services.yaml
git commit -m "feat(argocd): enable production in nexusgames-services ApplicationSet"
```

---

## Task 7: Disable tenant-domains ApplicationSet

**Files:**
- Modify: `infrastructure/argocd/applicationsets/tenant-domains.yaml`

**Step 1: Comment out entire file**

Replace entire file content with:

```yaml
# DISABLED: Tenant domains now managed by database
# Kept for potential rollback if needed
# Last active: 2025-12-31
# To re-enable: uncomment everything below this header
#
# # ApplicationSet that creates an ArgoCD app per tenant per environment
# apiVersion: argoproj.io/v1alpha1
# kind: ApplicationSet
# metadata:
#   name: tenant-domains
#   namespace: argocd
# spec:
#   generators:
#     - git:
#         repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
#         revision: staging
#         files:
#           - path: infrastructure/helm/tenant-domains/tenants/staging/*.yaml
#     - git:
#         repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
#         revision: prod
#         files:
#           - path: infrastructure/helm/tenant-domains/tenants/prod/*.yaml
#   template:
#     metadata:
#       name: 'tenant-{{tenant.id}}-{{environment}}'  # e.g., tenant-mmmbet-staging
#       namespace: argocd
#       finalizers:
#         - resources-finalizer.argocd.argoproj.io
#     spec:
#       project: default
#       source:
#         repoURL: https://github.com/hasansg1980/NexusGamesPlatform.git
#         targetRevision: '{{environment}}'  # staging or prod from file content
#         path: infrastructure/helm/tenant-domains
#         helm:
#           valueFiles:
#             - 'tenants/{{environment}}/{{tenant.id}}.yaml'
#       destination:
#         server: https://kubernetes.default.svc
#         namespace: applications
#       syncPolicy:
#         automated:
#           prune: true
#           selfHeal: true
```

**Step 2: Commit**

```bash
git add infrastructure/argocd/applicationsets/tenant-domains.yaml
git commit -m "chore(argocd): disable tenant-domains ApplicationSet (now database-managed)"
```

---

## Task 8: Final Validation and Summary Commit

**Step 1: Verify all files exist**

Run:
```bash
ls -la infrastructure/helm/shared-config/values-prod.yaml
ls -la infrastructure/argocd/applications/prod-shared-config.yaml
ls -la infrastructure/argocd/applications/kong-gateway-prod.yaml
ls -la infrastructure/argocd/bootstrap/README.md
```

Expected: All 4 files exist

**Step 2: Validate all YAML files**

Run:
```bash
for f in \
  infrastructure/helm/shared-config/values-prod.yaml \
  infrastructure/argocd/applications/prod-shared-config.yaml \
  infrastructure/argocd/applications/kong-gateway-prod.yaml \
  infrastructure/argocd/applicationsets/nexusgames-infra.yaml \
  infrastructure/argocd/applicationsets/nexusgames-services.yaml; do
  echo "Validating $f..."
  python -c "import yaml; yaml.safe_load(open('$f'))"
done
```

Expected: "Validating..." for each file, no errors

**Step 3: Check git status**

Run: `git status`
Expected: Clean working tree (all committed)

**Step 4: View commit history**

Run: `git log --oneline -7`
Expected: 7 commits for this implementation

---

## Post-Implementation: Bootstrap Production ArgoCD

After merging to `prod` branch, follow `infrastructure/argocd/bootstrap/README.md` to:

1. Install ArgoCD in production cluster
2. Apply ApplicationSets and Applications
3. Verify all services deploy successfully

---

## Checklist

- [ ] Task 1: Create values-prod.yaml
- [ ] Task 2: Create prod-shared-config.yaml
- [ ] Task 3: Create kong-gateway-prod.yaml
- [ ] Task 4: Create bootstrap README.md
- [ ] Task 5: Enable prod in nexusgames-infra.yaml
- [ ] Task 6: Enable prod in nexusgames-services.yaml
- [ ] Task 7: Disable tenant-domains.yaml
- [ ] Task 8: Final validation
- [ ] Merge to prod branch
- [ ] Bootstrap ArgoCD in production cluster
