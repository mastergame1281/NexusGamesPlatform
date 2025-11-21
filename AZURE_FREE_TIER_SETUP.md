# Azure Free-Tier Setup Guide

Complete guide to setting up NexusGames on Azure using free-tier resources.

## Overview

This deployment uses:
- **AKS**: 2x Standard_B2s nodes (4 vCPU, 8GB RAM total)
- **ACR**: Basic tier (10GB storage)
- **PostgreSQL**: B1ms Burstable (1 vCore, 2GB RAM)
- **Estimated cost**: ~$60-80/month

## Prerequisites

1. **Azure Account** with active subscription
2. **Azure CLI** installed and logged in
3. **kubectl** installed
4. **Docker** installed (for local builds)
5. **PowerShell 7+** (for scripts)

## Step 1: Verify Azure CLI

```powershell
# Login to Azure
az login

# Set subscription (if you have multiple)
az account list --output table
az account set --subscription "your-subscription-id"

# Verify login
az account show
```

## Step 2: Create Azure Infrastructure

```powershell
cd infrastructure/k8s/scripts
.\create-infrastructure.ps1
```

**What this creates:**
- Resource Group: `nexusgames-staging-rg`
- AKS Cluster: `nexusgames-staging-aks` (2x B2s nodes)
- ACR: `nexusgamesstaging.azurecr.io`
- PostgreSQL: `nexusgames-staging-db` (2 databases: kong, nexusgames)

**Time**: ~15-20 minutes

**Output**: `azure-credentials.env` (keep secure, add to `.gitignore`)

## Step 3: Configure kubectl

```bash
# Get AKS credentials
az aks get-credentials \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-aks

# Verify connection
kubectl get nodes
```

## Step 4: Set Up Kubernetes Secrets

```powershell
.\setup-secrets.ps1
```

**Prompts for**:
- Kong PostgreSQL password
- App PostgreSQL connection string

**Creates**:
- `kong-postgres-secret` in `gateway` namespace
- `app-db-secret` in `applications` namespace

## Step 5: Deploy to AKS

### Option A: Manual Deployment

```powershell
.\deploy.ps1
```

This script:
1. Builds Docker images for Kong + 10 services
2. Pushes images to ACR
3. Deploys Kong infrastructure (PostgreSQL, Kong, Redis)
4. Runs Kong migrations
5. Configures Kong routes
6. Deploys backend services

**Time**: ~20-30 minutes

### Option B: Azure DevOps Pipeline

See [AZURE_DEVOPS_PIPELINE_SETUP.md](AZURE_DEVOPS_PIPELINE_SETUP.md)

## Step 6: Verify Deployment

```bash
# Check pods
kubectl get pods -n gateway
kubectl get pods -n applications

# Get Kong LoadBalancer IP
kubectl get service kong-proxy -n gateway

# Test health endpoints
KONG_IP=$(kubectl get service kong-proxy -n gateway -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
curl http://$KONG_IP/casino/health
curl http://$KONG_IP/gammatrix/health
```

## Cost Breakdown

| Resource | SKU | Monthly Cost |
|----------|-----|--------------|
| AKS (2x B2s nodes) | Standard_B2s | ~$30 |
| PostgreSQL | B1ms Burstable | ~$25 |
| ACR | Basic | ~$5 |
| Load Balancer | Standard | ~$10 |
| **Total** | | **~$60-80** |

## Free-Tier Limits

### AKS
- 2 nodes maximum (2 vCPU, 4GB RAM each)
- No autoscaling
- Standard networking
- Azure Disk storage (Standard_LRS)

### ACR
- 10 GB storage
- 10 webhooks
- Basic tier (no geo-replication)

### PostgreSQL
- Single availability zone
- 32 GB storage
- 7-day backup retention
- No high availability

## Cost Optimization Tips

### 1. Stop AKS When Not in Use
```bash
# Stop cluster (saves compute costs)
az aks stop --name nexusgames-staging-aks --resource-group nexusgames-staging-rg

# Start cluster
az aks start --name nexusgames-staging-aks --resource-group nexusgames-staging-rg
```

### 2. Monitor Costs
```bash
# View cost analysis
az consumption usage list --start-date 2024-01-01 --end-date 2024-01-31
```

### 3. Set Budget Alerts
```bash
# Create budget alert in Azure Portal
# Settings → Cost Management → Budgets
```

### 4. Clean Up Unused Resources
```bash
# Delete ACR images
az acr repository list --name nexusgamesstaging --output table
az acr repository delete --name nexusgamesstaging --repository <repo-name> --yes

# Scale down services
kubectl scale deployment --replicas=0 --all -n applications
```

## Monitoring Costs

### Azure Portal
1. Navigate to **Cost Management + Billing**
2. View **Cost Analysis**
3. Filter by resource group: `nexusgames-staging-rg`

### Azure CLI
```bash
# Show current month costs
az consumption usage list \
  --start-date $(date -u -d "1 day ago" '+%Y-%m-%d') \
  --end-date $(date -u '+%Y-%m-%d') \
  --query "[?resourceGroup=='nexusgames-staging-rg']"
```

## Troubleshooting

### Issue: AKS Creation Times Out
**Solution**: AKS creation can take 15-20 minutes. Wait patiently.

### Issue: PostgreSQL Connection Refused
**Solution**: Check firewall rules:
```bash
az postgres flexible-server firewall-rule list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db
```

### Issue: Pods in Pending State
**Solution**: Check node resources:
```bash
kubectl describe nodes
kubectl top nodes
```

### Issue: Out of Memory (OOMKilled)
**Solution**: Reduce resource limits in `resources-patch.yaml`

### Issue: ACR Pull Failures
**Solution**: Verify ACR integration:
```bash
az aks check-acr \
  --name nexusgames-staging-aks \
  --resource-group nexusgames-staging-rg \
  --acr nexusgamesstaging.azurecr.io
```

## Cleanup

### Delete Specific Resources
```powershell
cd infrastructure/k8s/scripts
.\cleanup.ps1
```

### Delete Everything
```powershell
.\cleanup.ps1 -DeleteResourceGroup
```

Or manually:
```bash
az group delete --name nexusgames-staging-rg --yes
```

**Warning**: This deletes ALL resources and cannot be undone.

## Security Best Practices

### 1. Rotate Secrets Regularly
```bash
# Update PostgreSQL password
az postgres flexible-server update \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db \
  --admin-password <new-password>

# Update Kubernetes secrets
kubectl delete secret app-db-secret -n applications
.\setup-secrets.ps1
```

### 2. Restrict Network Access
```bash
# Update PostgreSQL firewall (remove 0.0.0.0-255.255.255.255)
az postgres flexible-server firewall-rule delete \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db \
  --rule-name AllowAKS

# Add specific AKS IP ranges
```

### 3. Enable Azure Defender
```bash
az security pricing create \
  --name KubernetesService \
  --tier Standard
```

### 4. Use Managed Identities
Already configured - AKS uses managed identity for ACR access.

## Backup and Disaster Recovery

### PostgreSQL Backups
```bash
# List backups
az postgres flexible-server backup list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db

# Restore from backup
az postgres flexible-server restore \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db-restored \
  --source-server nexusgames-staging-db \
  --restore-time "2024-01-15T10:00:00Z"
```

### AKS Backups
```bash
# Export Kubernetes manifests
kubectl get all -n gateway -o yaml > backup-gateway.yaml
kubectl get all -n applications -o yaml > backup-applications.yaml
```

## Scaling

### Vertical Scaling (Larger Nodes)
```bash
# Upgrade to B4ms (4 vCPU, 16GB RAM) - ~$120/month
az aks nodepool update \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name nodepool1 \
  --node-vm-size Standard_B4ms
```

### Horizontal Scaling (More Replicas)
```bash
# Scale specific service
kubectl scale deployment casino-engine --replicas=2 -n applications

# Scale all services
kubectl scale deployment --replicas=2 --all -n applications
```

**Note**: 2x B2s nodes may not support many replicas. Monitor resource usage.

## Next Steps

1. Set up Azure DevOps pipeline (see [AZURE_DEVOPS_PIPELINE_SETUP.md](AZURE_DEVOPS_PIPELINE_SETUP.md))
2. Configure monitoring with Azure Monitor
3. Set up custom domain with Azure DNS
4. Enable HTTPS with Let's Encrypt
5. Implement CI/CD with staging → production promotion

## Support

- Azure Documentation: https://docs.microsoft.com/azure
- AKS Troubleshooting: https://docs.microsoft.com/azure/aks/troubleshooting
- Cost Calculator: https://azure.microsoft.com/pricing/calculator/
