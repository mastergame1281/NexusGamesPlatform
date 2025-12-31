# Loki Azure Blob Storage Module
# Creates dedicated storage account and container for Loki log storage
# Stores credentials in Key Vault for External Secrets access

terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
}

# Local variables for naming
locals {
  # Storage account name must be globally unique, lowercase, alphanumeric, 3-24 chars
  storage_account_name = lower(replace("${var.name_prefix}loki${var.environment}", "/[^a-z0-9]/", ""))

  common_tags = merge(
    {
      Environment = var.environment
      ManagedBy   = "Terraform"
      Module      = "loki-storage"
      Purpose     = "Loki-Log-Storage"
    },
    var.tags
  )
}

# Loki Storage Account
resource "azurerm_storage_account" "loki" {
  name                     = local.storage_account_name
  resource_group_name      = var.resource_group_name
  location                 = var.location
  account_tier             = var.account_tier
  account_replication_type = var.replication_type
  account_kind             = "StorageV2"
  access_tier              = "Hot"

  # Security settings
  min_tls_version                 = "TLS1_2"
  https_traffic_only_enabled      = true
  allow_nested_items_to_be_public = false
  shared_access_key_enabled       = true # Required for Loki access

  # Network settings
  public_network_access_enabled = var.public_network_access_enabled

  # Blob properties for log storage
  blob_properties {
    versioning_enabled       = false # Not needed for logs
    change_feed_enabled      = false
    last_access_time_enabled = true

    # Soft delete for recovery
    delete_retention_policy {
      days = var.soft_delete_retention_days
    }

    container_delete_retention_policy {
      days = var.soft_delete_retention_days
    }
  }

  # Network rules for production
  dynamic "network_rules" {
    for_each = var.enable_network_rules ? [1] : []
    content {
      default_action             = "Deny"
      bypass                     = ["AzureServices", "Logging", "Metrics"]
      virtual_network_subnet_ids = var.allowed_subnet_ids
      ip_rules                   = var.allowed_ip_ranges
    }
  }

  tags = local.common_tags
}

# Loki logs container
resource "azurerm_storage_container" "loki_logs" {
  name                  = var.container_name
  storage_account_name  = azurerm_storage_account.loki.name
  container_access_type = "private"
}

# Lifecycle management policy for log retention
resource "azurerm_storage_management_policy" "loki_lifecycle" {
  count              = var.enable_lifecycle_management ? 1 : 0
  storage_account_id = azurerm_storage_account.loki.id

  rule {
    name    = "loki-log-retention"
    enabled = true

    filters {
      prefix_match = [var.container_name]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        # Move to cool tier after specified days
        tier_to_cool_after_days_since_modification_greater_than = var.tier_to_cool_days

        # Move to archive tier (if enabled)
        tier_to_archive_after_days_since_modification_greater_than = var.enable_archive_tier ? var.tier_to_archive_days : null

        # Delete after retention period
        delete_after_days_since_modification_greater_than = var.log_retention_days
      }

      snapshot {
        delete_after_days_since_creation_greater_than = 7
      }
    }
  }
}

# Store credentials in Key Vault for External Secrets
resource "azurerm_key_vault_secret" "loki_storage_account_name" {
  count        = var.key_vault_id != "" ? 1 : 0
  name         = "loki-storage-account-name"
  value        = azurerm_storage_account.loki.name
  key_vault_id = var.key_vault_id
  tags         = local.common_tags
}

resource "azurerm_key_vault_secret" "loki_storage_account_key" {
  count        = var.key_vault_id != "" ? 1 : 0
  name         = "loki-storage-account-key"
  value        = azurerm_storage_account.loki.primary_access_key
  key_vault_id = var.key_vault_id
  tags         = local.common_tags
}

# Private endpoint for production (optional)
resource "azurerm_private_endpoint" "loki_storage" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-loki-storage-pe"
  location            = var.location
  resource_group_name = var.resource_group_name
  subnet_id           = var.private_endpoint_subnet_id

  private_service_connection {
    name                           = "${var.name_prefix}-loki-storage-psc"
    private_connection_resource_id = azurerm_storage_account.loki.id
    subresource_names              = ["blob"]
    is_manual_connection           = false
  }

  dynamic "private_dns_zone_group" {
    for_each = var.private_dns_zone_id != "" ? [1] : []
    content {
      name                 = "${var.name_prefix}-loki-dns-group"
      private_dns_zone_ids = [var.private_dns_zone_id]
    }
  }

  tags = local.common_tags
}

# Diagnostic settings for monitoring
resource "azurerm_monitor_diagnostic_setting" "loki_storage" {
  count                      = var.log_analytics_workspace_id != "" ? 1 : 0
  name                       = "${azurerm_storage_account.loki.name}-diagnostics"
  target_resource_id         = "${azurerm_storage_account.loki.id}/blobServices/default"
  log_analytics_workspace_id = var.log_analytics_workspace_id

  enabled_log {
    category = "StorageRead"
  }

  enabled_log {
    category = "StorageWrite"
  }

  enabled_log {
    category = "StorageDelete"
  }

  metric {
    category = "Transaction"
    enabled  = true
  }

  metric {
    category = "Capacity"
    enabled  = true
  }
}
