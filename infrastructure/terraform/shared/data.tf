# Data Sources for Azure Resources
# Retrieves information about existing Azure resources and current configuration

# Current Azure client configuration
# Provides information about the service principal/user executing Terraform
data "azurerm_client_config" "current" {}

# Current Azure subscription
# Provides subscription ID, tenant ID, and subscription display name
data "azurerm_subscription" "current" {}

# AKS Cluster data source
# Retrieves AKS cluster information for Kubernetes/Helm provider configuration
# Only fetched when cluster already exists (conditional data source)
data "azurerm_kubernetes_cluster" "main" {
  count               = var.fetch_aks_credentials ? 1 : 0
  name                = var.aks_cluster_name
  resource_group_name = var.resource_group_name
}

# Azure Container Registry
# Retrieves ACR information for image pull secrets
data "azurerm_container_registry" "main" {
  count               = var.fetch_acr_info ? 1 : 0
  name                = var.acr_name
  resource_group_name = var.resource_group_name
}

# Key Vault for secrets management
# Retrieves Key Vault information for secret access
data "azurerm_key_vault" "main" {
  count               = var.fetch_key_vault_info ? 1 : 0
  name                = var.key_vault_name
  resource_group_name = var.resource_group_name
}

# Virtual Network
# Retrieves VNet information for subnet configuration
data "azurerm_virtual_network" "main" {
  count               = var.fetch_vnet_info ? 1 : 0
  name                = var.vnet_name
  resource_group_name = var.resource_group_name
}

# Log Analytics Workspace
# Retrieves workspace information for monitoring integration
data "azurerm_log_analytics_workspace" "main" {
  count               = var.fetch_log_analytics_info ? 1 : 0
  name                = var.log_analytics_workspace_name
  resource_group_name = var.resource_group_name
}

# Azure regions for multi-region deployments
data "azurerm_locations" "available" {
  location = var.primary_location
}
