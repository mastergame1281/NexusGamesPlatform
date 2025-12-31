# Loki Storage Module - Variables

# ============================================================================
# REQUIRED VARIABLES
# ============================================================================

variable "name_prefix" {
  description = "Prefix for resource names"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9-]{1,15}$", var.name_prefix))
    error_message = "name_prefix must be lowercase alphanumeric with hyphens, max 15 characters."
  }
}

variable "environment" {
  description = "Environment name (dev, staging, prod, production)"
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

# ============================================================================
# STORAGE CONFIGURATION
# ============================================================================

variable "account_tier" {
  description = "Storage account tier (Standard or Premium)"
  type        = string
  default     = "Standard"

  validation {
    condition     = contains(["Standard", "Premium"], var.account_tier)
    error_message = "account_tier must be Standard or Premium."
  }
}

variable "replication_type" {
  description = "Storage replication type. LRS for cost, GRS for redundancy"
  type        = string
  default     = "LRS"

  validation {
    condition     = contains(["LRS", "ZRS", "GRS", "RAGRS", "GZRS", "RAGZRS"], var.replication_type)
    error_message = "replication_type must be one of: LRS, ZRS, GRS, RAGRS, GZRS, RAGZRS."
  }
}

variable "container_name" {
  description = "Name of the blob container for Loki logs"
  type        = string
  default     = "loki-logs"
}

variable "soft_delete_retention_days" {
  description = "Days to retain soft-deleted blobs (7-365)"
  type        = number
  default     = 7

  validation {
    condition     = var.soft_delete_retention_days >= 7 && var.soft_delete_retention_days <= 365
    error_message = "soft_delete_retention_days must be between 7 and 365."
  }
}

# ============================================================================
# LIFECYCLE MANAGEMENT
# ============================================================================

variable "enable_lifecycle_management" {
  description = "Enable lifecycle management for automatic log tiering and deletion"
  type        = bool
  default     = true
}

variable "log_retention_days" {
  description = "Days to retain logs before deletion (30-365)"
  type        = number
  default     = 30

  validation {
    condition     = var.log_retention_days >= 30 && var.log_retention_days <= 365
    error_message = "log_retention_days must be between 30 and 365."
  }
}

variable "tier_to_cool_days" {
  description = "Days before moving logs to cool tier"
  type        = number
  default     = 7
}

variable "enable_archive_tier" {
  description = "Enable archive tier for long-term storage"
  type        = bool
  default     = false
}

variable "tier_to_archive_days" {
  description = "Days before moving logs to archive tier (if enabled)"
  type        = number
  default     = 30
}

# ============================================================================
# NETWORK CONFIGURATION
# ============================================================================

variable "public_network_access_enabled" {
  description = "Enable public network access"
  type        = bool
  default     = true
}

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
  description = "List of IP ranges allowed to access the storage account"
  type        = list(string)
  default     = []
}

# ============================================================================
# PRIVATE ENDPOINT
# ============================================================================

variable "enable_private_endpoint" {
  description = "Enable private endpoint for storage account"
  type        = bool
  default     = false
}

variable "private_endpoint_subnet_id" {
  description = "Subnet ID for private endpoint"
  type        = string
  default     = ""
}

variable "private_dns_zone_id" {
  description = "Private DNS zone ID for blob storage"
  type        = string
  default     = ""
}

# ============================================================================
# KEY VAULT INTEGRATION
# ============================================================================

variable "key_vault_id" {
  description = "Key Vault ID to store storage credentials. Empty to skip."
  type        = string
  default     = ""
}

# ============================================================================
# MONITORING
# ============================================================================

variable "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for diagnostics"
  type        = string
  default     = ""
}

# ============================================================================
# TAGS
# ============================================================================

variable "tags" {
  description = "Additional tags for resources"
  type        = map(string)
  default     = {}
}
