# Service Build Pipeline Design

## Overview

Path-based service build pipeline that builds only changed services and pushes to ACR, letting ArgoCD handle deployments via GitOps.

## Design Decisions

| Aspect | Decision |
|--------|----------|
| Trigger | `staging` and `prod` branches only |
| Change Detection | git diff to detect changed service paths |
| Image Tags | `{env}-{short-sha}` (e.g., `staging-df4030c`) |
| ACR | Per-environment (`nexusgamesstaging`, `nexusgamesprod`) |
| Deployment | ArgoCD Image Updater (no kubectl in pipeline) |

## Pipeline Flow

```
Push to staging/prod
        │
        ▼
┌───────────────────────┐
│ Detect Changed Services│
│ - git diff HEAD~1     │
│ - Map paths to services│
└───────────┬───────────┘
            │
            ▼
┌───────────────────────┐
│ Build & Push (parallel)│
│ - Docker build        │
│ - Push to ACR         │
│ - Tags: env-sha       │
└───────────┬───────────┘
            │
            ▼
┌───────────────────────┐
│ ArgoCD Image Updater  │
│ - Detects new tags    │
│ - Updates Git         │
│ - Triggers sync       │
└───────────────────────┘
```

## Service Mapping

```yaml
services:
  api-gateway:           agents/api-gateway
  auth-service:          agents/auth-service
  data-hub:              agents/data-hub
  gammatrix-core:        agents/gammatrix-core
  money-matrix:          agents/money-matrix
  bonus-engine:          agents/bonus-engine
  casino-engine:         agents/casino-engine
  odds-matrix:           agents/odds-matrix
  partner-matrix:        agents/partner-matrix
  white-label-engine:    agents/white-label-engine
  analytics-platform:    agents/analytics-platform
  compliance-engine:     agents/compliance-engine
  notification-gateway:  agents/notification-gateway
```

## Image Tagging

```
{acr}.azurecr.io/{service}:{env}-{short-sha}

Examples:
  nexusgamesstaging.azurecr.io/api-gateway:staging-df4030c
  nexusgamesprod.azurecr.io/api-gateway:prod-df4030c
```

Two tags per build:
- `staging-df4030c` - Immutable, for traceability
- `staging-latest` - Mutable, points to newest

## Change Detection Logic

```powershell
$changedFiles = git diff --name-only HEAD~1 HEAD
$servicesToBuild = @()

foreach ($file in $changedFiles) {
    if ($file -match "^agents/([^/]+)/") {
        $serviceName = $matches[1]
        if ($serviceName -notin $servicesToBuild) {
            $servicesToBuild += $serviceName
        }
    }
}

# Shared library changes rebuild all
if ($changedFiles -match "^shared/") {
    $servicesToBuild = @("all")
}
```

## Edge Cases

| Scenario | Behavior |
|----------|----------|
| No service changes | Skip build stage |
| Shared library changes | Rebuild all services |
| Multiple services changed | Build all in parallel |
| Force push / first commit | Build all (fallback) |

## ArgoCD Image Updater

Update ApplicationSet annotations:

```yaml
annotations:
  argocd-image-updater.argoproj.io/image-list: 'app={{acr}}.azurecr.io/{{name}}'
  argocd-image-updater.argoproj.io/app.update-strategy: latest
  argocd-image-updater.argoproj.io/app.allow-tags: 'regexp:^{{env}}-[a-f0-9]+$'
  argocd-image-updater.argoproj.io/write-back-method: git
```

## Files Changed

| Action | File |
|--------|------|
| CREATE | `infrastructure/pipelines/service-build.yml` |
| MODIFY | `infrastructure/argocd/applicationsets/nexusgames-services.yaml` |
| DELETE | `infrastructure/pipelines/azure-pipelines.yml` |
| DELETE | `infrastructure/pipelines/stages/build-stage.yml` |
| DELETE | `infrastructure/pipelines/stages/staging-deploy-stage.yml` |
| DELETE | `infrastructure/pipelines/stages/production-deploy-stage.yml` |
| DELETE | `infrastructure/pipelines/templates/build-template.yml` |
| DELETE | `infrastructure/pipelines/templates/deploy-template.yml` |

## Benefits

- Build only changed services (faster CI)
- Pure GitOps deployment (no kubectl)
- Simplified pipeline (2 stages vs 9)
- Fewer files to maintain
