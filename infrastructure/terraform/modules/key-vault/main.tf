# Azure Key Vault Module
# Provides secure secrets management for NexusGames Platform
# Supports both staging (open network) and production (private endpoint) configurations

terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
}

# Key Vault resource with RBAC authorization
resource "azurerm_key_vault" "main" {
  name                = "${var.name_prefix}-kv"
  location            = var.location
  resource_group_name = var.resource_group_name
  tenant_id           = data.azurerm_client_config.current.tenant_id

  # SKU Configuration
  sku_name = "standard"

  # Soft Delete Configuration
  # Staging: 7 days for faster cleanup
  # Production: 90 days for compliance and safety
  soft_delete_retention_days = var.soft_delete_days

  # Purge Protection
  # Production only - prevents permanent deletion even by admins
  # Disabled in staging for easier cleanup
  purge_protection_enabled = var.enable_purge_protection

  # RBAC Authorization (modern approach, replaces access policies)
  enable_rbac_authorization = true

  # Network Access Control
  # Production: Deny by default, access via private endpoint
  # Staging: Allow public access for easier development
  network_acls {
    bypass         = "AzureServices"
    default_action = var.enable_private_endpoint ? "Deny" : "Allow"
  }

  # Additional security settings
  enabled_for_deployment          = false
  enabled_for_disk_encryption     = false
  enabled_for_template_deployment = false

  tags = var.tags
}

# Private Endpoint for Production
# Provides secure, private connectivity to Key Vault over Azure backbone
resource "azurerm_private_endpoint" "vault" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-kv-pe"
  location            = var.location
  resource_group_name = var.resource_group_name
  subnet_id           = var.subnet_id

  private_service_connection {
    name                           = "${var.name_prefix}-kv-psc"
    private_connection_resource_id = azurerm_key_vault.main.id
    subresource_names              = ["vault"]
    is_manual_connection           = false
  }

  # Private DNS Zone Group for automatic DNS registration
  dynamic "private_dns_zone_group" {
    for_each = var.private_dns_zone_id != null ? [1] : []
    content {
      name                 = "${var.name_prefix}-kv-dns-group"
      private_dns_zone_ids = [var.private_dns_zone_id]
    }
  }

  tags = var.tags
}

# Data source for current Azure client configuration
data "azurerm_client_config" "current" {}

# Grant pipeline SP "Key Vault Secrets Officer" role for secret management
# NOTE: This requires the pipeline SP to have "User Access Administrator" or "Owner" role
# If the SP doesn't have permission, set create_role_assignment=false and grant manually:
#   az role assignment create --assignee <SP_OBJECT_ID> \
#     --role "Key Vault Secrets Officer" \
#     --scope /subscriptions/<SUB>/resourceGroups/<RG>/providers/Microsoft.KeyVault/vaults/<KV_NAME>
resource "azurerm_role_assignment" "pipeline_secrets_officer" {
  count = var.create_role_assignment ? 1 : 0

  scope                            = azurerm_key_vault.main.id
  role_definition_name             = "Key Vault Secrets Officer"
  principal_id                     = data.azurerm_client_config.current.object_id
  skip_service_principal_aad_check = true
}
