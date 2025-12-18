# ==============================================================================
# Private DNS Zones - NexusGames Platform
# ==============================================================================
# Private DNS zones for Azure services with private endpoint connectivity
# Production only - enables private networking without public DNS exposure
# ==============================================================================

# ------------------------------------------------------------------------------
# PostgreSQL Flexible Server Private DNS Zone
# ------------------------------------------------------------------------------
# Required for Azure PostgreSQL Flexible Server with VNet integration
# Format: privatelink.postgres.database.azure.com

resource "azurerm_private_dns_zone" "postgres" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.postgres.database.azure.com"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "postgres-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "PostgreSQL Private DNS"
    }
  )
}

# Link private DNS zone to VNet
resource "azurerm_private_dns_zone_virtual_network_link" "postgres" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-postgres-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.postgres[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-postgres-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

# ------------------------------------------------------------------------------
# Azure Container Registry Private DNS Zone
# ------------------------------------------------------------------------------
# Required for private ACR connectivity without public endpoint
# Format: privatelink.azurecr.io

resource "azurerm_private_dns_zone" "acr" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.azurecr.io"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "acr-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Container Registry Private DNS"
    }
  )
}

# Link ACR private DNS zone to VNet
resource "azurerm_private_dns_zone_virtual_network_link" "acr" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-acr-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.acr[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-acr-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

# ------------------------------------------------------------------------------
# Azure Key Vault Private DNS Zone
# ------------------------------------------------------------------------------
# Required for private Key Vault connectivity
# Format: privatelink.vaultcore.azure.net

resource "azurerm_private_dns_zone" "keyvault" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.vaultcore.azure.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "keyvault-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Key Vault Private DNS"
    }
  )
}

# Link Key Vault private DNS zone to VNet
resource "azurerm_private_dns_zone_virtual_network_link" "keyvault" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-keyvault-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.keyvault[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-keyvault-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

# ------------------------------------------------------------------------------
# Azure Storage Account Private DNS Zones
# ------------------------------------------------------------------------------
# Storage accounts require multiple DNS zones for different services
# Blob, File, Queue, Table endpoints each need their own zone

resource "azurerm_private_dns_zone" "storage_blob" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.blob.core.windows.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "storage-blob-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Storage Blob Private DNS"
    }
  )
}

resource "azurerm_private_dns_zone_virtual_network_link" "storage_blob" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-storage-blob-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.storage_blob[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-storage-blob-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

resource "azurerm_private_dns_zone" "storage_file" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.file.core.windows.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "storage-file-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Storage File Private DNS"
    }
  )
}

resource "azurerm_private_dns_zone_virtual_network_link" "storage_file" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-storage-file-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.storage_file[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-storage-file-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

resource "azurerm_private_dns_zone" "storage_queue" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.queue.core.windows.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "storage-queue-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Storage Queue Private DNS"
    }
  )
}

resource "azurerm_private_dns_zone_virtual_network_link" "storage_queue" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-storage-queue-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.storage_queue[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-storage-queue-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

resource "azurerm_private_dns_zone" "storage_table" {
  count               = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                = "privatelink.table.core.windows.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "storage-table-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Storage Table Private DNS"
    }
  )
}

resource "azurerm_private_dns_zone_virtual_network_link" "storage_table" {
  count                 = var.is_production && var.enable_private_dns_zones ? 1 : 0
  name                  = "${var.project_name}-${var.environment}-storage-table-dns-link"
  resource_group_name   = var.resource_group_name
  private_dns_zone_name = azurerm_private_dns_zone.storage_table[0].name
  virtual_network_id    = azurerm_virtual_network.main.id
  registration_enabled  = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-storage-table-dns-link"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

# ------------------------------------------------------------------------------
# Additional Private DNS Zones (Optional)
# ------------------------------------------------------------------------------
# Add more zones as needed for other Azure services

# Azure Service Bus (if used)
resource "azurerm_private_dns_zone" "servicebus" {
  count               = var.is_production && var.enable_private_dns_zones ? 0 : 0 # Set to 1 if needed
  name                = "privatelink.servicebus.windows.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "servicebus-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Service Bus Private DNS"
    }
  )
}

# Azure Event Hubs (if used)
resource "azurerm_private_dns_zone" "eventhub" {
  count               = var.is_production && var.enable_private_dns_zones ? 0 : 0 # Set to 1 if needed
  name                = "privatelink.servicebus.windows.net"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "eventhub-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Event Hub Private DNS"
    }
  )
}

# Azure Cosmos DB (if used)
resource "azurerm_private_dns_zone" "cosmos" {
  count               = var.is_production && var.enable_private_dns_zones ? 0 : 0 # Set to 1 if needed
  name                = "privatelink.documents.azure.com"
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Name        = "cosmos-private-dns-zone"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Cosmos DB Private DNS"
    }
  )
}

# ------------------------------------------------------------------------------
# Diagnostic Settings for Private DNS Zones
# ------------------------------------------------------------------------------

resource "azurerm_monitor_diagnostic_setting" "postgres_dns" {
  count                      = var.is_production && var.enable_private_dns_zones && var.log_analytics_workspace_id != null ? 1 : 0
  name                       = "${var.project_name}-${var.environment}-postgres-dns-diagnostics"
  target_resource_id         = azurerm_private_dns_zone.postgres[0].id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  enabled_log {
    category = "AuditEvent"

    retention_policy {
      enabled = true
      days    = 90
    }
  }

  metric {
    category = "AllMetrics"
    enabled  = true

    retention_policy {
      enabled = true
      days    = 90
    }
  }
}

resource "azurerm_monitor_diagnostic_setting" "acr_dns" {
  count                      = var.is_production && var.enable_private_dns_zones && var.log_analytics_workspace_id != null ? 1 : 0
  name                       = "${var.project_name}-${var.environment}-acr-dns-diagnostics"
  target_resource_id         = azurerm_private_dns_zone.acr[0].id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  enabled_log {
    category = "AuditEvent"

    retention_policy {
      enabled = true
      days    = 90
    }
  }

  metric {
    category = "AllMetrics"
    enabled  = true

    retention_policy {
      enabled = true
      days    = 90
    }
  }
}

resource "azurerm_monitor_diagnostic_setting" "keyvault_dns" {
  count                      = var.is_production && var.enable_private_dns_zones && var.log_analytics_workspace_id != null ? 1 : 0
  name                       = "${var.project_name}-${var.environment}-keyvault-dns-diagnostics"
  target_resource_id         = azurerm_private_dns_zone.keyvault[0].id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  enabled_log {
    category = "AuditEvent"

    retention_policy {
      enabled = true
      days    = 90
    }
  }

  metric {
    category = "AllMetrics"
    enabled  = true

    retention_policy {
      enabled = true
      days    = 90
    }
  }
}
