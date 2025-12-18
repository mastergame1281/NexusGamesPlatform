# NexusGames Platform - Staging Environment

Complete Terraform configuration for deploying the NexusGames iGaming platform staging environment on Azure.

## Overview

This staging environment is cost-optimized for testing and QA workflows. It provides a complete platform infrastructure with minimal running costs and easy start/stop capabilities.

### Cost Optimization Features

- **AKS Free Tier**: No control plane costs
- **Minimal Node Count**: 1 system node + 1-2 user nodes (autoscaling)
- **Smallest PostgreSQL**: B_Standard_B1ms (1 vCore, 2GB RAM)
- **LRS Storage**: Locally redundant storage (no geo-redundancy)
- **Minimal Retention**: 30 days logs, 7 days backups
- **No Premium Features**: No NAT Gateway, Azure Bastion, or private endpoints
- **Single-Button Stop/Start**: Scripts to pause AKS when not in use

### Estimated Monthly Costs

- **Running 24/7**: ~$150-200 USD/month
- **With nightly shutdown** (12h/day): ~$100-130 USD/month
- **With weekend + night shutdown**: ~$80-100 USD/month

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Azure Subscription                            │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Resource Group: nexusgames-staging-rg                       ││
│  │                                                              ││
│  │  ┌──────────────────────────────────────────────┐          ││
│  │  │ VNet: 10.1.0.0/16                            │          ││
│  │  │                                               │          ││
│  │  │  ┌─────────────────────┐                     │          ││
│  │  │  │ AKS Cluster         │                     │          ││
│  │  │  │ - 1 System Node     │                     │          ││
│  │  │  │ - 1-2 User Nodes    │                     │          ││
│  │  │  │ - Standard_B2ats_v2 │                     │          ││
│  │  │  └─────────────────────┘                     │          ││
│  │  │                                               │          ││
│  │  │  ┌─────────────────────┐                     │          ││
│  │  │  │ PostgreSQL          │                     │          ││
│  │  │  │ - B_Standard_B1ms   │                     │          ││
│  │  │  │ - 32GB Storage      │                     │          ││
│  │  │  │ - Public Access     │                     │          ││
│  │  │  └─────────────────────┘                     │          ││
│  │  └──────────────────────────────────────────────┘          ││
│  │                                                              ││
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     ││
│  │  │ ACR (Basic)  │  │ Key Vault    │  │ Storage      │     ││
│  │  │              │  │ (Standard)   │  │ (Standard LRS)│    ││
│  │  └──────────────┘  └──────────────┘  └──────────────┘     ││
│  │                                                              ││
│  │  ┌──────────────────────────────────────────────────────┐  ││
│  │  │ Monitoring (Log Analytics + Application Insights)    │  ││
│  │  │ - 30 day retention                                    │  ││
│  │  │ - 1GB daily quota                                     │  ││
│  │  └──────────────────────────────────────────────────────┘  ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

## Prerequisites

### Required Tools

1. **Terraform** >= 1.6.0
   ```bash
   # Install via Chocolatey (Windows)
   choco install terraform

   # Or download from terraform.io
   ```

2. **Azure CLI** >= 2.50.0
   ```bash
   # Install via Chocolatey (Windows)
   choco install azure-cli

   # Or download from Microsoft
   ```

3. **kubectl** >= 1.28.0
   ```bash
   # Install via Chocolatey (Windows)
   choco install kubernetes-cli

   # Or via Azure CLI
   az aks install-cli
   ```

### Azure Requirements

- Active Azure subscription
- Sufficient permissions to create resources
- Service Principal or Azure AD authentication

## Quick Start

### 1. Backend Setup

Create the Terraform state storage account (one-time setup):

```bash
# Login to Azure
az login

# Create resource group for Terraform state
az group create \
  --name nexusgames-tfstate-rg \
  --location eastus

# Create storage account
az storage account create \
  --name nexusgamestfstate \
  --resource-group nexusgames-tfstate-rg \
  --location eastus \
  --sku Standard_LRS \
  --encryption-services blob \
  --https-only true \
  --min-tls-version TLS1_2

# Create container
az storage container create \
  --name tfstate \
  --account-name nexusgamestfstate
```

### 2. Configure Variables

Edit `terraform.tfvars` and update the following:

```hcl
# Get your subscription and tenant IDs
subscription_id = "your-subscription-id"  # az account show --query id -o tsv
tenant_id       = "your-tenant-id"        # az account show --query tenantId -o tsv

# Update PostgreSQL password
postgres_admin_password = "YourSecureP@ssw0rd123!"

# Add alert email receivers
alert_email_receivers = [
  {
    name  = "DevOps Team"
    email = "devops@nexusgames.com"
  }
]
```

### 3. Initialize Terraform

```bash
# Navigate to staging directory
cd infrastructure/terraform/environments/staging

# Initialize Terraform (download providers and modules)
terraform init

# Validate configuration
terraform validate

# Preview changes
terraform plan
```

### 4. Deploy Infrastructure

```bash
# Deploy all resources
terraform apply

# Type 'yes' when prompted
```

This will create:
- Resource group
- Virtual network with subnets
- AKS cluster with node pools
- PostgreSQL Flexible Server with databases
- Azure Container Registry
- Azure Key Vault
- Storage account with containers
- Log Analytics workspace
- Application Insights
- All necessary IAM roles and policies

Deployment takes approximately 15-20 minutes.

### 5. Get Outputs

```bash
# View all outputs
terraform output

# Get specific output
terraform output aks_cluster_name
terraform output acr_login_server
terraform output postgresql_fqdn

# Get sensitive outputs
terraform output -raw acr_admin_password
```

## Post-Deployment Setup

### Connect to AKS Cluster

```bash
# Get cluster credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify connection
kubectl get nodes
kubectl get pods --all-namespaces
```

### Login to Container Registry

```bash
# Login via Azure CLI (recommended)
az acr login --name nexusgamesstaging

# Or use admin credentials
docker login nexusgamesstaging.azurecr.io \
  -u $(terraform output -raw acr_admin_username) \
  -p $(terraform output -raw acr_admin_password)
```

### Connect to PostgreSQL

```bash
# Using psql
psql "host=$(terraform output -raw postgresql_fqdn) \
      port=5432 \
      dbname=gammatrix \
      user=nexusadmin \
      sslmode=require"

# Connection string
Host=<fqdn>;Database=gammatrix;Username=nexusadmin;Password=<password>;SSL Mode=Require;
```

### Access Key Vault

```bash
# List secrets
az keyvault secret list --vault-name nexusgames-staging-kv

# Get secret value
az keyvault secret show \
  --vault-name nexusgames-staging-kv \
  --name postgres-admin-password \
  --query value -o tsv
```

## Cost Management

### Start/Stop AKS Cluster

**Windows (PowerShell):**

```powershell
# Stop cluster (saves ~$30-40/month if stopped overnight)
.\scripts\stop-staging.ps1

# Start cluster
.\scripts\start-staging.ps1
```

**Linux/macOS (Bash):**

```bash
# Make scripts executable
chmod +x scripts/*.sh

# Stop cluster
./scripts/stop-staging.sh

# Start cluster
./scripts/start-staging.sh
```

### Automated Scheduling

Schedule automatic start/stop using Azure Automation or GitHub Actions:

**Example: Stop at 7 PM, Start at 8 AM on weekdays**

```yaml
# .github/workflows/aks-scheduler.yml
name: AKS Scheduler

on:
  schedule:
    - cron: '0 19 * * 1-5'  # 7 PM weekdays - stop
    - cron: '0 8 * * 1-5'   # 8 AM weekdays - start

jobs:
  manage-aks:
    runs-on: ubuntu-latest
    steps:
      - uses: azure/login@v1
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Stop AKS
        if: github.event.schedule == '0 19 * * 1-5'
        run: |
          az aks stop \
            --resource-group nexusgames-staging-rg \
            --name nexusgames-staging-aks

      - name: Start AKS
        if: github.event.schedule == '0 8 * * 1-5'
        run: |
          az aks start \
            --resource-group nexusgames-staging-rg \
            --name nexusgames-staging-aks
```

### Cost Monitoring

```bash
# View current month costs
az consumption usage list \
  --start-date $(date -d "first day of this month" +%Y-%m-%d) \
  --end-date $(date +%Y-%m-%d) \
  --query "[?tags.Environment=='Staging'].{Name:name.value, Cost:pretaxCost}" \
  --output table

# Set budget alert
az consumption budget create \
  --budget-name staging-monthly-budget \
  --amount 200 \
  --time-grain Monthly \
  --category Cost \
  --notifications email="devops@nexusgames.com"
```

## Maintenance

### Update Kubernetes Version

```bash
# List available versions
az aks get-upgrades \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Update terraform.tfvars
kubernetes_version = "1.29"

# Apply update
terraform apply
```

### Scale Node Pools

Update `terraform.tfvars`:

```hcl
user_node_min_count = 2
user_node_max_count = 4
```

Then apply:

```bash
terraform apply
```

### Backup and Restore

**PostgreSQL Backups:**

```bash
# Automated backups are enabled (7-day retention)
# Restore from backup
az postgres flexible-server restore \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-pgsql-restored \
  --source-server nexusgames-staging-pgsql \
  --restore-time "2024-01-15T10:00:00Z"
```

**AKS Backups with Velero:**

```bash
# Install Velero
kubectl apply -f https://github.com/vmware-tanzu/velero/releases/download/v1.12.0/velero-v1.12.0-linux-amd64.tar.gz

# Configure backup location (uses storage account created by Terraform)
velero backup-location create default \
  --provider azure \
  --bucket velero-backups \
  --config resourceGroup=nexusgames-staging-rg,storageAccount=nexusgames-staging-storage

# Create backup
velero backup create staging-backup --include-namespaces default,kube-system

# Restore
velero restore create --from-backup staging-backup
```

## Monitoring and Alerts

### View Metrics

```bash
# AKS cluster metrics
az monitor metrics list \
  --resource $(terraform output -raw aks_cluster_id) \
  --metric "node_cpu_usage_percentage"

# PostgreSQL metrics
az monitor metrics list \
  --resource $(terraform output -raw postgresql_server_id) \
  --metric "cpu_percent"
```

### Access Dashboards

- **Azure Portal**: [portal.azure.com](https://portal.azure.com) → Resource Group → Dashboard
- **Log Analytics**: Query logs and create custom dashboards
- **Application Insights**: View application telemetry

### Alert Configuration

Alerts are pre-configured for:
- CPU usage > 80% (warning), > 95% (critical)
- Memory usage > 85% (warning), > 95% (critical)
- Pod failures
- Database connection limits
- Application errors

## Troubleshooting

### Common Issues

**1. Terraform Init Fails**

```bash
# Clear cache and reinitialize
rm -rf .terraform .terraform.lock.hcl
terraform init
```

**2. AKS Nodes Not Ready**

```bash
# Check node status
kubectl get nodes
kubectl describe node <node-name>

# Check system pods
kubectl get pods -n kube-system
```

**3. Cannot Connect to PostgreSQL**

```bash
# Check firewall rules
az postgres flexible-server firewall-rule list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-pgsql

# Add your IP
az postgres flexible-server firewall-rule create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-pgsql \
  --rule-name AllowMyIP \
  --start-ip-address <your-ip> \
  --end-ip-address <your-ip>
```

**4. High Costs**

```bash
# Check if AKS is stopped when not in use
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --query powerState.code

# Verify node count
kubectl get nodes
```

### Get Support

```bash
# View Terraform logs
export TF_LOG=DEBUG
terraform apply

# View AKS logs
az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks
kubectl logs -n kube-system -l component=kube-apiserver
```

## Cleanup

### Destroy Staging Environment

```bash
# Preview what will be destroyed
terraform plan -destroy

# Destroy all resources
terraform destroy

# Type 'yes' when prompted
```

**Note**: This will delete all resources including data. Ensure you have backups if needed.

### Partial Cleanup

```bash
# Remove specific resources
terraform destroy -target=module.bastion
terraform destroy -target=module.monitoring
```

## Security Best Practices

1. **Secrets Management**
   - Never commit `terraform.tfvars` with real credentials
   - Use Azure Key Vault for sensitive data
   - Rotate PostgreSQL passwords regularly

2. **Network Security**
   - Add authorized IP ranges in production
   - Use private endpoints for sensitive data
   - Enable network policies in AKS

3. **Access Control**
   - Use Azure AD authentication
   - Enable RBAC on AKS
   - Follow principle of least privilege

4. **Compliance**
   - Enable diagnostic logs
   - Regular security audits
   - Apply security patches promptly

## Additional Resources

- [Terraform Azure Provider Docs](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs)
- [AKS Documentation](https://docs.microsoft.com/en-us/azure/aks/)
- [PostgreSQL Flexible Server Docs](https://docs.microsoft.com/en-us/azure/postgresql/flexible-server/)
- [Azure Cost Management](https://docs.microsoft.com/en-us/azure/cost-management-billing/)

## Support

For issues or questions:
- Create an issue in the project repository
- Contact the DevOps team
- Review module documentation in `infrastructure/terraform/modules/`
