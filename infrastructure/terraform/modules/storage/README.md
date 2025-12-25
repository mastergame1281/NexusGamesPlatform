# Azure Storage Account Terraform Module

Production-ready Terraform module for creating and managing Azure Storage Accounts with comprehensive configuration for multiple use cases including Terraform state storage, Velero backups, application assets, audit logs, and database backups.

## Features

- **Multiple Storage Configurations**: Support for Standard and Premium tiers with various replication options
- **Security Hardened**: TLS 1.2+, private endpoints, network rules, managed identities
- **Lifecycle Management**: Automated tiering and retention policies for cost optimization
- **Backup Support**: Dedicated containers for Velero, database backups, and audit logs
- **Monitoring**: Diagnostic settings integration with Log Analytics
- **Compliance**: Blob versioning, soft delete, change feed, and CORS support
- **Network Isolation**: Private endpoint support with DNS integration
- **GitOps Ready**: Declarative configuration with comprehensive outputs

## Usage

### Basic Development Storage

```hcl
module "storage_dev" {
  source = "../modules/storage"

  name_prefix         = "nexus"
  environment         = "dev"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location

  # Development configuration
  account_tier     = "Standard"
  replication_type = "LRS"

  # Enable all containers for development
  create_velero_container     = true
  create_assets_container     = true
  create_audit_container      = true
  create_db_backup_container  = true

  # Basic security
  enable_network_rules = false
  enable_versioning    = true

  tags = {
    Project = "NexusGames"
    Purpose = "Development Storage"
  }
}
```

### Production Storage with Private Endpoint

```hcl
module "storage_prod" {
  source = "../modules/storage"

  name_prefix         = "nexus"
  environment         = "prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location

  # Production tier with geo-redundancy
  account_tier     = "Standard"
  replication_type = "GZRS"  # Geo-zone redundant
  access_tier      = "Hot"

  # Enable required containers
  create_velero_container    = true
  create_assets_container    = true
  create_audit_container     = true
  create_db_backup_container = true

  # Enhanced security
  min_tls_version                 = "TLS1_2"
  shared_access_key_enabled       = true  # For Velero
  public_network_access_enabled   = false # Private endpoint only
  allow_nested_items_to_be_public = false
  infrastructure_encryption_enabled = true

  # Network isolation
  enable_network_rules = true
  allowed_subnet_ids   = [
    azurerm_subnet.aks_nodes.id,
    azurerm_subnet.private_endpoints.id
  ]

  # Private endpoint
  enable_private_endpoint     = true
  private_endpoint_subnet_id  = azurerm_subnet.private_endpoints.id
  private_dns_zone_id         = azurerm_private_dns_zone.blob.id

  # Blob features
  enable_versioning  = true
  enable_change_feed = true
  soft_delete_retention_days = 30
  container_soft_delete_days = 7

  # Lifecycle management
  enable_lifecycle_management = true
  backup_retention_days       = 30
  audit_log_deletion_days     = 365
  db_backup_deletion_days     = 90

  # Monitoring
  enable_diagnostic_settings = true
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  # Managed identity
  identity_type = "SystemAssigned"

  tags = {
    Project     = "NexusGames"
    Environment = "Production"
    Compliance  = "Required"
    Backup      = "Enabled"
  }
}
```

### Terraform State Storage Account

```hcl
module "storage_tfstate" {
  source = "../modules/storage"

  name_prefix         = "nexustf"
  environment         = "shared"
  resource_group_name = azurerm_resource_group.tfstate.name
  location            = "eastus"

  # Standard tier with zone redundancy
  account_tier     = "Standard"
  replication_type = "ZRS"

  # Only create tfstate container
  create_tfstate_container    = true
  create_velero_container     = false
  create_assets_container     = false
  create_audit_container      = false
  create_db_backup_container  = false

  # Security for tfstate
  enable_versioning              = true  # Critical for state versioning
  soft_delete_retention_days     = 30
  shared_access_key_enabled      = true  # Required for Terraform
  allow_nested_items_to_be_public = false

  # Network rules for CI/CD
  enable_network_rules = true
  allowed_ip_ranges    = [
    "203.0.113.0/24",  # CI/CD pipeline IPs
    "198.51.100.0/24"  # Developer VPN
  ]

  tags = {
    Purpose     = "Terraform State"
    Critical    = "true"
    BackupDaily = "true"
  }
}

# Output backend configuration
output "terraform_backend_config" {
  value = {
    resource_group_name  = module.storage_tfstate.terraform_backend_config.resource_group_name
    storage_account_name = module.storage_tfstate.terraform_backend_config.storage_account_name
    container_name       = module.storage_tfstate.terraform_backend_config.container_name
    key                  = "prod.terraform.tfstate"
  }
}
```

### Velero Backup Storage

```hcl
module "storage_velero" {
  source = "../modules/storage"

  name_prefix         = "nexusvel"
  environment         = "prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location

  # Standard with geo-redundancy for DR
  account_tier     = "Standard"
  replication_type = "GRS"

  # Only Velero container
  create_velero_container = true
  create_tfstate_container = false
  create_assets_container = false
  create_audit_container = false
  create_db_backup_container = false

  # Velero requirements
  shared_access_key_enabled = true
  enable_versioning         = false  # Velero manages versions
  soft_delete_retention_days = 7

  # Lifecycle - delete backups after 30 days
  enable_lifecycle_management = true
  backup_retention_days       = 30

  # Network access from AKS cluster
  enable_network_rules = true
  allowed_subnet_ids   = [azurerm_subnet.aks_nodes.id]

  tags = {
    Purpose = "Kubernetes Backups"
    Tool    = "Velero"
  }
}

# Output Velero configuration
output "velero_config" {
  value     = module.storage_velero.velero_config
  sensitive = false
}
```

### Storage with Custom Containers

```hcl
module "storage_custom" {
  source = "../modules/storage"

  name_prefix         = "nexus"
  environment         = "prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location

  account_tier     = "Standard"
  replication_type = "ZRS"

  # Standard containers
  create_assets_container = true
  create_audit_container  = true

  # Additional custom containers
  additional_containers = {
    game_replays = {
      name                  = "game-replays"
      container_access_type = "private"
    }
    player_uploads = {
      name                  = "player-uploads"
      container_access_type = "private"
    }
    analytics_data = {
      name                  = "analytics-data"
      container_access_type = "private"
    }
  }

  tags = {
    Project = "NexusGames"
  }
}
```

### Storage with CORS for Web Applications

```hcl
module "storage_web" {
  source = "../modules/storage"

  name_prefix         = "nexusweb"
  environment         = "prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location

  account_tier     = "Standard"
  replication_type = "ZRS"
  access_tier      = "Hot"

  create_assets_container = true

  # Enable CORS for web access
  enable_cors = true
  cors_rules = [
    {
      allowed_origins    = ["https://nexusgames.com", "https://www.nexusgames.com"]
      allowed_methods    = ["GET", "HEAD", "OPTIONS"]
      allowed_headers    = ["*"]
      exposed_headers    = ["*"]
      max_age_in_seconds = 3600
    }
  ]

  tags = {
    Purpose = "Web Assets"
  }
}
```

## Requirements

| Name | Version |
|------|---------|
| terraform | >= 1.5.0 |
| azurerm | ~> 3.0 |

## Providers

| Name | Version |
|------|---------|
| azurerm | ~> 3.0 |

## Resources Created

- `azurerm_storage_account` - Main storage account
- `azurerm_storage_container` - Blob containers (conditional)
- `azurerm_storage_management_policy` - Lifecycle management policies
- `azurerm_storage_blob_inventory_policy` - Blob inventory for compliance
- `azurerm_private_endpoint` - Private endpoint for blob storage (conditional)
- `azurerm_monitor_diagnostic_setting` - Diagnostic settings for monitoring

## Inputs

### Required Inputs

| Name | Description | Type |
|------|-------------|------|
| name_prefix | Prefix for resource names (max 10 chars) | `string` |
| environment | Environment name (dev, staging, prod) | `string` |
| resource_group_name | Name of the resource group | `string` |
| location | Azure region | `string` |

### Storage Configuration

| Name | Description | Type | Default |
|------|-------------|------|---------|
| account_tier | Storage tier (Standard/Premium) | `string` | `"Standard"` |
| replication_type | Replication type (LRS/ZRS/GRS/GZRS) | `string` | `"ZRS"` |
| access_tier | Default access tier (Hot/Cool) | `string` | `"Hot"` |

### Security

| Name | Description | Type | Default |
|------|-------------|------|---------|
| min_tls_version | Minimum TLS version | `string` | `"TLS1_2"` |
| shared_access_key_enabled | Enable shared access keys | `bool` | `true` |
| public_network_access_enabled | Enable public network access | `bool` | `true` |
| allow_nested_items_to_be_public | Allow public containers | `bool` | `false` |
| infrastructure_encryption_enabled | Enable double encryption | `bool` | `false` |

### Blob Properties

| Name | Description | Type | Default |
|------|-------------|------|---------|
| enable_versioning | Enable blob versioning | `bool` | `true` |
| enable_change_feed | Enable change feed | `bool` | `false` |
| soft_delete_retention_days | Soft delete retention (7-365) | `number` | `30` |
| container_soft_delete_days | Container soft delete (7-365) | `number` | `7` |

### Network Configuration

| Name | Description | Type | Default |
|------|-------------|------|---------|
| enable_network_rules | Enable network restrictions | `bool` | `false` |
| allowed_subnet_ids | Allowed subnet IDs | `list(string)` | `[]` |
| allowed_ip_ranges | Allowed IP ranges (CIDR) | `list(string)` | `[]` |

### Private Endpoint

| Name | Description | Type | Default |
|------|-------------|------|---------|
| enable_private_endpoint | Enable private endpoint | `bool` | `false` |
| private_endpoint_subnet_id | Subnet ID for private endpoint | `string` | `""` |
| private_dns_zone_id | Private DNS zone ID | `string` | `""` |

### Container Configuration

| Name | Description | Type | Default |
|------|-------------|------|---------|
| create_tfstate_container | Create Terraform state container | `bool` | `false` |
| create_velero_container | Create Velero backup container | `bool` | `false` |
| create_assets_container | Create assets container | `bool` | `false` |
| create_audit_container | Create audit logs container | `bool` | `false` |
| create_db_backup_container | Create database backup container | `bool` | `false` |

### Lifecycle Management

| Name | Description | Type | Default |
|------|-------------|------|---------|
| enable_lifecycle_management | Enable lifecycle policies | `bool` | `true` |
| backup_retention_days | Velero backup retention | `number` | `30` |
| audit_log_deletion_days | Audit log deletion after days | `number` | `365` |
| db_backup_deletion_days | DB backup deletion after days | `number` | `90` |

## Outputs

| Name | Description | Sensitive |
|------|-------------|-----------|
| storage_account_id | Storage account ID | No |
| storage_account_name | Storage account name | No |
| primary_blob_endpoint | Primary blob endpoint URL | No |
| primary_access_key | Primary access key | Yes |
| primary_connection_string | Primary connection string | Yes |
| container_ids | Map of container IDs | No |
| identity_principal_id | Managed identity principal ID | No |
| velero_config | Velero configuration | No |
| terraform_backend_config | Terraform backend config | No |

## Storage Account Naming

Storage account names must be globally unique and follow Azure constraints:
- 3-24 characters
- Lowercase letters and numbers only
- Must be globally unique across all Azure

The module automatically generates a compliant name: `${name_prefix}${environment}sa`

Example: `name_prefix = "nexus"` + `environment = "prod"` = `nexusprodsa`

## Lifecycle Management Policies

### Audit Logs
- **30 days**: Move to Cool tier
- **90 days**: Move to Archive tier
- **365 days**: Delete

### Velero Backups
- **backup_retention_days**: Delete (default 30 days)

### Database Backups
- **7 days**: Move to Cool tier
- **30 days**: Move to Archive tier
- **90 days**: Delete

### Terraform State
- **90 days**: Delete old versions (keeps current)

## Private Endpoint Configuration

For production environments, use private endpoints for enhanced security:

```hcl
# Create Private DNS Zone (once per subscription)
resource "azurerm_private_dns_zone" "blob" {
  name                = "privatelink.blob.core.windows.net"
  resource_group_name = azurerm_resource_group.main.name
}

# Link to VNet
resource "azurerm_private_dns_zone_virtual_network_link" "blob" {
  name                  = "blob-vnet-link"
  resource_group_name   = azurerm_resource_group.main.name
  private_dns_zone_name = azurerm_private_dns_zone.blob.name
  virtual_network_id    = azurerm_virtual_network.main.id
}

# Use in storage module
module "storage" {
  # ... other config ...

  enable_private_endpoint     = true
  private_endpoint_subnet_id  = azurerm_subnet.private_endpoints.id
  private_dns_zone_id         = azurerm_private_dns_zone.blob.id
  public_network_access_enabled = false
}
```

## Velero Integration

To configure Velero with this storage account:

```bash
# Get storage account credentials
AZURE_STORAGE_ACCOUNT=$(terraform output -raw storage_account_name)
AZURE_STORAGE_KEY=$(terraform output -raw primary_access_key)

# Install Velero
velero install \
  --provider azure \
  --plugins velero/velero-plugin-for-microsoft-azure:v1.9.0 \
  --bucket velero \
  --secret-file ./credentials-velero \
  --backup-location-config resourceGroup=<resource-group>,storageAccount=$AZURE_STORAGE_ACCOUNT \
  --snapshot-location-config resourceGroup=<resource-group>
```

## Terraform Backend Configuration

After creating a storage account for Terraform state:

```hcl
# backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexus-tfstate-rg"
    storage_account_name = "nexustfsharedsa"
    container_name       = "tfstate"
    key                  = "prod.terraform.tfstate"
  }
}
```

## Cost Optimization

- **Development**: Use `LRS` replication and `Cool` access tier
- **Production**: Use `ZRS` or `GZRS` for redundancy
- **Enable lifecycle management**: Automatically tier and delete old data
- **Use soft delete wisely**: Balance protection vs storage costs
- **Monitor access patterns**: Adjust access tier based on usage

## Security Best Practices

1. **Always use TLS 1.2 or higher**
2. **Disable public blob access** unless specifically needed
3. **Use private endpoints** in production
4. **Enable versioning** for critical data
5. **Configure network rules** to restrict access
6. **Use managed identities** instead of access keys when possible
7. **Enable diagnostic logging** for audit trails
8. **Implement lifecycle policies** to prevent data sprawl

## Troubleshooting

### Storage Account Name Already Exists
Storage account names must be globally unique. Change `name_prefix` or add random suffix.

### Private Endpoint DNS Not Resolving
Ensure Private DNS Zone is linked to your VNet and DNS zone group is configured.

### Access Denied from AKS
Add AKS node subnet to `allowed_subnet_ids` or use managed identity with RBAC.

### Lifecycle Policy Not Working
Ensure blobs are in the correct tier and prefix matches. Check policy is enabled.

## Examples

See the `/examples` directory for complete working examples:
- `examples/basic/` - Simple development storage
- `examples/production/` - Full production setup with private endpoint
- `examples/velero/` - Velero backup configuration
- `examples/tfstate/` - Terraform state storage

## License

MIT

## Authors

Created and maintained by the NexusGames Platform Team.
