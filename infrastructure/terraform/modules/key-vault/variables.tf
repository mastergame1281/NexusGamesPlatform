# Key Vault Module Variables
# Configuration parameters for Azure Key Vault deployment

variable "name_prefix" {
  description = "Prefix for resource naming (e.g., 'nexus-prod', 'nexus-staging')"
  type        = string

  validation {
    condition     = length(var.name_prefix) > 0 && length(var.name_prefix) <= 20
    error_message = "Name prefix must be between 1 and 20 characters."
  }

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.name_prefix))
    error_message = "Name prefix must contain only lowercase letters, numbers, and hyphens."
  }
}

variable "resource_group_name" {
  description = "Name of the resource group where Key Vault will be created"
  type        = string
}

variable "location" {
  description = "Azure region for Key Vault deployment (e.g., 'eastus', 'westeurope')"
  type        = string
}

variable "subnet_id" {
  description = "Subnet ID for private endpoint (required when enable_private_endpoint is true)"
  type        = string
  default     = null
}

variable "enable_private_endpoint" {
  description = "Enable private endpoint for secure, private connectivity (recommended for production)"
  type        = bool
  default     = false
}

variable "soft_delete_days" {
  description = "Number of days to retain deleted Key Vault (7 for staging, 90 for production)"
  type        = number
  default     = 7

  validation {
    condition     = var.soft_delete_days >= 7 && var.soft_delete_days <= 90
    error_message = "Soft delete retention days must be between 7 and 90."
  }
}

variable "enable_purge_protection" {
  description = "Enable purge protection to prevent permanent deletion (required for production)"
  type        = bool
  default     = false
}

variable "private_dns_zone_id" {
  description = "Private DNS Zone ID for Key Vault private endpoint resolution"
  type        = string
  default     = null
}

variable "tags" {
  description = "Resource tags for cost tracking and organization"
  type        = map(string)
  default     = {}
}

variable "create_role_assignment" {
  description = "Create Key Vault Secrets Officer role assignment for the pipeline SP. Set to false if SP lacks permission to create role assignments (requires manual setup)."
  type        = bool
  default     = false
}
