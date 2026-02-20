# Infrastructure Separation Migration Plan

**Date**: 2026-02-13
**Goal**: Separate infrastructure code into `NexusGames-Infrastructure` repo, Linode LKE focused
**Current Repo**: `https://github.com/hasansg1980/NexusGamesPlatform.git`
**New Infra Repo**: `https://github.com/hasansg1980/NexusGames-Infrastructure.git`

---

## Executive Summary

The NexusGamesPlatform monorepo contains 488 infrastructure files alongside application code. After auditing, approximately **40% are dead/legacy** (Azure, Istio, Vault, disabled configs). The active infrastructure can be cleanly separated because coupling is **unidirectional** — infrastructure references app code paths, but app code never imports infrastructure.

**What moves**: Helm charts, ArgoCD configs, Linode Terraform, monitoring, docs
**What stays**: Microservices, Dockerfiles, CI/CD build pipelines, shared libraries
**Critical change**: Production pipeline Stage 3 must commit to the infra repo instead of the monorepo

---

## Phase 0: Pre-Migration Cleanup (In Monorepo)

Delete dead/legacy files before migration to avoid carrying garbage into the new repo.

### 0.1 Delete Dead Files
```
DELETE infrastructure/istio/                    # Never deployed on Linode
DELETE infrastructure/vault/                     # Never deployed
DELETE infrastructure/cloudflare/                # Wrong domain (nexusgames.io), unused
DELETE infrastructure/monitoring/                # Grafana dashboards, Prometheus/Loki disabled
DELETE infrastructure/compliance/                # GDPR/PCI configs never deployed as K8s resources
DELETE infrastructure/helm/loki/                 # Disabled
DELETE infrastructure/helm/prometheus/           # Disabled
DELETE infrastructure/helm/services/redis/       # Unused — Redis is Bitnami chart in prod-linode/redis.yaml
DELETE infrastructure/helm/platform-services-secrets/  # Azure Key Vault external secrets
DELETE infrastructure/helm/schema-registry/      # Only in Azure prod env
DELETE infrastructure/argocd/applicationsets/platform-services.yaml    # Deprecated, empty
DELETE infrastructure/argocd/applicationsets/tenant-domains.yaml       # Disabled, commented out
DELETE infrastructure/argocd/image-updater/      # Points to staging ACR, unused
DELETE infrastructure/argocd/bootstrap/          # Just a README
DELETE infrastructure/argocd/shared/external-secrets-operator.yaml    # Azure Workload Identity
DELETE infrastructure/scripts/migration/database/backups/  # 18MB of dump files in git
```

### 0.2 Delete Legacy Azure Files
```
DELETE infrastructure/argocd/environments/prod/          # Old Azure AKS prod
DELETE infrastructure/argocd/environments/staging/        # Old Azure AKS staging
DELETE infrastructure/argocd/app-of-apps.yaml             # Old root (points to Azure prod)
DELETE infrastructure/terraform/modules/                  # All Azure (acr, aks, bastion, etc.)
DELETE infrastructure/terraform/layers/                   # Azure layered deployment (includes 228MB .terraform!)
DELETE infrastructure/terraform/environments/             # Azure tfvars
DELETE infrastructure/terraform/shared/                   # Azure shared data
DELETE infrastructure/terraform/*.tf, *.hcl               # Azure root TF files
DELETE infrastructure/helm/nexusgames-service/.argocd-source-*-staging.yaml  # 17 staging files
DELETE infrastructure/helm/ingress/values-production.yaml, values-staging.yaml
DELETE infrastructure/helm/kong-gateway/values-production.yaml, values-staging.yaml, values-production-direct.yaml
DELETE infrastructure/helm/shared-config/values-prod.yaml  # Azure prod values
DELETE infrastructure/pipelines/infra-provisioning.yml     # Azure Terraform pipeline
DELETE infrastructure/pipelines/templates/terraform-*.yml  # Azure Terraform templates
DELETE infrastructure/pipelines/templates/staging-control.yml  # Azure AKS start/stop
DELETE infrastructure/pipelines/scripts/start-staging.ps1, stop-staging.ps1  # Azure AKS scripts
```

### 0.3 Verify Nothing Breaks
- Commit cleanup to `dev`, cherry-pick to `prod`
- Monitor ArgoCD for sync errors (should be none since deleted files are unused)
- Verify all services still running: `kubectl get pods -A`

---

## Phase 1: Create New Infrastructure Repo

### 1.1 New Repo Structure

```
NexusGames-Infrastructure/
├── argocd/
│   ├── environments/
│   │   └── prod-linode/
│   │       ├── app-of-apps.yaml            # Root bootstrap (repoURL updated)
│   │       ├── platform-services.yaml       # Backend services ApplicationSet
│   │       ├── frontend-applicationsets.yaml
│   │       ├── kafka.yaml
│   │       ├── redis.yaml
│   │       ├── cert-manager.yaml
│   │       ├── cert-manager-issuers.yaml
│   │       ├── ingress.yaml
│   │       ├── kong-gateway.yaml
│   │       ├── nginx-ingress-controller.yaml
│   │       ├── sealed-secrets.yaml
│   │       ├── shared-config.yaml
│   │       └── sealed-secrets/
│   ├── applicationsets/
│   │   ├── nexusgames-frontend.yaml
│   │   └── nexusgames-infra.yaml           # Keep empty or delete
│   └── install-argocd.yaml                  # Updated repo registration
├── helm/
│   ├── nexusgames-service/                  # Core backend chart
│   │   ├── Chart.yaml
│   │   ├── values.yaml
│   │   ├── values-linode.yaml
│   │   ├── templates/
│   │   └── .argocd-source-*-prod.yaml       # 17 per-service image tag files
│   ├── nexusgames-frontend/                 # Frontend chart
│   │   ├── Chart.yaml
│   │   ├── values.yaml
│   │   ├── values-linode.yaml
│   │   └── templates/
│   ├── ingress/                             # Ingress rules
│   │   ├── values-linode.yaml
│   │   └── templates/
│   ├── kong-gateway/                        # Kong API Gateway
│   │   ├── values-kong-direct.yaml
│   │   ├── values-linode.yaml
│   │   └── templates/
│   ├── cert-manager-issuers/
│   │   ├── values-linode.yaml
│   │   └── templates/
│   ├── shared-config/
│   │   ├── values-prod-linode.yaml
│   │   └── templates/
│   └── services/
│       └── kafka/                           # In-cluster Kafka chart
├── terraform/
│   └── linode/                              # Linode-specific IaC
│       ├── lke/
│       ├── database/
│       ├── firewall/
│       ├── object-storage/
│       ├── egress-proxy/
│       ├── vpc/
│       └── nat-gateway/
├── k8s/
│   └── frontend/
│       ├── namespace.yaml
│       └── www-ingress.yaml
├── pipelines/                               # Infra-specific pipelines
│   ├── gitops-bootstrap.yml
│   ├── stages/
│   │   └── rollback-stage.yml
│   ├── templates/
│   │   └── rollback-template.yml
│   └── scripts/
│       ├── wait-argocd-sync.sh
│       └── health-check.ps1
├── scripts/
│   └── migration/                           # Keep for reference (no dump files)
│       ├── cutover/
│       └── validation/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── RUNBOOK.md
│   ├── TROUBLESHOOTING.md
│   ├── DISASTER-RECOVERY.md
│   └── ...
└── README.md
```

### 1.2 App Repo Structure (After Separation)

```
NexusGamesPlatform/
├── agents/                    # 12 microservices (unchanged)
│   ├── gammatrix-core/
│   ├── money-matrix/
│   ├── bonus-engine/
│   ├── auth-service/
│   ├── casino-engine/
│   ├── ...
├── libs/                      # Shared libraries (unchanged)
├── shared/                    # Coordination library (unchanged)
├── pipelines/                 # Moved from infrastructure/pipelines/
│   ├── production-release.yml # Stage 3 modified for cross-repo commit
│   ├── service-build.yml      # Unchanged
│   └── stages/
│       └── security-scan-stage.yml  # App scanning only (IaC scanning removed)
├── scripts/                   # Operational scripts (unchanged)
├── docs/                      # App documentation
├── .dockerignore
└── .gitignore
```

---

## Phase 2: Update All repoURL References

### 2.1 Files Requiring repoURL Change (10 active files)

All change from `https://github.com/hasansg1980/NexusGamesPlatform.git` to `https://github.com/hasansg1980/NexusGames-Infrastructure.git`.

| File | Current Path | New Path |
|------|-------------|----------|
| `argocd/environments/prod-linode/app-of-apps.yaml` | `infrastructure/argocd/environments/prod-linode` | `argocd/environments/prod-linode` |
| `argocd/environments/prod-linode/platform-services.yaml` | `infrastructure/helm/nexusgames-service` | `helm/nexusgames-service` |
| `argocd/environments/prod-linode/frontend-applicationsets.yaml` | `infrastructure/argocd/applicationsets` | `argocd/applicationsets` |
| `argocd/environments/prod-linode/kafka.yaml` | `infrastructure/helm/services/kafka` | `helm/services/kafka` |
| `argocd/environments/prod-linode/cert-manager-issuers.yaml` | `infrastructure/helm/cert-manager-issuers` | `helm/cert-manager-issuers` |
| `argocd/environments/prod-linode/ingress.yaml` | `infrastructure/helm/ingress` | `helm/ingress` |
| `argocd/environments/prod-linode/kong-gateway.yaml` (source 2) | `infrastructure/helm/kong-gateway/...` | `helm/kong-gateway/...` |
| `argocd/environments/prod-linode/shared-config.yaml` | `infrastructure/helm/shared-config` | `helm/shared-config` |
| `argocd/applicationsets/nexusgames-frontend.yaml` | `infrastructure/helm/nexusgames-frontend` | `helm/nexusgames-frontend` |
| `argocd/install-argocd.yaml` | N/A (repo registration) | Register new repo URL |

### 2.2 Files Requiring NO Change (External Helm Charts)
- `redis.yaml` → Bitnami
- `cert-manager.yaml` → Jetstack
- `nginx-ingress-controller.yaml` → ingress-nginx
- `sealed-secrets.yaml` → Bitnami Labs
- `kong-gateway.yaml` Source 1 → KongHQ

### 2.3 Branch Strategy
- **New infra repo**: Use `main` branch (single environment = single branch)
- Update all `targetRevision: prod` → `targetRevision: main`
- Production pipeline commits `.argocd-source-*` files to `main` branch of infra repo

---

## Phase 3: Modify Production Pipeline

### 3.1 Current Flow (production-release.yml)
```
Tag push → Parse tag → Build Docker → Push to ACR → Write .argocd-source file → Push to prod branch (same repo)
```

### 3.2 New Flow
```
Tag push → Parse tag → Build Docker → Push to ACR → Clone infra repo → Write .argocd-source file → Push to main branch (infra repo)
```

### 3.3 Stage 3 Changes

**Current Stage 3:**
```yaml
- checkout: self
  persistCredentials: true
# ... writes to infrastructure/helm/nexusgames-service/ in same repo
```

**New Stage 3:**
```yaml
- script: |
    git clone https://$(GITHUB_TOKEN)@github.com/hasansg1980/NexusGames-Infrastructure.git infra-repo
    cd infra-repo
    git checkout main

    # Write ArgoCD source file
    cat > helm/nexusgames-service/.argocd-source-${SERVICENAME}-prod.yaml <<EOF
    helm:
      parameters:
      - name: image.name
        value: nexusgamesprodacr.azurecr.io/${SERVICENAME}
        forcestring: true
      - name: image.tag
        value: ${VERSION}
        forcestring: true
      - name: ingress.enabled
        value: "false"
        forcestring: true
    EOF

    git add .
    git commit -m "release(${SERVICENAME}): update to version ${VERSION}"
    git push origin main
  displayName: 'Update ArgoCD source in infra repo'
```

### 3.4 Required: GitHub PAT for Infra Repo
- Create a GitHub PAT (or use existing `$(GITHUB_TOKEN)`) with write access to the new infra repo
- Store as Azure DevOps pipeline variable

### 3.5 Security Scan Split
- **App repo** keeps: SonarQube, npm audit, Snyk, Trivy container scan, Gitleaks
- **Infra repo** gets: Checkov IaC scanning (`terraform/`, `k8s/`)

---

## Phase 4: Migration Execution

### Step-by-step with zero downtime:

#### Step 1: Create infra repo (no impact)
```bash
# Create NexusGames-Infrastructure on GitHub
# Copy files following the new structure from Phase 1.1
# Push to main branch
```

#### Step 2: Register infra repo in ArgoCD (no impact)
```bash
# Update install-argocd.yaml argocd-cm to register new repo
kubectl apply -f install-argocd.yaml
# Verify: ArgoCD Settings → Repositories shows new repo
```

#### Step 3: Update ArgoCD configs in infra repo
- Update all 10 files with new `repoURL` and `path` values (Phase 2.1)
- Update all `targetRevision: prod` → `targetRevision: main`
- Commit to `main` branch of infra repo

#### Step 4: Switch the bootstrap (THE CUTOVER)
```bash
# Apply the new app-of-apps pointing to infra repo
kubectl apply -f argocd/environments/prod-linode/app-of-apps.yaml

# ArgoCD will now sync from infra repo instead of monorepo
# All existing deployments continue running — no pods restart unless config changes
```

#### Step 5: Verify all ArgoCD apps sync
```bash
kubectl get applications -n argocd
# All should show Synced + Healthy
# Check each app's source points to new infra repo
```

#### Step 6: Update production pipeline
- Modify `production-release.yml` Stage 3 per Phase 3.3
- Test with a non-critical service release

#### Step 7: Move pipelines in app repo
- Move `infrastructure/pipelines/production-release.yml` → `pipelines/production-release.yml`
- Move `infrastructure/pipelines/service-build.yml` → `pipelines/service-build.yml`
- Update Azure DevOps pipeline paths

#### Step 8: Cleanup monorepo
- Delete `infrastructure/` directory from NexusGamesPlatform
- Commit and push to both `dev` and `prod` branches

---

## Phase 5: Post-Migration Validation

### Checklist
- [ ] All ArgoCD apps show `Synced` + `Healthy` from new repo
- [ ] Service release (tag push) correctly updates `.argocd-source-*` in infra repo
- [ ] ArgoCD picks up new image tags and deploys
- [ ] No stale references to old `infrastructure/` paths
- [ ] `kubectl get pods -A` — all pods running
- [ ] Player portals accessible (goldplay.net, jb007.live)
- [ ] Admin portals accessible (backoffice.nexusgames.xyz)
- [ ] Affiliate portals accessible (affiliates.goldplay.net)
- [ ] API endpoints responding (api.nexusgames.xyz)
- [ ] Staging pipeline (service-build.yml) still works

---

## Rollback Plan

If anything goes wrong after cutover:

```bash
# Revert app-of-apps to point back to monorepo
kubectl apply -f <original-app-of-apps-from-monorepo>

# ArgoCD will sync back from monorepo
# All configs still exist in monorepo until Phase 4 Step 8
```

**Key safety**: Do NOT delete `infrastructure/` from the monorepo until all validation passes.

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| ArgoCD sync failure after cutover | Medium | High | Keep monorepo as fallback until verified |
| Pipeline cross-repo commit fails | Low | Medium | Test with non-critical service first |
| Git token permissions | Low | Medium | Verify PAT has write access to both repos |
| ArgoCD cache stale | Low | Low | Hard refresh after cutover |
| Missing file in new repo | Low | High | Diff file lists before/after |

---

## Estimated Effort

| Phase | Effort | Risk |
|-------|--------|------|
| Phase 0: Cleanup | 1-2 hours | Low |
| Phase 1: Create repo | 1 hour | Low |
| Phase 2: Update configs | 1-2 hours | Medium |
| Phase 3: Pipeline changes | 2-3 hours | Medium |
| Phase 4: Migration execution | 1-2 hours | High (cutover) |
| Phase 5: Validation | 1 hour | Low |
| **Total** | **7-11 hours** | |

---

## Files Deleted (Dead/Legacy) — Summary

| Category | Files | Size Saved |
|----------|-------|------------|
| Azure Terraform (modules, layers, envs) | ~200+ files | ~230MB (.terraform binary!) |
| Istio | 6 files | Minimal |
| Vault | 6 files | Minimal |
| Cloudflare (wrong domain) | 2 files | Minimal |
| Monitoring (disabled) | 8 files | Minimal |
| Compliance (undeployed) | 6 files | Minimal |
| Disabled ArgoCD configs | 4 files | Minimal |
| Database backup dumps | 10+ files | ~18MB |
| Staging ArgoCD source files | 17 files | Minimal |
| Legacy Helm values | 6 files | Minimal |
| Azure pipelines/templates | 5 files | Minimal |
| **Total** | **~270+ files** | **~250MB** |
