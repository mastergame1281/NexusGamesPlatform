# Local variables for computed values
locals {
  # Storage account name must be globally unique, lowercase, alphanumeric, 3-24 chars
  storage_account_name = lower(replace("${var.name_prefix}${var.environment}sa", "/[^a-z0-9]/", ""))

  # Merge tags
  common_tags = merge(
    {
      Environment = var.environment
      ManagedBy   = "Terraform"
      Module      = "storage"
    },
    var.tags,
    var.additional_tags
  )

  # Determine if we need identity block
  has_identity = var.identity_type != "" && var.identity_type != null
}

# Storage Account
resource "azurerm_storage_account" "main" {
  name                     = local.storage_account_name
  resource_group_name      = var.resource_group_name
  location                 = var.location
  account_tier             = var.account_tier
  account_replication_type = var.replication_type
  account_kind             = "StorageV2"
  access_tier              = var.access_tier

  # Security settings
  min_tls_version                   = var.min_tls_version
  shared_access_key_enabled         = var.shared_access_key_enabled
  public_network_access_enabled     = var.public_network_access_enabled
  allow_nested_items_to_be_public   = var.allow_nested_items_to_be_public
  infrastructure_encryption_enabled = var.infrastructure_encryption_enabled

  # Enable HTTPS traffic only
  https_traffic_only_enabled = true

  # Blob properties
  blob_properties {
    versioning_enabled       = var.enable_versioning
    change_feed_enabled      = var.enable_change_feed
    last_access_time_enabled = true

    # Soft delete for blobs
    delete_retention_policy {
      days = var.soft_delete_retention_days
    }

    # Soft delete for containers
    container_delete_retention_policy {
      days = var.container_soft_delete_days
    }

    # CORS rules (if enabled)
    dynamic "cors_rule" {
      for_each = var.enable_cors ? var.cors_rules : []
      content {
        allowed_origins    = cors_rule.value.allowed_origins
        allowed_methods    = cors_rule.value.allowed_methods
        allowed_headers    = cors_rule.value.allowed_headers
        exposed_headers    = cors_rule.value.exposed_headers
        max_age_in_seconds = cors_rule.value.max_age_in_seconds
      }
    }
  }

  # Network rules (for production environments)
  dynamic "network_rules" {
    for_each = var.enable_network_rules ? [1] : []
    content {
      default_action             = "Deny"
      bypass                     = ["AzureServices", "Logging", "Metrics"]
      virtual_network_subnet_ids = var.allowed_subnet_ids
      ip_rules                   = var.allowed_ip_ranges
    }
  }

  # Managed identity
  dynamic "identity" {
    for_each = local.has_identity ? [1] : []
    content {
      type         = var.identity_type
      identity_ids = var.identity_type == "UserAssigned" || var.identity_type == "SystemAssigned, UserAssigned" ? var.identity_ids : null
    }
  }

  tags = local.common_tags
}

# Terraform State Container
resource "azurerm_storage_container" "tfstate" {
  count                 = var.create_tfstate_container ? 1 : 0
  name                  = "tfstate"
  storage_account_name  = azurerm_storage_account.main.name
  container_access_type = "private"
}

# Velero Backup Container
resource "azurerm_storage_container" "velero" {
  count                 = var.create_velero_container ? 1 : 0
  name                  = "velero"
  storage_account_name  = azurerm_storage_account.main.name
  container_access_type = "private"
}

# Application Assets Container
resource "azurerm_storage_container" "assets" {
  count                 = var.create_assets_container ? 1 : 0
  name                  = "assets"
  storage_account_name  = azurerm_storage_account.main.name
  container_access_type = "private"
}

# Audit Logs Container
resource "azurerm_storage_container" "audit_logs" {
  count                 = var.create_audit_container ? 1 : 0
  name                  = "audit-logs"
  storage_account_name  = azurerm_storage_account.main.name
  container_access_type = "private"
}

# Database Backups Container
resource "azurerm_storage_container" "db_backups" {
  count                 = var.create_db_backup_container ? 1 : 0
  name                  = "database-backups"
  storage_account_name  = azurerm_storage_account.main.name
  container_access_type = "private"
}

# Additional Custom Containers
resource "azurerm_storage_container" "additional" {
  for_each              = var.additional_containers
  name                  = each.value.name
  storage_account_name  = azurerm_storage_account.main.name
  container_access_type = each.value.container_access_type
}

# Diagnostic Settings for Storage Account
resource "azurerm_monitor_diagnostic_setting" "storage" {
  count                      = var.enable_diagnostic_settings && var.log_analytics_workspace_id != "" ? 1 : 0
  name                       = "${azurerm_storage_account.main.name}-diagnostics"
  target_resource_id         = azurerm_storage_account.main.id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  dynamic "enabled_log" {
    for_each = var.diagnostic_log_categories
    content {
      category = enabled_log.value
    }
  }

  dynamic "metric" {
    for_each = var.diagnostic_metric_categories
    content {
      category = metric.value
      enabled  = true
    }
  }
}

# Diagnostic Settings for Blob Service
resource "azurerm_monitor_diagnostic_setting" "blob" {
  count                      = var.enable_diagnostic_settings && var.log_analytics_workspace_id != "" ? 1 : 0
  name                       = "${azurerm_storage_account.main.name}-blob-diagnostics"
  target_resource_id         = "${azurerm_storage_account.main.id}/blobServices/default"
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
