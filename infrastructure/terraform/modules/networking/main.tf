# ==============================================================================
# Azure Networking Module - NexusGames Platform
# ==============================================================================
# Production-grade Virtual Network configuration with multi-environment support
# Implements secure networking with NSGs, service delegation, and private DNS
# ==============================================================================

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.80"
    }
  }
}

# ==============================================================================
# Virtual Network
# ==============================================================================

resource "azurerm_virtual_network" "main" {
  name                = "${var.project_name}-${var.environment}-vnet"
  location            = var.location
  resource_group_name = var.resource_group_name
  address_space       = [var.vnet_address_space]

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-vnet"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Platform Core Networking"
    }
  )
}

# ==============================================================================
# Route Table for AKS and Private Endpoints
# ==============================================================================
# Enables custom routing for egress traffic and Azure service connectivity
# All subnets except Bastion use this route table

resource "azurerm_route_table" "main" {
  name                          = "${var.project_name}-${var.environment}-rt"
  location                      = var.location
  resource_group_name           = var.resource_group_name
  disable_bgp_route_propagation = false

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-rt"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

# Default route to internet via Azure's infrastructure
# Can be modified to route through Azure Firewall or NVA for production
resource "azurerm_route" "internet" {
  name                = "default-internet-route"
  resource_group_name = var.resource_group_name
  route_table_name    = azurerm_route_table.main.name
  address_prefix      = "0.0.0.0/0"
  next_hop_type       = "Internet"
}

# ==============================================================================
# NAT Gateway for Production (optional but recommended)
# ==============================================================================
# Provides static outbound IP for AKS egress traffic
# Critical for IP allowlisting with external services

resource "azurerm_public_ip" "nat" {
  count               = var.is_production && var.enable_nat_gateway ? 1 : 0
  name                = "${var.project_name}-${var.environment}-nat-pip"
  location            = var.location
  resource_group_name = var.resource_group_name
  allocation_method   = "Static"
  sku                 = "Standard"
  zones               = ["1", "2", "3"]

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-nat-pip"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "NAT Gateway Outbound IP"
    }
  )
}

resource "azurerm_nat_gateway" "main" {
  count                   = var.is_production && var.enable_nat_gateway ? 1 : 0
  name                    = "${var.project_name}-${var.environment}-nat"
  location                = var.location
  resource_group_name     = var.resource_group_name
  sku_name                = "Standard"
  idle_timeout_in_minutes = 10
  zones                   = ["1", "2", "3"]

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-nat"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}

resource "azurerm_nat_gateway_public_ip_association" "main" {
  count                = var.is_production && var.enable_nat_gateway ? 1 : 0
  nat_gateway_id       = azurerm_nat_gateway.main[0].id
  public_ip_address_id = azurerm_public_ip.nat[0].id
}

# ==============================================================================
# Network Watcher (required for NSG flow logs)
# ==============================================================================

resource "azurerm_network_watcher" "main" {
  count               = var.enable_network_watcher ? 1 : 0
  name                = "nw-${var.location}"
  location            = var.location
  resource_group_name = var.resource_group_name

  tags = merge(
    var.tags,
    {
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  )
}
