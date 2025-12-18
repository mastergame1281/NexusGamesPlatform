# =========================================================================
# Azure PostgreSQL Flexible Server Module - Variables
# =========================================================================
# Description: Input variables for PostgreSQL Flexible Server configuration
# Module: infrastructure/terraform/modules/postgresql
# =========================================================================

# -------------------------------------------------------------------------
# Required Variables
# -------------------------------------------------------------------------

variable "name_prefix" {
  description = "Prefix for naming resources (e.g., 'nexusgames-prod')"
  type        = string

  validation {
    condition     = length(var.name_prefix) <= 40 && can(regex("^[a-z0-9-]+$", var.name_prefix))
    error_message = "Name prefix must be lowercase alphanumeric with hyphens, max 40 characters."
  }
}

variable "resource_group_name" {
  description = "Name of the resource group where PostgreSQL will be deployed"
  type        = string
}

variable "location" {
  description = "Azure region for PostgreSQL deployment (e.g., 'eastus', 'westeurope')"
  type        = string
}

variable "administrator_login" {
  description = "Administrator username for PostgreSQL server"
  type        = string

  validation {
    condition     = length(var.administrator_login) >= 1 && length(var.administrator_login) <= 63
    error_message = "Administrator login must be between 1 and 63 characters."
  }

  validation {
    condition     = !contains(["azure_superuser", "admin", "administrator", "root", "guest", "public"], lower(var.administrator_login))
    error_message = "Administrator login cannot be a reserved name."
  }
}

variable "administrator_password" {
  description = "Administrator password for PostgreSQL server (min 8 chars, must include uppercase, lowercase, digit)"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.administrator_password) >= 8 && length(var.administrator_password) <= 128
    error_message = "Password must be between 8 and 128 characters."
  }
}

variable "databases" {
  description = "List of database names to create (e.g., ['gammatrix', 'casinoengine', 'moneymatrix'])"
  type        = list(string)

  validation {
    condition     = length(var.databases) > 0
    error_message = "At least one database must be specified."
  }

  validation {
    condition     = alltrue([for db in var.databases : can(regex("^[a-z0-9_]+$", db))])
    error_message = "Database names must be lowercase alphanumeric with underscores only."
  }
}

# -------------------------------------------------------------------------
# SKU and Performance Variables
# -------------------------------------------------------------------------

variable "sku_name" {
  description = "SKU name for PostgreSQL Flexible Server (B_Standard_B1ms for staging, GP_Standard_D2s_v3 for production)"
  type        = string

  validation {
    condition = can(regex("^(B_Standard_B[0-9]+m?s|GP_Standard_D[0-9]+[a-z]*_v[0-9]+|MO_Standard_E[0-9]+[a-z]*_v[0-9]+)$", var.sku_name))
    error_message = <<-EOT
      SKU name must be valid Azure PostgreSQL Flexible Server SKU.
      Examples:
      - Burstable: B_Standard_B1ms, B_Standard_B2s
      - General Purpose: GP_Standard_D2s_v3, GP_Standard_D4s_v3
      - Memory Optimized: MO_Standard_E2s_v3, MO_Standard_E4s_v3
    EOT
  }
}

variable "postgres_version" {
  description = "PostgreSQL version (11, 12, 13, 14, 15, 16)"
  type        = string
  default     = "15"

  validation {
    condition     = contains(["11", "12", "13", "14", "15", "16"], var.postgres_version)
    error_message = "PostgreSQL version must be 11, 12, 13, 14, 15, or 16."
  }
}

variable "storage_mb" {
  description = "Storage size in MB (minimum 32768 = 32 GB, maximum 16777216 = 16 TB)"
  type        = number
  default     = 32768

  validation {
    condition     = var.storage_mb >= 32768 && var.storage_mb <= 16777216
    error_message = "Storage must be between 32 GB (32768 MB) and 16 TB (16777216 MB)."
  }

  validation {
    condition     = var.storage_mb % 1024 == 0
    error_message = "Storage size must be in whole GB increments (multiples of 1024 MB)."
  }
}

variable "storage_tier" {
  description = "Storage performance tier (P4, P6, P10, P15, P20, P30, P40, P50, P60, P70, P80)"
  type        = string
  default     = "P10"

  validation {
    condition     = contains(["P4", "P6", "P10", "P15", "P20", "P30", "P40", "P50", "P60", "P70", "P80"], var.storage_tier)
    error_message = "Storage tier must be one of: P4, P6, P10, P15, P20, P30, P40, P50, P60, P70, P80."
  }
}

# -------------------------------------------------------------------------
# Backup Configuration
# -------------------------------------------------------------------------

variable "backup_retention_days" {
  description = "Number of days to retain backups (7-35 days, 7 for staging, 35 for production)"
  type        = number
  default     = 7

  validation {
    condition     = var.backup_retention_days >= 7 && var.backup_retention_days <= 35
    error_message = "Backup retention must be between 7 and 35 days."
  }
}

variable "geo_redundant_backup" {
  description = "Enable geo-redundant backups (true for production, false for staging)"
  type        = bool
  default     = false
}

# -------------------------------------------------------------------------
# High Availability Configuration
# -------------------------------------------------------------------------

variable "enable_high_availability" {
  description = "Enable zone-redundant high availability (production only)"
  type        = bool
  default     = false
}

variable "standby_zone" {
  description = "Availability zone for standby replica (1, 2, or 3). Required if HA enabled."
  type        = string
  default     = "2"

  validation {
    condition     = contains(["1", "2", "3"], var.standby_zone)
    error_message = "Standby zone must be 1, 2, or 3."
  }
}

variable "availability_zone" {
  description = "Primary availability zone (1, 2, or 3)"
  type        = string
  default     = "1"

  validation {
    condition     = contains(["1", "2", "3"], var.availability_zone)
    error_message = "Availability zone must be 1, 2, or 3."
  }
}

# -------------------------------------------------------------------------
# Network Configuration
# -------------------------------------------------------------------------

variable "enable_private_access" {
  description = "Enable private endpoint access (true for production, false for staging)"
  type        = bool
  default     = false
}

variable "subnet_id" {
  description = "ID of the delegated subnet for private endpoint. Required if private access enabled."
  type        = string
  default     = null

  validation {
    condition     = var.subnet_id == null || can(regex("^/subscriptions/[^/]+/resourceGroups/[^/]+/providers/Microsoft.Network/virtualNetworks/[^/]+/subnets/[^/]+$", var.subnet_id))
    error_message = "Subnet ID must be a valid Azure resource ID."
  }
}

variable "private_dns_zone_id" {
  description = "ID of the private DNS zone for PostgreSQL. Required if private access enabled."
  type        = string
  default     = null

  validation {
    condition     = var.private_dns_zone_id == null || can(regex("^/subscriptions/[^/]+/resourceGroups/[^/]+/providers/Microsoft.Network/privateDnsZones/[^/]+$", var.private_dns_zone_id))
    error_message = "Private DNS zone ID must be a valid Azure resource ID."
  }
}

variable "firewall_rules" {
  description = "Map of firewall rules for public access (staging only). Key is rule name, value is object with start_ip and end_ip."
  type = map(object({
    start_ip = string
    end_ip   = string
  }))
  default = {}

  validation {
    condition = alltrue([
      for rule in var.firewall_rules : can(regex("^([0-9]{1,3}\\.){3}[0-9]{1,3}$", rule.start_ip)) &&
      can(regex("^([0-9]{1,3}\\.){3}[0-9]{1,3}$", rule.end_ip))
    ])
    error_message = "Firewall rule IPs must be valid IPv4 addresses."
  }
}

# -------------------------------------------------------------------------
# Performance Tuning
# -------------------------------------------------------------------------

variable "enable_performance_tuning" {
  description = "Enable custom performance tuning parameters"
  type        = bool
  default     = false
}

variable "shared_buffers" {
  description = "PostgreSQL shared_buffers setting (e.g., '2097152' = 2GB in KB)"
  type        = string
  default     = "2097152"
}

variable "work_mem" {
  description = "PostgreSQL work_mem setting per operation (e.g., '4096' = 4MB in KB)"
  type        = string
  default     = "4096"
}

variable "max_connections" {
  description = "Maximum number of concurrent connections (null for default)"
  type        = string
  default     = null
}

variable "timezone" {
  description = "PostgreSQL timezone setting"
  type        = string
  default     = "UTC"
}

# -------------------------------------------------------------------------
# Maintenance Window
# -------------------------------------------------------------------------

variable "maintenance_window" {
  description = "Maintenance window configuration. day_of_week: 0=Sunday, 1=Monday, etc."
  type = object({
    day_of_week  = number
    start_hour   = number
    start_minute = number
  })
  default = null

  validation {
    condition = var.maintenance_window == null || (
      var.maintenance_window.day_of_week >= 0 &&
      var.maintenance_window.day_of_week <= 6 &&
      var.maintenance_window.start_hour >= 0 &&
      var.maintenance_window.start_hour <= 23 &&
      var.maintenance_window.start_minute >= 0 &&
      var.maintenance_window.start_minute <= 59
    )
    error_message = "Invalid maintenance window. day_of_week: 0-6, start_hour: 0-23, start_minute: 0-59."
  }
}

# -------------------------------------------------------------------------
# Authentication
# -------------------------------------------------------------------------

variable "enable_azure_ad_auth" {
  description = "Enable Azure Active Directory authentication alongside password auth"
  type        = bool
  default     = false
}

# -------------------------------------------------------------------------
# Monitoring and Diagnostics
# -------------------------------------------------------------------------

variable "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for diagnostic logs (optional)"
  type        = string
  default     = null

  validation {
    condition     = var.log_analytics_workspace_id == null || can(regex("^/subscriptions/[^/]+/resourceGroups/[^/]+/providers/Microsoft.OperationalInsights/workspaces/[^/]+$", var.log_analytics_workspace_id))
    error_message = "Log Analytics workspace ID must be a valid Azure resource ID."
  }
}

# -------------------------------------------------------------------------
# Resource Tags
# -------------------------------------------------------------------------

variable "tags" {
  description = "Resource tags for organization and cost tracking"
  type        = map(string)
  default     = {}
}
