# Shared Variables for All Environments
# These variables are used across all Terraform configurations

# ============================================================================
# Azure Configuration
# ============================================================================

variable "subscription_id" {
  description = "Azure subscription ID"
  type        = string
  sensitive   = true
}

variable "tenant_id" {
  description = "Azure AD tenant ID"
  type        = string
  sensitive   = true
}

variable "primary_location" {
  description = "Primary Azure region for resource deployment"
  type        = string
  default     = "eastus"
  validation {
    condition     = can(regex("^[a-z]+$", var.primary_location))
    error_message = "Location must be a valid Azure region name (lowercase, no spaces)."
  }
}

variable "secondary_location" {
  description = "Secondary Azure region for disaster recovery"
  type        = string
  default     = "westus2"
}

# ============================================================================
# Environment Configuration
# ============================================================================

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Environment must be one of: dev, staging, prod."
  }
}

variable "resource_group_name" {
  description = "Name of the resource group"
  type        = string
}

# ============================================================================
# Data Source Flags
# ============================================================================

variable "fetch_aks_credentials" {
  description = "Whether to fetch AKS cluster credentials (set false during initial provisioning)"
  type        = bool
  default     = false
}

variable "fetch_acr_info" {
  description = "Whether to fetch ACR information"
  type        = bool
  default     = false
}

variable "fetch_key_vault_info" {
  description = "Whether to fetch Key Vault information"
  type        = bool
  default     = false
}

variable "fetch_vnet_info" {
  description = "Whether to fetch Virtual Network information"
  type        = bool
  default     = false
}

variable "fetch_log_analytics_info" {
  description = "Whether to fetch Log Analytics workspace information"
  type        = bool
  default     = false
}

# ============================================================================
# Resource Names
# ============================================================================

variable "aks_cluster_name" {
  description = "Name of the AKS cluster"
  type        = string
  default     = ""
}

variable "acr_name" {
  description = "Name of the Azure Container Registry"
  type        = string
  default     = ""
}

variable "key_vault_name" {
  description = "Name of the Key Vault"
  type        = string
  default     = ""
}

variable "vnet_name" {
  description = "Name of the Virtual Network"
  type        = string
  default     = ""
}

variable "log_analytics_workspace_name" {
  description = "Name of the Log Analytics workspace"
  type        = string
  default     = ""
}

# ============================================================================
# Tagging Configuration
# ============================================================================

variable "owner_email" {
  description = "Email address of the resource owner"
  type        = string
  validation {
    condition     = can(regex("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", var.owner_email))
    error_message = "Must be a valid email address."
  }
}

variable "team_name" {
  description = "Name of the team managing these resources"
  type        = string
  default     = "Platform Engineering"
}

variable "billing_code" {
  description = "Billing code for cost allocation"
  type        = string
  default     = "NEXUS-PLATFORM"
}

variable "additional_tags" {
  description = "Additional tags to apply to resources"
  type        = map(string)
  default     = {}
}

# ============================================================================
# Backup and DR Configuration
# ============================================================================

variable "backup_enabled" {
  description = "Whether backup is enabled for resources"
  type        = bool
  default     = true
}

variable "dr_region" {
  description = "Disaster recovery region"
  type        = string
  default     = ""
}

variable "db_backup_retention_days" {
  description = "Number of days to retain database backups"
  type        = number
  default     = 30
  validation {
    condition     = var.db_backup_retention_days >= 7 && var.db_backup_retention_days <= 35
    error_message = "Backup retention must be between 7 and 35 days."
  }
}

variable "db_ha_enabled" {
  description = "Whether high availability is enabled for databases"
  type        = bool
  default     = true
}

# ============================================================================
# Network Configuration
# ============================================================================

variable "network_tier" {
  description = "Network performance tier (Standard or Premium)"
  type        = string
  default     = "Standard"
  validation {
    condition     = contains(["Standard", "Premium"], var.network_tier)
    error_message = "Network tier must be Standard or Premium."
  }
}

# ============================================================================
# Storage Configuration
# ============================================================================

variable "storage_replication_type" {
  description = "Storage account replication type"
  type        = string
  default     = "LRS"
  validation {
    condition     = contains(["LRS", "GRS", "RAGRS", "ZRS", "GZRS", "RAGZRS"], var.storage_replication_type)
    error_message = "Must be a valid Azure storage replication type."
  }
}

variable "storage_access_tier" {
  description = "Storage account access tier"
  type        = string
  default     = "Hot"
  validation {
    condition     = contains(["Hot", "Cool"], var.storage_access_tier)
    error_message = "Access tier must be Hot or Cool."
  }
}

# ============================================================================
# Monitoring Configuration
# ============================================================================

variable "log_retention_days" {
  description = "Number of days to retain logs"
  type        = number
  default     = 90
  validation {
    condition     = var.log_retention_days >= 30 && var.log_retention_days <= 730
    error_message = "Log retention must be between 30 and 730 days."
  }
}

variable "alerting_enabled" {
  description = "Whether alerting is enabled"
  type        = bool
  default     = true
}
