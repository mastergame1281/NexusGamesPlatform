# ==============================================================================
# Azure Bastion Module - Basic Example
# ==============================================================================
# Example showing basic Bastion deployment for production environment
# ==============================================================================

# ------------------------------------------------------------------------------
# Provider Configuration
# ------------------------------------------------------------------------------

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
}

provider "azurerm" {
  features {}
}

# ------------------------------------------------------------------------------
# Variables
# ------------------------------------------------------------------------------

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

variable "location" {
  description = "Azure region"
  type        = string
  default     = "southeastasia"
}

# ------------------------------------------------------------------------------
# Local Values
# ------------------------------------------------------------------------------

locals {
  is_production = var.environment == "production"
  project_name  = "nexusgames"

  common_tags = {
    Project     = "NexusGames"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

# ------------------------------------------------------------------------------
# Resource Group
# ------------------------------------------------------------------------------

resource "azurerm_resource_group" "main" {
  name     = "${local.project_name}-${var.environment}-rg"
  location = var.location
  tags     = local.common_tags
}

# ------------------------------------------------------------------------------
# Networking Module (Prerequisite)
# ------------------------------------------------------------------------------

module "networking" {
  source = "../../networking"

  project_name        = local.project_name
  environment         = var.environment
  is_production       = local.is_production
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network configuration
  vnet_address_space = "10.0.0.0/16"
  bastion_subnet_cidr = "10.0.254.0/26"  # Minimum /26 required

  tags = local.common_tags
}

# ------------------------------------------------------------------------------
# Bastion Module - Basic SKU
# ------------------------------------------------------------------------------

module "bastion_basic" {
  source = "../"

  # Only deploy in production
  enabled = local.is_production

  # Core configuration
  project_name        = local.project_name
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network configuration - from networking module
  subnet_id = module.networking.bastion_subnet_id

  # Basic SKU - Fixed cost (~$140/month)
  sku = "Basic"

  tags = local.common_tags
}

# ------------------------------------------------------------------------------
# Outputs
# ------------------------------------------------------------------------------

output "bastion_dns_name" {
  description = "DNS name of the Bastion host"
  value       = module.bastion_basic.bastion_dns_name
}

output "bastion_public_ip" {
  description = "Public IP address of the Bastion host"
  value       = module.bastion_basic.bastion_public_ip_address
}

output "connection_info" {
  description = "Connection information for Bastion"
  value       = module.bastion_basic.bastion_connection_info
}
