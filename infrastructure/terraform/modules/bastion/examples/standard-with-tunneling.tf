# ==============================================================================
# Azure Bastion Module - Standard SKU with Tunneling (Recommended)
# ==============================================================================
# Example showing Standard SKU with pay-per-use pricing via tunneling
# This is the recommended configuration for cost optimization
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
# Log Analytics Workspace (for diagnostics)
# ------------------------------------------------------------------------------

resource "azurerm_log_analytics_workspace" "main" {
  name                = "${local.project_name}-${var.environment}-law"
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name
  sku                 = "PerGB2018"
  retention_in_days   = 90
  tags                = local.common_tags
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
  vnet_address_space   = "10.0.0.0/16"
  bastion_subnet_cidr  = "10.0.254.0/26"  # Minimum /26 required

  # Enable diagnostics
  enable_diagnostic_logs     = true
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  tags = local.common_tags
}

# ------------------------------------------------------------------------------
# Bastion Module - Standard SKU with Tunneling (RECOMMENDED)
# ------------------------------------------------------------------------------

module "bastion_standard" {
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

  # Standard SKU with tunneling for pay-per-use (~$0.19/hr when used)
  sku               = "Standard"
  scale_units       = 2  # Minimum 2 units, each supports ~20 connections
  tunneling_enabled = true  # CRITICAL: Enables pay-per-use pricing

  # Optional features (Standard SKU only)
  copy_paste_enabled     = true   # Enable copy/paste in sessions
  file_copy_enabled      = true   # Enable file transfer
  ip_connect_enabled     = false  # Enable IP-based connections
  shareable_link_enabled = false  # Enable shareable links (security concern)

  # Diagnostics
  enable_diagnostic_logs     = true
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  tags = local.common_tags
}

# ------------------------------------------------------------------------------
# Outputs
# ------------------------------------------------------------------------------

output "bastion_dns_name" {
  description = "DNS name of the Bastion host"
  value       = module.bastion_standard.bastion_dns_name
}

output "bastion_public_ip" {
  description = "Public IP address of the Bastion host"
  value       = module.bastion_standard.bastion_public_ip_address
}

output "connection_info" {
  description = "Connection information and usage examples"
  value       = module.bastion_standard.bastion_connection_info
}

output "cost_optimization" {
  description = "Cost optimization notes and recommendations"
  value       = module.bastion_standard.cost_optimization_notes
}

# ------------------------------------------------------------------------------
# Usage Examples
# ------------------------------------------------------------------------------

# Once deployed, connect to VMs using:
#
# SSH (via tunneling):
# az network bastion tunnel \
#   --name ${module.bastion_standard.bastion_name} \
#   --resource-group ${azurerm_resource_group.main.name} \
#   --target-resource-id <vm-resource-id> \
#   --resource-port 22 \
#   --port 2222
#
# Then in another terminal:
# ssh user@localhost -p 2222
#
# RDP (via tunneling):
# az network bastion tunnel \
#   --name ${module.bastion_standard.bastion_name} \
#   --resource-group ${azurerm_resource_group.main.name} \
#   --target-resource-id <vm-resource-id> \
#   --resource-port 3389 \
#   --port 3389
#
# Then connect via RDP client to localhost:3389
