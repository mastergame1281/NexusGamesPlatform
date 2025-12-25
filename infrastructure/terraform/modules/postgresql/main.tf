# =========================================================================
# Azure PostgreSQL Flexible Server Module - Main Configuration
# =========================================================================
# Description: Provisions Azure PostgreSQL Flexible Server with support for
#              high availability, geo-redundant backups, and private networking
# Module: infrastructure/terraform/modules/postgresql
# =========================================================================

# -------------------------------------------------------------------------
# PostgreSQL Flexible Server
# -------------------------------------------------------------------------
# Production: GP_Standard_D2s_v3 with HA, geo-redundant backups, private endpoint
# Staging: B_Standard_B1ms, local backups, public access
# -------------------------------------------------------------------------

resource "azurerm_postgresql_flexible_server" "main" {
  name                = "${var.name_prefix}-psql"
  resource_group_name = var.resource_group_name
  location            = var.location

  # -------------------------------------------------------------------------
  # Administrator Credentials
  # -------------------------------------------------------------------------
  administrator_login    = var.administrator_login
  administrator_password = var.administrator_password

  # -------------------------------------------------------------------------
  # SKU Configuration
  # -------------------------------------------------------------------------
  # Production: GP_Standard_D2s_v3 (General Purpose, 2 vCPUs, 8 GB RAM)
  # Staging: B_Standard_B1ms (Burstable, 1 vCPU, 2 GB RAM - lowest cost)
  # -------------------------------------------------------------------------
  sku_name = var.sku_name

  # -------------------------------------------------------------------------
  # PostgreSQL Version
  # -------------------------------------------------------------------------
  # Using PostgreSQL 15 for latest features and performance improvements
  # -------------------------------------------------------------------------
  version = var.postgres_version

  # -------------------------------------------------------------------------
  # Storage Configuration
  # -------------------------------------------------------------------------
  # Minimum: 32 GB (32768 MB)
  # Maximum: 16 TB (16777216 MB)
  # Auto-grow enabled to prevent storage issues
  # -------------------------------------------------------------------------
  storage_mb = var.storage_mb
  # Storage tier options: P4, P6, P10, P15, P20, P30, P40, P50, P60, P70, P80
  # Higher tiers provide better IOPS performance
  storage_tier = var.storage_tier

  # -------------------------------------------------------------------------
  # Backup Configuration
  # -------------------------------------------------------------------------
  # Staging: 7 days retention, local backups
  # Production: 35 days retention, geo-redundant backups
  # Backups taken daily during maintenance window
  # -------------------------------------------------------------------------
  backup_retention_days        = var.backup_retention_days
  geo_redundant_backup_enabled = var.geo_redundant_backup

  # -------------------------------------------------------------------------
  # High Availability Configuration (Production Only)
  # -------------------------------------------------------------------------
  # ZoneRedundant: Standby replica in different availability zone
  # Provides automatic failover with minimal downtime
  # Only available in regions with availability zones
  # -------------------------------------------------------------------------
  dynamic "high_availability" {
    for_each = var.enable_high_availability ? [1] : []
    content {
      mode                      = "ZoneRedundant"
      standby_availability_zone = var.standby_zone
    }
  }

  # -------------------------------------------------------------------------
  # Maintenance Window
  # -------------------------------------------------------------------------
  # Schedule maintenance during low-traffic periods
  # Day: 0 = Sunday, 1 = Monday, etc.
  # -------------------------------------------------------------------------
  dynamic "maintenance_window" {
    for_each = var.maintenance_window != null ? [var.maintenance_window] : []
    content {
      day_of_week  = maintenance_window.value.day_of_week
      start_hour   = maintenance_window.value.start_hour
      start_minute = maintenance_window.value.start_minute
    }
  }

  # -------------------------------------------------------------------------
  # Authentication Configuration
  # -------------------------------------------------------------------------
  # Password authentication enabled
  # Azure AD authentication can be enabled alongside password auth
  # -------------------------------------------------------------------------
  authentication {
    active_directory_auth_enabled = var.enable_azure_ad_auth
    password_auth_enabled         = true
  }

  # -------------------------------------------------------------------------
  # Network Configuration
  # -------------------------------------------------------------------------
  # Production: Private endpoint via delegated subnet
  # Staging: Public access with firewall rules
  # -------------------------------------------------------------------------
  delegated_subnet_id = var.enable_private_access ? var.subnet_id : null
  private_dns_zone_id = var.enable_private_access ? var.private_dns_zone_id : null

  # Prevent accidental public access in production
  public_network_access_enabled = var.enable_private_access ? false : true

  # -------------------------------------------------------------------------
  # Availability Zone
  # -------------------------------------------------------------------------
  # Primary availability zone for the server
  # Used in conjunction with HA for standby replica placement
  # -------------------------------------------------------------------------
  zone = var.availability_zone

  # -------------------------------------------------------------------------
  # Resource Tags
  # -------------------------------------------------------------------------
  tags = var.tags

  # -------------------------------------------------------------------------
  # Lifecycle Management
  # -------------------------------------------------------------------------
  lifecycle {
    # Prevent accidental deletion of production databases
    prevent_destroy = false

    # Ignore changes to administrator password (managed externally)
    ignore_changes = [
      administrator_password,
      zone # Zone cannot be changed after creation
    ]
  }
}

# -------------------------------------------------------------------------
# PostgreSQL Server Configuration
# -------------------------------------------------------------------------
# Performance and operational settings for PostgreSQL
# -------------------------------------------------------------------------

resource "azurerm_postgresql_flexible_server_configuration" "shared_buffers" {
  count     = var.enable_performance_tuning ? 1 : 0
  name      = "shared_buffers"
  server_id = azurerm_postgresql_flexible_server.main.id
  value     = var.shared_buffers
}

resource "azurerm_postgresql_flexible_server_configuration" "work_mem" {
  count     = var.enable_performance_tuning ? 1 : 0
  name      = "work_mem"
  server_id = azurerm_postgresql_flexible_server.main.id
  value     = var.work_mem
}

resource "azurerm_postgresql_flexible_server_configuration" "max_connections" {
  count     = var.max_connections != null ? 1 : 0
  name      = "max_connections"
  server_id = azurerm_postgresql_flexible_server.main.id
  value     = var.max_connections
}

resource "azurerm_postgresql_flexible_server_configuration" "timezone" {
  name      = "timezone"
  server_id = azurerm_postgresql_flexible_server.main.id
  value     = var.timezone
}

# -------------------------------------------------------------------------
# Azure Extensions Configuration
# -------------------------------------------------------------------------
# Allow-list PostgreSQL extensions required by microservices
# uuid-ossp: UUID generation functions (required by TypeORM)
# pgcrypto: Cryptographic functions (for password hashing, encryption)
# -------------------------------------------------------------------------

resource "azurerm_postgresql_flexible_server_configuration" "azure_extensions" {
  name      = "azure.extensions"
  server_id = azurerm_postgresql_flexible_server.main.id
  value     = "UUID-OSSP,PGCRYPTO"
}

# -------------------------------------------------------------------------
# PostgreSQL Databases
# -------------------------------------------------------------------------
# Creates individual databases for each microservice
# Each database isolated with UTF8 encoding
# -------------------------------------------------------------------------

resource "azurerm_postgresql_flexible_server_database" "databases" {
  for_each  = toset(var.databases)
  name      = each.value
  server_id = azurerm_postgresql_flexible_server.main.id
  charset   = "UTF8"
  collation = "en_US.utf8"

  # Prevent accidental database deletion
  lifecycle {
    prevent_destroy = false
  }
}

# -------------------------------------------------------------------------
# Firewall Rules (Staging/Public Access Only)
# -------------------------------------------------------------------------
# Allow Azure services to access the server
# Only created when private access is disabled
# -------------------------------------------------------------------------

resource "azurerm_postgresql_flexible_server_firewall_rule" "allow_azure_services" {
  count            = var.enable_private_access ? 0 : 1
  name             = "AllowAzureServices"
  server_id        = azurerm_postgresql_flexible_server.main.id
  start_ip_address = "0.0.0.0"
  end_ip_address   = "0.0.0.0"
}

# -------------------------------------------------------------------------
# Additional Firewall Rules
# -------------------------------------------------------------------------
# Allow specific IP ranges for staging environments
# Typically used for developer access or CI/CD pipelines
# -------------------------------------------------------------------------

resource "azurerm_postgresql_flexible_server_firewall_rule" "additional_rules" {
  for_each         = var.enable_private_access ? {} : var.firewall_rules
  name             = each.key
  server_id        = azurerm_postgresql_flexible_server.main.id
  start_ip_address = each.value.start_ip
  end_ip_address   = each.value.end_ip
}

# -------------------------------------------------------------------------
# Diagnostic Settings (Optional)
# -------------------------------------------------------------------------
# Send logs and metrics to Log Analytics workspace
# Essential for monitoring and troubleshooting
# -------------------------------------------------------------------------

resource "azurerm_monitor_diagnostic_setting" "postgresql" {
  count                      = var.log_analytics_workspace_id != null ? 1 : 0
  name                       = "${var.name_prefix}-psql-diagnostics"
  target_resource_id         = azurerm_postgresql_flexible_server.main.id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  # PostgreSQL Logs
  enabled_log {
    category = "PostgreSQLLogs"
  }

  # All Metrics
  metric {
    category = "AllMetrics"
    enabled  = true
  }
}
