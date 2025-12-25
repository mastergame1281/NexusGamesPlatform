# ==============================================================================
# AKS Cluster Outputs
# ==============================================================================

output "cluster_id" {
  description = "The Kubernetes Managed Cluster ID"
  value       = azurerm_kubernetes_cluster.main.id
}

output "cluster_name" {
  description = "The Kubernetes Managed Cluster name"
  value       = azurerm_kubernetes_cluster.main.name
}

output "cluster_fqdn" {
  description = "The FQDN of the Azure Kubernetes Managed Cluster"
  value       = azurerm_kubernetes_cluster.main.fqdn
}

output "cluster_private_fqdn" {
  description = "The FQDN for the Kubernetes Cluster when private cluster is enabled"
  value       = azurerm_kubernetes_cluster.main.private_fqdn
}

output "cluster_endpoint" {
  description = "The Kubernetes API server endpoint"
  value       = azurerm_kubernetes_cluster.main.kube_config[0].host
  sensitive   = true
}

output "kubernetes_version" {
  description = "The Kubernetes version running on the cluster"
  value       = azurerm_kubernetes_cluster.main.kubernetes_version
}

# ==============================================================================
# Kubeconfig Outputs (Sensitive)
# ==============================================================================

output "kube_config_raw" {
  description = "Raw Kubernetes configuration for kubectl access"
  value       = azurerm_kubernetes_cluster.main.kube_config_raw
  sensitive   = true
}

output "kube_admin_config_raw" {
  description = "Raw Kubernetes admin configuration"
  value       = azurerm_kubernetes_cluster.main.kube_admin_config_raw
  sensitive   = true
}

output "kube_config" {
  description = "Kubernetes configuration object"
  value = {
    host                   = azurerm_kubernetes_cluster.main.kube_config[0].host
    username               = azurerm_kubernetes_cluster.main.kube_config[0].username
    password               = azurerm_kubernetes_cluster.main.kube_config[0].password
    client_certificate     = azurerm_kubernetes_cluster.main.kube_config[0].client_certificate
    client_key             = azurerm_kubernetes_cluster.main.kube_config[0].client_key
    cluster_ca_certificate = azurerm_kubernetes_cluster.main.kube_config[0].cluster_ca_certificate
  }
  sensitive = true
}

# ==============================================================================
# Identity Outputs
# ==============================================================================

output "cluster_identity" {
  description = "The cluster managed identity"
  value = {
    type         = azurerm_kubernetes_cluster.main.identity[0].type
    principal_id = azurerm_kubernetes_cluster.main.identity[0].principal_id
    tenant_id    = azurerm_kubernetes_cluster.main.identity[0].tenant_id
  }
}

output "kubelet_identity" {
  description = "The kubelet managed identity (used for ACR pull)"
  value = {
    client_id                 = azurerm_kubernetes_cluster.main.kubelet_identity[0].client_id
    object_id                 = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
    user_assigned_identity_id = azurerm_kubernetes_cluster.main.kubelet_identity[0].user_assigned_identity_id
  }
}

output "cluster_identity_principal_id" {
  description = "The principal ID of the cluster managed identity"
  value       = azurerm_kubernetes_cluster.main.identity[0].principal_id
}

output "kubelet_identity_object_id" {
  description = "The object ID of the kubelet identity (for ACR role assignment)"
  value       = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
}

# ==============================================================================
# Resource Group Outputs
# ==============================================================================

output "node_resource_group" {
  description = "The auto-generated resource group which contains the resources for this managed Kubernetes cluster"
  value       = azurerm_kubernetes_cluster.main.node_resource_group
}

output "resource_group_name" {
  description = "The resource group name where the cluster is deployed"
  value       = azurerm_kubernetes_cluster.main.resource_group_name
}

# ==============================================================================
# Network Outputs
# ==============================================================================

output "network_profile" {
  description = "Network profile configuration"
  value = {
    network_plugin    = azurerm_kubernetes_cluster.main.network_profile[0].network_plugin
    network_policy    = azurerm_kubernetes_cluster.main.network_profile[0].network_policy
    service_cidr      = azurerm_kubernetes_cluster.main.network_profile[0].service_cidr
    dns_service_ip    = azurerm_kubernetes_cluster.main.network_profile[0].dns_service_ip
    load_balancer_sku = azurerm_kubernetes_cluster.main.network_profile[0].load_balancer_sku
  }
}

output "vnet_subnet_id" {
  description = "The subnet ID where AKS nodes are deployed"
  value       = var.vnet_subnet_id
}

output "pod_subnet_id" {
  description = "The subnet ID for pod networking (if separate)"
  value       = var.pod_subnet_id
}

# ==============================================================================
# Workload Identity Outputs
# ==============================================================================

output "oidc_issuer_url" {
  description = "The OIDC issuer URL for workload identity"
  value       = var.enable_oidc_issuer ? azurerm_kubernetes_cluster.main.oidc_issuer_url : null
}

output "workload_identity_enabled" {
  description = "Whether workload identity is enabled"
  value       = azurerm_kubernetes_cluster.main.workload_identity_enabled
}

# ==============================================================================
# Node Pool Outputs
# ==============================================================================

output "system_node_pool" {
  description = "System node pool configuration"
  value = {
    name       = azurerm_kubernetes_cluster.main.default_node_pool[0].name
    vm_size    = azurerm_kubernetes_cluster.main.default_node_pool[0].vm_size
    min_count  = azurerm_kubernetes_cluster.main.default_node_pool[0].min_count
    max_count  = azurerm_kubernetes_cluster.main.default_node_pool[0].max_count
    node_count = azurerm_kubernetes_cluster.main.default_node_pool[0].node_count
  }
}

output "user_node_pool_id" {
  description = "User node pool ID"
  value       = var.user_node_pool_enabled ? azurerm_kubernetes_cluster_node_pool.user[0].id : null
}

output "spot_node_pool_id" {
  description = "Spot node pool ID"
  value       = var.enable_spot_pool ? azurerm_kubernetes_cluster_node_pool.spot[0].id : null
}

# ==============================================================================
# Monitoring and Security Outputs
# ==============================================================================

output "azure_policy_enabled" {
  description = "Whether Azure Policy is enabled"
  value       = azurerm_kubernetes_cluster.main.azure_policy_enabled
}

output "defender_enabled" {
  description = "Whether Microsoft Defender for Containers is enabled"
  value       = var.enable_defender
}

output "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID for monitoring"
  value       = var.log_analytics_workspace_id
}

# ==============================================================================
# Summary Output
# ==============================================================================

output "cluster_summary" {
  description = "Summary of AKS cluster configuration"
  value = {
    name                    = azurerm_kubernetes_cluster.main.name
    location                = azurerm_kubernetes_cluster.main.location
    kubernetes_version      = azurerm_kubernetes_cluster.main.kubernetes_version
    sku_tier                = azurerm_kubernetes_cluster.main.sku_tier
    private_cluster_enabled = azurerm_kubernetes_cluster.main.private_cluster_enabled
    node_resource_group     = azurerm_kubernetes_cluster.main.node_resource_group
    fqdn                    = azurerm_kubernetes_cluster.main.fqdn
    network_plugin          = azurerm_kubernetes_cluster.main.network_profile[0].network_plugin
    network_policy          = azurerm_kubernetes_cluster.main.network_profile[0].network_policy
    system_node_pool = {
      vm_size   = var.system_node_vm_size
      min_count = var.system_node_min_count
      max_count = var.system_node_max_count
    }
    user_node_pool_enabled = var.user_node_pool_enabled
    spot_pool_enabled      = var.enable_spot_pool
    workload_identity      = var.enable_workload_identity
    azure_policy           = var.enable_azure_policy
    defender_enabled       = var.enable_defender
  }
}
