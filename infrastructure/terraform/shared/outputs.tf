# Shared Outputs
# Common outputs used across all environments

# ============================================================================
# Azure Configuration Outputs
# ============================================================================

output "subscription_id" {
  description = "Azure subscription ID"
  value       = data.azurerm_subscription.current.subscription_id
  sensitive   = true
}

output "tenant_id" {
  description = "Azure AD tenant ID"
  value       = data.azurerm_client_config.current.tenant_id
  sensitive   = true
}

output "client_id" {
  description = "Client ID of the service principal"
  value       = data.azurerm_client_config.current.client_id
  sensitive   = true
}

# ============================================================================
# Resource Outputs
# ============================================================================

output "resource_group_name" {
  description = "Name of the resource group"
  value       = var.resource_group_name
}

output "primary_location" {
  description = "Primary Azure region"
  value       = var.primary_location
}

output "secondary_location" {
  description = "Secondary Azure region for DR"
  value       = var.secondary_location
}

# ============================================================================
# AKS Outputs
# ============================================================================

output "aks_cluster_name" {
  description = "Name of the AKS cluster"
  value       = var.aks_cluster_name
}

output "aks_cluster_id" {
  description = "ID of the AKS cluster"
  value       = try(data.azurerm_kubernetes_cluster.main[0].id, "")
}

output "aks_fqdn" {
  description = "FQDN of the AKS cluster"
  value       = try(data.azurerm_kubernetes_cluster.main[0].fqdn, "")
}

output "aks_kube_config_raw" {
  description = "Raw kubeconfig for AKS cluster"
  value       = try(data.azurerm_kubernetes_cluster.main[0].kube_config_raw, "")
  sensitive   = true
}

# ============================================================================
# ACR Outputs
# ============================================================================

output "acr_name" {
  description = "Name of the Azure Container Registry"
  value       = var.acr_name
}

output "acr_login_server" {
  description = "Login server URL for ACR"
  value       = try(data.azurerm_container_registry.main[0].login_server, "")
}

output "acr_admin_enabled" {
  description = "Whether ACR admin user is enabled"
  value       = try(data.azurerm_container_registry.main[0].admin_enabled, false)
}

# ============================================================================
# Key Vault Outputs
# ============================================================================

output "key_vault_name" {
  description = "Name of the Key Vault"
  value       = var.key_vault_name
}

output "key_vault_uri" {
  description = "URI of the Key Vault"
  value       = try(data.azurerm_key_vault.main[0].vault_uri, "")
}

output "key_vault_id" {
  description = "ID of the Key Vault"
  value       = try(data.azurerm_key_vault.main[0].id, "")
}

# ============================================================================
# Network Outputs
# ============================================================================

output "vnet_name" {
  description = "Name of the Virtual Network"
  value       = var.vnet_name
}

output "vnet_id" {
  description = "ID of the Virtual Network"
  value       = try(data.azurerm_virtual_network.main[0].id, "")
}

output "vnet_address_space" {
  description = "Address space of the Virtual Network"
  value       = try(data.azurerm_virtual_network.main[0].address_space, [])
}

# ============================================================================
# Monitoring Outputs
# ============================================================================

output "log_analytics_workspace_name" {
  description = "Name of the Log Analytics workspace"
  value       = var.log_analytics_workspace_name
}

output "log_analytics_workspace_id" {
  description = "ID of the Log Analytics workspace"
  value       = try(data.azurerm_log_analytics_workspace.main[0].id, "")
}

output "log_analytics_workspace_key" {
  description = "Primary shared key for Log Analytics workspace"
  value       = try(data.azurerm_log_analytics_workspace.main[0].primary_shared_key, "")
  sensitive   = true
}

# ============================================================================
# Tagging Outputs
# ============================================================================

output "common_tags" {
  description = "Common tags applied to all resources"
  value       = local.common_tags
}

output "environment" {
  description = "Environment name"
  value       = var.environment
}
