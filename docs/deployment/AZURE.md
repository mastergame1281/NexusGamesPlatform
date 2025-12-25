# Azure Deployment Guide

## Overview

NexusGames Platform runs on **Azure Kubernetes Service (AKS)** with **Azure Container Registry (ACR)** for container images and **Azure PostgreSQL Flexible Server** for managed databases.

## Azure Resources

### Resource Group

```bash
# Production
nexusgames-prod-rg (Southeast Asia)

# Staging
nexusgames-staging-rg (Southeast Asia)
```

### Azure Kubernetes Service (AKS)

**Staging Configuration:**
- Cluster Name: `nexusgames-staging-aks`
- Location: Southeast Asia
- Node Count: 2
- Node Size: `Standard_B2s` (2 vCPU, 4GB RAM each)
- Total Capacity: 4 vCPU, 8GB RAM
- Network Plugin: Azure CNI
- Network Policy: Azure
- Managed Identity: Enabled
- Auto-upgrade: Disabled (manual control)

**Production Configuration:**
- Cluster Name: `nexusgames-prod-aks`
- Location: Southeast Asia
- Node Count: 5-20 (autoscaling enabled)
- Node Size: `Standard_D4s_v3` (4 vCPU, 16GB RAM)
- Network Plugin: Azure CNI
- Network Policy: Azure
- Availability Zones: 1, 2, 3

### Azure Container Registry (ACR)

**Registry:**
- Name: `nexusgamesstaging.azurecr.io`
- SKU: Basic (Staging), Standard (Production)
- Admin Enabled: Yes (for initial setup, use Service Principal in production)
- Geo-replication: Disabled (Basic tier)

**Image Repositories:**
```
nexusgamesstaging.azurecr.io/gammatrix-core
nexusgamesstaging.azurecr.io/casino-engine
nexusgamesstaging.azurecr.io/odds-matrix
nexusgamesstaging.azurecr.io/bonus-engine
nexusgamesstaging.azurecr.io/money-matrix
nexusgamesstaging.azurecr.io/partner-matrix
nexusgamesstaging.azurecr.io/data-hub
nexusgamesstaging.azurecr.io/compliance-engine
nexusgamesstaging.azurecr.io/analytics-platform
nexusgamesstaging.azurecr.io/white-label-engine
nexusgamesstaging.azurecr.io/aggregator-integration
nexusgamesstaging.azurecr.io/game-catalog
nexusgamesstaging.azurecr.io/session-service
nexusgamesstaging.azurecr.io/provider-integration
nexusgamesstaging.azurecr.io/lobby-service
nexusgamesstaging.azurecr.io/free-rounds
nexusgamesstaging.azurecr.io/content-service
nexusgamesstaging.azurecr.io/auth-service
nexusgamesstaging.azurecr.io/notification-gateway
nexusgamesstaging.azurecr.io/kong-gateway
```

### Azure PostgreSQL Flexible Server

**Server:**
- Name: `nexusgames-staging-db.postgres.database.azure.com`
- Admin User: `pgadmin`
- PostgreSQL Version: 14
- Compute Tier: Burstable (Staging), General Purpose (Production)
- SKU: `Standard_B1ms` (1 vCore, 2GB RAM - Staging)
- Storage: 32GB (Staging), 128GB (Production)
- Backup Retention: 7 days (Staging), 35 days (Production)
- High Availability: Disabled (Staging), Zone-Redundant (Production)
- Public Access: Enabled with firewall rules

**Databases:**
```
kong                    # Kong Gateway configuration
nexusgames             # Shared metadata
gammatrix              # GamMatrix Core
casino                 # Casino Engine
bonus                  # Bonus Engine
money                  # Money Matrix
partner                # Partner Matrix
odds                   # Odds Matrix
datahub                # Data Hub
compliance             # Compliance Engine
analytics              # Analytics Platform
whitelabel             # White Label Engine
```

**Connection Strings:**
```bash
# Generic format
postgresql://{username}:{password}@nexusgames-staging-db.postgres.database.azure.com:5432/{database}?sslmode=require

# Example (kong)
postgresql://pgadmin:PASSWORD@nexusgames-staging-db.postgres.database.azure.com:5432/kong?sslmode=require
```

### Firewall Rules

PostgreSQL Flexible Server has firewall rules configured to allow:
- AKS cluster subnet
- Developer IPs (for debugging)
- Azure services

```bash
# List firewall rules
az postgres flexible-server firewall-rule list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db

# Add developer IP
az postgres flexible-server firewall-rule create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db \
  --rule-name "Developer-JohnDoe" \
  --start-ip-address 203.0.113.45 \
  --end-ip-address 203.0.113.45
```

## Azure CLI Commands

### Prerequisites

```bash
# Install Azure CLI
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

# Or on Windows (PowerShell)
winget install Microsoft.AzureCLI

# Login to Azure
az login

# Set default subscription
az account set --subscription "NexusGames Production"

# Verify current account
az account show
```

### Infrastructure Provisioning

Use the automated script to create all Azure infrastructure:

```powershell
# Navigate to scripts directory
cd infrastructure/k8s/scripts

# Run infrastructure creation script
.\create-infrastructure.ps1

# Script creates:
# - Resource Group
# - Azure Container Registry (Basic tier)
# - AKS Cluster (2x B2s nodes, ~10-15 min)
# - PostgreSQL Flexible Server (B1ms, ~5 min)
# - Databases: kong, nexusgames
# - Firewall rules for AKS access
# - AKS-ACR integration
```

**What the script does:**

1. Checks Azure CLI authentication
2. Creates resource group in Southeast Asia
3. Creates ACR (Basic tier)
4. Creates AKS cluster with managed identity
5. Attaches ACR to AKS (no image pull secrets needed)
6. Configures kubectl context
7. Creates PostgreSQL Flexible Server
8. Creates databases (kong, nexusgames)
9. Configures PostgreSQL firewall
10. Saves credentials to `azure-credentials.env`

**Estimated time:** 15-20 minutes

**Monthly Cost:** ~$60-80 USD
- 2x B2s nodes: ~$30
- PostgreSQL B1ms: ~$25
- ACR Basic: ~$5
- Load Balancer: ~$10

### Manual Resource Creation

If you prefer manual setup:

**Resource Group:**
```bash
az group create \
  --name nexusgames-staging-rg \
  --location southeastasia
```

**Azure Container Registry:**
```bash
az acr create \
  --resource-group nexusgames-staging-rg \
  --name nexusgamesstaging \
  --sku Basic \
  --admin-enabled true

# Get credentials
az acr credential show --name nexusgamesstaging
```

**AKS Cluster:**
```bash
az aks create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --node-count 2 \
  --node-vm-size Standard_B2s \
  --enable-managed-identity \
  --attach-acr nexusgamesstaging \
  --generate-ssh-keys \
  --network-plugin azure \
  --network-policy azure

# Get credentials for kubectl
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --overwrite-existing
```

**PostgreSQL Flexible Server:**
```bash
# Create server
az postgres flexible-server create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db \
  --location southeastasia \
  --admin-user pgadmin \
  --admin-password 'YourSecurePassword123!' \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --version 14 \
  --storage-size 32 \
  --public-access 0.0.0.0-255.255.255.255

# Create databases
az postgres flexible-server db create \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-db \
  --database-name kong

az postgres flexible-server db create \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-db \
  --database-name nexusgames
```

## Container Registry Operations

### Login to ACR

```bash
# Method 1: Admin credentials
az acr login --name nexusgamesstaging

# Method 2: Docker login
ACR_USERNAME=$(az acr credential show --name nexusgamesstaging --query "username" -o tsv)
ACR_PASSWORD=$(az acr credential show --name nexusgamesstaging --query "passwords[0].value" -o tsv)
docker login nexusgamesstaging.azurecr.io -u $ACR_USERNAME -p $ACR_PASSWORD

# Method 3: Service Principal (Production)
az acr login --name nexusgamesstaging --expose-token
```

### Building and Pushing Images

**Single Service:**
```bash
# Build image
docker build -t nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest \
  -f agents/gammatrix-core/Dockerfile .

# Push to ACR
docker push nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest

# Tag with commit SHA
GIT_SHA=$(git rev-parse --short HEAD)
docker tag nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest \
  nexusgamesstaging.azurecr.io/gammatrix-core:$GIT_SHA
docker push nexusgamesstaging.azurecr.io/gammatrix-core:$GIT_SHA
```

**All Services (using deploy script):**
```powershell
# Builds and pushes all services
.\infrastructure\k8s\scripts\deploy.ps1

# Skip build if images already exist
.\infrastructure\k8s\scripts\deploy.ps1 -SkipBuild
```

**Build from project root:**
```bash
# GamMatrix Core
docker build -t nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest \
  -f agents/gammatrix-core/Dockerfile .

# Casino Engine (Aggregator Integration)
docker build -t nexusgamesstaging.azurecr.io/aggregator-integration:staging-latest \
  -f agents/casino-engine/services/aggregator-integration/Dockerfile .

# Money Matrix
docker build -t nexusgamesstaging.azurecr.io/money-matrix:staging-latest \
  -f agents/money-matrix/Dockerfile .

# Bonus Engine
docker build -t nexusgamesstaging.azurecr.io/bonus-engine:staging-latest \
  -f agents/bonus-engine/Dockerfile .
```

### Image Management

```bash
# List repositories
az acr repository list --name nexusgamesstaging --output table

# List tags for a repository
az acr repository show-tags \
  --name nexusgamesstaging \
  --repository gammatrix-core \
  --orderby time_desc \
  --output table

# Delete old images (keep last 10)
az acr repository show-tags \
  --name nexusgamesstaging \
  --repository gammatrix-core \
  --orderby time_desc \
  --output tsv \
  | tail -n +11 \
  | xargs -I {} az acr repository delete \
    --name nexusgamesstaging \
    --image gammatrix-core:{} \
    --yes

# Get image digest
az acr repository show \
  --name nexusgamesstaging \
  --image gammatrix-core:staging-latest \
  --query "digest" -o tsv

# Delete untagged images (dangling)
az acr repository show-manifests \
  --name nexusgamesstaging \
  --repository gammatrix-core \
  --query "[?tags[0]==null].digest" -o tsv \
  | xargs -I {} az acr repository delete \
    --name nexusgamesstaging \
    --image gammatrix-core@{} \
    --yes
```

### Security Scanning

```bash
# Enable Azure Defender for ACR (requires Standard/Premium SKU)
az security pricing create \
  --name ContainerRegistry \
  --tier Standard

# View vulnerability assessments
az security assessment list \
  --query "[?resourceDetails.Source=='Azure'].{Name:displayName, Status:status.code}" \
  --output table
```

## AKS Operations

### Cluster Management

```bash
# Get cluster info
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Get cluster credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --overwrite-existing

# List node pools
az aks nodepool list \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --output table

# Scale node pool
az aks nodepool scale \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name nodepool1 \
  --node-count 3

# Enable autoscaling
az aks nodepool update \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name nodepool1 \
  --enable-cluster-autoscaler \
  --min-count 2 \
  --max-count 5
```

### Cluster Upgrade

```bash
# Check available versions
az aks get-upgrades \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --output table

# Upgrade cluster (control plane)
az aks upgrade \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --kubernetes-version 1.28.5

# Upgrade node pool
az aks nodepool upgrade \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name nodepool1 \
  --kubernetes-version 1.28.5
```

### AKS Diagnostics

```bash
# Get cluster health
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --query "provisioningState"

# Check AKS activity log
az monitor activity-log list \
  --resource-group nexusgames-staging-rg \
  --offset 1d

# Run cluster diagnostic
az aks check-acr \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --acr nexusgamesstaging.azurecr.io
```

## PostgreSQL Operations

### Connection

```bash
# Connect via psql
psql "host=nexusgames-staging-db.postgres.database.azure.com port=5432 dbname=nexusgames user=pgadmin sslmode=require"

# List databases
az postgres flexible-server db list \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-db \
  --output table

# Create new database
az postgres flexible-server db create \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-db \
  --database-name new_database
```

### Server Management

```bash
# Show server details
az postgres flexible-server show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db

# Update configuration
az postgres flexible-server parameter set \
  --resource-group nexusgames-staging-rg \
  --server-name nexusgames-staging-db \
  --name max_connections \
  --value 200

# Restart server
az postgres flexible-server restart \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db
```

### Backup and Restore

```bash
# List backups
az postgres flexible-server backup list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db

# Restore to point-in-time
az postgres flexible-server restore \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db-restored \
  --source-server nexusgames-staging-db \
  --restore-time "2024-01-15T10:00:00Z"
```

## ACR-AKS Integration

The AKS cluster is attached to ACR during creation, enabling seamless image pulls without secrets.

```bash
# Verify ACR integration
az aks check-acr \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --acr nexusgamesstaging.azurecr.io

# Attach ACR to existing AKS
az aks update \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --attach-acr nexusgamesstaging

# Detach ACR
az aks update \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --detach-acr nexusgamesstaging
```

## Kubernetes Secrets for ACR

For environments without ACR integration:

```bash
# Create image pull secret
ACR_USERNAME=$(az acr credential show --name nexusgamesstaging --query "username" -o tsv)
ACR_PASSWORD=$(az acr credential show --name nexusgamesstaging --query "passwords[0].value" -o tsv)

kubectl create secret docker-registry acr-registry-secret \
  --docker-server=nexusgamesstaging.azurecr.io \
  --docker-username=$ACR_USERNAME \
  --docker-password=$ACR_PASSWORD \
  -n applications

# Add to deployment
# spec.template.spec.imagePullSecrets:
#   - name: acr-registry-secret
```

## Azure Key Vault (Optional)

For production environments, use Azure Key Vault for secret management:

```bash
# Create Key Vault
az keyvault create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-kv \
  --location southeastasia

# Add secrets
az keyvault secret set \
  --vault-name nexusgames-staging-kv \
  --name db-password \
  --value "SecurePassword123!"

# Enable AKS to access Key Vault (CSI driver)
az aks enable-addons \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --addons azure-keyvault-secrets-provider
```

## Cost Management

### View Current Costs

```bash
# Show cost analysis for resource group
az consumption usage list \
  --start-date 2024-01-01 \
  --end-date 2024-01-31 \
  --query "[?contains(instanceName, 'nexusgames-staging')].{Name:instanceName, Cost:pretaxCost}" \
  --output table

# Set budget alert
az consumption budget create \
  --resource-group nexusgames-staging-rg \
  --budget-name staging-monthly-budget \
  --amount 100 \
  --time-grain Monthly \
  --category Cost
```

### Cost Optimization

**Staging Environment:**
- Use Burstable SKUs (B-series VMs)
- Scale down or stop non-critical resources overnight
- Use Azure Reserved Instances for production
- Enable cluster autoscaler to scale to zero during off-hours

```bash
# Stop AKS cluster (saves compute costs)
az aks stop \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Start AKS cluster
az aks start \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks
```

## Monitoring and Logging

### Enable Azure Monitor

```bash
# Enable Container Insights
az aks enable-addons \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --addons monitoring

# View logs in Azure Monitor
az monitor log-analytics workspace show \
  --resource-group nexusgames-staging-rg \
  --workspace-name DefaultWorkspace
```

### View Metrics

```bash
# View AKS metrics
az monitor metrics list \
  --resource /subscriptions/$(az account show --query id -o tsv)/resourceGroups/nexusgames-staging-rg/providers/Microsoft.ContainerService/managedClusters/nexusgames-staging-aks \
  --metric "node_cpu_usage_percentage" \
  --output table
```

## Cleanup

```bash
# Delete entire resource group (removes all resources)
az group delete \
  --name nexusgames-staging-rg \
  --yes \
  --no-wait

# Use cleanup script
cd infrastructure/k8s/scripts
.\cleanup.ps1
```

## Image Naming Convention

**Format:**
```
nexusgamesstaging.azurecr.io/<service>:<tag>
```

**Tags:**
- `staging-latest` - Auto-deployed on staging branch push
- `<commit-sha>` - Specific commit (e.g., `28cd0e6`)
- `<commit-sha>-<suffix>` - Hotfix (e.g., `28cd0e6-fix`)
- `v<semver>` - Versioned releases (e.g., `v1.2.3`)
- `latest` - Production latest (avoid using in production)

**Examples:**
```
nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest
nexusgamesstaging.azurecr.io/gammatrix-core:28cd0e6
nexusgamesstaging.azurecr.io/money-matrix:28cd0e6-fix
nexusgamesstaging.azurecr.io/bonus-engine:v1.2.3
```

## CI/CD Integration

Images are automatically built and pushed via:
- Azure DevOps Pipelines (production)
- GitHub Actions (staging)
- Manual builds using `deploy.ps1`

**Kustomize Image Tags:**

Staging uses `kustomization.yaml` to specify image tags:

```yaml
# infrastructure/k8s/overlays/staging/kustomization.yaml
images:
  - name: nexusgamesstaging.azurecr.io/gammatrix-core
    newTag: 28cd0e6
  - name: nexusgamesstaging.azurecr.io/bonus-engine
    newTag: staging-latest
```

## Networking

### Load Balancer

Kong Gateway uses a LoadBalancer service that provisions an Azure Load Balancer:

```bash
# Get external IP
kubectl get service kong-proxy -n gateway

# Assign static IP (optional)
az network public-ip create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-ip \
  --sku Standard \
  --allocation-method Static

# Update kong-service.yaml with annotation:
# service.beta.kubernetes.io/azure-load-balancer-resource-group: nexusgames-staging-rg
# loadBalancerIP: <static-ip>
```

### Private Cluster (Production)

For production, consider using a private AKS cluster:

```bash
az aks create \
  --resource-group nexusgames-prod-rg \
  --name nexusgames-prod-aks \
  --enable-private-cluster \
  --network-plugin azure
```

## References

- Azure AKS: https://learn.microsoft.com/en-us/azure/aks/
- Azure ACR: https://learn.microsoft.com/en-us/azure/container-registry/
- Azure PostgreSQL: https://learn.microsoft.com/en-us/azure/postgresql/
- Azure CLI: https://learn.microsoft.com/en-us/cli/azure/
