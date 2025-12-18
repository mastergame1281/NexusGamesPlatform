# Azure Container Registry Module Variables
# Configuration parameters for ACR deployment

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
  description = "Name of the resource group where ACR will be created"
  type        = string
}

variable "location" {
  description = "Azure region for ACR deployment (e.g., 'eastus', 'westeurope')"
  type        = string
}

variable "sku" {
  description = "ACR SKU tier (Basic for staging, Premium for production)"
  type        = string
  default     = "Basic"

  validation {
    condition     = contains(["Basic", "Standard", "Premium"], var.sku)
    error_message = "SKU must be Basic, Standard, or Premium."
  }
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

  validation {
    condition     = !var.enable_private_endpoint || var.sku == "Premium"
    error_message = "Private endpoints require Premium SKU."
  }
}

variable "enable_admin" {
  description = "Enable admin user for local development (recommended for staging only)"
  type        = bool
  default     = false
}

variable "private_dns_zone_id" {
  description = "Private DNS Zone ID for ACR private endpoint resolution"
  type        = string
  default     = null
}

variable "tags" {
  description = "Resource tags for cost tracking and organization"
  type        = map(string)
  default     = {}
}
