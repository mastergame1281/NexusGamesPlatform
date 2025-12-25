# Staging Environment - Complete Deployment Guide

## Overview

This guide walks through the complete deployment process for the NexusGames Platform staging environment on Azure.

## Architecture Summary

```
Staging Environment (nexusgames-staging-rg)
├── Networking (10.1.0.0/16)
│   ├── Public LB Subnet (10.1.0.0/24)
│   ├── AKS Subnet (10.1.16.0/20)
│   ├── Database Subnet (10.1.32.0/24)
│   ├── Private Endpoints Subnet (10.1.35.0/24)
│   └── Bastion Subnet (10.1.254.0/26)
│
├── Compute
│   └── AKS Cluster (nexusgames-staging-aks)
│       ├── System Node Pool: 1 node (B2ats_v2)
│       └── User Node Pool: 1-2 nodes (autoscaling)
│
├── Data
│   └── PostgreSQL Flexible Server (B_Standard_B1ms)
│       ├── 6 databases (gammatrix, casinoengine, etc.)
│       ├── 32GB storage
│       └── 7-day backup retention
│
├── Container Registry
│   └── ACR (Basic SKU, admin enabled)
│
├── Secrets Management
│   └── Key Vault (Standard, 7-day soft delete)
│
├── Storage
│   └── Storage Account (Standard_LRS)
│       ├── Velero backups
│       ├── Application assets
│       ├── Audit logs
│       └── Database backups
│
└── Monitoring
    ├── Log Analytics (30-day retention)
    └── Application Insights (50% sampling)
```

## Prerequisites Checklist

- [ ] Azure subscription with Owner or Contributor role
- [ ] Terraform >= 1.6.0 installed
- [ ] Azure CLI >= 2.50.0 installed
- [ ] kubectl >= 1.28.0 installed
- [ ] Git installed
- [ ] Text editor (VS Code recommended)

## Step-by-Step Deployment

### Phase 1: Azure CLI Setup (5 minutes)

1. **Install Azure CLI** (if not already installed)

   **Windows:**
   ```powershell
   winget install Microsoft.AzureCLI
   ```

   **macOS:**
   ```bash
   brew install azure-cli
   ```

   **Linux:**
   ```bash
   curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash
   ```

2. **Login to Azure**

   ```bash
   az login
   ```

   This will open a browser window for authentication.

3. **Verify subscription**

   ```bash
   az account show
   az account list --output table
   ```

4. **Set active subscription** (if you have multiple)

   ```bash
   az account set --subscription "YOUR_SUBSCRIPTION_NAME"
   ```

### Phase 2: Backend Setup (5 minutes)

1. **Create resource group for Terraform state**

   ```bash
   az group create \
     --name nexusgames-tfstate-rg \
     --location eastus
   ```

2. **Create storage account**

   ```bash
   az storage account create \
     --name nexusgamestfstate \
     --resource-group nexusgames-tfstate-rg \
     --location eastus \
     --sku Standard_LRS \
     --encryption-services blob \
     --https-only true \
     --min-tls-version TLS1_2 \
     --allow-blob-public-access false
   ```

3. **Create blob container**

   ```bash
   az storage container create \
     --name tfstate \
     --account-name nexusgamestfstate \
     --auth-mode login
   ```

4. **Verify backend setup**

   ```bash
   az storage account show \
     --name nexusgamestfstate \
     --resource-group nexusgames-tfstate-rg
   ```

### Phase 3: Configure Variables (5 minutes)

1. **Navigate to staging directory**

   ```bash
   cd infrastructure/terraform/environments/staging
   ```

2. **Copy example variables file**

   ```bash
   cp terraform.tfvars.example terraform.tfvars
   ```

3. **Get Azure subscription and tenant IDs**

   ```bash
   # Get subscription ID
   az account show --query id -o tsv

   # Get tenant ID
   az account show --query tenantId -o tsv
   ```

4. **Edit terraform.tfvars**

   Update the following values:

   ```hcl
   subscription_id = "YOUR_SUBSCRIPTION_ID"
   tenant_id       = "YOUR_TENANT_ID"

   # Create a strong password for PostgreSQL
   postgres_admin_password = "YourSecureP@ssw0rd123!"

   # Add your email for alerts
   alert_email_receivers = [
     {
       name  = "Your Name"
       email = "your.email@example.com"
     }
   ]
   ```

5. **Optional: Restrict AKS access to your IP**

   ```bash
   # Get your public IP
   curl -s ifconfig.me

   # Add to terraform.tfvars
   authorized_ip_ranges = ["YOUR_PUBLIC_IP/32"]
   ```

### Phase 4: Initialize Terraform (2 minutes)

1. **Initialize Terraform**

   ```bash
   terraform init
   ```

   This will:
   - Download required providers (azurerm, kubernetes, etc.)
   - Initialize the remote backend
   - Prepare modules

2. **Validate configuration**

   ```bash
   terraform validate
   ```

   Expected output: "Success! The configuration is valid."

3. **Format Terraform files**

   ```bash
   terraform fmt -recursive
   ```

### Phase 5: Plan Deployment (3 minutes)

1. **Create execution plan**

   ```bash
   terraform plan -out=staging.tfplan
   ```

   Review the output carefully. You should see:
   - ~80-100 resources to be created
   - No resources to be destroyed or changed

2. **Review key resources**

   Look for:
   - Resource group: nexusgames-staging-rg
   - VNet with 5 subnets
   - AKS cluster with 2 node pools
   - PostgreSQL server
   - ACR, Key Vault, Storage Account
   - Monitoring resources

3. **Save plan for reference**

   ```bash
   terraform show staging.tfplan > plan-details.txt
   ```

### Phase 6: Deploy Infrastructure (15-20 minutes)

1. **Apply the configuration**

   ```bash
   terraform apply staging.tfplan
   ```

   Or interactively:

   ```bash
   terraform apply
   ```

   Type `yes` when prompted.

2. **Monitor deployment progress**

   Watch for:
   - Resource group creation (1 min)
   - Networking setup (2-3 min)
   - Monitoring resources (2-3 min)
   - AKS cluster creation (10-15 min) ← Longest step
   - PostgreSQL server (5-7 min)
   - Other resources (2-3 min)

3. **Deployment complete!**

   You should see:
   ```
   Apply complete! Resources: XX added, 0 changed, 0 destroyed.
   ```

### Phase 7: Verify Deployment (5 minutes)

1. **View Terraform outputs**

   ```bash
   terraform output
   ```

2. **Verify in Azure Portal**

   Open [Azure Portal](https://portal.azure.com) and check:
   - Resource Group: nexusgames-staging-rg
   - All resources are running
   - No deployment errors

3. **Get AKS credentials**

   ```bash
   az aks get-credentials \
     --resource-group nexusgames-staging-rg \
     --name nexusgames-staging-aks \
     --overwrite-existing
   ```

4. **Verify AKS cluster**

   ```bash
   kubectl get nodes
   kubectl cluster-info
   kubectl get pods --all-namespaces
   ```

   Expected output:
   - 2 nodes in Ready state
   - System pods running in kube-system namespace

5. **Test ACR access**

   ```bash
   az acr login --name $(terraform output -raw acr_name)
   docker info
   ```

6. **Test PostgreSQL connectivity**

   ```bash
   # Install psql if not available
   # Windows: choco install postgresql
   # macOS: brew install postgresql
   # Linux: sudo apt-get install postgresql-client

   psql "host=$(terraform output -raw postgresql_fqdn) \
         port=5432 \
         dbname=gammatrix \
         user=$(terraform output -raw postgres_admin_username) \
         sslmode=require"
   ```

   Enter password when prompted.

7. **Check Key Vault**

   ```bash
   # List secrets
   az keyvault secret list \
     --vault-name $(terraform output -raw key_vault_name) \
     --output table
   ```

### Phase 8: Post-Deployment Configuration (5 minutes)

1. **Store important credentials**

   ```bash
   # Save outputs to a secure file
   terraform output > outputs.txt

   # Get sensitive outputs
   terraform output -raw acr_admin_password > acr-password.txt
   ```

   IMPORTANT: Store these files securely, not in git!

2. **Configure kubectl context**

   ```bash
   kubectl config get-contexts
   kubectl config use-context nexusgames-staging-aks
   ```

3. **Create Kubernetes namespaces**

   ```bash
   kubectl create namespace nexusgames-apps
   kubectl create namespace nexusgames-data
   kubectl create namespace monitoring
   ```

4. **Set up Kubernetes secrets**

   ```bash
   # Create PostgreSQL connection secret
   kubectl create secret generic postgres-credentials \
     --namespace=nexusgames-apps \
     --from-literal=host=$(terraform output -raw postgresql_fqdn) \
     --from-literal=username=$(terraform output -raw postgres_admin_username) \
     --from-literal=password='YOUR_POSTGRES_PASSWORD'

   # Create ACR pull secret
   kubectl create secret docker-registry acr-credentials \
     --namespace=nexusgames-apps \
     --docker-server=$(terraform output -raw acr_login_server) \
     --docker-username=$(terraform output -raw acr_admin_username) \
     --docker-password=$(terraform output -raw acr_admin_password)
   ```

5. **Test deployment readiness**

   ```bash
   # Deploy a test nginx pod
   kubectl run nginx-test --image=nginx:latest -n nexusgames-apps
   kubectl get pods -n nexusgames-apps -w

   # Clean up
   kubectl delete pod nginx-test -n nexusgames-apps
   ```

## Cost Management Setup

### 1. Configure Auto-Shutdown

**Option A: Manual Scripts**

```bash
# Make scripts executable (Linux/Mac)
chmod +x scripts/*.sh

# Test stop/start
./scripts/stop-staging.sh
./scripts/start-staging.sh
```

**Option B: Scheduled Shutdown (GitHub Actions)**

Create `.github/workflows/aks-scheduler.yml`:

```yaml
name: AKS Cost Optimization

on:
  schedule:
    # Stop at 7 PM EST (midnight UTC) on weekdays
    - cron: '0 0 * * 1-5'
    # Start at 8 AM EST (1 PM UTC) on weekdays
    - cron: '0 13 * * 1-5'
  workflow_dispatch:

jobs:
  manage-cluster:
    runs-on: ubuntu-latest
    steps:
      - uses: azure/login@v1
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Stop AKS Evening
        if: github.event.schedule == '0 0 * * 1-5'
        run: |
          az aks stop \
            --resource-group nexusgames-staging-rg \
            --name nexusgames-staging-aks

      - name: Start AKS Morning
        if: github.event.schedule == '0 13 * * 1-5'
        run: |
          az aks start \
            --resource-group nexusgames-staging-rg \
            --name nexusgames-staging-aks
```

### 2. Set Budget Alerts

```bash
# Create budget for staging
az consumption budget create \
  --budget-name staging-monthly-budget \
  --amount 200 \
  --category Cost \
  --time-grain Monthly \
  --start-date $(date +%Y-%m-01) \
  --notifications \
    actual=80 \
    contact-emails="your.email@example.com" \
  --notifications \
    actual=100 \
    contact-emails="your.email@example.com"
```

### 3. Enable Cost Analysis

In Azure Portal:
1. Navigate to Resource Group: nexusgames-staging-rg
2. Select "Cost analysis" from left menu
3. Enable cost tracking tags
4. Set up custom cost views

## Monitoring Setup

### 1. Access Monitoring Dashboards

```bash
# Get Log Analytics workspace details
az monitor log-analytics workspace show \
  --resource-group nexusgames-staging-rg \
  --workspace-name $(terraform output -raw log_analytics_workspace_name)

# Get Application Insights details
az monitor app-insights component show \
  --resource-group nexusgames-staging-rg \
  --app $(terraform output -raw application_insights_name)
```

### 2. Configure Alert Rules

Alerts are pre-configured for:
- High CPU usage (>80% warning, >95% critical)
- High memory usage (>85% warning, >95% critical)
- Pod failures
- Database connection issues

### 3. View Logs

```bash
# AKS logs
kubectl logs -n kube-system -l component=kube-apiserver

# Application Insights query
az monitor app-insights query \
  --app $(terraform output -raw application_insights_name) \
  --analytics-query "requests | take 100"
```

## Troubleshooting Common Issues

### Issue 1: Terraform Backend Initialization Failed

**Symptoms:** `Error: Failed to get existing workspaces`

**Solution:**
```bash
# Ensure you're logged in
az login

# Verify storage account exists
az storage account show --name nexusgamestfstate --resource-group nexusgames-tfstate-rg

# Clear local state and reinitialize
rm -rf .terraform .terraform.lock.hcl
terraform init
```

### Issue 2: AKS Nodes Not Ready

**Symptoms:** `kubectl get nodes` shows NotReady

**Solution:**
```bash
# Wait a few minutes after cluster creation
sleep 300

# Check node events
kubectl describe nodes

# Check system pods
kubectl get pods -n kube-system

# Restart cluster if needed
az aks stop --resource-group nexusgames-staging-rg --name nexusgames-staging-aks
az aks start --resource-group nexusgames-staging-rg --name nexusgames-staging-aks
```

### Issue 3: Cannot Connect to PostgreSQL

**Symptoms:** Connection timeout or permission denied

**Solution:**
```bash
# Add your IP to firewall
MY_IP=$(curl -s ifconfig.me)
az postgres flexible-server firewall-rule create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-pgsql \
  --rule-name AllowMyIP \
  --start-ip-address $MY_IP \
  --end-ip-address $MY_IP

# Verify firewall rules
az postgres flexible-server firewall-rule list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-pgsql
```

### Issue 4: High Azure Costs

**Symptoms:** Bill higher than expected

**Solution:**
```bash
# Check if AKS is stopped
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --query powerState.code

# Stop AKS when not in use
./scripts/stop-staging.sh

# Review resource usage
az consumption usage list \
  --start-date $(date -d "7 days ago" +%Y-%m-%d) \
  --end-date $(date +%Y-%m-%d)
```

## Next Steps

1. **Deploy Redis and Kafka** to AKS using Helm charts
2. **Set up CI/CD pipelines** with GitHub Actions or Azure DevOps
3. **Deploy application microservices** to AKS
4. **Configure GitOps** with ArgoCD or Flux
5. **Set up monitoring** with Prometheus and Grafana
6. **Implement backup strategy** with Velero

## Maintenance Schedule

- **Daily**: Stop/start AKS cluster (automated or manual)
- **Weekly**: Review costs and adjust resources
- **Monthly**: Update Kubernetes version and security patches
- **Quarterly**: Review and optimize infrastructure

## Cleanup

To destroy the entire staging environment:

```bash
# Preview what will be destroyed
terraform plan -destroy

# Destroy all resources
terraform destroy

# Clean up backend (optional)
az group delete --name nexusgames-tfstate-rg --yes
```

## Additional Resources

- [Full Documentation](./README.md)
- [Quick Start Guide](./QUICK-START.md)
- [Terraform Modules](../../modules/)
- [Azure AKS Best Practices](https://docs.microsoft.com/en-us/azure/aks/best-practices)
- [Kubernetes Documentation](https://kubernetes.io/docs/)

## Support

For issues or questions:
- Review logs: `kubectl logs` and Azure Portal
- Check documentation in `infrastructure/terraform/modules/`
- Contact DevOps team
- Create GitHub issue
