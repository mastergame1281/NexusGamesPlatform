# ==============================================================================
# Azure Networking Module - Outputs
# ==============================================================================
# Outputs for downstream modules (AKS, PostgreSQL, ACR, etc.)
# ==============================================================================

# ------------------------------------------------------------------------------
# Virtual Network Outputs
# ------------------------------------------------------------------------------

output "vnet_id" {
  description = "The ID of the Virtual Network"
  value       = azurerm_virtual_network.main.id
}

output "vnet_name" {
  description = "The name of the Virtual Network"
  value       = azurerm_virtual_network.main.name
}

output "vnet_address_space" {
  description = "The address space of the Virtual Network"
  value       = azurerm_virtual_network.main.address_space
}

output "vnet_location" {
  description = "The location of the Virtual Network"
  value       = azurerm_virtual_network.main.location
}

# ------------------------------------------------------------------------------
# Subnet Outputs - Production
# ------------------------------------------------------------------------------

output "public_lb_subnet_id" {
  description = "The ID of the public load balancer subnet (Kong)"
  value       = var.is_production ? azurerm_subnet.public_lb[0].id : null
}

output "public_lb_subnet_name" {
  description = "The name of the public load balancer subnet"
  value       = var.is_production ? azurerm_subnet.public_lb[0].name : null
}

output "aks_subnet_id" {
  description = "The ID of the AKS nodes subnet"
  value       = azurerm_subnet.aks.id
}

output "aks_subnet_name" {
  description = "The name of the AKS nodes subnet"
  value       = azurerm_subnet.aks.name
}

output "aks_subnet_cidr" {
  description = "The CIDR block of the AKS subnet"
  value       = azurerm_subnet.aks.address_prefixes[0]
}

output "database_subnet_id" {
  description = "The ID of the database subnet (PostgreSQL Flexible Server)"
  value       = var.is_production ? azurerm_subnet.database[0].id : null
}

output "database_subnet_name" {
  description = "The name of the database subnet"
  value       = var.is_production ? azurerm_subnet.database[0].name : null
}

output "private_endpoints_subnet_id" {
  description = "The ID of the private endpoints subnet"
  value       = var.is_production ? azurerm_subnet.private_endpoints[0].id : null
}

output "private_endpoints_subnet_name" {
  description = "The name of the private endpoints subnet"
  value       = var.is_production ? azurerm_subnet.private_endpoints[0].name : null
}

output "bastion_subnet_id" {
  description = "The ID of the Azure Bastion subnet"
  value       = var.is_production ? azurerm_subnet.bastion[0].id : null
}

output "bastion_subnet_name" {
  description = "The name of the Azure Bastion subnet"
  value       = var.is_production ? azurerm_subnet.bastion[0].name : null
}

# ------------------------------------------------------------------------------
# Network Security Group Outputs
# ------------------------------------------------------------------------------

output "public_lb_nsg_id" {
  description = "The ID of the public load balancer NSG"
  value       = var.is_production ? azurerm_network_security_group.public_lb[0].id : null
}

output "aks_nsg_id" {
  description = "The ID of the AKS subnet NSG"
  value       = azurerm_network_security_group.aks.id
}

output "database_nsg_id" {
  description = "The ID of the database subnet NSG"
  value       = var.is_production ? azurerm_network_security_group.database[0].id : null
}

output "private_endpoints_nsg_id" {
  description = "The ID of the private endpoints NSG"
  value       = var.is_production ? azurerm_network_security_group.private_endpoints[0].id : null
}

output "bastion_nsg_id" {
  description = "The ID of the Bastion subnet NSG"
  value       = var.is_production ? azurerm_network_security_group.bastion[0].id : null
}

# ------------------------------------------------------------------------------
# Route Table Outputs
# ------------------------------------------------------------------------------

output "route_table_id" {
  description = "The ID of the main route table"
  value       = azurerm_route_table.main.id
}

output "route_table_name" {
  description = "The name of the main route table"
  value       = azurerm_route_table.main.name
}

# ------------------------------------------------------------------------------
# NAT Gateway Outputs
# ------------------------------------------------------------------------------

output "nat_gateway_id" {
  description = "The ID of the NAT Gateway (production only)"
  value       = var.is_production && var.enable_nat_gateway ? azurerm_nat_gateway.main[0].id : null
}

output "nat_gateway_public_ip" {
  description = "The public IP address of the NAT Gateway"
  value       = var.is_production && var.enable_nat_gateway ? azurerm_public_ip.nat[0].ip_address : null
}

# ------------------------------------------------------------------------------
# Private DNS Zone Outputs
# ------------------------------------------------------------------------------

output "private_dns_zone_postgres_id" {
  description = "The ID of the PostgreSQL private DNS zone"
  value       = var.is_production && var.enable_private_dns_zones ? azurerm_private_dns_zone.postgres[0].id : null
}

output "private_dns_zone_postgres_name" {
  description = "The name of the PostgreSQL private DNS zone"
  value       = var.is_production && var.enable_private_dns_zones ? azurerm_private_dns_zone.postgres[0].name : null
}

output "private_dns_zone_acr_id" {
  description = "The ID of the ACR private DNS zone"
  value       = var.is_production && var.enable_private_dns_zones ? azurerm_private_dns_zone.acr[0].id : null
}

output "private_dns_zone_acr_name" {
  description = "The name of the ACR private DNS zone"
  value       = var.is_production && var.enable_private_dns_zones ? azurerm_private_dns_zone.acr[0].name : null
}

output "private_dns_zone_keyvault_id" {
  description = "The ID of the Key Vault private DNS zone"
  value       = var.is_production && var.enable_private_dns_zones ? azurerm_private_dns_zone.keyvault[0].id : null
}

output "private_dns_zone_keyvault_name" {
  description = "The name of the Key Vault private DNS zone"
  value       = var.is_production && var.enable_private_dns_zones ? azurerm_private_dns_zone.keyvault[0].name : null
}

# ------------------------------------------------------------------------------
# AKS Configuration Outputs
# ------------------------------------------------------------------------------

output "aks_service_cidr" {
  description = "The CIDR range for Kubernetes services"
  value       = var.aks_service_cidr
}

output "aks_dns_service_ip" {
  description = "The IP address for Kubernetes DNS service"
  value       = var.aks_dns_service_ip
}

output "aks_docker_bridge_cidr" {
  description = "The CIDR notation for Docker bridge network"
  value       = var.aks_docker_bridge_cidr
}

# ------------------------------------------------------------------------------
# Network Configuration Summary
# ------------------------------------------------------------------------------

output "network_configuration" {
  description = "Complete network configuration summary for documentation"
  value = {
    vnet_name         = azurerm_virtual_network.main.name
    vnet_address      = var.vnet_address_space
    environment       = var.environment
    location          = var.location
    is_production     = var.is_production
    nat_gateway_ip    = var.is_production && var.enable_nat_gateway ? azurerm_public_ip.nat[0].ip_address : null
    subnets = {
      public_lb         = var.is_production ? var.public_lb_subnet_cidr : null
      aks               = var.aks_subnet_cidr
      database          = var.is_production ? var.database_subnet_cidr : null
      private_endpoints = var.is_production ? var.private_endpoints_subnet_cidr : null
      bastion           = var.is_production ? var.bastion_subnet_cidr : null
    }
  }
}

# ------------------------------------------------------------------------------
# Security Summary
# ------------------------------------------------------------------------------

output "security_features" {
  description = "Enabled security features summary"
  value = {
    nat_gateway_enabled        = var.is_production && var.enable_nat_gateway
    network_watcher_enabled    = var.enable_network_watcher
    nsg_flow_logs_enabled      = var.enable_nsg_flow_logs
    private_dns_zones_enabled  = var.is_production && var.enable_private_dns_zones
    diagnostic_logs_enabled    = var.enable_diagnostic_logs
    ddos_protection_enabled    = var.enable_ddos_protection
    vpn_gateway_enabled        = var.enable_vpn_gateway
  }
}

# ------------------------------------------------------------------------------
# VPN Gateway Outputs
# ------------------------------------------------------------------------------

output "vpn_gateway_id" {
  description = "VPN Gateway resource ID"
  value       = var.enable_vpn_gateway ? azurerm_virtual_network_gateway.main[0].id : null
}

output "vpn_gateway_public_ip" {
  description = "VPN Gateway public IP address"
  value       = var.enable_vpn_gateway ? azurerm_public_ip.vpn[0].ip_address : null
}

output "vpn_client_address_space" {
  description = "VPN client address space for P2S connections"
  value       = var.enable_vpn_gateway ? var.vpn_client_address_space : null
}
