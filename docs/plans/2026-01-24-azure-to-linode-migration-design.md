# Azure to Linode Migration Design

**Date:** 2026-01-24
**Status:** Draft
**Author:** Platform Team

---

## Executive Summary

Migrate NexusGames Platform production environment from Azure to Linode to achieve ~87% cost reduction (~$3,500/month → ~$400/month) while maintaining service reliability.

### Key Decisions

| Aspect | Decision |
|--------|----------|
| **Scope** | Production only (staging remains on Azure) |
| **Timeline** | 2-4 weeks (urgent) |
| **Kubernetes** | LKE 3x Dedicated 8GB ($216/mo) |
| **Database** | Linode Managed PostgreSQL HA 4GB ($143/mo) |
| **Cache** | Redis in-cluster (Bitnami Helm) |
| **Ingress** | Kong Gateway (unchanged) |
| **Secrets** | Sealed Secrets (replacing Azure Key Vault) |
| **Monitoring** | Grafana Cloud |
| **CI/CD** | Azure Pipelines + ACR (unchanged) |
| **Infra Provisioning** | Terraform Cloud |
| **CDN/DNS** | Cloudflare (unchanged) |

---

## Target Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Cloudflare                                │
│                   (CDN, DDoS, DNS - unchanged)                   │
└─────────────────────────────┬───────────────────────────────────┘
                              │ HTTPS
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Linode NodeBalancer                           │
│                      ($10/month)                                 │
└─────────────────────────────┬───────────────────────────────────┘
                              │
┌─────────────────────────────▼───────────────────────────────────┐
│                    LKE Cluster (3-8 nodes)                       │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Kong Gateway │  │ Applications │  │ ArgoCD       │          │
│  │ (Ingress)    │  │ (15+ svcs)   │  │ (GitOps)     │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Redis        │  │ Sealed       │  │ Cert-Manager │          │
│  │ (Bitnami HA) │  │ Secrets      │  │ (Let's Enc.) │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
         │                                    │
         ▼                                    ▼
┌─────────────────┐                 ┌─────────────────┐
│ Linode Managed  │                 │ Linode Object   │
│ PostgreSQL HA   │                 │ Storage         │
│ (4GB, 2 nodes)  │                 │ (Backups/Assets)│
└─────────────────┘                 └─────────────────┘
```

---

## Cost Comparison

### Current Azure Production: ~$3,500/month

| Component | Azure Cost | Linode Cost | Savings |
|-----------|------------|-------------|---------|
| Kubernetes (AKS 5x D8s_v3) | ~$1,200 | LKE 3x Dedicated 8GB = $216 | $984 |
| PostgreSQL (GP D8s_v3, 512GB) | ~$600 | Managed DB 4GB HA = $143 | $457 |
| Redis Premium | ~$400 | In-cluster (included) | $400 |
| Load Balancer | ~$150 | NodeBalancer = $10 | $140 |
| Key Vault | ~$50 | Sealed Secrets = $0 | $50 |
| Container Registry | ~$50 | Keep ACR = $50 | $0 |
| Storage | ~$150 | Object Storage = $20 | $130 |
| Monitoring | ~$400 | Grafana Cloud = $50 | $350 |
| NAT Gateway | ~$100 | Included | $100 |
| Bastion/Jumpbox | ~$100 | SSH via console = $0 | $100 |
| DDoS Protection | ~$300 | Cloudflare (unchanged) | $0 |
| **Total** | **~$3,500** | **~$489** | **~$3,011** |

**Monthly Savings: ~$3,000 (87% reduction)**

---

## Terraform Infrastructure

### Directory Structure

```
infrastructure/terraform/linode/
├── main.tf                 # Root module
├── providers.tf            # Linode provider config
├── variables.tf            # Input variables
├── outputs.tf              # Cluster endpoints, DB connection
├── versions.tf             # Provider versions
├── production.tfvars       # Production values
├── modules/
│   ├── lke/                # LKE cluster
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── outputs.tf
│   ├── database/           # Managed PostgreSQL
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── outputs.tf
│   └── object-storage/     # Buckets for backups/assets
│       ├── main.tf
│       ├── variables.tf
│       └── outputs.tf
└── scripts/
    └── setup-kubeconfig.sh # Get LKE kubeconfig
```

### Terraform Resources

| Resource | Linode Provider | Purpose |
|----------|-----------------|---------|
| `linode_lke_cluster` | LKE cluster | Kubernetes control plane + nodes |
| `linode_database_postgresql` | Managed DB | PostgreSQL HA cluster |
| `linode_object_storage_bucket` | Object Storage | Backups, assets |
| `linode_object_storage_key` | Access keys | S3-compatible credentials |
| `linode_firewall` | Cloud Firewall | Restrict access to nodes |

### Terraform Cloud Configuration

```
Terraform Cloud (app.terraform.io)
├── Organization: nexusgames
└── Workspaces:
    └── nexusgames-linode-prod
        ├── VCS Branch: prod (only triggers on prod)
        ├── Working Directory: infrastructure/terraform/linode
        ├── Auto-apply: false (manual approval required)
        ├── Variables:
        │   ├── LINODE_TOKEN (sensitive)
        │   └── TF_VAR_* (environment specific)
        └── State: managed by Terraform Cloud
```

### CI/CD Workflow

```
Developer pushes to fix/migration
         │
         ▼
Create PR → dev branch
         │
         ▼
(No TF Cloud trigger - dev is Azure staging)
         │
         ▼
Merge dev → prod branch
         │
         ▼
Terraform Cloud detects change (prod branch only)
         │
         ▼
Runs terraform plan
         │
         ▼
Manual approval in TF Cloud UI
         │
         ▼
terraform apply → Linode infrastructure
```

### Branch Strategy

| Branch | Environment | Infra Provider | Trigger |
|--------|-------------|----------------|---------|
| `dev` | Staging | Azure (existing) | Azure Pipelines |
| `prod` | Production | Linode (new) | Terraform Cloud |

---

## Migration Timeline (2-4 Weeks)

```
Week 1                    Week 2                    Week 3                    Week 4
├─────────────────────────┼─────────────────────────┼─────────────────────────┼──────────────┐
│ PHASE 1: SETUP          │ PHASE 2: DEPLOY         │ PHASE 3: DATA           │ PHASE 4:     │
│                         │                         │                         │ CUTOVER      │
│ □ Provision LKE         │ □ Deploy Kong           │ □ Test DB connectivity  │ □ Maintenance│
│ □ Setup networking      │ □ Deploy ArgoCD         │ □ Sync PostgreSQL       │   window     │
│ □ Provision Managed DB  │ □ Deploy all services   │ □ Validate data         │ □ DNS switch │
│ □ Setup Object Storage  │ □ Configure secrets     │ □ Test failover         │ □ Smoke test │
│ □ Install Sealed Secrets│ □ Setup Grafana Cloud   │ □ Load testing          │ □ Monitor    │
│ □ Setup cert-manager    │ □ Validate deployments  │ □ Final UAT             │ □ Rollback?  │
└─────────────────────────┴─────────────────────────┴─────────────────────────┴──────────────┘
```

### Phase 1: Infrastructure Setup (Days 1-5)

| Task | Duration | Details |
|------|----------|---------|
| Setup Terraform Cloud workspace | 2 hours | Connect VCS, configure variables |
| Provision LKE cluster | 1 hour | 3x Dedicated 8GB, K8s 1.29 |
| Provision Managed PostgreSQL | 1 hour | 4GB HA, 2 nodes |
| Setup Object Storage | 30 min | Buckets for backups/assets |
| Install core components | 1 day | cert-manager, sealed-secrets, ArgoCD |
| Configure Cloudflare | 2 hours | Add Linode origin (inactive) |
| Setup Grafana Cloud | 2 hours | Connect to LKE |

### Phase 2: Application Deployment (Days 6-10)

| Task | Duration | Details |
|------|----------|---------|
| Adapt Helm charts | 1 day | Update storage class, ingress annotations |
| Configure Sealed Secrets | 4 hours | Encrypt all secrets, commit to repo |
| Deploy Kong Gateway | 2 hours | Ingress controller + plugins |
| Deploy all 15+ services | 1 day | Via ArgoCD sync |
| Configure Redis (in-cluster) | 2 hours | Bitnami Helm chart with HA |
| Validate service connectivity | 1 day | Internal testing |

### Phase 3: Data Migration (Days 11-14)

| Task | Duration | Details |
|------|----------|---------|
| Create PostgreSQL dump from Azure | 2-4 hours | `pg_dump` with compression |
| Transfer dump to Linode | 2-4 hours | Direct transfer or via Object Storage |
| Restore to Linode Managed DB | 2-4 hours | `pg_restore` with parallel jobs |
| Validate data integrity | 4 hours | Row counts, checksums, sample queries |
| Test application connectivity | 4 hours | Point test services to Linode DB |
| Load testing on Linode | 1 day | Validate performance |
| Final UAT | 1 day | Business team validation |

### Phase 4: Production Cutover (Day 15-16)

**Maintenance Window (2-4 hours):**

```
T-24h    Announce maintenance window to users
T-2h     Final data sync validation
T-0      START MAINTENANCE WINDOW
         ├── Enable maintenance page (Cloudflare)
         ├── Stop writes to Azure PostgreSQL
         ├── Final pg_dump (delta)
         ├── Restore delta to Linode
         ├── Validate data integrity
         ├── Update Cloudflare DNS → Linode NodeBalancer
         ├── Clear Cloudflare cache
         ├── Smoke tests (critical paths)
         └── END MAINTENANCE WINDOW
T+1h     Monitor error rates, latency
T+24h    Declare migration complete
T+7d     Decommission Azure resources
```

---

## Technical Changes

### Configuration Updates

| Component | Current (Azure) | New (Linode) | Changes |
|-----------|-----------------|--------------|---------|
| Ingress | Kong on AKS | Kong on LKE | Update LB annotations |
| Secrets | Azure Key Vault CSI | Sealed Secrets | Replace SecretProviderClass |
| Storage Class | managed-csi | linode-block-storage-retain | Update PVC storageClassName |
| Database URL | Azure PostgreSQL | Linode Managed DB | Update connection strings |
| Redis | Azure Redis | In-cluster Redis | Update to redis.redis.svc |
| Container Registry | ACR | ACR (unchanged) | No change |

### Files to Modify

```
infrastructure/
├── argocd/
│   ├── applicationsets/
│   │   └── nexusgames-services.yaml    # Update target cluster
│   └── environments/
│       └── prod-linode/                 # NEW: Linode-specific configs
│           ├── shared-config.yaml       # DB/Redis endpoints
│           ├── kong-gateway.yaml        # NodeBalancer annotations
│           └── sealed-secrets/          # Encrypted secrets
├── helm/
│   └── */values-linode.yaml             # NEW: Linode value overrides
└── k8s/
    └── overlays/
        └── linode-prod/                  # Kustomize overlay for Linode
```

### Kong Service Configuration

```yaml
service:
  type: LoadBalancer
  annotations:
    service.beta.kubernetes.io/linode-loadbalancer-throttle: "5"
    service.beta.kubernetes.io/linode-loadbalancer-proxy-protocol: "v2"
```

### StorageClass for PVCs

```yaml
storageClassName: linode-block-storage-retain
```

---

## Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Data migration takes longer than 4 hours | Medium | High | Pre-test with production clone; use parallel pg_restore |
| Application performance differs on Linode | Medium | Medium | Load test before cutover; keep Azure as fallback 7 days |
| Secrets migration error | Medium | High | Automated validation script; test all services pre-cutover |
| Redis in-cluster instability | Low | Medium | Use Bitnami HA chart with persistence |
| ACR pull failures from Linode | Low | High | Pre-pull all images; test ACR connectivity |

### Rollback Plan

| Trigger | Action |
|---------|--------|
| Error rate > 5% post-cutover | Revert Cloudflare DNS to Azure (5 min) |
| Database issues | Failback to Azure PostgreSQL (still running) |
| Critical bug discovered | Keep Azure running for 7 days as fallback |

**Cloudflare DNS TTL:** Set to 60 seconds before cutover for fast rollback.

---

## Pre-Cutover Checklist

```
□ Terraform Cloud workspace configured
□ LKE cluster provisioned and healthy
□ Managed PostgreSQL provisioned and accessible
□ All 15+ services deployed and healthy on Linode
□ Kong routing verified for all endpoints
□ Sealed Secrets decrypting correctly
□ Redis cluster operational with persistence
□ PostgreSQL connection tested from all services
□ Grafana Cloud receiving metrics
□ Load test passed (match Azure baseline)
□ Cloudflare origin configured (inactive)
□ Rollback DNS entry prepared
□ On-call team briefed
□ Maintenance window announced
```

---

## Deliverables

1. `infrastructure/terraform/linode/` - LKE + Managed DB provisioning
2. `infrastructure/argocd/environments/prod-linode/` - Linode-specific configs
3. `infrastructure/helm/*/values-linode.yaml` - Service overrides
4. `infrastructure/k8s/overlays/linode-prod/` - Kustomize overlay
5. `scripts/migration/` - Data migration and validation scripts

---

## Monitoring During Cutover

| Metric | Threshold | Action |
|--------|-----------|--------|
| Error rate | > 5% | Rollback to Azure |
| P95 latency | > 500ms (sustained 5 min) | Investigate, consider rollback |
| Pod restarts | > 3 any service | Investigate before proceeding |
| Database connections | > 80% pool | Scale DB or investigate leaks |

---

**Document Version:** 1.0
**Last Updated:** 2026-01-24
**Review Cycle:** Weekly during migration
