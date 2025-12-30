# Infrastructure Provisioning Pipeline Design

**Date:** 2025-12-19
**Status:** Approved
**Author:** Platform Team

## Overview

Design for a GitOps-driven pipeline that provisions complete Azure infrastructure and deploys all 13 microservices using a layered approach with ArgoCD App-of-Apps pattern.

## Goals

- **Greenfield deployment** - Spin up new environments from scratch
- **Disaster recovery** - Rebuild platform in new region
- **Environment cloning** - Consistent infrastructure across environments
- **GitOps workflow** - Git as single source of truth

## Branch-to-Environment Mapping

| Branch | Environment | Region |
|--------|-------------|--------|
| `infra/staging` | Staging | East US |
| `infra/prod` | Production | Southeast Asia |

## Layer Architecture

Infrastructure is provisioned in 4 layers with separate Terraform state files:

```
Layer 0: Foundation
├── Resource Groups
├── Virtual Network
├── Subnets
├── Network Security Groups
└── Key Vault

Layer 1: Data
├── PostgreSQL Flexible Server
└── Storage Account

Layer 2: Compute
├── Azure Container Registry
└── Azure Kubernetes Service

Layer 3: Platform (on AKS)
├── Redis (cluster mode)
├── Kafka (with Zookeeper)
├── Istio Service Mesh
├── ArgoCD
└── Monitoring (Prometheus, Grafana)

Layer 4: Applications (via ArgoCD)
└── All 13 microservices
```

## State File Structure

```
nexusgamestfstate (Storage Account)
├── staging/
│   ├── layer0-foundation.tfstate
│   ├── layer1-data.tfstate
│   ├── layer2-compute.tfstate
│   └── layer3-platform.tfstate
└── prod/
    ├── layer0-foundation.tfstate
    ├── layer1-data.tfstate
    ├── layer2-compute.tfstate
    └── layer3-platform.tfstate
```

## ArgoCD App-of-Apps Structure

Services deployed in sync waves to respect dependencies:

| Wave | Services | Purpose |
|------|----------|---------|
| 0 | redis, kafka | Infrastructure services |
| 1 | auth-service, api-gateway | Core services |
| 2 | gammatrix-core, money-matrix, data-hub | Platform services |
| 3 | bonus-engine, casino-engine, partner-matrix, white-label-engine, odds-matrix | Business services |
| 4 | notification-gateway, analytics-platform, compliance-engine | Supporting services |

## Pipeline Stages

```yaml
# infra-provisioning.yml

Stage 1: Validate
  - Terraform fmt check
  - Terraform validate
  - Detect environment from branch

Stage 2: Layer 0 - Foundation
  - terraform plan
  - terraform apply
  - Outputs: vnet_id, subnet_ids, keyvault_id

Stage 3: Layer 1 - Data
  - terraform plan
  - terraform apply
  - Outputs: postgres_connection, storage_account

Stage 4: Layer 2 - Compute
  - terraform plan
  - terraform apply
  - Outputs: aks_cluster_name, acr_login_server
  - Configure kubectl credentials

Stage 5: Layer 3 - Platform
  - Install Istio (helm)
  - Install ArgoCD (kubectl apply)
  - Install Monitoring stack (helm)
  - Deploy Redis & Kafka

Stage 6: Layer 4 - Applications
  - Apply ArgoCD App-of-Apps
  - Wait for sync completion
  - Run health checks

Stage 7: Validation
  - Smoke tests
  - Notify team (success/failure)
```

## Approval Gates

- **Production:** Manual approval required before Layer 0 starts
- **Both environments:** Terraform plan output shown for review

## File Structure

### New Files

```
infrastructure/
├── pipelines/
│   ├── infra-provisioning.yml          # Main infrastructure pipeline
│   ├── templates/
│   │   ├── layer-terraform.yml         # Reusable terraform template
│   │   └── platform-install.yml        # Istio, ArgoCD, monitoring
│   └── scripts/
│       └── wait-argocd-sync.sh         # Wait for App-of-Apps sync
│
├── terraform/
│   └── layers/
│       ├── layer0-foundation/
│       │   ├── main.tf
│       │   ├── variables.tf
│       │   ├── outputs.tf
│       │   └── backend.tf
│       ├── layer1-data/
│       ├── layer2-compute/
│       └── layer3-platform/
│
└── argocd/
    ├── app-of-apps.yaml
    └── applications/
        ├── wave0-redis.yaml
        ├── wave0-kafka.yaml
        ├── wave1-auth-service.yaml
        ├── wave1-api-gateway.yaml
        ├── wave2-gammatrix-core.yaml
        ├── wave2-money-matrix.yaml
        ├── wave2-data-hub.yaml
        ├── wave3-bonus-engine.yaml
        ├── wave3-casino-engine.yaml
        ├── wave3-partner-matrix.yaml
        ├── wave3-white-label-engine.yaml
        ├── wave3-odds-matrix.yaml
        ├── wave4-notification-gateway.yaml
        ├── wave4-analytics-platform.yaml
        └── wave4-compliance-engine.yaml
```

### Existing Modules to Reuse

- `terraform/modules/aks/`
- `terraform/modules/networking/`
- `terraform/modules/postgresql/`
- `terraform/modules/storage/`
- `terraform/modules/acr/`
- `terraform/modules/key-vault/`
- `terraform/modules/monitoring/`
- `terraform/modules/bastion/`

## Error Handling

| Layer | If Fails | Action |
|-------|----------|--------|
| Layer 0 | VNet/NSG issues | Pipeline stops. Fix and re-push. |
| Layer 1 | PostgreSQL fails | Pipeline stops. Layer 0 intact. |
| Layer 2 | AKS fails | Pipeline stops. Data layer intact. |
| Layer 3 | Istio/ArgoCD fails | Retry stage or kubectl delete and re-run. |
| Layer 4 | Service fails | ArgoCD auto-retries. Manual sync if needed. |

## Rollback Strategy

1. **Application rollback:** ArgoCD UI → Select service → Rollback
2. **Platform rollback:** Re-run pipeline from Layer 3 with previous commit
3. **Infrastructure rollback:**
   ```bash
   git revert <commit>
   git push origin infra/staging
   ```

## Notifications

- Pipeline success/failure → Teams/Slack webhook
- ArgoCD sync failures → Alertmanager → PagerDuty (prod only)

## Idempotency

All layers are idempotent:
- Terraform handles infrastructure drift detection
- ArgoCD handles Kubernetes drift detection
- Safe to re-run any stage

## Implementation Checklist

- [ ] Create `infra/staging` and `infra/prod` branches
- [ ] Create layer-based Terraform configurations
- [ ] Create `infra-provisioning.yml` pipeline
- [ ] Create ArgoCD App-of-Apps manifest
- [ ] Create all 15 ArgoCD application manifests
- [ ] Update K8s overlays for all 13 services
- [ ] Create pipeline templates and scripts
- [ ] Test on staging environment
- [ ] Document runbook updates
