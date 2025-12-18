# ==============================================================================
# Network Configuration for AKS
# ==============================================================================

# Network configuration is primarily handled in main.tf's network_profile block
# This file contains additional network-related resources and data sources

# ==============================================================================
# Data Source: VNet for Network Context
# ==============================================================================

data "azurerm_virtual_network" "aks" {
  name                = split("/", var.vnet_subnet_id)[8]
  resource_group_name = split("/", var.vnet_subnet_id)[4]
}

# ==============================================================================
# Data Source: Pod Subnet (if using separate pod subnet)
# ==============================================================================

data "azurerm_subnet" "pod" {
  count = var.pod_subnet_id != null ? 1 : 0

  name                 = split("/", var.pod_subnet_id)[10]
  virtual_network_name = split("/", var.pod_subnet_id)[8]
  resource_group_name  = split("/", var.pod_subnet_id)[4]
}

# ==============================================================================
# Output: Network Configuration Details
# ==============================================================================

locals {
  network_info = {
    vnet_name              = data.azurerm_virtual_network.aks.name
    vnet_address_space     = data.azurerm_virtual_network.aks.address_space
    subnet_name            = data.azurerm_subnet.aks.name
    subnet_address_prefix  = data.azurerm_subnet.aks.address_prefixes[0]
    pod_subnet_name        = var.pod_subnet_id != null ? data.azurerm_subnet.pod[0].name : null
    pod_subnet_prefix      = var.pod_subnet_id != null ? data.azurerm_subnet.pod[0].address_prefixes[0] : null
    network_plugin         = var.network_plugin
    network_policy         = var.network_policy
    service_cidr           = var.service_cidr
    dns_service_ip         = var.dns_service_ip
    load_balancer_sku      = var.load_balancer_sku
    outbound_type          = var.outbound_type
  }
}
