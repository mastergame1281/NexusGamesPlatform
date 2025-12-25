# ==============================================================================
# Azure Bastion Module - Complete Integration Example
# ==============================================================================
# Complete example showing Bastion integration with full NexusGames infrastructure
# Includes networking, AKS, PostgreSQL, and monitoring
# ==============================================================================

# ------------------------------------------------------------------------------
# Provider Configuration
# ------------------------------------------------------------------------------

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.80"
    }
  }
}

provider "azurerm" {
  features {
    resource_group {
      prevent_deletion_if_contains_resources = false
    }
    key_vault {
      purge_soft_delete_on_destroy = false
      recover_soft_deleted_key_vaults = true
    }
  }
}

# ------------------------------------------------------------------------------
# Variables
# ------------------------------------------------------------------------------

variable "environment" {
  description = "Environment name (production, staging)"
  type        = string
  default     = "production"

  validation {
    condition     = contains(["production", "staging"], var.environment)
    error_message = "Environment must be production or staging"
  }
}

variable "location" {
  description = "Azure region"
  type        = string
  default     = "southeastasia"
}

variable "enable_bastion" {
  description = "Enable Azure Bastion (production only)"
  type        = bool
  default     = true
}

# ------------------------------------------------------------------------------
# Local Values
# ------------------------------------------------------------------------------

locals {
  is_production = var.environment == "production"
  project_name  = "nexusgames"

  # Region code mapping
  region_codes = {
    "eastus"        = "eus"
    "westus"        = "wus"
    "southeastasia" = "sea"
    "westeurope"    = "weu"
  }

  region_code = lookup(local.region_codes, var.location, "unk")

  common_tags = {
    Project      = "NexusGames"
    Environment  = var.environment
    ManagedBy    = "Terraform"
    Platform     = "Azure"
    DeployedBy   = "NexusGames Platform Team"
    CostCenter   = "Engineering"
  }
}

# ------------------------------------------------------------------------------
# Resource Group
# ------------------------------------------------------------------------------

resource "azurerm_resource_group" "main" {
  name     = "${local.project_name}-${var.environment}-${local.region_code}-rg"
  location = var.location
  tags     = local.common_tags
}

# ------------------------------------------------------------------------------
# Monitoring - Log Analytics Workspace
# ------------------------------------------------------------------------------

resource "azurerm_log_analytics_workspace" "main" {
  name                = "${local.project_name}-${var.environment}-${local.region_code}-law"
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name
  sku                 = "PerGB2018"
  retention_in_days   = local.is_production ? 90 : 30
  tags                = local.common_tags
}

# ------------------------------------------------------------------------------
# Networking Module
# ------------------------------------------------------------------------------

module "networking" {
  source = "../../networking"

  # Core configuration
  project_name        = local.project_name
  environment         = var.environment
  is_production       = local.is_production
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network configuration - Production
  vnet_address_space = local.is_production ? "10.0.0.0/16" : "10.1.0.0/16"

  # Subnet CIDRs (production values shown)
  public_lb_subnet_cidr         = "10.0.0.0/24"
  aks_subnet_cidr               = "10.0.16.0/20"
  database_subnet_cidr          = "10.0.32.0/24"
  private_endpoints_subnet_cidr = "10.0.35.0/24"
  bastion_subnet_cidr           = "10.0.254.0/26"  # Must be /26 or larger

  # AKS configuration
  aks_service_cidr       = "172.16.0.0/16"
  aks_dns_service_ip     = "172.16.0.10"
  aks_docker_bridge_cidr = "172.17.0.1/16"

  # Features
  enable_nat_gateway       = local.is_production
  enable_network_watcher   = true
  enable_private_dns_zones = local.is_production
  enable_diagnostic_logs   = true

  # Monitoring
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  tags = local.common_tags
}

# ------------------------------------------------------------------------------
# Azure Bastion Module (Production Only)
# ------------------------------------------------------------------------------

module "bastion" {
  source = "../"

  # Only deploy in production environment
  enabled = local.is_production && var.enable_bastion

  # Core configuration
  project_name        = local.project_name
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network configuration
  subnet_id           = module.networking.bastion_subnet_id
  bastion_subnet_cidr = "10.0.254.0/26"

  # Standard SKU with pay-per-use pricing (RECOMMENDED)
  sku               = "Standard"
  scale_units       = 2
  tunneling_enabled = true  # Enables pay-per-use (~$0.19/hr when used)

  # Features (Standard SKU only)
  copy_paste_enabled     = true
  file_copy_enabled      = true
  ip_connect_enabled     = false
  shareable_link_enabled = false  # Disabled for security

  # Diagnostics and monitoring
  enable_diagnostic_logs     = true
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  diagnostic_logs_retention_days = 90

  tags = local.common_tags

  # Ensure networking is fully deployed first
  depends_on = [module.networking]
}

# ------------------------------------------------------------------------------
# Outputs - Bastion Information
# ------------------------------------------------------------------------------

output "bastion_enabled" {
  description = "Whether Bastion is enabled"
  value       = local.is_production && var.enable_bastion
}

output "bastion_dns_name" {
  description = "DNS name of the Bastion host"
  value       = module.bastion.bastion_dns_name
  sensitive   = false
}

output "bastion_public_ip" {
  description = "Public IP address of the Bastion host"
  value       = module.bastion.bastion_public_ip_address
  sensitive   = false
}

output "bastion_connection_guide" {
  description = "Guide for connecting to VMs via Bastion"
  value = module.bastion.bastion_enabled ? {
    portal_url = "https://portal.azure.com - Navigate to VM -> Connect -> Bastion"

    ssh_tunnel_command = format(
      "az network bastion tunnel --name %s --resource-group %s --target-resource-id <vm-resource-id> --resource-port 22 --port 2222",
      module.bastion.bastion_name,
      azurerm_resource_group.main.name
    )

    rdp_tunnel_command = format(
      "az network bastion tunnel --name %s --resource-group %s --target-resource-id <vm-resource-id> --resource-port 3389 --port 3389",
      module.bastion.bastion_name,
      azurerm_resource_group.main.name
    )

    notes = [
      "Replace <vm-resource-id> with the full Azure resource ID of your VM",
      "For SSH: After creating tunnel, run 'ssh user@localhost -p 2222'",
      "For RDP: After creating tunnel, connect RDP client to localhost:3389",
      "Tunneling requires Azure CLI and Standard SKU with tunneling_enabled=true",
      "Pay-per-use pricing: ~$0.19/hr when actively connected"
    ]
  } : null
}

output "bastion_cost_optimization" {
  description = "Cost optimization information"
  value       = module.bastion.cost_optimization_notes
}

output "bastion_deployment_summary" {
  description = "Bastion deployment summary"
  value       = module.bastion.deployment_summary
}

# ------------------------------------------------------------------------------
# Network Configuration Summary
# ------------------------------------------------------------------------------

output "network_summary" {
  description = "Network configuration summary"
  value = {
    vnet_id             = module.networking.vnet_id
    vnet_address_space  = module.networking.vnet_address_space
    bastion_subnet_id   = module.networking.bastion_subnet_id
    aks_subnet_id       = module.networking.aks_subnet_id
    database_subnet_id  = module.networking.database_subnet_id
    nat_gateway_ip      = module.networking.nat_gateway_public_ip
  }
}

# ------------------------------------------------------------------------------
# Security Notes
# ------------------------------------------------------------------------------

output "security_notes" {
  description = "Security configuration notes"
  value = {
    bastion_security = [
      "VMs should NOT have public IPs when using Bastion",
      "All connections are logged to Log Analytics",
      "NSG rules automatically configured by networking module",
      "Bastion uses Azure AD authentication for access control",
      "Enable JIT VM Access for additional security layer"
    ]

    network_security = [
      "All subnets have dedicated NSGs with explicit allow rules",
      "Default deny-all inbound traffic on all NSGs",
      "Private DNS zones enabled for Azure services",
      "NAT Gateway provides static outbound IP for allowlisting"
    ]
  }
}

# ------------------------------------------------------------------------------
# Usage Examples
# ------------------------------------------------------------------------------

# Example: Connect to AKS node via Bastion SSH tunnel
#
# 1. Get AKS node resource ID:
# NODE_ID=$(az vmss list -g MC_nexusgames-production-sea-rg_nexusgames-production-aks_southeastasia \
#   --query "[0].id" -o tsv)
#
# 2. Create SSH tunnel:
# az network bastion tunnel \
#   --name nexusgames-production-bastion \
#   --resource-group nexusgames-production-sea-rg \
#   --target-resource-id $NODE_ID \
#   --resource-port 22 \
#   --port 2222
#
# 3. Connect via SSH:
# ssh azureuser@localhost -p 2222

# Example: Query Bastion logs in Log Analytics
#
# BastionAuditLogs
# | where TimeGenerated > ago(24h)
# | project TimeGenerated, UserName, ClientIpAddress, Protocol, TargetResourceId, Duration
# | order by TimeGenerated desc
