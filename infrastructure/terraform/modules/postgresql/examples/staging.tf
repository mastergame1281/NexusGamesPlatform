# =========================================================================
# PostgreSQL Flexible Server - Staging Example
# =========================================================================
# Description: Cost-optimized staging deployment with public access and
#              minimal backup retention
# =========================================================================

# -------------------------------------------------------------------------
# PostgreSQL Flexible Server - Staging Configuration
# -------------------------------------------------------------------------

module "postgresql_staging" {
  source = "../../postgresql"

  # Basic Configuration
  name_prefix         = "nexusgames-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"

  # Authentication
  administrator_login    = "pgadmin"
  administrator_password = var.postgres_staging_password

  # SKU - Burstable Tier (Cheapest Option)
  # Cost: ~$12-15/month
  # 1 vCPU, 2 GB RAM - Suitable for staging workloads
  sku_name = "B_Standard_B1ms"

  # PostgreSQL Version
  postgres_version = "15"

  # Storage Configuration
  # Minimum 32 GB with P10 tier (500 IOPS, 100 MB/s)
  storage_mb   = 32768 # 32 GB
  storage_tier = "P10"

  # Backup Configuration
  # Minimum retention, local backups only
  backup_retention_days = 7
  geo_redundant_backup  = false

  # High Availability
  # Disabled for staging to save costs
  enable_high_availability = false

  # Network Configuration - Public Access
  # Allow access from specific IP ranges
  enable_private_access = false

  # Firewall Rules for Developer Access
  firewall_rules = {
    # Office IP Range
    "AllowOfficeNetwork" = {
      start_ip = "203.0.113.0"
      end_ip   = "203.0.113.255"
    }

    # CI/CD Pipeline (GitHub Actions, Azure DevOps, etc.)
    "AllowCICD" = {
      start_ip = "198.51.100.10"
      end_ip   = "198.51.100.10"
    }

    # Developer VPN Range
    "AllowVPN" = {
      start_ip = "192.0.2.0"
      end_ip   = "192.0.2.255"
    }
  }

  # Databases for Microservices (Subset for staging)
  databases = [
    "gammatrix_core",
    "casino_engine",
    "money_matrix"
  ]

  # Performance Tuning
  # Use defaults for staging (no custom tuning)
  enable_performance_tuning = false

  # Maintenance Window
  # Weekday during business hours (acceptable for staging)
  maintenance_window = {
    day_of_week  = 2  # Tuesday
    start_hour   = 14 # 2 PM
    start_minute = 0
  }

  # Security
  enable_azure_ad_auth = false # Password auth only for staging

  # No Log Analytics for staging (cost optimization)
  log_analytics_workspace_id = null

  # Tags
  tags = {
    Environment = "Staging"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
    CostCenter  = "Engineering"
    AutoShutdown = "Enabled" # Can be shut down during off-hours
  }
}

# -------------------------------------------------------------------------
# Resource Group
# -------------------------------------------------------------------------

resource "azurerm_resource_group" "staging" {
  name     = "nexusgames-staging-rg"
  location = "eastus"

  tags = {
    Environment = "Staging"
    ManagedBy   = "Terraform"
    Project     = "NexusGames"
  }
}

# -------------------------------------------------------------------------
# Variables
# -------------------------------------------------------------------------

variable "postgres_staging_password" {
  description = "PostgreSQL administrator password for staging"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.postgres_staging_password) >= 8
    error_message = "Password must be at least 8 characters."
  }
}

# -------------------------------------------------------------------------
# Outputs
# -------------------------------------------------------------------------

output "staging_postgres_fqdn" {
  description = "Staging PostgreSQL server FQDN"
  value       = module.postgresql_staging.server_fqdn
}

output "staging_postgres_databases" {
  description = "List of staging databases"
  value       = module.postgresql_staging.database_names
}

output "staging_connection_template" {
  description = "Connection string template for staging"
  value       = module.postgresql_staging.connection_string_template
}

# -------------------------------------------------------------------------
# Optional: Auto-shutdown for Cost Savings
# -------------------------------------------------------------------------
# Note: Azure Automation can be used to start/stop PostgreSQL on schedule
# This is not natively supported, but can be done via Azure Functions

# Example: Stop server at 8 PM, start at 8 AM on weekdays
# Saves ~50% on compute costs for staging

resource "azurerm_automation_account" "staging" {
  name                = "nexusgames-staging-automation"
  location            = azurerm_resource_group.staging.location
  resource_group_name = azurerm_resource_group.staging.name
  sku_name            = "Basic"

  tags = {
    Environment = "Staging"
    Purpose     = "Cost-Optimization"
  }
}

# Runbook to stop PostgreSQL
resource "azurerm_automation_runbook" "stop_postgres" {
  name                    = "Stop-PostgreSQL-Staging"
  location                = azurerm_resource_group.staging.location
  resource_group_name     = azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.staging.name
  log_verbose             = false
  log_progress            = false
  runbook_type            = "PowerShell"

  content = <<-CONTENT
    param(
        [string]$ResourceGroupName,
        [string]$ServerName
    )

    # Authenticate using Managed Identity
    Connect-AzAccount -Identity

    # Stop PostgreSQL Flexible Server
    Stop-AzPostgreSqlFlexibleServer -ResourceGroupName $ResourceGroupName -Name $ServerName

    Write-Output "PostgreSQL server $ServerName stopped successfully"
  CONTENT

  tags = {
    Environment = "Staging"
  }
}

# Runbook to start PostgreSQL
resource "azurerm_automation_runbook" "start_postgres" {
  name                    = "Start-PostgreSQL-Staging"
  location                = azurerm_resource_group.staging.location
  resource_group_name     = azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.staging.name
  log_verbose             = false
  log_progress            = false
  runbook_type            = "PowerShell"

  content = <<-CONTENT
    param(
        [string]$ResourceGroupName,
        [string]$ServerName
    )

    # Authenticate using Managed Identity
    Connect-AzAccount -Identity

    # Start PostgreSQL Flexible Server
    Start-AzPostgreSqlFlexibleServer -ResourceGroupName $ResourceGroupName -Name $ServerName

    Write-Output "PostgreSQL server $ServerName started successfully"
  CONTENT

  tags = {
    Environment = "Staging"
  }
}

# Schedule to stop at 8 PM (20:00) UTC
resource "azurerm_automation_schedule" "stop_evening" {
  name                    = "Stop-PostgreSQL-Evening"
  resource_group_name     = azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.staging.name
  frequency               = "Week"
  interval                = 1
  timezone                = "UTC"
  start_time              = "2025-01-01T20:00:00Z"
  week_days               = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
  description             = "Stop PostgreSQL staging server at 8 PM on weekdays"
}

# Schedule to start at 8 AM (08:00) UTC
resource "azurerm_automation_schedule" "start_morning" {
  name                    = "Start-PostgreSQL-Morning"
  resource_group_name     = azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.staging.name
  frequency               = "Week"
  interval                = 1
  timezone                = "UTC"
  start_time              = "2025-01-01T08:00:00Z"
  week_days               = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
  description             = "Start PostgreSQL staging server at 8 AM on weekdays"
}

# Link schedule to runbook (stop)
resource "azurerm_automation_job_schedule" "stop_job" {
  resource_group_name     = azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.staging.name
  runbook_name            = azurerm_automation_runbook.stop_postgres.name
  schedule_name           = azurerm_automation_schedule.stop_evening.name

  parameters = {
    resourcegroupname = azurerm_resource_group.staging.name
    servername        = module.postgresql_staging.server_name
  }
}

# Link schedule to runbook (start)
resource "azurerm_automation_job_schedule" "start_job" {
  resource_group_name     = azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.staging.name
  runbook_name            = azurerm_automation_runbook.start_postgres.name
  schedule_name           = azurerm_automation_schedule.start_morning.name

  parameters = {
    resourcegroupname = azurerm_resource_group.staging.name
    servername        = module.postgresql_staging.server_name
  }
}
