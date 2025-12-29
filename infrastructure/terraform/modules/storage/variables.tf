# Naming and Location
variable "name_prefix" {
  description = "Prefix for resource names. Must be lowercase alphanumeric, max 10 chars for storage account naming constraints"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]{1,10}$", var.name_prefix))
    error_message = "name_prefix must be lowercase alphanumeric and maximum 10 characters for storage account naming."
  }
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string

  validation {
    condition     = contains(["dev", "staging", "prod", "production"], var.environment)
    error_message = "environment must be dev, staging, prod, or production."
  }
}

variable "resource_group_name" {
  description = "Name of the resource group"
  type        = string
}

variable "location" {
  description = "Azure region for resources"
  type        = string
}

# Storage Account Configuration
variable "account_tier" {
  description = "Storage account tier. Standard for general purpose, Premium for high performance"
  type        = string
  default     = "Standard"

  validation {
    condition     = contains(["Standard", "Premium"], var.account_tier)
    error_message = "account_tier must be either Standard or Premium."
  }
}

variable "replication_type" {
  description = "Storage replication type. LRS=locally redundant, ZRS=zone redundant, GRS=geo redundant, GZRS=geo-zone redundant"
  type        = string
  default     = "ZRS"

  validation {
    condition     = contains(["LRS", "ZRS", "GRS", "RAGRS", "GZRS", "RAGZRS"], var.replication_type)
    error_message = "replication_type must be one of: LRS, ZRS, GRS, RAGRS, GZRS, RAGZRS."
  }
}

variable "access_tier" {
  description = "Default access tier for blob storage (Hot or Cool)"
  type        = string
  default     = "Hot"

  validation {
    condition     = contains(["Hot", "Cool"], var.access_tier)
    error_message = "access_tier must be either Hot or Cool."
  }
}

# Security Configuration
variable "min_tls_version" {
  description = "Minimum TLS version for requests"
  type        = string
  default     = "TLS1_2"

  validation {
    condition     = contains(["TLS1_0", "TLS1_1", "TLS1_2"], var.min_tls_version)
    error_message = "min_tls_version must be TLS1_0, TLS1_1, or TLS1_2."
  }
}

variable "shared_access_key_enabled" {
  description = "Enable shared access key authentication. Required for Velero and some legacy tools"
  type        = bool
  default     = true
}

variable "public_network_access_enabled" {
  description = "Enable public network access. Set to false for private endpoint only access"
  type        = bool
  default     = true
}

variable "allow_nested_items_to_be_public" {
  description = "Allow containers to be configured for public access"
  type        = bool
  default     = false
}

variable "infrastructure_encryption_enabled" {
  description = "Enable infrastructure encryption (double encryption)"
  type        = bool
  default     = false
}

# Blob Properties
variable "enable_versioning" {
  description = "Enable blob versioning for point-in-time recovery"
  type        = bool
  default     = true
}

variable "enable_change_feed" {
  description = "Enable change feed for blob change tracking"
  type        = bool
  default     = false
}

variable "soft_delete_retention_days" {
  description = "Number of days to retain soft-deleted blobs (7-365)"
  type        = number
  default     = 30

  validation {
    condition     = var.soft_delete_retention_days >= 7 && var.soft_delete_retention_days <= 365
    error_message = "soft_delete_retention_days must be between 7 and 365."
  }
}

variable "container_soft_delete_days" {
  description = "Number of days to retain soft-deleted containers (7-365)"
  type        = number
  default     = 7

  validation {
    condition     = var.container_soft_delete_days >= 7 && var.container_soft_delete_days <= 365
    error_message = "container_soft_delete_days must be between 7 and 365."
  }
}

variable "enable_cors" {
  description = "Enable CORS rules for blob storage"
  type        = bool
  default     = false
}

variable "cors_rules" {
  description = "CORS rules for blob storage"
  type = list(object({
    allowed_origins    = list(string)
    allowed_methods    = list(string)
    allowed_headers    = list(string)
    exposed_headers    = list(string)
    max_age_in_seconds = number
  }))
  default = []
}

# Network Configuration
variable "enable_network_rules" {
  description = "Enable network rules to restrict access"
  type        = bool
  default     = false
}

variable "allowed_subnet_ids" {
  description = "List of subnet IDs allowed to access the storage account"
  type        = list(string)
  default     = []
}

variable "allowed_ip_ranges" {
  description = "List of IP ranges (CIDR) allowed to access the storage account"
  type        = list(string)
  default     = []
}

# Private Endpoint Configuration
variable "enable_private_endpoint" {
  description = "Enable private endpoint for blob storage"
  type        = bool
  default     = false
}

variable "private_endpoint_subnet_id" {
  description = "Subnet ID for private endpoint"
  type        = string
  default     = ""
}

variable "private_dns_zone_id" {
  description = "Private DNS zone ID for blob storage (privatelink.blob.core.windows.net)"
  type        = string
  default     = ""
}

# Container Configuration
variable "create_tfstate_container" {
  description = "Create container for Terraform state storage"
  type        = bool
  default     = false
}

variable "create_velero_container" {
  description = "Create container for Velero backups"
  type        = bool
  default     = false
}

variable "create_assets_container" {
  description = "Create container for application assets"
  type        = bool
  default     = false
}

variable "create_audit_container" {
  description = "Create container for audit logs"
  type        = bool
  default     = false
}

variable "create_db_backup_container" {
  description = "Create container for database backups"
  type        = bool
  default     = false
}

variable "additional_containers" {
  description = "Additional containers to create with custom configuration"
  type = map(object({
    name                  = string
    container_access_type = string
  }))
  default = {}
}

# Lifecycle Management
variable "enable_lifecycle_management" {
  description = "Enable lifecycle management policies"
  type        = bool
  default     = true
}

variable "backup_retention_days" {
  description = "Number of days to retain Velero backups before deletion"
  type        = number
  default     = 30

  validation {
    condition     = var.backup_retention_days >= 1 && var.backup_retention_days <= 3650
    error_message = "backup_retention_days must be between 1 and 3650."
  }
}

variable "audit_log_cool_tier_days" {
  description = "Days before moving audit logs to cool tier"
  type        = number
  default     = 30
}

variable "audit_log_archive_tier_days" {
  description = "Days before moving audit logs to archive tier"
  type        = number
  default     = 90
}

variable "audit_log_deletion_days" {
  description = "Days before deleting audit logs"
  type        = number
  default     = 365
}

variable "db_backup_cool_tier_days" {
  description = "Days before moving database backups to cool tier"
  type        = number
  default     = 7
}

variable "db_backup_archive_tier_days" {
  description = "Days before moving database backups to archive tier"
  type        = number
  default     = 30
}

variable "db_backup_deletion_days" {
  description = "Days before deleting database backups"
  type        = number
  default     = 90
}

# Identity and Access
variable "identity_type" {
  description = "Type of managed identity. SystemAssigned or UserAssigned"
  type        = string
  default     = "SystemAssigned"

  validation {
    condition     = contains(["SystemAssigned", "UserAssigned", "SystemAssigned, UserAssigned"], var.identity_type)
    error_message = "identity_type must be SystemAssigned, UserAssigned, or 'SystemAssigned, UserAssigned'."
  }
}

variable "identity_ids" {
  description = "List of user assigned identity IDs"
  type        = list(string)
  default     = []
}

# Monitoring
variable "enable_diagnostic_settings" {
  description = "Enable diagnostic settings for storage account"
  type        = bool
  default     = false
}

variable "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for diagnostic logs"
  type        = string
  default     = ""
}

variable "diagnostic_log_categories" {
  description = "List of log categories to enable"
  type        = list(string)
  default = [
    "StorageRead",
    "StorageWrite",
    "StorageDelete"
  ]
}

variable "diagnostic_metric_categories" {
  description = "List of metric categories to enable"
  type        = list(string)
  default = [
    "Transaction",
    "Capacity"
  ]
}

# Tags
variable "tags" {
  description = "Tags to apply to all resources"
  type        = map(string)
  default     = {}
}

variable "additional_tags" {
  description = "Additional tags to merge with default tags"
  type        = map(string)
  default     = {}
}
