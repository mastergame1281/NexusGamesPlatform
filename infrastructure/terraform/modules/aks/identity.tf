# ==============================================================================
# Managed Identity and Role Assignments
# ==============================================================================

# The AKS cluster creates a system-assigned managed identity automatically
# This identity is used for managing Azure resources on behalf of the cluster

# ==============================================================================
# Role Assignment: Network Contributor (for VNet/Subnet)
# ==============================================================================

data "azurerm_subnet" "aks" {
  name                 = split("/", var.vnet_subnet_id)[10]
  virtual_network_name = split("/", var.vnet_subnet_id)[8]
  resource_group_name  = split("/", var.vnet_subnet_id)[4]
}

resource "azurerm_role_assignment" "aks_network_contributor" {
  count = var.enable_role_assignments ? 1 : 0

  scope                = data.azurerm_subnet.aks.id
  role_definition_name = "Network Contributor"
  principal_id         = azurerm_kubernetes_cluster.main.identity[0].principal_id

  skip_service_principal_aad_check = true
}

# ==============================================================================
# Role Assignment: Network Contributor (for Pod Subnet if separate)
# ==============================================================================

resource "azurerm_role_assignment" "aks_pod_subnet_network_contributor" {
  count = var.enable_role_assignments && var.pod_subnet_id != null ? 1 : 0

  scope                = var.pod_subnet_id
  role_definition_name = "Network Contributor"
  principal_id         = azurerm_kubernetes_cluster.main.identity[0].principal_id

  skip_service_principal_aad_check = true
}

# ==============================================================================
# Kubelet Identity (for pulling images from ACR)
# ==============================================================================

# The kubelet identity is created automatically by AKS
# Output this identity so it can be granted ACR pull permissions externally

# Example external role assignment (not included here, should be in ACR module):
# resource "azurerm_role_assignment" "aks_acr_pull" {
#   scope                = azurerm_container_registry.main.id
#   role_definition_name = "AcrPull"
#   principal_id         = module.aks.kubelet_identity_object_id
# }

# ==============================================================================
# Role Assignment: Private DNS Zone Contributor (for Private Cluster)
# ==============================================================================

resource "azurerm_role_assignment" "aks_private_dns_zone_contributor" {
  count = var.enable_role_assignments && var.enable_private_cluster && var.private_dns_zone_id != null ? 1 : 0

  scope                = var.private_dns_zone_id
  role_definition_name = "Private DNS Zone Contributor"
  principal_id         = azurerm_kubernetes_cluster.main.identity[0].principal_id

  skip_service_principal_aad_check = true
}

# ==============================================================================
# Role Assignment: Managed Identity Operator (for Node Pools)
# ==============================================================================

data "azurerm_resource_group" "node_rg" {
  name = azurerm_kubernetes_cluster.main.node_resource_group

  depends_on = [azurerm_kubernetes_cluster.main]
}

resource "azurerm_role_assignment" "aks_managed_identity_operator" {
  count = var.enable_role_assignments ? 1 : 0

  scope                = data.azurerm_resource_group.node_rg.id
  role_definition_name = "Managed Identity Operator"
  principal_id         = azurerm_kubernetes_cluster.main.identity[0].principal_id

  skip_service_principal_aad_check = true
}

# ==============================================================================
# Role Assignment: Virtual Machine Contributor (for Node Management)
# ==============================================================================

resource "azurerm_role_assignment" "aks_vm_contributor" {
  count = var.enable_role_assignments ? 1 : 0

  scope                = data.azurerm_resource_group.node_rg.id
  role_definition_name = "Virtual Machine Contributor"
  principal_id         = azurerm_kubernetes_cluster.main.identity[0].principal_id

  skip_service_principal_aad_check = true
}
