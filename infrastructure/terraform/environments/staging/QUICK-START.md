# Quick Start - Staging Environment

Fast track guide to deploy NexusGames staging infrastructure.

## 5-Minute Setup

### 1. Prerequisites

```bash
# Verify tools are installed
terraform --version   # >= 1.6.0
az --version          # >= 2.50.0
kubectl version       # >= 1.28.0

# Login to Azure
az login
```

### 2. Create Backend Storage (One-Time)

```bash
az group create --name nexusgames-tfstate-rg --location eastus

az storage account create \
  --name nexusgamestfstate \
  --resource-group nexusgames-tfstate-rg \
  --location eastus \
  --sku Standard_LRS

az storage container create \
  --name tfstate \
  --account-name nexusgamestfstate
```

### 3. Configure Variables

```bash
cd infrastructure/terraform/environments/staging

# Edit terraform.tfvars
subscription_id = "$(az account show --query id -o tsv)"
tenant_id       = "$(az account show --query tenantId -o tsv)"
postgres_admin_password = "YourSecureP@ssw0rd123!"
```

### 4. Deploy

```bash
terraform init
terraform plan
terraform apply  # Type 'yes'
```

Wait 15-20 minutes for deployment.

### 5. Connect to AKS

```bash
# Get credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify
kubectl get nodes
```

## Daily Operations

### Start Your Day

```bash
# Start AKS cluster
.\scripts\start-staging.ps1   # Windows
./scripts/start-staging.sh    # Linux/Mac

# Wait 5-10 minutes for nodes to be ready
kubectl get nodes
```

### End Your Day

```bash
# Stop AKS cluster (saves costs)
.\scripts\stop-staging.ps1    # Windows
./scripts/stop-staging.sh     # Linux/Mac
```

## Common Commands

```bash
# View outputs
terraform output

# Get AKS credentials
az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

# Login to ACR
az acr login --name $(terraform output -raw acr_name)

# Connect to PostgreSQL
psql "host=$(terraform output -raw postgresql_fqdn) port=5432 dbname=gammatrix user=nexusadmin sslmode=require"

# View logs
az monitor log-analytics workspace show --resource-group nexusgames-staging-rg --workspace-name nexusgames-staging-logs

# Check costs
az consumption usage list --start-date $(date -d "first day of this month" +%Y-%m-%d)
```

## Quick Reference

| Resource | Name | Access |
|----------|------|--------|
| Resource Group | nexusgames-staging-rg | Azure Portal |
| AKS Cluster | nexusgames-staging-aks | kubectl |
| ACR | nexusgamesstaging.azurecr.io | docker login |
| PostgreSQL | nexusgames-staging-pgsql.postgres.database.azure.com | psql |
| Key Vault | nexusgames-staging-kv | az keyvault |
| Storage | nexusgamesstaging | az storage |

## Cost Savings

**Monthly Costs:**
- Running 24/7: ~$150-200
- Stop overnight (12h/day): ~$100-130 (save $50-70)
- Stop weekends + nights: ~$80-100 (save $70-100)

**Best Practice:** Stop AKS when not actively testing!

## Troubleshooting

### Nodes not ready?
```bash
kubectl get nodes
kubectl get pods -n kube-system
```

### Can't connect to PostgreSQL?
```bash
# Add your IP to firewall
az postgres flexible-server firewall-rule create \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-pgsql \
  --rule-name AllowMyIP \
  --start-ip-address $(curl -s ifconfig.me) \
  --end-ip-address $(curl -s ifconfig.me)
```

### High costs?
```bash
# Check if AKS is stopped
az aks show \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks \
  --query powerState.code
```

## Next Steps

1. Deploy Redis and Kafka to AKS (via Helm/kubectl)
2. Deploy application microservices
3. Configure CI/CD pipelines
4. Set up GitOps with ArgoCD or Flux

## Full Documentation

See [README.md](./README.md) for comprehensive documentation.
