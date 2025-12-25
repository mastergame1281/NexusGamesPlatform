# Production Environment - NexusGames Platform

Production infrastructure for the NexusGames iGaming platform deployed in Azure Southeast Asia region with high availability, disaster recovery, and compliance configurations.

## Overview

This production environment includes:

- **AKS Cluster**: Multi-zone Kubernetes cluster with system and user node pools
- **PostgreSQL**: Flexible Server with HA, geo-redundant backups
- **Redis**: High-availability cluster (3 replicas) on Kubernetes
- **Kafka**: Distributed streaming platform (3 brokers) on Kubernetes
- **Azure Container Registry**: Premium SKU with geo-replication
- **Key Vault**: Premium SKU with HSM-backed keys
- **Storage Account**: Geo-redundant storage with versioning
- **Monitoring**: Log Analytics and Application Insights with 90-day retention
- **Bastion**: Secure RDP/SSH access to VMs

## Architecture Highlights

### Zero-Trust Networking
- All resources deployed in private subnets
- Only Kong API Gateway load balancer exposed to internet
- Private endpoints for ACR, Key Vault, Storage, PostgreSQL
- Network security groups on all subnets
- DDoS Protection Standard enabled

### High Availability
- Multi-AZ deployment (3 availability zones)
- PostgreSQL with zone-redundant HA
- Redis with sentinel (3 replicas)
- Kafka with 3 brokers and 3 ZooKeeper nodes
- AKS system nodes across 3 zones (min 3 nodes)

### Compliance
- **PCI DSS**: Encryption at rest and in transit, audit logging, key rotation
- **GDPR**: Data residency in Southeast Asia, data retention policies
- **ISO 27001**: Security controls, access management, monitoring

## Prerequisites

1. **Azure CLI**: `az --version` (v2.50.0+)
2. **Terraform**: `terraform --version` (v1.6.0+)
3. **kubectl**: `kubectl version` (v1.28.0+)
4. **Azure Subscription**: Production subscription with required quotas
5. **Permissions**: Owner or Contributor + User Access Administrator roles

## Initial Setup

### 1. Create Terraform State Storage

```bash
# Create resource group for state
az group create \
  --name nexusgames-tfstate-rg \
  --location southeastasia

# Create storage account for state
az storage account create \
  --name nexusgamestfstate \
  --resource-group nexusgames-tfstate-rg \
  --location southeastasia \
  --sku Standard_GRS \
  --encryption-services blob \
  --min-tls-version TLS1_2

# Create container for state files
az storage container create \
  --name tfstate \
  --account-name nexusgamestfstate \
  --auth-mode login
```

### 2. Configure Authentication

Set environment variables for Azure authentication:

```bash
# Export Azure credentials
export TF_VAR_subscription_id="your-subscription-id"
export TF_VAR_tenant_id="your-tenant-id"

# Optional: PagerDuty integration
export TF_VAR_pagerduty_integration_key="your-pagerduty-key"

# Login to Azure
az login --tenant $TF_VAR_tenant_id
az account set --subscription $TF_VAR_subscription_id
```

### 3. Review Configuration

Edit `terraform.tfvars` and update:

- **allowed_ip_ranges**: Add office/VPN IP ranges
- **alert_email_receivers**: Add team email addresses
- **additional_tags**: Add organization-specific tags

## Deployment

### Initialize Terraform

```bash
cd infrastructure/terraform/environments/production
terraform init
```

### Plan Deployment

```bash
terraform plan -out=production.tfplan
```

Review the plan carefully before applying. Expected resources: ~50-60 resources.

### Apply Infrastructure

```bash
# Apply the plan
terraform apply production.tfplan

# Or apply directly (with confirmation)
terraform apply
```

Deployment time: ~20-30 minutes

## Post-Deployment Configuration

### 1. Configure kubectl

```bash
az aks get-credentials \
  --resource-group nexusgames-production-rg \
  --name nexusgames-production-aks
```

### 2. Verify Cluster Access

```bash
kubectl get nodes
kubectl get namespaces
kubectl cluster-info
```

### 3. Configure ACR Integration

```bash
# Login to ACR
az acr login --name nexusgamesproductionacr

# Test pulling images
docker pull nexusgamesproductionacr.azurecr.io/hello-world:latest
```

### 4. Store Secrets in Key Vault

```bash
# Set PostgreSQL admin password
az keyvault secret set \
  --vault-name nexusgames-production-kv \
  --name database-admin-password \
  --value "your-secure-password"

# Set other secrets
az keyvault secret set \
  --vault-name nexusgames-production-kv \
  --name redis-password \
  --value "your-redis-password"
```

### 5. Deploy Applications

```bash
# Apply GitOps manifests
kubectl apply -k ../../k8s/overlays/production/
```

## Monitoring and Operations

### Access Monitoring

```bash
# Get Log Analytics Workspace ID
terraform output log_analytics_workspace_id

# Get Application Insights instrumentation key
terraform output application_insights_instrumentation_key
```

### View Logs

```bash
# Stream AKS logs
az aks show \
  --resource-group nexusgames-production-rg \
  --name nexusgames-production-aks \
  --query 'id' -o tsv | \
  xargs -I {} az monitor diagnostic-settings list --resource {}
```

### Access Bastion

1. Navigate to Azure Portal
2. Find "nexusgames-production-bastion"
3. Use Bastion to connect to VMs in the VNet

### Scale Cluster

```bash
# Scale user node pool
az aks nodepool scale \
  --resource-group nexusgames-production-rg \
  --cluster-name nexusgames-production-aks \
  --name user \
  --node-count 5
```

## Backup and Disaster Recovery

### PostgreSQL Backups

- **Automated backups**: Daily, 35-day retention
- **Geo-redundant**: Replicated to East Asia region
- **Point-in-time restore**: Up to 35 days

```bash
# List backups
az postgres flexible-server backup list \
  --resource-group nexusgames-production-rg \
  --name nexusgames-production-psql
```

### ACR Geo-Replication

Images are automatically replicated to `eastasia` region.

```bash
# Verify replication
az acr replication list \
  --registry nexusgamesproductionacr \
  --output table
```

### Storage Account

- **Replication**: Geo-redundant (GRS)
- **Soft delete**: 30-day retention
- **Versioning**: Enabled

## Security

### Network Security

```bash
# Verify private endpoints
az network private-endpoint list \
  --resource-group nexusgames-production-rg \
  --output table

# Check NSG rules
az network nsg list \
  --resource-group nexusgames-production-rg \
  --output table
```

### RBAC

```bash
# List role assignments
az role assignment list \
  --scope /subscriptions/$TF_VAR_subscription_id/resourceGroups/nexusgames-production-rg \
  --output table
```

### Compliance Scanning

```bash
# Run Azure Policy compliance scan
az policy state trigger-scan \
  --resource-group nexusgames-production-rg
```

## Cost Optimization

### Current Configuration Costs (Approximate)

- **AKS**: ~$230-$770/month (3-10 nodes)
- **PostgreSQL**: ~$200/month (Standard_D2s_v3)
- **ACR Premium**: ~$167/month (with geo-replication)
- **Bastion Standard**: ~$87/month
- **Storage GRS**: ~$0.05/GB/month
- **Log Analytics**: Based on ingestion (~$2.30/GB)

**Total estimated**: ~$700-$1,400/month (varies with scale)

### Cost Reduction Tips

1. **Use spot instances**: Enabled for batch workloads (up to 90% savings)
2. **Right-size nodes**: Monitor and adjust VM sizes
3. **Enable autoscaling**: Scale down during low traffic
4. **Archive old logs**: Move to cheaper storage after 90 days
5. **Reserved instances**: 1-3 year commitment for predictable workloads

```bash
# View current costs
az costmanagement query \
  --type Usage \
  --dataset-filter "{\"dimensions\":{\"name\":\"ResourceGroup\",\"operator\":\"In\",\"values\":[\"nexusgames-production-rg\"]}}"
```

## Troubleshooting

### AKS Node Not Ready

```bash
kubectl describe node <node-name>
kubectl get events --sort-by='.lastTimestamp'
```

### Pod Failures

```bash
kubectl get pods --all-namespaces | grep -v Running
kubectl logs <pod-name> -n <namespace>
kubectl describe pod <pod-name> -n <namespace>
```

### Database Connection Issues

```bash
# Test PostgreSQL connectivity
az postgres flexible-server connect \
  --name nexusgames-production-psql \
  --admin-user <admin-username> \
  --database gammatrix
```

### Storage Access Issues

```bash
# Verify storage firewall
az storage account network-rule list \
  --account-name nexusgamesproductionsa
```

## Maintenance

### Upgrade AKS

```bash
# Check available versions
az aks get-upgrades \
  --resource-group nexusgames-production-rg \
  --name nexusgames-production-aks

# Upgrade cluster (with downtime planning)
az aks upgrade \
  --resource-group nexusgames-production-rg \
  --name nexusgames-production-aks \
  --kubernetes-version 1.29.0
```

### Rotate Secrets

```bash
# Rotate Key Vault secrets
az keyvault secret set \
  --vault-name nexusgames-production-kv \
  --name database-admin-password \
  --value "new-secure-password"

# Update application pods to pick up new secrets
kubectl rollout restart deployment -n <namespace>
```

## Decommission

**WARNING**: Destroying production infrastructure is irreversible. Ensure proper approvals and backups.

```bash
# Create final backups
az postgres flexible-server backup create \
  --resource-group nexusgames-production-rg \
  --name nexusgames-production-psql

# Export configurations
kubectl get all --all-namespaces -o yaml > k8s-backup.yaml

# Destroy infrastructure
terraform destroy
```

## Support

- **Platform Team**: platform-team@nexusgames.com
- **On-Call**: oncall@nexusgames.com (24/7)
- **PagerDuty**: Critical alerts automatically trigger pages
- **Documentation**: https://docs.nexusgames.internal

## Compliance and Audit

- **Audit logs**: Stored in Log Analytics for 90 days
- **Access logs**: All resource access logged
- **Compliance reports**: Generated monthly via Azure Policy
- **Security scans**: Weekly vulnerability scans
- **Penetration testing**: Quarterly external assessments

## References

- [Terraform AzureRM Provider](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs)
- [AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/architecture/framework/)
- [PCI DSS on Azure](https://learn.microsoft.com/en-us/azure/compliance/offerings/offering-pci-dss)
- [GDPR on Azure](https://learn.microsoft.com/en-us/azure/compliance/offerings/offering-gdpr)
