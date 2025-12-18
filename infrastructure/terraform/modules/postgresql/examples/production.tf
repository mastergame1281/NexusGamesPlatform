# =========================================================================
# PostgreSQL Flexible Server - Production Example
# =========================================================================
# Description: Complete production deployment with HA, private networking,
#              geo-redundant backups, and monitoring
# =========================================================================

# -------------------------------------------------------------------------
# Networking Module (Required for Private Access)
# -------------------------------------------------------------------------

module "networking" {
  source = "../../networking"

  project_name        = "nexusgames"
  environment         = "prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = "eastus"
  is_production       = true

  # VNet Configuration
  vnet_address_space      = ["10.0.0.0/16"]
  aks_subnet_cidr         = "10.0.1.0/24"
  gateway_subnet_cidr     = "10.0.2.0/27"
  firewall_subnet_cidr    = "10.0.3.0/26"
  bastion_subnet_cidr     = "10.0.4.0/27"
  database_subnet_cidr    = "10.0.5.0/24"    # Database subnet for PostgreSQL

  # Private DNS Zones
  enable_private_dns_zones = true

  tags = {
    Environment = "Production"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
  }
}

# -------------------------------------------------------------------------
# PostgreSQL Flexible Server - Production Configuration
# -------------------------------------------------------------------------

module "postgresql" {
  source = "../../postgresql"

  # Basic Configuration
  name_prefix         = "nexusgames-prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = "eastus"

  # Authentication
  # IMPORTANT: Store credentials in Azure Key Vault
  administrator_login    = "pgadmin"
  administrator_password = data.azurerm_key_vault_secret.postgres_password.value

  # SKU - General Purpose 2 vCPUs, 8 GB RAM
  # Cost: ~$150/month (with HA ~$300/month)
  sku_name = "GP_Standard_D2s_v3"

  # PostgreSQL Version
  postgres_version = "15"

  # Storage Configuration
  # 128 GB with P15 tier (1,100 IOPS, 125 MB/s)
  storage_mb   = 131072 # 128 GB
  storage_tier = "P15"

  # Backup Configuration
  # 35 days retention with geo-redundancy for disaster recovery
  backup_retention_days = 35
  geo_redundant_backup  = true

  # High Availability
  # Zone-redundant HA with automatic failover
  # RTO < 120 seconds, RPO = 0 (zero data loss)
  enable_high_availability = true
  availability_zone        = "1"
  standby_zone            = "2"

  # Network Configuration - Private Endpoint
  enable_private_access = true
  subnet_id            = module.networking.database_subnet_id
  private_dns_zone_id  = module.networking.postgres_private_dns_zone_id

  # Databases for Microservices
  databases = [
    "gammatrix_core",      # GamMatrix Core API
    "casino_engine",       # Casino Engine
    "money_matrix",        # Money Matrix (wallet/payments)
    "partner_matrix",      # Partner Matrix (B2B)
    "bonus_engine",        # Bonus Engine
    "data_hub",           # Data Hub (analytics)
    "aggregator_integration" # Game Aggregator Integration
  ]

  # Performance Tuning
  # Optimized for 8 GB RAM server
  enable_performance_tuning = true
  shared_buffers           = "2097152" # 2 GB (25% of RAM)
  work_mem                 = "16384"   # 16 MB per operation
  max_connections          = "200"     # Maximum concurrent connections
  timezone                 = "UTC"

  # Maintenance Window
  # Sunday 2:00 AM - Low traffic period
  maintenance_window = {
    day_of_week  = 0  # Sunday
    start_hour   = 2  # 2 AM
    start_minute = 0
  }

  # Security - Azure AD Authentication
  enable_azure_ad_auth = true

  # Monitoring - Send logs to Log Analytics
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  # Tags
  tags = {
    Environment = "Production"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
    CostCenter  = "Engineering"
    Compliance  = "PCI-DSS"
    BackupType  = "GeoRedundant"
    Criticality = "High"
  }
}

# -------------------------------------------------------------------------
# Azure Key Vault (For Credential Management)
# -------------------------------------------------------------------------

data "azurerm_key_vault" "main" {
  name                = "nexusgames-prod-kv"
  resource_group_name = azurerm_resource_group.main.name
}

data "azurerm_key_vault_secret" "postgres_password" {
  name         = "postgres-admin-password"
  key_vault_id = data.azurerm_key_vault.main.id
}

# -------------------------------------------------------------------------
# Log Analytics Workspace (For Monitoring)
# -------------------------------------------------------------------------

resource "azurerm_log_analytics_workspace" "main" {
  name                = "nexusgames-prod-logs"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  sku                 = "PerGB2018"
  retention_in_days   = 90

  tags = {
    Environment = "Production"
    ManagedBy   = "Terraform"
  }
}

# -------------------------------------------------------------------------
# Resource Group
# -------------------------------------------------------------------------

resource "azurerm_resource_group" "main" {
  name     = "nexusgames-prod-rg"
  location = "eastus"

  tags = {
    Environment = "Production"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
  }
}

# -------------------------------------------------------------------------
# Outputs - Connection Information
# -------------------------------------------------------------------------

output "postgres_server_fqdn" {
  description = "PostgreSQL server fully qualified domain name"
  value       = module.postgresql.server_fqdn
}

output "postgres_server_id" {
  description = "PostgreSQL server resource ID"
  value       = module.postgresql.server_id
}

output "postgres_databases" {
  description = "List of created databases"
  value       = module.postgresql.database_names
}

output "postgres_connection_template" {
  description = "Connection string template (without password)"
  value       = module.postgresql.connection_string_template
}

# Sensitive outputs (marked for Terraform state only)
output "postgres_connection_strings" {
  description = "Map of database connection strings"
  value       = module.postgresql.database_connection_strings
  sensitive   = true
}

output "postgres_kubernetes_secrets" {
  description = "Data for Kubernetes secret creation"
  value       = module.postgresql.kubernetes_secret_data
  sensitive   = true
}

# -------------------------------------------------------------------------
# Azure Monitor Alerts (Optional)
# -------------------------------------------------------------------------

# CPU Usage Alert
resource "azurerm_monitor_metric_alert" "cpu_high" {
  name                = "${module.postgresql.server_name}-cpu-high"
  resource_group_name = azurerm_resource_group.main.name
  scopes              = [module.postgresql.server_id]
  description         = "Alert when CPU usage exceeds 80%"
  severity            = 2

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "cpu_percent"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 80
  }

  window_size = "PT5M"
  frequency   = "PT1M"

  action {
    action_group_id = azurerm_monitor_action_group.alerts.id
  }
}

# Storage Usage Alert
resource "azurerm_monitor_metric_alert" "storage_high" {
  name                = "${module.postgresql.server_name}-storage-high"
  resource_group_name = azurerm_resource_group.main.name
  scopes              = [module.postgresql.server_id]
  description         = "Alert when storage usage exceeds 85%"
  severity            = 2

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "storage_percent"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 85
  }

  window_size = "PT5M"
  frequency   = "PT1M"

  action {
    action_group_id = azurerm_monitor_action_group.alerts.id
  }
}

# Connection Count Alert
resource "azurerm_monitor_metric_alert" "connections_high" {
  name                = "${module.postgresql.server_name}-connections-high"
  resource_group_name = azurerm_resource_group.main.name
  scopes              = [module.postgresql.server_id]
  description         = "Alert when active connections exceed 180 (90% of max)"
  severity            = 3

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "active_connections"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 180
  }

  window_size = "PT5M"
  frequency   = "PT1M"

  action {
    action_group_id = azurerm_monitor_action_group.alerts.id
  }
}

# Action Group for Alerts
resource "azurerm_monitor_action_group" "alerts" {
  name                = "nexusgames-prod-alerts"
  resource_group_name = azurerm_resource_group.main.name
  short_name          = "ng-alerts"

  email_receiver {
    name          = "DevOps Team"
    email_address = "devops@nexusgames.com"
  }

  email_receiver {
    name          = "Database Team"
    email_address = "dba@nexusgames.com"
  }

  # Optional: Webhook for PagerDuty, Slack, etc.
  # webhook_receiver {
  #   name        = "PagerDuty"
  #   service_uri = "https://events.pagerduty.com/integration/..."
  # }
}
