# ==============================================================================
# Subnets Configuration - NexusGames Platform
# ==============================================================================
# Environment-specific subnet configuration with proper service delegation
# Production: Full subnet segmentation with dedicated subnets per tier
# Staging: Simplified single subnet for all services
# ==============================================================================

# ------------------------------------------------------------------------------
# Production Subnets
# ------------------------------------------------------------------------------

# Public Load Balancer Subnet - Kong Ingress Gateway
# This subnet hosts the Azure Load Balancer for Kong API Gateway
# Only allows inbound HTTPS/HTTP traffic from internet
resource "azurerm_subnet" "public_lb" {
  count                = var.is_production ? 1 : 0
  name                 = "${var.project_name}-${var.environment}-public-lb-subnet"
  resource_group_name  = var.resource_group_name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.public_lb_subnet_cidr]

  # Service endpoints for Azure services access
  service_endpoints = [
    "Microsoft.Storage",
    "Microsoft.KeyVault",
  ]
}

# Associate NSG with public LB subnet
resource "azurerm_subnet_network_security_group_association" "public_lb" {
  count                     = var.is_production ? 1 : 0
  subnet_id                 = azurerm_subnet.public_lb[0].id
  network_security_group_id = azurerm_network_security_group.public_lb[0].id
}

# Associate route table with public LB subnet
resource "azurerm_subnet_route_table_association" "public_lb" {
  count          = var.is_production ? 1 : 0
  subnet_id      = azurerm_subnet.public_lb[0].id
  route_table_id = azurerm_route_table.main.id
}

# ------------------------------------------------------------------------------
# AKS Subnet - Kubernetes Nodes and Pods
# ------------------------------------------------------------------------------
# Large subnet for AKS nodes and all containerized workloads
# Includes Redis, Kafka, and all microservices running in Kubernetes
# Uses Azure CNI for pod IP allocation from this subnet

resource "azurerm_subnet" "aks" {
  name                 = "${var.project_name}-${var.environment}-aks-subnet"
  resource_group_name  = var.resource_group_name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.aks_subnet_cidr]

  # Service endpoints for direct access to Azure services from pods
  service_endpoints = [
    "Microsoft.Storage",
    "Microsoft.KeyVault",
    "Microsoft.ContainerRegistry",
    "Microsoft.Sql",
  ]
}

# Associate NSG with AKS subnet
resource "azurerm_subnet_network_security_group_association" "aks" {
  subnet_id                 = azurerm_subnet.aks.id
  network_security_group_id = azurerm_network_security_group.aks.id
}

# Associate route table with AKS subnet
resource "azurerm_subnet_route_table_association" "aks" {
  subnet_id      = azurerm_subnet.aks.id
  route_table_id = azurerm_route_table.main.id
}

# Associate NAT Gateway with AKS subnet for static outbound IP
resource "azurerm_subnet_nat_gateway_association" "aks" {
  count          = var.is_production && var.enable_nat_gateway ? 1 : 0
  subnet_id      = azurerm_subnet.aks.id
  nat_gateway_id = azurerm_nat_gateway.main[0].id
}

# ------------------------------------------------------------------------------
# Database Subnet - Azure PostgreSQL Flexible Server
# ------------------------------------------------------------------------------
# Dedicated subnet for managed PostgreSQL with service delegation
# Service delegation allows Azure to manage network configuration for the service
# No other resources can be deployed in this subnet

resource "azurerm_subnet" "database" {
  count                = var.is_production ? 1 : 0
  name                 = "${var.project_name}-${var.environment}-database-subnet"
  resource_group_name  = var.resource_group_name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.database_subnet_cidr]

  # Service delegation required for PostgreSQL Flexible Server
  delegation {
    name = "postgresql-delegation"

    service_delegation {
      name = "Microsoft.DBforPostgreSQL/flexibleServers"
      actions = [
        "Microsoft.Network/virtualNetworks/subnets/join/action",
      ]
    }
  }

  # Service endpoints for managed database
  service_endpoints = [
    "Microsoft.Storage",
  ]
}

# Associate NSG with database subnet
resource "azurerm_subnet_network_security_group_association" "database" {
  count                     = var.is_production ? 1 : 0
  subnet_id                 = azurerm_subnet.database[0].id
  network_security_group_id = azurerm_network_security_group.database[0].id
}

# Associate route table with database subnet
resource "azurerm_subnet_route_table_association" "database" {
  count          = var.is_production ? 1 : 0
  subnet_id      = azurerm_subnet.database[0].id
  route_table_id = azurerm_route_table.main.id
}

# ------------------------------------------------------------------------------
# Private Endpoints Subnet
# ------------------------------------------------------------------------------
# Dedicated subnet for private endpoints to Azure services
# Includes ACR, Key Vault, Storage Account private endpoints
# Enables private connectivity without public internet exposure

resource "azurerm_subnet" "private_endpoints" {
  count                = var.is_production ? 1 : 0
  name                 = "${var.project_name}-${var.environment}-private-endpoints-subnet"
  resource_group_name  = var.resource_group_name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.private_endpoints_subnet_cidr]

  # Disable private endpoint network policies for this subnet
  # Required for private endpoints to function correctly
  private_endpoint_network_policies_enabled = false

  # Service endpoints as fallback if private endpoints fail
  service_endpoints = [
    "Microsoft.Storage",
    "Microsoft.KeyVault",
    "Microsoft.ContainerRegistry",
  ]
}

# Associate NSG with private endpoints subnet
resource "azurerm_subnet_network_security_group_association" "private_endpoints" {
  count                     = var.is_production ? 1 : 0
  subnet_id                 = azurerm_subnet.private_endpoints[0].id
  network_security_group_id = azurerm_network_security_group.private_endpoints[0].id
}

# Associate route table with private endpoints subnet
resource "azurerm_subnet_route_table_association" "private_endpoints" {
  count          = var.is_production ? 1 : 0
  subnet_id      = azurerm_subnet.private_endpoints[0].id
  route_table_id = azurerm_route_table.main.id
}

# ------------------------------------------------------------------------------
# Azure Bastion Subnet
# ------------------------------------------------------------------------------
# Dedicated subnet for Azure Bastion service
# MUST be named "AzureBastionSubnet" - this is an Azure requirement
# Minimum size is /26 (64 IPs), provides secure RDP/SSH access

resource "azurerm_subnet" "bastion" {
  count                = var.is_production ? 1 : 0
  name                 = "AzureBastionSubnet" # Name required by Azure
  resource_group_name  = var.resource_group_name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.bastion_subnet_cidr]

  # Service endpoints not needed for Bastion subnet
}

# Associate NSG with Bastion subnet
resource "azurerm_subnet_network_security_group_association" "bastion" {
  count                     = var.is_production ? 1 : 0
  subnet_id                 = azurerm_subnet.bastion[0].id
  network_security_group_id = azurerm_network_security_group.bastion[0].id
}

# Note: Bastion subnet does NOT use the route table
# Azure Bastion requires direct internet connectivity

# ------------------------------------------------------------------------------
# Diagnostic Settings for Subnets
# ------------------------------------------------------------------------------

resource "azurerm_monitor_diagnostic_setting" "vnet" {
  count                      = var.enable_diagnostic_logs && var.log_analytics_workspace_id != null ? 1 : 0
  name                       = "${var.project_name}-${var.environment}-vnet-diagnostics"
  target_resource_id         = azurerm_virtual_network.main.id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  # VNet metrics
  metric {
    category = "AllMetrics"
    enabled  = true

    retention_policy {
      enabled = true
      days    = 90
    }
  }
}
