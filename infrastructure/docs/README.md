# NexusGames Platform Infrastructure

## Overview

The NexusGames Platform is a production-grade iGaming infrastructure built on Azure Kubernetes Service (AKS), designed for high availability, scalability, and regulatory compliance. This documentation provides comprehensive guidance for deploying, operating, and maintaining the platform infrastructure.

## Documentation Index

| Document | Description |
|----------|-------------|
| [Architecture](./ARCHITECTURE.md) | System design, network topology, components |
| [Runbook](./RUNBOOK.md) | Day-to-day operational procedures |
| [Troubleshooting](./TROUBLESHOOTING.md) | Common issues and resolutions |
| [Secret Rotation](./SECRET-ROTATION.md) | Security credential management |
| [Disaster Recovery](./DISASTER-RECOVERY.md) | Backup and recovery procedures |
| [Cost Optimization](./COST-OPTIMIZATION.md) | Cost management strategies |
| [Migration Guide](./MIGRATION-NGINX-KONG.md) | NGINX to Kong migration |
| [Tenant Onboarding](./tenant-onboarding.md) | New tenant setup procedures |
| [Frontend Operations](./frontend-operations.md) | Frontend deployment operations |
| [_archive/](./_archive/) | Historical implementation plans |

## Environment Matrix

| Environment | Purpose | Region | Access Method | Cost Profile |
|-------------|---------|--------|---------------|--------------|
| **Development** | Local development | Local workstations | Direct kubectl | Minimal (local resources) |
| **Staging** | QA, integration testing | East US | Azure Bastion | Cost-optimized (can be stopped) |
| **Production** | Live traffic | Southeast Asia | Azure Bastion + Private AKS | High-availability, geo-redundant |

## Prerequisites

Before working with the NexusGames infrastructure, ensure you have the following tools installed and configured:

### Required Tools

1. **Azure CLI** (v2.50.0+)
   ```bash
   # Install
   curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

   # Login
   az login

   # Set subscription
   az account set --subscription "NexusGames Production"
   ```

2. **Terraform** (v1.5.0+)
   ```bash
   # Install via tfenv (recommended)
   brew install tfenv
   tfenv install 1.5.7
   tfenv use 1.5.7

   # Verify
   terraform --version
   ```

3. **kubectl** (v1.28.0+)
   ```bash
   # Install
   az aks install-cli

   # Get credentials
   az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

   # Verify
   kubectl version --client
   kubectl get nodes
   ```

4. **Helm** (v3.12.0+)
   ```bash
   # Install
   curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

   # Verify
   helm version
   ```

5. **kustomize** (v5.0.0+)
   ```bash
   # Install
   brew install kustomize

   # Verify
   kustomize version
   ```

### Optional Tools

- **k9s** - Terminal-based Kubernetes UI
- **kubectx/kubens** - Context and namespace switching
- **ArgoCD CLI** - GitOps deployment management
- **Trivy** - Container security scanning

## Directory Structure

```
infrastructure/
├── docs/                           # This documentation
│   ├── README.md                   # Overview and quick start (you are here)
│   ├── ARCHITECTURE.md             # System architecture and design
│   ├── RUNBOOK.md                  # Operational procedures
│   ├── TROUBLESHOOTING.md          # Issue resolution guide
│   ├── SECRET-ROTATION.md          # Secret management procedures
│   ├── DISASTER-RECOVERY.md        # DR and backup procedures
│   ├── COST-OPTIMIZATION.md        # Cost management strategies
│   ├── MIGRATION-NGINX-KONG.md     # Migration guide
│   ├── tenant-onboarding.md        # Tenant setup
│   ├── frontend-operations.md      # Frontend ops
│   └── _archive/                   # Historical plans
│
├── terraform/                      # Infrastructure as Code
│   ├── modules/                    # Reusable Terraform modules
│   │   ├── aks/                    # Azure Kubernetes Service
│   │   ├── networking/             # VNet, subnets, NSGs
│   │   ├── postgresql/             # Azure PostgreSQL Flexible Server
│   │   ├── storage/                # Azure Storage Account
│   │   ├── acr/                    # Azure Container Registry
│   │   ├── key-vault/              # Azure Key Vault
│   │   ├── monitoring/             # Log Analytics, Application Insights
│   │   └── bastion/                # Azure Bastion for secure access
│   │
│   ├── environments/               # Environment-specific configurations
│   │   ├── staging/                # Staging environment
│   │   └── production/             # Production environment (planned)
│   │
│   └── shared/                     # Shared resources across environments
│
├── k8s/                            # Kubernetes manifests
│   ├── base/                       # Base Kustomize configurations
│   │   ├── agents/                 # Microservice deployments
│   │   ├── kafka/                  # Kafka messaging
│   │   └── redis/                  # Redis caching
│   │
│   └── overlays/                   # Environment overlays
│       ├── development/            # Local development configs
│       ├── staging/                # Staging overlays
│       └── production/             # Production overlays
│
├── helm/                           # Helm charts
│   ├── nexusgames-service/         # Generic service chart
│   └── services/                   # Service-specific values
│
├── argocd/                         # GitOps configurations
│   ├── applications/               # ArgoCD applications
│   ├── projects/                   # ArgoCD projects
│   └── install-argocd.yaml         # ArgoCD installation
│
├── pipelines/                      # CI/CD pipelines
│   ├── azure-pipelines.yml         # Main pipeline definition
│   ├── stages/                     # Pipeline stages
│   ├── templates/                  # Reusable templates
│   └── scripts/                    # Utility scripts
│
├── monitoring/                     # Monitoring configurations
│   └── grafana/                    # Grafana dashboards
│
├── istio/                          # Service mesh configuration
│   ├── gateways/                   # Istio ingress gateways
│   ├── virtual-services/           # Traffic routing
│   ├── destination-rules/          # Load balancing rules
│   └── policies/                   # Security policies
│
├── compliance/                     # Regulatory compliance
│   ├── gdpr/                       # GDPR implementations
│   └── pci-dss/                    # PCI-DSS configurations
│
├── vault/                          # HashiCorp Vault (secret management)
├── cloudflare/                     # Cloudflare CDN/DDoS protection
└── postgres/                       # Database management scripts
```

## Quick Start Guide

### 1. Initial Setup

```bash
# Clone the repository
git clone https://github.com/nexusgames/platform.git
cd platform/infrastructure

# Set up Azure credentials
az login

# Initialize Terraform (staging)
cd terraform/environments/staging
terraform init

# Review infrastructure plan
terraform plan
```

### 2. Deploy Staging Environment

```bash
# Apply Terraform configuration
terraform apply -auto-approve

# Configure kubectl
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify cluster access
kubectl get nodes

# Deploy base infrastructure
cd ../../../k8s/overlays/staging
kustomize build . | kubectl apply -f -

# Check deployment status
kubectl get pods -A
```

### 3. Deploy Services via ArgoCD

```bash
# Install ArgoCD
kubectl create namespace argocd
kubectl apply -n argocd -f ../../argocd/install-argocd.yaml

# Wait for ArgoCD to be ready
kubectl wait --for=condition=available --timeout=300s \
  deployment/argocd-server -n argocd

# Port forward ArgoCD UI
kubectl port-forward svc/argocd-server -n argocd 8080:443

# Get admin password
kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath="{.data.password}" | base64 -d

# Access UI at https://localhost:8080
# Username: admin
# Password: (from above command)
```

### 4. Verify Deployment

```bash
# Check all pods are running
kubectl get pods -A

# Check services
kubectl get svc -A

# Check ingress
kubectl get ingress -A

# View logs
kubectl logs -f deployment/gammatrix-core -n applications

# Run health checks
./infrastructure/pipelines/scripts/health-check.ps1 \
  -Environment staging \
  -ResourceGroup nexusgames-staging-rg \
  -ClusterName nexusgames-staging-aks
```

## Infrastructure Provisioning Pipeline

The NexusGames platform uses a GitOps-driven infrastructure provisioning pipeline with layered Terraform and ArgoCD App-of-Apps patterns.

### Branch Strategy

| Branch | Environment | Trigger | Approval Required |
|--------|-------------|---------|-------------------|
| `infra/staging` | Staging | Push to branch | No |
| `infra/prod` | Production | Push to branch | Yes (manual gate) |

### How to Trigger Provisioning

```bash
# Deploy to staging
git checkout infra/staging
git merge feature/your-changes
git push origin infra/staging

# Deploy to production (requires approval)
git checkout infra/prod
git merge infra/staging  # Always promote from staging
git push origin infra/prod
```

### Layer Structure

The infrastructure is provisioned in 4 sequential layers with dependencies:

| Layer | Name | Resources | Depends On |
|-------|------|-----------|------------|
| 0 | Foundation | Resource Group, VNet, Subnets, Key Vault, NSGs | None |
| 1 | Data | PostgreSQL, Storage Account, Private Endpoints | Layer 0 |
| 2 | Compute | AKS Cluster, ACR | Layer 0, 1 |
| 3 | Platform | Monitoring (Log Analytics, App Insights) | Layer 0, 2 |
| 4 | Applications | ArgoCD App-of-Apps (13 microservices in 5 waves) | Layer 3 |

### Pipeline Stages

1. **Validate** - Terraform validate and fmt check for all layers
2. **Production Approval** - Manual approval gate (prod only)
3. **Layer 0-3** - Sequential Terraform apply
4. **Layer 4** - ArgoCD App-of-Apps deployment
5. **Validation** - Health checks and smoke tests

### ArgoCD Sync Waves

Applications are deployed in ordered waves:

| Wave | Applications |
|------|-------------|
| 0 | Redis, Kafka (infrastructure) |
| 1 | auth-service, api-gateway (core) |
| 2 | gammatrix-core, money-matrix, data-hub (platform) |
| 3 | bonus-engine, casino-engine, partner-matrix, white-label-engine, odds-matrix (business) |
| 4 | notification-gateway, analytics-platform, compliance-engine (supporting) |

### Rollback Procedures

**Terraform Rollback:**
```bash
# Rollback to previous state
cd infrastructure/terraform/layers/<layer>
terraform plan -var-file="environments/<env>.tfvars" -target=<resource>
terraform apply

# Or restore from backup state
az storage blob download \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --name "<env>/<layer>.tfstate.backup" \
  --file tfstate.backup
```

**ArgoCD Rollback:**
```bash
# Rollback specific application
argocd app rollback <app-name> <revision>

# Or via kubectl
kubectl patch application <app-name> -n argocd \
  --type merge -p '{"spec":{"source":{"targetRevision":"<commit-sha>"}}}'
```

### Environment-Specific Configuration

Each layer has environment-specific tfvars:
- `infrastructure/terraform/layers/<layer>/environments/staging.tfvars`
- `infrastructure/terraform/layers/<layer>/environments/production.tfvars`

Key differences:

| Setting | Staging | Production |
|---------|---------|------------|
| AKS SKU | Free | Standard |
| AKS Node Size | Standard_B2als_v2 | Standard_D4s_v3 |
| PostgreSQL SKU | B_Standard_B1ms | GP_Standard_D4s_v3 |
| Private Endpoints | Disabled | Enabled |
| Geo-Replication | Disabled | Enabled |

### Monitoring Pipeline Runs

```bash
# View pipeline status in Azure DevOps
# Navigate to: Pipelines > infra-provisioning

# Check ArgoCD sync status
kubectl get applications -n argocd -o wide

# View application health
argocd app list
```

## Common Commands

### Kubectl Operations

```bash
# Switch context
kubectl config use-context nexusgames-staging-aks

# List all resources
kubectl get all -A

# Describe a pod
kubectl describe pod <pod-name> -n <namespace>

# Get pod logs
kubectl logs -f <pod-name> -n <namespace>

# Execute command in pod
kubectl exec -it <pod-name> -n <namespace> -- /bin/bash

# Port forward to service
kubectl port-forward svc/<service-name> 8080:8080 -n <namespace>

# Scale deployment
kubectl scale deployment/<deployment-name> --replicas=3 -n <namespace>
```

### Terraform Operations

```bash
# Format Terraform files
terraform fmt -recursive

# Validate configuration
terraform validate

# Plan changes
terraform plan -out=tfplan

# Apply changes
terraform apply tfplan

# Destroy infrastructure (use with caution)
terraform destroy

# Show current state
terraform show

# List resources
terraform state list
```

### Azure CLI Operations

```bash
# List resource groups
az group list --output table

# List AKS clusters
az aks list --output table

# Get AKS credentials
az aks get-credentials --resource-group <rg-name> --name <aks-name>

# Start/Stop AKS (staging only)
az aks stop --resource-group nexusgames-staging-rg --name nexusgames-staging-aks
az aks start --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

# View activity logs
az monitor activity-log list --resource-group <rg-name>

# Connect to database via Bastion
az network bastion rdp --name nexusgames-staging-bastion \
  --resource-group nexusgames-staging-rg \
  --target-resource-id <vm-id>
```

## Access Patterns

### Staging Environment

1. **AKS Cluster Access**
   - Via Azure Bastion (secure RDP/SSH to jump host)
   - Public API endpoint (authorized IP ranges)
   - Local kubectl (for developers with Azure AD credentials)

2. **Database Access**
   - Via Azure Bastion to jump host
   - Then connect to PostgreSQL private endpoint
   - No direct public access

3. **Monitoring**
   - Azure Portal (Log Analytics, Application Insights)
   - Grafana dashboards (via kubectl port-forward)
   - ArgoCD UI (via kubectl port-forward)

### Production Environment

1. **AKS Cluster Access**
   - Private cluster (no public API endpoint)
   - Via Azure Bastion only
   - Break-glass emergency access via local account (disabled by default)

2. **Database Access**
   - Via Azure Bastion to jump host
   - Private endpoints only
   - All connections TLS 1.2+ required

3. **Monitoring**
   - Azure Portal (with RBAC)
   - Grafana dashboards (internal only)
   - PagerDuty integration for alerts

## Security Considerations

### Authentication & Authorization

- **Azure AD Integration**: All human access via Azure AD
- **RBAC**: Role-based access control at both Azure and Kubernetes levels
- **Service Accounts**: Workload identity for pod-level access
- **API Keys**: Stored in Azure Key Vault, rotated every 90 days

### Network Security

- **Private Networking**: All resources in private subnets
- **NSGs**: Network Security Groups restrict traffic flows
- **Azure Firewall**: Egress traffic filtering (production)
- **DDoS Protection**: Azure DDoS Standard (production)

### Data Security

- **Encryption at Rest**: All storage encrypted with Azure-managed keys
- **Encryption in Transit**: TLS 1.2+ for all connections
- **Secrets Management**: Azure Key Vault with automatic rotation
- **Backup Encryption**: All backups encrypted

## Support and Escalation

### Internal Teams

- **Platform Team**: infrastructure@nexusgames.io
- **DevOps Team**: devops@nexusgames.io
- **Security Team**: security@nexusgames.io
- **On-Call**: PagerDuty rotation

### External Support

- **Azure Support**: Premier support contract
- **Emergency Hotline**: +1-800-XXX-XXXX (24/7)

## Change Management

All infrastructure changes follow this process:

1. **Design Review**: Architecture review with platform team
2. **Terraform Plan**: Review plan output in PR
3. **Peer Review**: At least 2 approvals required
4. **Staging Deployment**: Deploy and test in staging
5. **Production Approval**: Change advisory board approval
6. **Production Deployment**: Deploy during maintenance window
7. **Post-Deployment Validation**: Run smoke tests
8. **Rollback Plan**: Document rollback procedure before deployment

## Maintenance Windows

| Environment | Window | Duration | Frequency |
|-------------|--------|----------|-----------|
| Staging | Sunday 02:00-04:00 UTC | 2 hours | Weekly |
| Production | Sunday 03:00-05:00 SGT | 2 hours | Monthly |

## Next Steps

- Review the [Architecture Documentation](./ARCHITECTURE.md) to understand system design
- Familiarize yourself with the [Operations Runbook](./RUNBOOK.md)
- Bookmark the [Troubleshooting Guide](./TROUBLESHOOTING.md) for quick reference
- Set up your development environment following the prerequisites
- Join the #infrastructure Slack channel for support

## Contributing

When contributing to infrastructure:

1. Follow Terraform best practices
2. Use consistent naming conventions
3. Document all changes in PR descriptions
4. Include cost impact analysis for resource changes
5. Test in staging before production
6. Update this documentation for significant changes

## License

Copyright (c) 2025 NexusGames. All rights reserved.
