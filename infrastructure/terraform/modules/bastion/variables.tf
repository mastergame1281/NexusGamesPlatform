# ==============================================================================
# Azure Bastion Module - Variables
# ==============================================================================
# Secure RDP/SSH access to Azure VMs without public IP exposure
# Pay-per-use model with native client support for cost optimization
# ==============================================================================

# ------------------------------------------------------------------------------
# Core Configuration
# ------------------------------------------------------------------------------

variable "enabled" {
  description = "Enable Azure Bastion deployment (production only, disabled for staging)"
  type        = bool
  default     = false
}

variable "project_name" {
  description = "Project name prefix for resource naming"
  type        = string
  default     = "nexusgames"

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.project_name))
    error_message = "Project name must contain only lowercase letters, numbers, and hyphens"
  }
}

variable "environment" {
  description = "Environment name (production, staging, development)"
  type        = string

  validation {
    condition     = contains(["production", "staging", "development"], var.environment)
    error_message = "Environment must be production, staging, or development"
  }
}

variable "location" {
  description = "Azure region for Bastion resources"
  type        = string

  validation {
    condition     = contains(["southeastasia", "eastus", "westeurope", "westus2", "centralindia"], var.location)
    error_message = "Location must be one of: southeastasia, eastus, westeurope, westus2, centralindia"
  }
}

variable "resource_group_name" {
  description = "Name of the resource group for Bastion resources"
  type        = string
}

variable "tags" {
  description = "Common tags to apply to all Bastion resources"
  type        = map(string)
  default     = {}
}

# ------------------------------------------------------------------------------
# Network Configuration
# ------------------------------------------------------------------------------

variable "subnet_id" {
  description = "ID of the AzureBastionSubnet (must be named 'AzureBastionSubnet')"
  type        = string
  default     = null
}

variable "bastion_subnet_cidr" {
  description = "CIDR block of the Bastion subnet (for NSG rules in other modules)"
  type        = string
  default     = "10.0.254.0/26"
}

# ------------------------------------------------------------------------------
# Bastion Configuration
# ------------------------------------------------------------------------------

variable "sku" {
  description = "SKU for Azure Bastion (Basic or Standard). Developer SKU not yet widely available"
  type        = string
  default     = "Basic"

  validation {
    condition     = contains(["Basic", "Standard"], var.sku)
    error_message = "SKU must be Basic or Standard"
  }
}

variable "scale_units" {
  description = "Number of scale units (2-50). Only applicable for Standard SKU. Each unit supports 20 concurrent connections"
  type        = number
  default     = 2

  validation {
    condition     = var.scale_units >= 2 && var.scale_units <= 50
    error_message = "Scale units must be between 2 and 50"
  }
}

variable "copy_paste_enabled" {
  description = "Enable copy/paste feature (Standard SKU only)"
  type        = bool
  default     = true
}

variable "file_copy_enabled" {
  description = "Enable file copy feature (Standard SKU only)"
  type        = bool
  default     = false
}

variable "ip_connect_enabled" {
  description = "Enable IP-based connection feature (Standard SKU only)"
  type        = bool
  default     = false
}

variable "shareable_link_enabled" {
  description = "Enable shareable link feature (Standard SKU only)"
  type        = bool
  default     = false
}

variable "tunneling_enabled" {
  description = "Enable native client support for SSH/RDP tunneling (Standard SKU only, recommended for cost optimization)"
  type        = bool
  default     = true
}

# ------------------------------------------------------------------------------
# Public IP Configuration
# ------------------------------------------------------------------------------

variable "public_ip_allocation_method" {
  description = "Allocation method for Bastion public IP (must be Static for Bastion)"
  type        = string
  default     = "Static"

  validation {
    condition     = var.public_ip_allocation_method == "Static"
    error_message = "Azure Bastion requires Static IP allocation"
  }
}

variable "public_ip_sku" {
  description = "SKU for Bastion public IP (must be Standard for Bastion)"
  type        = string
  default     = "Standard"

  validation {
    condition     = var.public_ip_sku == "Standard"
    error_message = "Azure Bastion requires Standard SKU for public IP"
  }
}

# ------------------------------------------------------------------------------
# Diagnostic Settings
# ------------------------------------------------------------------------------

variable "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for diagnostic logs"
  type        = string
  default     = null
}

variable "enable_diagnostic_logs" {
  description = "Enable diagnostic logs for Bastion"
  type        = bool
  default     = true
}

variable "diagnostic_logs_retention_days" {
  description = "Retention period in days for diagnostic logs"
  type        = number
  default     = 90

  validation {
    condition     = var.diagnostic_logs_retention_days >= 0 && var.diagnostic_logs_retention_days <= 365
    error_message = "Retention days must be between 0 and 365"
  }
}
