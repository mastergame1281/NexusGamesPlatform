# Production Deployment Strategy

**Date:** 2026-01-01
**Status:** Approved
**Author:** NexusGames DevOps Team

## Overview

Strategy for deploying 15 backend services to production using semantic versioning, git tag triggers, and phased rollout via ArgoCD.

## Decisions

| Decision | Choice |
|----------|--------|
| Deployment type | First production deployment (no migration) |
| Rollout strategy | Phased rollout using syncWaves |
| Versioning | Independent per service |
| Version source | `package.json` in each service |
| Release trigger | Git tags (`{service}-v{version}`) |
| Docker image tag | Version only (e.g., `1.0.0`) |

## Release Flow

```
Developer bumps version in package.json
    ↓
Commit to prod branch
    ↓
Push git tag: auth-service-v1.0.0
    ↓
Pipeline triggers on tag pattern: *-v*.*.*
    ↓
Build Docker image: nexusgamesprodacr.azurecr.io/auth-service:1.0.0
    ↓
Update .argocd-source-auth-service-prod.yaml with new tag
    ↓
ArgoCD syncs and deploys
```

## Pipeline Changes

### Trigger Configuration

```yaml
trigger:
  tags:
    include:
      - '*-v*.*.*'  # Matches: auth-service-v1.0.0, money-matrix-v2.1.0
```

### Pipeline Logic

1. Parse git tag to extract service name and version
2. Validate version matches `package.json`
3. Build Docker image with version tag
4. Push to `nexusgamesprodacr.azurecr.io/{service}:{version}`
5. Update `.argocd-source-{service}-prod.yaml` with new version
6. Commit and push the updated ArgoCD source file

### Service Path Mapping

| Service | Source Path |
|---------|-------------|
| auth-service | `agents/auth-service/` |
| gammatrix-core | `agents/gammatrix-core/` |
| money-matrix | `agents/money-matrix/` |
| bonus-engine | `agents/bonus-engine/` |
| partner-matrix | `agents/partner-matrix/` |
| white-label-engine | `agents/white-label-engine/` |
| analytics-platform | `agents/analytics-platform/` |
| notification-gateway | `agents/notification-gateway/` |
| game-catalog | `agents/casino-engine/services/game-catalog/` |
| provider-integration | `agents/casino-engine/services/provider-integration/` |
| lobby-service | `agents/casino-engine/services/lobby-service/` |
| session-service | `agents/casino-engine/services/session-service/` |
| free-rounds | `agents/casino-engine/services/free-rounds/` |
| content-service | `agents/casino-engine/services/content-service/` |
| aggregator-integration | `agents/casino-engine/services/aggregator-integration/` |

## Initial Deployment Procedure

### Pre-requisites (completed)

- Kong Gateway running
- ArgoCD configured
- External Secrets operational
- Critical secrets manually configured
- `.argocd-source-*-prod.yaml` files created

### Phase 1: Update ArgoCD Source Files

Update all 15 `.argocd-source-*-prod.yaml` files:

```yaml
# Before
image.tag: prod-ac36e33

# After
image.tag: 1.0.0
```

### Phase 2: Build and Push v1.0.0 Images

Create and push git tags for all services:

```bash
git tag auth-service-v1.0.0
git tag gammatrix-core-v1.0.0
git tag money-matrix-v1.0.0
git tag bonus-engine-v1.0.0
git tag partner-matrix-v1.0.0
git tag white-label-engine-v1.0.0
git tag analytics-platform-v1.0.0
git tag notification-gateway-v1.0.0
git tag game-catalog-v1.0.0
git tag provider-integration-v1.0.0
git tag lobby-service-v1.0.0
git tag session-service-v1.0.0
git tag free-rounds-v1.0.0
git tag content-service-v1.0.0
git tag aggregator-integration-v1.0.0
git push --tags
```

### Phase 3: ArgoCD Deployment (Automatic)

ArgoCD syncs services in waves:

| Wave | Services |
|------|----------|
| 1 | auth-service |
| 2 | gammatrix-core, money-matrix |
| 3 | bonus-engine, game-catalog, provider-integration, lobby-service, session-service, free-rounds, content-service, aggregator-integration, partner-matrix, white-label-engine |
| 4 | analytics-platform, notification-gateway |

## Rollback Strategy

### Option 1: Quick Rollback via Git

```bash
# Edit .argocd-source-{service}-prod.yaml to previous version
# Commit and push → ArgoCD auto-syncs
```

### Option 2: ArgoCD UI

Use ArgoCD History & Rollback feature for one-click revert.

## Future Release Workflow

```bash
# 1. Checkout prod branch
git checkout prod

# 2. Bump version in service directory
cd agents/auth-service
npm version patch  # or minor/major

# 3. Commit
git add package.json
git commit -m "release(auth-service): v1.1.0"

# 4. Tag and push
git tag auth-service-v1.1.0
git push && git push --tags
```

### Version Bump Guidelines

| Type | When to Use | Example |
|------|-------------|---------|
| Patch | Bug fixes, no API changes | 1.0.0 → 1.0.1 |
| Minor | New features, backward compatible | 1.0.0 → 1.1.0 |
| Major | Breaking changes | 1.0.0 → 2.0.0 |

## ArgoCD Configuration Updates

Update `nexusgames-services.yaml` for semantic versioning:

```yaml
# Before
argocd-image-updater.argoproj.io/app.allow-tags: 'regexp:^{{env}}-[a-f0-9]+$'

# After
argocd-image-updater.argoproj.io/app.update-strategy: semver
argocd-image-updater.argoproj.io/app.allow-tags: 'regexp:^\d+\.\d+\.\d+$'
```

## Implementation Checklist

- [ ] Update `.argocd-source-*-prod.yaml` files to use `1.0.0` tag format
- [ ] Modify `service-build.yml` pipeline for git tag triggers
- [ ] Update `nexusgames-services.yaml` with semver configuration
- [ ] Build and push v1.0.0 images for all services
- [ ] Create git tags for all services
- [ ] Verify ArgoCD syncs successfully
