# Azure Key Vault Module

Terraform module for deploying Azure Key Vault with support for both staging and production configurations.

## Features

- RBAC-based authorization (modern approach replacing access policies)
- Configurable soft delete retention (7-90 days)
- Optional purge protection for production environments
- Private endpoint support for secure connectivity
- Network ACLs with deny-by-default for production
- Automatic DNS registration via Private DNS Zone Groups

## Usage

### Staging Environment

```hcl
module "key_vault_staging" {
  source = "../../modules/key-vault"

  name_prefix         = "nexus-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"

  # Staging configuration: open network access
  enable_private_endpoint = false
  soft_delete_days        = 7
  enable_purge_protection = false

  tags = {
    Environment = "staging"
    ManagedBy   = "terraform"
  }
}
```

### Production Environment

```hcl
module "key_vault_prod" {
  source = "../../modules/key-vault"

  name_prefix         = "nexus-prod"
  resource_group_name = azurerm_resource_group.prod.name
  location            = "eastus"

  # Production configuration: private endpoint with purge protection
  enable_private_endpoint = true
  subnet_id               = module.networking.private_endpoints_subnet_id
  private_dns_zone_id     = azurerm_private_dns_zone.keyvault.id
  soft_delete_days        = 90
  enable_purge_protection = true

  tags = {
    Environment = "production"
    ManagedBy   = "terraform"
  }
}
```

## Variables

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| name_prefix | Prefix for resource naming | string | - | yes |
| resource_group_name | Resource group name | string | - | yes |
| location | Azure region | string | - | yes |
| subnet_id | Subnet ID for private endpoint | string | null | no |
| enable_private_endpoint | Enable private endpoint | bool | false | no |
| soft_delete_days | Soft delete retention days (7-90) | number | 7 | no |
| enable_purge_protection | Enable purge protection | bool | false | no |
| private_dns_zone_id | Private DNS Zone ID | string | null | no |
| tags | Resource tags | map(string) | {} | no |

## Outputs

| Name | Description |
|------|-------------|
| vault_id | Azure resource ID of the Key Vault |
| vault_uri | URI for API access |
| vault_name | Key Vault resource name |
| private_endpoint_id | Private endpoint resource ID (if enabled) |
| private_endpoint_ip | Private endpoint IP address (if enabled) |

## Environment-Specific Configurations

### Staging
- **Soft Delete**: 7 days (faster cleanup)
- **Purge Protection**: Disabled (easier to recreate)
- **Network Access**: Public (allow from anywhere)
- **Private Endpoint**: Not required

### Production
- **Soft Delete**: 90 days (compliance & safety)
- **Purge Protection**: Enabled (prevent accidental deletion)
- **Network Access**: Private only (deny by default)
- **Private Endpoint**: Required (secure connectivity)

## Security Considerations

1. **RBAC Authorization**: Use Azure AD identities and role assignments instead of access policies
2. **Purge Protection**: Once enabled, cannot be disabled - protects against malicious deletion
3. **Soft Delete**: Always enabled - provides recovery window for deleted secrets
4. **Network ACLs**: Production environments should use private endpoints with deny-by-default rules
5. **Azure Services Bypass**: Trusted Microsoft services can bypass network rules

## Private DNS Zone Setup

When using private endpoints, create the Private DNS Zone:

```hcl
resource "azurerm_private_dns_zone" "keyvault" {
  name                = "privatelink.vaultcore.azure.net"
  resource_group_name = azurerm_resource_group.networking.name
}

resource "azurerm_private_dns_zone_virtual_network_link" "keyvault" {
  name                  = "keyvault-dns-link"
  resource_group_name   = azurerm_resource_group.networking.name
  private_dns_zone_name = azurerm_private_dns_zone.keyvault.name
  virtual_network_id    = azurerm_virtual_network.main.id
}
```

## Required RBAC Roles

Assign appropriate roles to service principals and users:

- **Key Vault Administrator**: Full management access
- **Key Vault Secrets Officer**: Create/manage secrets
- **Key Vault Secrets User**: Read secrets only
- **Key Vault Certificates Officer**: Manage certificates
- **Key Vault Crypto Officer**: Manage keys

Example:

```hcl
resource "azurerm_role_assignment" "app_secrets_user" {
  scope                = module.key_vault_prod.vault_id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
}
```
