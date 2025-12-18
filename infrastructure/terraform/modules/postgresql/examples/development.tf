# =========================================================================
# PostgreSQL Flexible Server - Development Example
# =========================================================================
# Description: Minimal development configuration for local testing
# =========================================================================

# -------------------------------------------------------------------------
# PostgreSQL Flexible Server - Development Configuration
# -------------------------------------------------------------------------

module "postgresql_dev" {
  source = "../../postgresql"

  # Basic Configuration
  name_prefix         = "nexusgames-dev"
  resource_group_name = azurerm_resource_group.dev.name
  location            = "eastus"

  # Authentication
  administrator_login    = "devadmin"
  administrator_password = var.postgres_dev_password

  # SKU - Burstable Tier (Lowest Cost)
  # Cost: ~$12/month
  sku_name = "B_Standard_B1ms"

  # PostgreSQL Version - Latest stable
  postgres_version = "15"

  # Storage - Minimum size
  storage_mb   = 32768 # 32 GB
  storage_tier = "P4"  # Lowest performance tier

  # Backup - Minimum retention
  backup_retention_days = 7
  geo_redundant_backup  = false

  # High Availability - Disabled
  enable_high_availability = false

  # Network - Public access
  enable_private_access = false

  # Allow all Azure services (wide open for dev)
  firewall_rules = {
    "AllowAll" = {
      start_ip = "0.0.0.0"
      end_ip   = "255.255.255.255"
    }
  }

  # Single database for development
  databases = ["nexusgames_dev"]

  # No performance tuning
  enable_performance_tuning = false

  # No maintenance window (any time is fine)
  maintenance_window = null

  # No Azure AD auth
  enable_azure_ad_auth = false

  # No monitoring
  log_analytics_workspace_id = null

  # Tags
  tags = {
    Environment = "Development"
    ManagedBy   = "Terraform"
    Temporary   = "true"
  }
}

# -------------------------------------------------------------------------
# Resource Group
# -------------------------------------------------------------------------

resource "azurerm_resource_group" "dev" {
  name     = "nexusgames-dev-rg"
  location = "eastus"

  tags = {
    Environment = "Development"
    ManagedBy   = "Terraform"
  }
}

# -------------------------------------------------------------------------
# Variables
# -------------------------------------------------------------------------

variable "postgres_dev_password" {
  description = "PostgreSQL password for development"
  type        = string
  sensitive   = true
  default     = "DevPassword123!" # Only for dev, never use in prod
}

# -------------------------------------------------------------------------
# Outputs
# -------------------------------------------------------------------------

output "dev_postgres_connection" {
  description = "Development PostgreSQL connection string (non-sensitive for dev)"
  value       = "postgresql://${module.postgresql_dev.administrator_login}:${var.postgres_dev_password}@${module.postgresql_dev.server_fqdn}:5432/nexusgames_dev?sslmode=require"
}

output "dev_postgres_fqdn" {
  description = "Development PostgreSQL FQDN"
  value       = module.postgresql_dev.server_fqdn
}
