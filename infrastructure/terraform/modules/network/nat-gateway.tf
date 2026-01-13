# Azure NAT Gateway for Outbound Internet Access
# Required for SaaS services (Knock, Twilio) from private VNet

variable "resource_group_name" {
  description = "Resource group name"
  type        = string
}

variable "location" {
  description = "Azure region"
  type        = string
}

variable "environment" {
  description = "Environment (dev, staging, prod)"
  type        = string
}

variable "aks_subnet_id" {
  description = "AKS subnet ID to associate with NAT Gateway"
  type        = string
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
  default     = {}
}

# Public IP for NAT Gateway
resource "azurerm_public_ip" "nat_gateway" {
  name                = "nexusgames-nat-gateway-ip-${var.environment}"
  location            = var.location
  resource_group_name = var.resource_group_name
  allocation_method   = "Static"
  sku                 = "Standard"
  zones               = ["1", "2", "3"]

  tags = merge(var.tags, {
    Name        = "nexusgames-nat-gateway-ip"
    Environment = var.environment
  })
}

# Additional Public IPs for high throughput (optional)
resource "azurerm_public_ip" "nat_gateway_secondary" {
  count               = var.environment == "prod" ? 2 : 0
  name                = "nexusgames-nat-gateway-ip-${var.environment}-${count.index + 2}"
  location            = var.location
  resource_group_name = var.resource_group_name
  allocation_method   = "Static"
  sku                 = "Standard"
  zones               = ["1", "2", "3"]

  tags = merge(var.tags, {
    Name        = "nexusgames-nat-gateway-ip-secondary"
    Environment = var.environment
  })
}

# Public IP Prefix for predictable outbound IPs (optional)
resource "azurerm_public_ip_prefix" "nat_gateway" {
  count               = var.environment == "prod" ? 1 : 0
  name                = "nexusgames-nat-gateway-prefix-${var.environment}"
  location            = var.location
  resource_group_name = var.resource_group_name
  prefix_length       = 30  # /30 = 4 IPs

  tags = merge(var.tags, {
    Name        = "nexusgames-nat-gateway-prefix"
    Environment = var.environment
  })
}

# NAT Gateway
resource "azurerm_nat_gateway" "main" {
  name                    = "nexusgames-nat-gateway-${var.environment}"
  location                = var.location
  resource_group_name     = var.resource_group_name
  sku_name                = "Standard"
  idle_timeout_in_minutes = 10
  zones                   = ["1"]

  tags = merge(var.tags, {
    Name        = "nexusgames-nat-gateway"
    Environment = var.environment
  })
}

# Associate Public IP with NAT Gateway
resource "azurerm_nat_gateway_public_ip_association" "main" {
  nat_gateway_id       = azurerm_nat_gateway.main.id
  public_ip_address_id = azurerm_public_ip.nat_gateway.id
}

# Associate secondary Public IPs (production only)
resource "azurerm_nat_gateway_public_ip_association" "secondary" {
  count                = var.environment == "prod" ? 2 : 0
  nat_gateway_id       = azurerm_nat_gateway.main.id
  public_ip_address_id = azurerm_public_ip.nat_gateway_secondary[count.index].id
}

# Associate NAT Gateway with AKS Subnet
resource "azurerm_subnet_nat_gateway_association" "aks" {
  subnet_id      = var.aks_subnet_id
  nat_gateway_id = azurerm_nat_gateway.main.id
}

# Outputs
output "nat_gateway_id" {
  description = "NAT Gateway ID"
  value       = azurerm_nat_gateway.main.id
}

output "nat_gateway_public_ip" {
  description = "NAT Gateway public IP address"
  value       = azurerm_public_ip.nat_gateway.ip_address
}

output "nat_gateway_public_ips" {
  description = "All NAT Gateway public IP addresses"
  value = concat(
    [azurerm_public_ip.nat_gateway.ip_address],
    [for ip in azurerm_public_ip.nat_gateway_secondary : ip.ip_address]
  )
}
