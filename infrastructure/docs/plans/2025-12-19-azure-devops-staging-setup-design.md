# Azure DevOps Infrastructure Pipeline Setup - Staging

**Date:** 2025-12-19
**Status:** Approved
**Approach:** Staging first, cost-optimized

## Overview

Set up Azure DevOps pipelines to deploy NexusGames infrastructure to Azure, starting with staging environment.

### Current State
- GitHub repo: Done
- Azure subscription: Fresh (nothing exists)
- Azure DevOps: Project exists, nothing configured

### Target State
- Staging infrastructure running via automated pipeline
- Production can be added later using same pattern

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  PHASE 1: Manual Bootstrap (one-time, ~15 minutes)             │
│  ├─ Resource Group for Terraform state                         │
│  ├─ Storage Account for Terraform state                        │
│  └─ Service Principal for Azure DevOps                         │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  PHASE 2: Azure DevOps Configuration (~20 minutes)             │
│  ├─ Service Connection (using Service Principal)               │
│  ├─ Variable Groups                                            │
│  ├─ Environments                                               │
│  └─ Import Pipeline                                            │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│  PHASE 3: Pipeline Creates Infrastructure (~30-45 minutes)     │
│  ├─ Layer 0: VNet, NSGs, Resource Groups                       │
│  ├─ Layer 1: PostgreSQL, Redis, Storage                        │
│  ├─ Layer 2: AKS, ACR                                          │
│  └─ Layer 3: Ingress, Monitoring, ArgoCD                       │
└─────────────────────────────────────────────────────────────────┘
```

## Phase 1: Manual Bootstrap

### Step 1.1: Login and Set Subscription

```bash
az login
az account set --subscription "YOUR_SUBSCRIPTION_NAME"
```

### Step 1.2: Create Terraform State Resources

```bash
# Create resource group for Terraform state
az group create \
  --name nexusgames-terraform-rg \
  --location eastus

# Create storage account (name must be globally unique)
az storage account create \
  --name nexusgamestfstate \
  --resource-group nexusgames-terraform-rg \
  --location eastus \
  --sku Standard_LRS \
  --encryption-services blob

# Create container for state files
az storage container create \
  --name tfstate \
  --account-name nexusgamestfstate
```

### Step 1.3: Create Service Principal for Azure DevOps

```bash
# Create SP with Contributor role on subscription
az ad sp create-for-rbac \
  --name "nexusgames-devops-sp" \
  --role Contributor \
  --scopes /subscriptions/$(az account show --query id -o tsv) \
  --sdk-auth
```

**Save the JSON output securely** - contains `clientId`, `clientSecret`, `subscriptionId`, `tenantId`.

## Phase 2: Azure DevOps Configuration

### Step 2.1: Create Service Connection

Azure DevOps → Project Settings → Service Connections → New:

| Field | Value |
|-------|-------|
| Type | Azure Resource Manager |
| Authentication | Service Principal (manual) |
| Subscription ID | From SP output |
| Subscription Name | Your subscription name |
| Service Principal ID | `clientId` from SP output |
| Service Principal Key | `clientSecret` from SP output |
| Tenant ID | `tenantId` from SP output |
| Connection Name | `nexusgames-azure-connection` |
| Grant access | ✓ Grant access to all pipelines |

### Step 2.2: Create Variable Groups

Azure DevOps → Pipelines → Library → Variable Groups:

**Group 1: `nexusgames-common`**

| Variable | Value |
|----------|-------|
| acrName | nexusgamesstaging |
| azureSubscription | nexusgames-azure-connection |
| terraformBackendResourceGroup | nexusgames-terraform-rg |
| terraformBackendStorageAccount | nexusgamestfstate |
| terraformBackendContainer | tfstate |

**Group 2: `nexusgames-staging-secrets`** (mark as secrets)

| Variable | Value |
|----------|-------|
| DATABASE_PASSWORD | (generate strong password) |
| REDIS_PASSWORD | (generate strong password) |
| JWT_SECRET | (generate strong secret) |

### Step 2.3: Create Environments

Azure DevOps → Pipelines → Environments:

| Environment | Approvals |
|-------------|-----------|
| `nexusgames-staging` | None (auto-deploy) |
| `terraform-approval` | Add yourself as approver |

### Step 2.4: Connect GitHub Repository

Azure DevOps → Project Settings → Service Connections → New:

| Field | Value |
|-------|-------|
| Type | GitHub |
| Authentication | OAuth or Personal Access Token |
| Connection Name | `github-connection` |
| Grant access | ✓ Grant access to all pipelines |

### Step 2.5: Import Infrastructure Pipeline

Azure DevOps → Pipelines → New Pipeline:

1. Select **GitHub** as source
2. Select your **infrastructure repository**
3. Choose **Existing Azure Pipelines YAML file**
4. Branch: `main`
5. Path: `/pipelines/infra-provisioning.yml`
6. Click **Continue** → **Save**

### Step 2.6: Create Staging Branch

```bash
cd infrastructure
git checkout -b infra/staging
git push origin infra/staging
```

### Step 2.7: Run Pipeline

1. Go to Pipelines → Select your pipeline
2. Click **Run pipeline**
3. Select branch: `infra/staging`
4. Click **Run**
5. Approve `terraform-approval` environment when prompted

## Phase 3: Infrastructure Created by Pipeline

### Layer 0: Foundation (~5 min)
- Resource Group: `nexusgames-staging-rg`
- Virtual Network with subnets
- Network Security Groups
- Log Analytics Workspace

### Layer 1: Data (~10 min)
- PostgreSQL Flexible Server (B1ms tier)
- Redis Cache (Basic tier)
- Storage Account

### Layer 2: Compute (~15 min)
- AKS Cluster (single node, Standard_B2s)
- Azure Container Registry (Basic)
- AKS-ACR integration

### Layer 3: Platform (~10 min)
- NGINX Ingress Controller
- Cert-Manager for TLS
- ArgoCD for GitOps
- Monitoring stack

## Verification

After pipeline completes:

```bash
# Get AKS credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify cluster is running
kubectl get nodes

# Verify platform components
kubectl get pods -n ingress-nginx
kubectl get pods -n argocd
kubectl get pods -n monitoring

# Get ArgoCD admin password
kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath="{.data.password}" | base64 -d
```

## Cost Estimate (Staging)

| Resource | Monthly Cost |
|----------|-------------|
| AKS (1x B2s node) | ~$35 |
| PostgreSQL (B1ms) | ~$15 |
| Redis (Basic) | ~$16 |
| ACR (Basic) | ~$5 |
| Storage, networking | ~$20 |
| **Total** | **~$90-100** |

## Cost Control

Stop staging AKS when not in use:

```bash
# Stop (saves compute costs)
az aks stop --name nexusgames-staging-aks --resource-group nexusgames-staging-rg

# Start when needed
az aks start --name nexusgames-staging-aks --resource-group nexusgames-staging-rg
```

## Adding Production Later

1. Create `nexusgames-prod-secrets` variable group
2. Create `nexusgames-production` environment with approvals
3. Create and push `infra/prod` branch:
   ```bash
   git checkout -b infra/prod
   git push origin infra/prod
   ```
4. Pipeline auto-triggers, waits for approval, deploys production
