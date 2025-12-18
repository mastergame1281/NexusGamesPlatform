# NexusGames Azure DevOps CI/CD Pipeline

Comprehensive multi-stage CI/CD pipeline for the NexusGames iGaming platform with 14 microservices, featuring environment promotion, approval gates, security scanning, and cost optimization.

## Table of Contents

- [Overview](#overview)
- [Pipeline Architecture](#pipeline-architecture)
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
- [Pipeline Stages](#pipeline-stages)
- [Environment Configuration](#environment-configuration)
- [Usage Guide](#usage-guide)
- [Cost Optimization](#cost-optimization)
- [Security](#security)
- [Troubleshooting](#troubleshooting)

## Overview

This pipeline implements a production-ready GitOps workflow with:

- **Multi-stage deployment** - Build, test, security scan, deploy to staging, and production
- **Approval gates** - Manual approval required for production deployments
- **Security scanning** - SAST, container scanning, IaC scanning, secret detection
- **Cost optimization** - Automatic start/stop of staging AKS cluster
- **Rollback capability** - Automated rollback on failure with manual trigger option
- **Health checks** - Post-deployment verification and monitoring
- **Terraform integration** - Infrastructure as Code with plan/apply workflow

## Pipeline Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     TRIGGER (develop/staging/main)              │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 1: Build & Test                                           │
│  ├─ Build shared libraries                                      │
│  ├─ Build 14 microservices (parallel)                           │
│  ├─ Run unit tests + coverage                                   │
│  └─ Build & push Docker images to ACR                           │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 2: Security Scanning                                      │
│  ├─ SAST (SonarQube, npm audit, Snyk)                          │
│  ├─ Container scanning (Trivy, ACR Defender)                   │
│  ├─ IaC security (Checkov)                                      │
│  └─ Secret detection (Gitleaks)                                 │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 3: Terraform Plan (Always)                                │
│  └─ Generate infrastructure change plan                         │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ├─── [Manual Trigger] ───┐
                         │                         ▼
                         │         ┌──────────────────────────────┐
                         │         │ Terraform Apply (Optional)   │
                         │         │  └─ Apply infra changes      │
                         │         └──────────────────────────────┘
                         │
          [staging branch]│
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 4: Deploy to Staging (Auto)                               │
│  ├─ Start AKS cluster                                           │
│  ├─ Deploy with Kustomize                                       │
│  ├─ Wait for rollout                                            │
│  └─ Health checks                                               │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 5: Integration Tests                                      │
│  └─ Run API integration tests                                   │
└─────────────────────────────────────────────────────────────────┘

            [main branch]│
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 6: Deploy to Production                                   │
│  ├─ [APPROVAL GATE] CTO + DevOps Lead (72h timeout)            │
│  ├─ Pre-production checks                                       │
│  ├─ Backup current state                                        │
│  ├─ Rolling deployment                                          │
│  └─ Post-deployment validation                                  │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 7: Production Smoke Tests                                 │
│  └─ Critical path verification                                  │
└─────────────────────────────────────────────────────────────────┘

         [On Failure / Manual]
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Stage 8: Rollback (Manual Trigger)                              │
│  ├─ [APPROVAL] Confirm rollback (1h timeout)                   │
│  ├─ Rollback to previous revision                              │
│  ├─ Verify rollback status                                      │
│  └─ Post-rollback health checks                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Prerequisites

### Azure Resources

1. **Azure DevOps Organization** with project
2. **Azure Subscription** with permissions:
   - Contributor role on resource groups
   - AKS cluster admin access
   - ACR push/pull access

3. **Azure Resources**:
   - Azure Kubernetes Service (AKS) clusters (staging + production)
   - Azure Container Registry (ACR)
   - Azure Storage Account (Terraform state)
   - Virtual Network and subnets
   - Load Balancers

### Azure DevOps Service Connections

Create the following service connections in Azure DevOps:

1. **Azure Resource Manager** - `nexusgames-azure-connection`
   - Scope: Subscription
   - Authentication: Service Principal

2. **Docker Registry** - `nexusgames-acr-connection`
   - Registry type: Azure Container Registry
   - Registry: Your ACR instance

3. **Kubernetes** - `nexusgames-aks-connection`
   - Authentication: Azure Subscription
   - Clusters: staging and production

4. **SonarQube** (Optional) - `nexusgames-sonarqube`
5. **Snyk** (Optional) - `nexusgames-snyk`

### Variable Groups

Create variable groups in Azure DevOps Library:

#### 1. nexusgames-common
```yaml
acrName: nexusgamesacr
dockerRegistryServiceConnection: nexusgames-acr-connection
kubernetesServiceConnection: nexusgames-aks-connection
azureSubscription: nexusgames-azure-connection
TEAMS_WEBHOOK_URL: https://outlook.office.com/webhook/...  # Optional
```

#### 2. nexusgames-staging-secrets
```yaml
# Staging environment secrets
DATABASE_URL: postgresql://...
REDIS_URL: redis://...
KAFKA_BROKERS: kafka-staging:9092
JWT_SECRET: ****** (secret)
API_KEY: ****** (secret)
```

#### 3. nexusgames-prod-secrets
```yaml
# Production environment secrets
DATABASE_URL: postgresql://...
REDIS_URL: redis://...
KAFKA_BROKERS: kafka-prod:9092
JWT_SECRET: ****** (secret)
API_KEY: ****** (secret)
```

### Azure DevOps Environments

Create environments with approval gates:

#### 1. nexusgames-staging
- **Approvals**: None (automatic)
- **Branch Control**: staging branch only

#### 2. nexusgames-production
- **Approvals**: Required
  - Approvers: CTO + DevOps Lead (2 of 3)
  - Timeout: 72 hours
  - Instructions: "Review deployment changes and approve for production release"
- **Branch Control**: main branch only

#### 3. nexusgames-production-rollback
- **Approvals**: Required
  - Approvers: Any DevOps team member
  - Timeout: 1 hour
- **Branch Control**: All branches

#### 4. terraform-approval
- **Approvals**: Required
  - Approvers: DevOps Lead
  - Timeout: 24 hours

## Setup Instructions

### 1. Import Pipeline

1. Navigate to Azure DevOps Pipelines
2. Click "New Pipeline"
3. Select repository source
4. Choose "Existing Azure Pipelines YAML file"
5. Select branch and path: `infrastructure/pipelines/azure-pipelines.yml`
6. Review and create

### 2. Configure Pipeline Variables

Update variables in `azure-pipelines.yml`:

```yaml
variables:
  acrName: 'your-acr-name'  # Update with your ACR name
  aksResourceGroup: 'your-rg-name'  # Update with your resource group
  aksClusterName: 'your-aks-cluster'  # Update with your cluster name
```

### 3. Set Up Branch Policies

Configure branch policies for `main` and `staging`:

```yaml
# Branch: main
- Require pull request reviews (minimum 2)
- Require status checks (build must pass)
- Block force push
- Require linear history

# Branch: staging
- Require pull request reviews (minimum 1)
- Require status checks (build must pass)
```

### 4. Grant Pipeline Permissions

Grant the pipeline service principal permissions:

```bash
# AKS RBAC
az role assignment create \
  --assignee <pipeline-service-principal-id> \
  --role "Azure Kubernetes Service Cluster Admin Role" \
  --scope <aks-resource-id>

# ACR RBAC
az role assignment create \
  --assignee <pipeline-service-principal-id> \
  --role "AcrPush" \
  --scope <acr-resource-id>
```

## Pipeline Stages

### Stage 1: Build & Test

- Builds all 14 microservices in parallel
- Runs unit tests with code coverage
- Builds Docker images with multi-stage builds
- Pushes images to ACR with semantic tags

**Key Features**:
- Parallel execution for fast builds (7-10 minutes)
- npm package caching for speed
- Code coverage reports published to Azure DevOps
- Image manifest generation

### Stage 2: Security Scanning

Comprehensive security analysis:

- **SAST**: SonarQube code quality and security analysis
- **Dependency Scanning**: npm audit for known vulnerabilities
- **Container Scanning**: Trivy for image vulnerabilities
- **IaC Scanning**: Checkov for Terraform and Kubernetes manifests
- **Secret Detection**: Gitleaks for exposed credentials

**Failure Policy**:
- Critical vulnerabilities: Pipeline fails
- High vulnerabilities (>10): Warning only
- Reports published as artifacts

### Stage 3: Terraform Plan/Apply

- Always runs plan to show infrastructure changes
- Apply stage requires manual trigger
- State stored in Azure Storage backend
- Outputs published for downstream stages

### Stage 4: Staging Deployment

Automatic deployment to staging on `staging` branch:

1. Start AKS cluster (if stopped)
2. Apply Kustomize overlays
3. Deploy in order: data layer → messaging → applications → gateway
4. Wait for rollout completion
5. Run health checks
6. Execute integration tests

### Stage 5: Production Deployment

Manual approval required, triggered on `main` branch:

1. Pre-production validation
2. **Approval Gate** (CTO + DevOps Lead, 72h timeout)
3. Backup current state
4. Rolling deployment (25% surge, 0% unavailable)
5. Post-deployment validation
6. Smoke tests
7. Notifications (Teams/Slack)

### Stage 6: Rollback

Manual trigger or automatic on failure:

1. Confirmation approval (1h timeout)
2. Pause all deployments
3. Execute `kubectl rollout undo`
4. Monitor rollback progress
5. Verify rollback success
6. Generate rollback report

## Environment Configuration

### Develop Branch

- **Triggers**: Build and test only
- **Deploys**: No deployment
- **Purpose**: Feature development and testing

### Staging Branch

- **Triggers**: Full pipeline with staging deployment
- **Deploys**: Automatic to staging environment
- **Purpose**: Integration testing and QA
- **Cost**: Cluster stopped when not in use

### Main Branch

- **Triggers**: Full pipeline with production deployment
- **Deploys**: Manual approval required
- **Purpose**: Production releases
- **Cost**: Always running for high availability

## Usage Guide

### Normal Deployment Flow

1. **Develop Features**:
   ```bash
   git checkout -b feature/new-feature
   # Make changes
   git commit -m "Add new feature"
   git push origin feature/new-feature
   ```

2. **Merge to Staging**:
   ```bash
   # Create PR to staging
   # Pipeline builds, tests, and deploys to staging
   # Run integration tests
   ```

3. **Promote to Production**:
   ```bash
   # Create PR from staging to main
   # Pipeline triggers and waits for approval
   # Approve deployment in Azure DevOps
   # Production deployment executes
   ```

### Manual Rollback

If issues are detected in production:

1. Go to Azure DevOps Pipelines
2. Click "Run Pipeline"
3. Select `main` branch
4. Enable "Rollback" stage
5. Approve rollback in environment
6. Monitor rollback execution

### Infrastructure Changes

To apply Terraform changes:

1. Update Terraform files in `infrastructure/terraform/`
2. Commit and push changes
3. Pipeline runs `terraform plan`
4. Review plan output in pipeline logs
5. Manually trigger pipeline with "Terraform Apply" enabled
6. Approve in `terraform-approval` environment

## Cost Optimization

### Staging Cluster Auto-Stop

The staging AKS cluster can be stopped to save costs:

**Automatic** (via pipeline):
```powershell
# After successful deployment, optionally run:
./infrastructure/pipelines/scripts/stop-staging.ps1 `
  -ResourceGroup nexusgames-staging-rg `
  -ClusterName nexusgames-staging-aks
```

**Manual**:
```bash
# Stop cluster
az aks stop --name nexusgames-staging-aks --resource-group nexusgames-staging-rg

# Start cluster (automatic in pipeline)
az aks start --name nexusgames-staging-aks --resource-group nexusgames-staging-rg
```

**Cost Savings**:
- VM compute: 100% saved when stopped
- Managed disks: Still charged (minimal)
- Load balancer: Still charged (minimal)
- **Estimated savings**: ~$500-1000/month for staging

### Production Cost Optimization

Production cluster runs 24/7 but can be optimized:

- Right-size node pools based on actual usage
- Use Azure Spot VMs for non-critical workloads
- Enable cluster autoscaler
- Use Horizontal Pod Autoscaler (HPA)
- Monitor with Azure Cost Management

## Security

### Security Scanning Thresholds

| Severity | Action |
|----------|--------|
| Critical | Pipeline fails |
| High (>10) | Warning logged |
| Medium | Informational |
| Low | Informational |

### Secret Management

- All secrets stored in Azure Key Vault
- Variable groups use Azure DevOps secret variables
- No secrets in code or Terraform state
- External Secrets Operator in Kubernetes

### RBAC

- Pipeline uses service principal with minimal permissions
- Kubernetes RBAC enforced
- Namespace isolation
- Network policies applied

## Troubleshooting

### Build Failures

**Issue**: npm install fails
```bash
# Clear cache
rm -rf node_modules package-lock.json
npm install
```

**Issue**: Docker build fails
```bash
# Check Dockerfile syntax
docker build -t test-image .

# Check build context
ls -la <service-path>
```

### Deployment Failures

**Issue**: Pods not starting
```bash
# Check pod logs
kubectl logs <pod-name> -n nexusgames-staging

# Check events
kubectl get events -n nexusgames-staging --sort-by='.lastTimestamp'

# Check pod status
kubectl describe pod <pod-name> -n nexusgames-staging
```

**Issue**: ImagePullBackOff
```bash
# Verify ACR access
az acr login --name nexusgamesacr

# Check image exists
az acr repository show-tags --name nexusgamesacr --repository <service-name>

# Verify AKS can pull from ACR
az aks check-acr --name <aks-cluster> --resource-group <rg> --acr nexusgamesacr.azurecr.io
```

### Rollback Issues

**Issue**: Rollback fails
```bash
# Check rollout history
kubectl rollout history deployment/<name> -n <namespace>

# Manual rollback
kubectl rollout undo deployment/<name> -n <namespace>

# Rollback to specific revision
kubectl rollout undo deployment/<name> -n <namespace> --to-revision=<number>
```

### Health Check Failures

**Issue**: Health checks fail after deployment
```bash
# Run health check manually
./infrastructure/pipelines/scripts/health-check.ps1 `
  -Environment staging `
  -ResourceGroup nexusgames-staging-rg `
  -ClusterName nexusgames-staging-aks `
  -DetailedOutput

# Check specific service
kubectl get pods -n <namespace> -l app=<service-name>
kubectl logs <pod-name> -n <namespace>
```

## Pipeline Metrics

Track these metrics for pipeline health:

- **Build Duration**: Target < 15 minutes
- **Deployment Duration**: Target < 10 minutes
- **Success Rate**: Target > 95%
- **MTTR** (Mean Time To Recovery): Target < 30 minutes
- **Security Scan Findings**: Trend towards zero critical/high

## Support

For issues or questions:

- DevOps Team: devops@nexusgames.com
- Pipeline Documentation: This README
- Azure DevOps Boards: Link issues to pipeline runs
- Teams Channel: #devops-support

## License

Copyright 2024 NexusGames. All rights reserved.
