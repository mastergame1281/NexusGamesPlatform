# ArgoCD GitOps Setup Design

## Overview

Set up ArgoCD-based GitOps for NexusGames Platform with automated image updates from ACR.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        AZURE DEVOPS PIPELINE                            │
│                                                                         │
│  ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌───────────┐ │
│  │Layer 0  │ → │Layer 1  │ → │Layer 2  │ → │Layer 3  │ → │Layer 4    │ │
│  │Foundation│  │Data     │   │Compute  │   │Platform │   │GitOps     │ │
│  │• VNet   │   │• PgSQL  │   │• AKS    │   │• Log    │   │• ArgoCD   │ │
│  │• NSG    │   │• Storage│   │• ACR    │   │  Analytics│ │• Image    │ │
│  │• Subnets│   │• KeyVault│  │         │   │• AppInsights│  Updater │ │
│  │         │   │         │   │         │   │         │   │• App-of-  │ │
│  │         │   │         │   │         │   │         │   │  Apps     │ │
│  └─────────┘   └─────────┘   └─────────┘   └─────────┘   └───────────┘ │
│   Terraform     Terraform     Terraform     Terraform     kubectl      │
└─────────────────────────────────────────────────────────────────────────┘
                                                                │
                                                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      ARGOCD (GitOps - Takes Over)                       │
│  Watches: https://github.com/hasansg1980/NexusGamesPlatform            │
│                                                                         │
│  App-of-Apps ──→ Wave 0 (Kafka, Redis)                                 │
│              ──→ Wave 1 (API Gateway, Auth Service)                    │
│              ──→ Wave 2+ (Future services)                             │
└─────────────────────────────────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    ARGOCD IMAGE UPDATER                                 │
│  Watches: nexusgamesstagingacr.azurecr.io                              │
│  Auto-updates image tags in Git when new images are pushed             │
└─────────────────────────────────────────────────────────────────────────┘
```

## Decisions Made

| Decision | Choice | Rationale |
|----------|--------|-----------|
| ArgoCD installation | Pipeline-based (Layer 4) | Reproducible, clean separation |
| Initial scope | Wave 0-1 (4 services) | Validate flow before scaling |
| Kafka/Redis | Custom lightweight charts | Cost-optimized for staging |
| Image deployment | ArgoCD Image Updater | Automated GitOps flow |
| Source repo | GitHub | `https://github.com/hasansg1980/NexusGamesPlatform` |

## Directory Structure

```
infrastructure/
├── terraform/layers/
│   ├── layer0-foundation/
│   ├── layer1-data/
│   ├── layer2-compute/
│   └── layer3-platform/
│
├── argocd/
│   ├── install-argocd.yaml          # Custom ArgoCD config
│   ├── app-of-apps.yaml             # Root application
│   ├── image-updater/               # Image Updater config
│   │   ├── install.yaml
│   │   └── config.yaml
│   ├── applications/
│   │   ├── wave0-kafka.yaml
│   │   ├── wave0-redis.yaml
│   │   ├── wave1-api-gateway.yaml
│   │   └── wave1-auth-service.yaml
│   └── projects/
│
├── helm/services/
│   ├── kafka/
│   ├── redis/
│   ├── api-gateway/
│   └── auth-service/
│
└── pipelines/
    └── infra-provision.yaml         # Includes Layer 4 stage
```

## Layer 4 Pipeline Stage

```yaml
- stage: Layer4_GitOps
  displayName: 'Layer 4: GitOps Bootstrap'
  dependsOn: Layer3_Platform
  jobs:
    - job: InstallArgoCD
      steps:
        # 1. Get AKS credentials
        - az aks get-credentials --name nexusgames-staging-aks ...

        # 2. Install ArgoCD
        - kubectl create namespace argocd
        - kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

        # 3. Wait for ArgoCD ready
        - kubectl wait --for=condition=available deployment/argocd-server -n argocd

        # 4. Install Image Updater
        - kubectl apply -n argocd -f infrastructure/argocd/image-updater/install.yaml

        # 5. Configure ACR access
        - kubectl apply -f infrastructure/argocd/image-updater/config.yaml

        # 6. Apply custom ArgoCD config
        - kubectl apply -f infrastructure/argocd/install-argocd.yaml

        # 7. Apply App-of-Apps
        - kubectl apply -f infrastructure/argocd/app-of-apps.yaml
```

## Helm Charts

### Wave 0 - Infrastructure (Lightweight for Staging)

**Kafka:** Single-node deployment with minimal resources
- Image: `bitnami/kafka:latest`
- Resources: 128Mi-256Mi memory, 100m-250m CPU
- Service: ClusterIP on port 9092

**Redis:** Single-node, no persistence
- Image: `redis:7-alpine`
- Resources: 128Mi-256Mi memory, 100m-250m CPU
- Service: ClusterIP on port 6379

### Wave 1 - Application Services

**API Gateway & Auth Service:**
- Images from ACR: `nexusgamesstagingacr.azurecr.io/<service>`
- ConfigMaps for environment config
- Secrets for DB connections, JWT keys

## ArgoCD Image Updater

Watches ACR for new image tags and auto-commits to GitHub:

```yaml
metadata:
  annotations:
    argocd-image-updater.argoproj.io/image-list: app=nexusgamesstagingacr.azurecr.io/auth-service
    argocd-image-updater.argoproj.io/app.update-strategy: latest
    argocd-image-updater.argoproj.io/write-back-method: git
```

## Implementation Order

1. Update ArgoCD manifests with correct GitHub URL
2. Create Image Updater configs
3. Create 4 Helm charts (kafka, redis, api-gateway, auth-service)
4. Add Layer 4 stage to pipeline
5. Commit & push to trigger pipeline
6. Verify ArgoCD deploys Wave 0-1

## Files to Create/Update

| Action | File |
|--------|------|
| UPDATE | `argocd/app-of-apps.yaml` |
| UPDATE | `argocd/install-argocd.yaml` |
| UPDATE | `argocd/applications/*.yaml` |
| CREATE | `argocd/image-updater/install.yaml` |
| CREATE | `argocd/image-updater/config.yaml` |
| CREATE | `helm/services/kafka/` |
| CREATE | `helm/services/redis/` |
| CREATE | `helm/services/api-gateway/` |
| CREATE | `helm/services/auth-service/` |
| UPDATE | `pipelines/infra-provision.yaml` |
