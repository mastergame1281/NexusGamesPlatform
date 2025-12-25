# Input Variables
# Define all configurable parameters for the infrastructure

# ==========================================
# Core Configuration Variables
# ==========================================

variable "environment" {
  description = "Environment name (staging | production)"
  type        = string

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "Environment must be either 'staging' or 'production'."
  }
}

variable "location" {
  description = "Azure region for resource deployment"
  type        = string
  default     = null  # Will be determined by environment if not specified

  validation {
    condition = var.location == null || can(regex("^(eastus|eastus2|westus|westus2|centralus|southcentralus|northeurope|westeurope|southeastasia|eastasia|japaneast|japanwest)$", var.location))
    error_message = "Location must be a valid Azure region."
  }
}

# Computed location based on environment if not explicitly set
locals {
  # Default locations per environment
  default_locations = {
    staging    = "eastus"
    production = "southeastasia"
  }

  # Use provided location or default based on environment
  computed_location = coalesce(
    var.location,
    lookup(local.default_locations, var.environment, "eastus")
  )
}

variable "resource_group_name" {
  description = "Name of the resource group (optional, will be generated if not provided)"
  type        = string
  default     = null
}

variable "tags" {
  description = "Additional tags to apply to resources (merged with common tags)"
  type        = map(string)
  default     = {}

  validation {
    condition     = can([for k, v in var.tags : regex("^[a-zA-Z0-9_-]+$", k)])
    error_message = "Tag keys must contain only alphanumeric characters, underscores, and hyphens."
  }
}

# ==========================================
# Network Configuration Variables
# ==========================================

variable "vnet_address_space" {
  description = "Virtual network address space (optional, defaults based on environment)"
  type        = list(string)
  default     = null

  validation {
    condition = var.vnet_address_space == null || alltrue([
      for cidr in var.vnet_address_space : can(cidrhost(cidr, 0))
    ])
    error_message = "All VNET address spaces must be valid CIDR blocks."
  }
}

variable "enable_ddos_protection" {
  description = "Enable DDoS protection plan (recommended for production)"
  type        = bool
  default     = false  # Will be set to true for production via defaults
}

variable "enable_network_watcher" {
  description = "Enable Network Watcher for network monitoring"
  type        = bool
  default     = true
}

# ==========================================
# AKS Configuration Variables
# ==========================================

variable "aks_cluster_name" {
  description = "Name of the AKS cluster (optional, will be generated if not provided)"
  type        = string
  default     = null
}

variable "aks_kubernetes_version" {
  description = "Kubernetes version for AKS cluster"
  type        = string
  default     = "1.29"  # Update as needed
}

variable "aks_node_count" {
  description = "Initial number of nodes in the default node pool (optional, defaults based on environment)"
  type        = number
  default     = null

  validation {
    condition     = var.aks_node_count == null || (var.aks_node_count >= 1 && var.aks_node_count <= 100)
    error_message = "AKS node count must be between 1 and 100."
  }
}

variable "aks_enable_auto_scaling" {
  description = "Enable auto-scaling for AKS node pool"
  type        = bool
  default     = true
}

variable "aks_min_count" {
  description = "Minimum number of nodes for auto-scaling (optional, defaults based on environment)"
  type        = number
  default     = null
}

variable "aks_max_count" {
  description = "Maximum number of nodes for auto-scaling (optional, defaults based on environment)"
  type        = number
  default     = null
}

variable "aks_vm_size" {
  description = "VM size for AKS nodes (optional, defaults based on environment)"
  type        = string
  default     = null
}

variable "aks_enable_pod_security_policy" {
  description = "Enable Pod Security Policy (deprecated, use Azure Policy for AKS instead)"
  type        = bool
  default     = false
}

variable "aks_enable_azure_policy" {
  description = "Enable Azure Policy for AKS"
  type        = bool
  default     = true
}

variable "aks_network_plugin" {
  description = "Network plugin for AKS (azure | kubenet)"
  type        = string
  default     = "azure"

  validation {
    condition     = contains(["azure", "kubenet"], var.aks_network_plugin)
    error_message = "Network plugin must be either 'azure' or 'kubenet'."
  }
}

variable "aks_network_policy" {
  description = "Network policy for AKS (azure | calico)"
  type        = string
  default     = "azure"

  validation {
    condition     = contains(["azure", "calico"], var.aks_network_policy)
    error_message = "Network policy must be either 'azure' or 'calico'."
  }
}

# ==========================================
# Database Configuration Variables
# ==========================================

variable "postgres_admin_username" {
  description = "Administrator username for PostgreSQL server"
  type        = string
  default     = "pgadmin"

  validation {
    condition     = can(regex("^[a-zA-Z][a-zA-Z0-9_]{2,63}$", var.postgres_admin_username))
    error_message = "PostgreSQL admin username must start with a letter and contain only alphanumeric characters and underscores, 3-64 characters long."
  }
}

variable "postgres_version" {
  description = "PostgreSQL version"
  type        = string
  default     = "16"

  validation {
    condition     = contains(["11", "12", "13", "14", "15", "16"], var.postgres_version)
    error_message = "PostgreSQL version must be one of: 11, 12, 13, 14, 15, 16."
  }
}

variable "postgres_sku_name" {
  description = "PostgreSQL SKU name (optional, defaults based on environment)"
  type        = string
  default     = null
}

variable "postgres_storage_mb" {
  description = "PostgreSQL storage in MB (optional, defaults based on environment)"
  type        = number
  default     = null
}

variable "postgres_backup_retention_days" {
  description = "PostgreSQL backup retention in days (optional, defaults based on environment)"
  type        = number
  default     = null

  validation {
    condition     = var.postgres_backup_retention_days == null || (var.postgres_backup_retention_days >= 7 && var.postgres_backup_retention_days <= 35)
    error_message = "Backup retention days must be between 7 and 35."
  }
}

# ==========================================
# Redis Cache Configuration Variables
# ==========================================

variable "redis_sku_name" {
  description = "Redis Cache SKU name (optional, defaults based on environment)"
  type        = string
  default     = null

  validation {
    condition     = var.redis_sku_name == null || contains(["Basic", "Standard", "Premium"], var.redis_sku_name)
    error_message = "Redis SKU must be one of: Basic, Standard, Premium."
  }
}

variable "redis_capacity" {
  description = "Redis Cache capacity (optional, defaults based on environment)"
  type        = number
  default     = null

  validation {
    condition     = var.redis_capacity == null || (var.redis_capacity >= 0 && var.redis_capacity <= 6)
    error_message = "Redis capacity must be between 0 and 6."
  }
}

# ==========================================
# Security Configuration Variables
# ==========================================

variable "enable_key_vault" {
  description = "Enable Azure Key Vault for secrets management"
  type        = bool
  default     = true
}

variable "key_vault_sku" {
  description = "Key Vault SKU name"
  type        = string
  default     = "standard"

  validation {
    condition     = contains(["standard", "premium"], var.key_vault_sku)
    error_message = "Key Vault SKU must be either 'standard' or 'premium'."
  }
}

variable "enable_purge_protection" {
  description = "Enable purge protection for Key Vault (recommended for production)"
  type        = bool
  default     = false  # Will be set to true for production
}

variable "allowed_ip_ranges" {
  description = "List of allowed IP ranges for network security groups"
  type        = list(string)
  default     = []

  validation {
    condition = alltrue([
      for cidr in var.allowed_ip_ranges : can(cidrhost(cidr, 0))
    ])
    error_message = "All IP ranges must be valid CIDR blocks."
  }
}

# ==========================================
# Monitoring Configuration Variables
# ==========================================

variable "enable_log_analytics" {
  description = "Enable Log Analytics workspace"
  type        = bool
  default     = true
}

variable "log_analytics_retention_days" {
  description = "Log Analytics data retention in days"
  type        = number
  default     = 30

  validation {
    condition     = var.log_analytics_retention_days >= 30 && var.log_analytics_retention_days <= 730
    error_message = "Log Analytics retention must be between 30 and 730 days."
  }
}

variable "enable_application_insights" {
  description = "Enable Application Insights for application monitoring"
  type        = bool
  default     = true
}

# ==========================================
# Container Registry Configuration
# ==========================================

variable "acr_sku" {
  description = "Azure Container Registry SKU"
  type        = string
  default     = "Premium"

  validation {
    condition     = contains(["Basic", "Standard", "Premium"], var.acr_sku)
    error_message = "ACR SKU must be one of: Basic, Standard, Premium."
  }
}

variable "acr_admin_enabled" {
  description = "Enable admin user for ACR (not recommended for production)"
  type        = bool
  default     = false
}

# ==========================================
# Cost Management Variables
# ==========================================

variable "enable_cost_anomaly_alerts" {
  description = "Enable cost anomaly detection and alerts"
  type        = bool
  default     = true
}

variable "monthly_budget_amount" {
  description = "Monthly budget amount in USD for cost alerts"
  type        = number
  default     = 10000

  validation {
    condition     = var.monthly_budget_amount > 0
    error_message = "Monthly budget amount must be greater than 0."
  }
}

variable "budget_notification_emails" {
  description = "List of email addresses for budget notifications"
  type        = list(string)
  default     = ["devops@nexusgames.io"]

  validation {
    condition = alltrue([
      for email in var.budget_notification_emails : can(regex("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", email))
    ])
    error_message = "All budget notification emails must be valid email addresses."
  }
}
