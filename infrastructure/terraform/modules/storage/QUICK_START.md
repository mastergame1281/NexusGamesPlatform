# Azure Storage Module - Quick Start Guide

## 5-Minute Setup

### Step 1: Copy Module Call

```hcl
module "storage" {
  source = "./modules/storage"

  # Required
  name_prefix         = "nexus"      # Max 10 chars, lowercase
  environment         = "dev"         # dev, staging, or prod
  resource_group_name = "nexus-dev-rg"
  location            = "eastus"

  # Storage tier
  account_tier     = "Standard"
  replication_type = "LRS"  # LRS=cheap, ZRS=reliable, GRS=geo-redundant

  # Enable containers
  create_velero_container    = true
  create_assets_container    = true
  create_audit_container     = true
  create_db_backup_container = true

  tags = {
    Project = "NexusGames"
  }
}
```

### Step 2: Get Outputs

```hcl
# Add to your outputs.tf
output "storage_account_name" {
  value = module.storage.storage_account_name
}

output "storage_connection_string" {
  value     = module.storage.primary_connection_string
  sensitive = true
}

output "storage_containers" {
  value = module.storage.container_names
}
```

### Step 3: Deploy

```bash
terraform init
terraform plan
terraform apply
```

### Step 4: Use Storage

```bash
# Get credentials
export STORAGE_ACCOUNT=$(terraform output -raw storage_account_name)
export STORAGE_KEY=$(terraform output -raw storage_connection_string)

# Test access
az storage container list --connection-string "$STORAGE_KEY"
```

## Common Configurations

### Development (Cost-Optimized)
```hcl
account_tier     = "Standard"
replication_type = "LRS"  # ~$20/month
enable_versioning = false
backup_retention_days = 7
```

### Production (Secure)
```hcl
account_tier     = "Standard"
replication_type = "GZRS"  # ~$150/month

# Security
enable_private_endpoint = true
public_network_access_enabled = false
infrastructure_encryption_enabled = true

# Data protection
enable_versioning = true
soft_delete_retention_days = 30
backup_retention_days = 30
```

### Terraform State
```hcl
name_prefix         = "nexustf"
environment         = "shared"
replication_type    = "ZRS"

create_tfstate_container = true
enable_versioning        = true  # Important!

# Then configure backend:
terraform {
  backend "azurerm" {
    resource_group_name  = "nexus-tfstate-rg"
    storage_account_name = "nexustfsharedsa"
    container_name       = "tfstate"
    key                  = "prod.terraform.tfstate"
  }
}
```

### Velero Backups
```hcl
name_prefix         = "nexusvel"
replication_type    = "GRS"  # Geo-redundant for DR

create_velero_container = true
backup_retention_days   = 30

# Install Velero:
velero install \
  --provider azure \
  --bucket velero \
  --backup-location-config \
    resourceGroup=nexus-prod-rg,\
    storageAccount=nexusvelprodsa
```

## Container Usage

### Upload to Container
```bash
# Using Azure CLI
az storage blob upload \
  --account-name nexusprodsa \
  --container-name assets \
  --name myfile.jpg \
  --file ./myfile.jpg

# Using connection string
az storage blob upload \
  --connection-string "$STORAGE_KEY" \
  --container-name assets \
  --name myfile.jpg \
  --file ./myfile.jpg
```

### Access from Application
```bash
# Environment variables
AZURE_STORAGE_ACCOUNT=nexusprodsa
AZURE_STORAGE_CONTAINER=assets
AZURE_STORAGE_KEY=<key>

# Or use connection string
AZURE_STORAGE_CONNECTION_STRING="DefaultEndpointsProtocol=https;..."
```

## Security Modes

### Public (Development Only)
```hcl
public_network_access_enabled = true
enable_network_rules = false
allow_nested_items_to_be_public = false  # Still keep containers private
```

### Restricted (IP Whitelist)
```hcl
enable_network_rules = true
allowed_ip_ranges = [
  "203.0.113.0/24",  # Office
  "198.51.100.50/32" # CI/CD
]
```

### Private (Production)
```hcl
public_network_access_enabled = false
enable_private_endpoint = true
private_endpoint_subnet_id = azurerm_subnet.pe.id
private_dns_zone_id = azurerm_private_dns_zone.blob.id
```

## Cost Comparison

| Configuration | Monthly Cost | Use Case |
|--------------|--------------|----------|
| Dev (LRS, 100GB) | ~$20 | Development/testing |
| Prod (ZRS, 500GB) | ~$100 | Production single-region |
| Prod (GZRS, 500GB) | ~$150 | Production multi-region |
| Prod + Private Endpoint | +$7/endpoint | Enhanced security |

## Lifecycle Policies

### Auto-delete Backups
```hcl
backup_retention_days = 30  # Delete Velero backups after 30 days
```

### Archive Audit Logs
```hcl
audit_log_cool_tier_days = 30     # Move to Cool tier
audit_log_archive_tier_days = 90  # Move to Archive tier
audit_log_deletion_days = 365     # Delete after 1 year
```

### Database Backup Management
```hcl
db_backup_cool_tier_days = 7      # Cool after 7 days
db_backup_archive_tier_days = 30  # Archive after 30 days
db_backup_deletion_days = 90      # Delete after 90 days
```

## Troubleshooting

### Name Already Exists
```hcl
# Add random suffix
resource "random_string" "storage" {
  length  = 4
  special = false
  upper   = false
}

name_prefix = "nexus${random_string.storage.result}"
```

### Can't Access from AKS
```hcl
# Add AKS subnet to network rules
enable_network_rules = true
allowed_subnet_ids = [
  azurerm_subnet.aks_nodes.id
]
```

### Private Endpoint Not Working
```hcl
# 1. Create Private DNS Zone
resource "azurerm_private_dns_zone" "blob" {
  name = "privatelink.blob.core.windows.net"
  resource_group_name = var.rg_name
}

# 2. Link to VNet
resource "azurerm_private_dns_zone_virtual_network_link" "blob" {
  name = "blob-vnet-link"
  resource_group_name = var.rg_name
  private_dns_zone_name = azurerm_private_dns_zone.blob.name
  virtual_network_id = var.vnet_id
}

# 3. Pass to module
private_dns_zone_id = azurerm_private_dns_zone.blob.id
```

## Validation

### Quick Check
```bash
# Validate syntax
terraform validate

# Check formatting
terraform fmt -recursive

# Preview changes
terraform plan
```

### Full Validation (PowerShell)
```powershell
.\validate.ps1
```

### Full Validation (Bash)
```bash
chmod +x validate.sh
./validate.sh
```

## Integration Examples

### Kubernetes Secret
```yaml
apiVersion: v1
kind: Secret
metadata:
  name: storage-credentials
type: Opaque
data:
  storage-account: bmV4dXNwcm9kc2E=  # base64 encoded
  storage-key: <base64-encoded-key>
```

### Application Config
```yaml
storage:
  account: nexusprodsa
  container: assets
  endpoint: https://nexusprodsa.blob.core.windows.net
  useMangedIdentity: true  # Preferred over keys
```

### Terraform Backend
```bash
# Initialize backend
terraform init \
  -backend-config="resource_group_name=nexus-tfstate-rg" \
  -backend-config="storage_account_name=nexustfsharedsa" \
  -backend-config="container_name=tfstate" \
  -backend-config="key=prod.terraform.tfstate"
```

## Best Practices

✓ **Use ZRS or GZRS in production** for high availability
✓ **Enable versioning** for critical data (tfstate, backups)
✓ **Use private endpoints** in production environments
✓ **Enable lifecycle policies** to control costs
✓ **Use managed identities** instead of access keys
✓ **Enable diagnostic logging** for security monitoring
✓ **Tag resources** for cost tracking
✓ **Test in dev first** before production deployment

✗ **Don't use LRS** in production (single data center)
✗ **Don't allow public blob access** unless required
✗ **Don't commit access keys** to version control
✗ **Don't skip backup retention policies**
✗ **Don't use weak TLS versions** (1.0, 1.1)

## Next Steps

1. **Read full documentation**: `README.md`
2. **Review examples**: `examples.tfvars`
3. **Run validation**: `validate.ps1` or `validate.sh`
4. **Test in dev**: Deploy to development first
5. **Monitor costs**: Set up Azure Cost Management alerts
6. **Configure backups**: Set up Velero or backup solutions
7. **Implement RBAC**: Use managed identities for access

## Support

- Full documentation: `README.md`
- Implementation details: `SUMMARY.md`
- Variables reference: `variables.tf`
- Examples: `examples.tfvars`

## Quick Reference

| Variable | Dev Value | Prod Value |
|----------|-----------|------------|
| account_tier | Standard | Standard |
| replication_type | LRS | GZRS |
| enable_versioning | false | true |
| enable_private_endpoint | false | true |
| backup_retention_days | 7 | 30 |
| soft_delete_retention_days | 7 | 30 |

---

**Module Version**: 1.0.0
**Last Updated**: 2025-12-18
**Terraform Version**: >= 1.5.0
**AzureRM Provider**: ~> 3.0
