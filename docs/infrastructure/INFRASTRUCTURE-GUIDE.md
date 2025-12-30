# NexusGames Platform Infrastructure Guide

Complete infrastructure documentation for the NexusGames iGaming Platform covering Kubernetes, Terraform, CI/CD, and API Gateway configurations.

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Kubernetes Deployment](#kubernetes-deployment)
3. [Terraform Layers](#terraform-layers)
4. [Kong API Gateway](#kong-api-gateway)
5. [CI/CD Pipelines](#cicd-pipelines)
6. [Environment Configuration](#environment-configuration)

## Architecture Overview

```mermaid
graph TB
    subgraph "Layer 3: Platform"
        L3A[Monitoring & Logging]
        L3B[Secrets Management]
        L3C[Backup & DR]
    end

    subgraph "Layer 2: Compute"
        L2A[AKS Cluster]
        L2B[Node Pools]
        L2C[Container Registry]
    end

    subgraph "Layer 1: Data"
        L1A[PostgreSQL]
        L1B[Redis Cache]
        L1C[Storage Accounts]
    end

    subgraph "Layer 0: Foundation"
        L0A[Virtual Network]
        L0B[Resource Groups]
        L0C[Key Vault]
    end

    L3A --> L2A
    L3B --> L2A
    L2A --> L1A
    L2A --> L1B
    L2B --> L0A
    L1A --> L0A
```

## Kubernetes Deployment

### Helm Charts Structure

```
infrastructure/helm/
├── affiliator-app/         # Affiliator portal application
├── frontend-app/           # Multi-tenant frontend (Player, Admin, Partner)
├── kong-gateway/           # API Gateway with 216 endpoints
├── ingress/                # NGINX ingress controller
├── nexusgames-service/     # Backend microservices template
├── shared-config/          # Shared ConfigMaps and secrets
├── tenant-domains/         # Multi-tenant domain configurations
└── services/
    ├── kafka/              # Message broker
    └── redis/              # Caching layer
```

**Key Features:**
- Template-based deployment for 14 microservices
- Multi-tenant support with isolated namespaces
- Environment-specific value overrides (staging/production)
- Auto-scaling with HPA (1-5 replicas)

### ArgoCD ApplicationSets

ArgoCD manages GitOps deployment with three ApplicationSets:

#### 1. nexusgames-services
Deploys 14 backend microservices:
- auth-service, gammatrix-core, money-matrix
- bonus-engine, casino-engine components
- compliance-engine, notification-gateway
- white-label-engine, partner-matrix

**Sync Waves:**
- Wave 1: Core services (auth-service)
- Wave 2: Business logic (gammatrix-core, money-matrix)
- Wave 3: Integrations (bonus-engine, casino components)
- Wave 4: Support services (notifications, compliance)

#### 2. frontend-apps
Deploys three portal frontends:
- Player Portal (Next.js 14)
- Admin Portal (Next.js 14)
- Affiliator Portal (Next.js 14)

**Multi-tenant Support:**
- Tenant-specific subdomains
- Environment-based configurations
- Shared base images with tenant overlays

#### 3. nexusgames-infra
Infrastructure components:
- Kong Gateway
- External Secrets Operator
- Shared ConfigMaps
- Network policies

### Service Configurations

**Resource Limits (Production):**
```yaml
Core Services (gammatrix-core, money-matrix):
  CPU: 1000m, Memory: 1Gi

Standard Services (auth, bonus-engine):
  CPU: 500m, Memory: 512Mi

Lightweight Services (notifications):
  CPU: 200m, Memory: 256Mi

Frontend Applications:
  CPU: 200m, Memory: 256Mi
```

## Terraform Layers

Infrastructure deployed in four dependent layers:

### Layer 0: Foundation

**Purpose:** Networking and base security

```mermaid
graph LR
    A[Resource Group] --> B[Virtual Network]
    B --> C[Subnets]
    C --> D[Key Vault]
    C --> E[NSGs]
```

**Components:**
- Resource Group: `nexusgames-{env}-rg`
- VNet: 10.1.0.0/16 (staging), 10.0.0.0/16 (production)
- Subnets:
  - AKS: 10.1.1.0/24
  - Database: 10.1.2.0/24
  - Private Endpoints: 10.1.3.0/24
  - Bastion: 10.1.4.0/27
- Key Vault for secrets management
- Network Security Groups

**Deployment:**
```bash
cd infrastructure/terraform/layers/layer0-foundation
terraform init
terraform apply -var-file=../../environments/staging/terraform.tfvars
```

### Layer 1: Data

**Purpose:** Persistent data stores

**Components:**
- PostgreSQL Flexible Server (B_Standard_B1ms staging, GP 4vCore production)
- Databases: authservice, gammatrix, moneymatrix, bonusengine, casinoengine
- Redis Cache (Basic 1GB staging, Standard 6GB production)
- Storage Accounts (LRS staging, ZRS production)
- Backup vaults with 7-day retention (staging), 30-day (production)

**High Availability (Production):**
- PostgreSQL: Zone-redundant with read replicas
- Redis: Standard tier with persistence
- Storage: Zone-redundant with geo-replication

**Deployment:**
```bash
cd infrastructure/terraform/layers/layer1-data
terraform init
terraform apply -var-file=../../environments/staging/terraform.tfvars
```

### Layer 2: Compute

**Purpose:** Kubernetes cluster and container registry

**Components:**
- AKS Cluster:
  - System Node Pool: 1-3 nodes (Standard_B2ats_v2 staging, Standard_D4s_v5 production)
  - User Node Pool: 1-5 nodes with autoscaling
  - Kubernetes Version: 1.33 (default/LTS)
- Azure Container Registry (Basic staging, Premium production)
- Load Balancers (Standard SKU)
- Managed Identities for pod authentication

**Network Configuration:**
- Network Plugin: Azure CNI
- Network Policy: Azure
- Service CIDR: 172.16.0.0/16
- DNS Service IP: 172.16.0.10

**Deployment:**
```bash
cd infrastructure/terraform/layers/layer2-compute
terraform init
terraform apply -var-file=../../environments/staging/terraform.tfvars
```

### Layer 3: Platform

**Purpose:** Monitoring, security, and operational tools

**Components:**
- Log Analytics Workspace (30-day retention staging, 90-day production)
- Application Insights (50% sampling staging, 100% production)
- Azure Monitor Alerts:
  - CPU > 80% (warning), > 95% (critical)
  - Memory > 85% (warning), > 95% (critical)
  - Pod failures, database connection limits
- External Secrets Operator integration
- Backup policies and disaster recovery

**Deployment:**
```bash
cd infrastructure/terraform/layers/layer3-platform
terraform init
terraform apply -var-file=../../environments/staging/terraform.tfvars
```

### Layer Dependencies

```mermaid
graph TD
    L0[Layer 0: Foundation] --> L1[Layer 1: Data]
    L0 --> L2[Layer 2: Compute]
    L1 --> L3[Layer 3: Platform]
    L2 --> L3

    L0 -.->|VNet ID| L1
    L0 -.->|Subnet IDs| L2
    L1 -.->|Database Endpoints| L3
    L2 -.->|AKS Cluster ID| L3
```

## Kong API Gateway

### Architecture

Kong operates in **DB-less mode** with declarative configuration:

- 52 routes covering 216 endpoints
- 9 backend microservices
- 3 global plugins (rate-limiting, correlation-id, prometheus)

### Route Configurations

**By Frontend:**

| Frontend | Routes | Endpoints | Sync Wave |
|----------|--------|-----------|-----------|
| Admin Portal | 18 | 103 | 4 |
| Player Portal | 22 | 76 | 4 |
| Affiliator Portal | 10 | 37 | 4 |

**Sample Routes:**
```yaml
# Player Authentication
- name: player-auth-login
  paths: ["/api/v1/auth/login"]
  service: auth-service
  plugins: [rate-limiting]

# Game Catalog
- name: player-games-list
  paths: ["/api/v1/games"]
  service: gammatrix-core
  plugins: [rate-limiting, correlation-id]
```

### Authentication Plugins

**JWT Authentication:**
- Issuer validation
- Token expiration checks
- Role-based access control

**Rate Limiting:**
- Staging: 1000 req/min per IP
- Production: 100 req/min per IP
- Redis-backed for distributed rate limiting (production)

### Monitoring

**Prometheus Metrics:**
- Exposed on admin port `:8001/metrics`
- Request latency histograms
- Backend upstream health
- Rate limit enforcement counters

## CI/CD Pipelines

### Deployment Flow

```mermaid
graph TD
    A[Git Push] --> B{Branch?}
    B -->|develop| C[Build & Test]
    B -->|staging| D[Build & Test]
    B -->|main| E[Build & Test]

    C --> F[Security Scan]
    D --> G[Security Scan]
    E --> H[Security Scan]

    F --> Z[Done]
    G --> I[Deploy Staging]
    H --> J[Terraform Plan]

    I --> K[Integration Tests]
    J --> L{Manual Approval?}

    L -->|Approved| M[Deploy Production]
    L -->|Rejected| Z

    M --> N[Smoke Tests]
    N --> O{Tests Pass?}

    O -->|Yes| P[Complete]
    O -->|No| Q[Auto Rollback]
```

### Pipeline Stages

#### Stage 1: Build & Test (7-10 minutes)
- Parallel build of 14 microservices
- Unit tests with 80% coverage requirement
- Docker multi-stage builds
- Push images to ACR with semantic tags

#### Stage 2: Security Scanning (5-8 minutes)
- SAST: SonarQube, npm audit
- Container: Trivy vulnerability scanner
- IaC: Checkov for Terraform/K8s manifests
- Secrets: Gitleaks detection

#### Stage 3: Terraform Plan (Always Runs)
- Generate infrastructure change plan
- Review state changes
- Output validation

#### Stage 4: Deploy Staging (Auto on staging branch)
1. Start AKS cluster if stopped
2. Deploy in order: ConfigMaps → Data → Messaging → Services → Gateway
3. Wait for rollout (5-minute timeout per service)
4. Health checks on all endpoints
5. Integration test suite execution

#### Stage 5: Deploy Production (Manual Approval)
1. **Approval Gate:** CTO + DevOps Lead (72h timeout)
2. Pre-production validation
3. Backup current state
4. Rolling deployment (25% surge, 0% unavailable)
5. Post-deployment smoke tests
6. Notifications to Teams/Slack

#### Stage 6: Rollback (Manual or Auto)
- Triggered on deployment failure or manual request
- Confirmation approval (1h timeout)
- Execute `kubectl rollout undo`
- Verify rollback success
- Generate incident report

### Cost Optimization Features

**Staging Cluster Auto-Stop:**
```powershell
# Stop after successful deployment
./scripts/stop-staging.ps1 -ResourceGroup nexusgames-staging-rg

# Auto-start on next deployment
./scripts/start-staging.ps1 -ResourceGroup nexusgames-staging-rg
```

**Estimated Savings:**
- VM compute: 100% saved when stopped
- Running 24/7: ~$150-200/month
- With nightly shutdown: ~$100-130/month
- Weekend + night shutdown: ~$80-100/month

## Environment Configuration

### Staging vs Production

| Component | Staging | Production |
|-----------|---------|------------|
| **AKS** | Free tier, 1 system + 1-2 user nodes | Standard tier, 3 system + 3-10 user nodes |
| **PostgreSQL** | B_Standard_B1ms (1 vCore, 2GB) | GP_Standard_D4s_v3 (4 vCore, 16GB) |
| **Storage** | LRS (local redundancy) | ZRS (zone redundancy) + geo-replication |
| **Monitoring** | 30-day retention, 50% sampling | 90-day retention, 100% sampling |
| **Backups** | 7-day retention | 30-day retention |
| **Kong** | 1 replica, 1000 req/min | 3+ replicas, 100 req/min + Redis |
| **Auto-scaling** | 1-2 replicas | 3-5 replicas |
| **High Availability** | Single-zone | Multi-zone with failover |

### Environment Variables

**Common Variables:**
```bash
# Azure Configuration
SUBSCRIPTION_ID=<azure-subscription-id>
TENANT_ID=<azure-tenant-id>
LOCATION=eastus

# Project Configuration
PROJECT_NAME=nexusgames
ENVIRONMENT=staging|production

# Network Configuration
VNET_ADDRESS_SPACE=10.1.0.0/16  # staging
                   10.0.0.0/16  # production
```

**Staging-Specific:**
```bash
AKS_SKU_TIER=Free
POSTGRES_SKU=B_Standard_B1ms
ENABLE_COST_OPTIMIZATION=true
LOG_RETENTION_DAYS=30
```

**Production-Specific:**
```bash
AKS_SKU_TIER=Standard
POSTGRES_SKU=GP_Standard_D4s_v3
ENABLE_HA=true
ENABLE_GEO_REPLICATION=true
LOG_RETENTION_DAYS=90
```

## Quick Start

### Prerequisites
```bash
# Install required tools
choco install terraform azure-cli kubernetes-cli kubectl helm

# Login to Azure
az login
az account set --subscription <subscription-id>
```

### Deployment Sequence

**1. Deploy Infrastructure Layers:**
```bash
# Layer 0: Foundation
cd infrastructure/terraform/layers/layer0-foundation
terraform init && terraform apply

# Layer 1: Data
cd ../layer1-data
terraform init && terraform apply

# Layer 2: Compute
cd ../layer2-compute
terraform init && terraform apply

# Layer 3: Platform
cd ../layer3-platform
terraform init && terraform apply
```

**2. Connect to AKS:**
```bash
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks
```

**3. Deploy Applications via ArgoCD:**
```bash
# Install ArgoCD
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Deploy ApplicationSets
kubectl apply -f infrastructure/argocd/app-of-apps.yaml
```

**4. Verify Deployment:**
```bash
# Check all pods
kubectl get pods --all-namespaces

# Verify services
kubectl get svc -n applications

# Test Kong Gateway
kubectl port-forward -n applications svc/kong-gateway-kong-proxy 8000:8000
curl http://localhost:8000/api/v1/health
```

## Monitoring and Operations

### Access Dashboards
- Azure Portal: [portal.azure.com](https://portal.azure.com)
- ArgoCD UI: Port-forward or ingress at `argocd.<domain>`
- Kong Admin API: Port 8001 (internal only)
- Grafana: Available via monitoring stack

### Health Checks
```bash
# Check AKS cluster
az aks show -g nexusgames-staging-rg -n nexusgames-staging-aks

# Verify Kong health
kubectl exec -n applications deployment/kong-gateway-kong -- kong health

# Check database connectivity
psql "host=<fqdn> port=5432 dbname=gammatrix user=nexusadmin sslmode=require"
```

### Troubleshooting

**Common Issues:**
1. Pod ImagePullBackOff → Verify ACR access and image tags
2. Kong 404 errors → Check route configuration and backend service health
3. Database connection failures → Verify firewall rules and credentials
4. High costs → Enable AKS auto-stop for staging environments

## Additional Resources

- [Terraform Modules Documentation](../../infrastructure/terraform/modules/)
- [Helm Charts README](../../infrastructure/helm/)
- [Kong Gateway Guide](../../infrastructure/helm/kong-gateway/README.md)
- [Pipeline Documentation](../../infrastructure/pipelines/README.md)
- [Disaster Recovery Plan](../../infrastructure/docs/DISASTER-RECOVERY.md)

## Support

For infrastructure issues:
- DevOps Team: devops@nexusgames.com
- Runbook: [infrastructure/docs/RUNBOOK.md](../../infrastructure/docs/RUNBOOK.md)
- Troubleshooting: [infrastructure/docs/TROUBLESHOOTING.md](../../infrastructure/docs/TROUBLESHOOTING.md)
