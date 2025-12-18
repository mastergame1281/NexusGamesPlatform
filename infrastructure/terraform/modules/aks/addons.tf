# ==============================================================================
# AKS Addons Configuration
# ==============================================================================

# Azure Key Vault Secrets Provider (CSI Driver)
resource "azurerm_kubernetes_cluster_extension" "key_vault_secrets_provider" {
  count = var.enable_key_vault_secrets_provider ? 1 : 0

  name           = "akvsecretsprovider"
  cluster_id     = azurerm_kubernetes_cluster.main.id
  extension_type = "microsoft.azurekeyvaultsecretsprovider"

  configuration_settings = {
    "secrets-store-csi-driver.syncSecret.enabled"     = "true"
    "secrets-store-csi-driver.enableSecretRotation"   = var.enable_secret_rotation ? "true" : "false"
    "secrets-store-csi-driver.rotationPollInterval"   = var.secret_rotation_interval
  }
}

# ==============================================================================
# Open Service Mesh (OSM)
# ==============================================================================

resource "azurerm_kubernetes_cluster_extension" "open_service_mesh" {
  count = var.enable_open_service_mesh ? 1 : 0

  name           = "osm"
  cluster_id     = azurerm_kubernetes_cluster.main.id
  extension_type = "microsoft.openservicemesh"

  configuration_settings = {
    "osm.enablePermissiveTrafficPolicy" = "false"
    "osm.configResyncInterval"          = "30s"
    "osm.image.tag"                     = "v1.2.5"
  }
}

# ==============================================================================
# Application Gateway Ingress Controller (AGIC)
# ==============================================================================

resource "azurerm_kubernetes_cluster_extension" "ingress_application_gateway" {
  count = var.enable_ingress_application_gateway ? 1 : 0

  name           = "agic"
  cluster_id     = azurerm_kubernetes_cluster.main.id
  extension_type = "microsoft.applicationgateway.ingress"

  configuration_settings = {
    "appgw.applicationGatewayId"     = var.application_gateway_id
    "appgw.subnetId"                 = var.application_gateway_subnet_id
    "appgw.usePrivateIP"             = var.enable_private_cluster ? "true" : "false"
    "appgw.shared"                   = "false"
    "armAuth.type"                   = "workloadIdentity"
    "rbac.enabled"                   = "true"
  }
}

# ==============================================================================
# Azure Monitor for Containers (OMS Agent)
# ==============================================================================

# Note: This is configured in main.tf via the oms_agent block
# Additional monitoring configuration can be added here

locals {
  monitoring_enabled = var.enable_monitoring && var.log_analytics_workspace_id != null
}

# Data source for Log Analytics workspace
data "azurerm_log_analytics_workspace" "monitoring" {
  count = local.monitoring_enabled ? 1 : 0

  name                = split("/", var.log_analytics_workspace_id)[8]
  resource_group_name = split("/", var.log_analytics_workspace_id)[4]
}

# OMS Agent configuration
resource "azurerm_kubernetes_cluster" "oms_agent" {
  count = 0 # Placeholder - OMS agent is configured in main.tf

  name                = azurerm_kubernetes_cluster.main.name
  location            = azurerm_kubernetes_cluster.main.location
  resource_group_name = azurerm_kubernetes_cluster.main.resource_group_name

  oms_agent {
    log_analytics_workspace_id      = var.log_analytics_workspace_id
    msi_auth_for_monitoring_enabled = true
  }

  lifecycle {
    ignore_changes = all
  }
}

# ==============================================================================
# Addon Configuration via azurerm_kubernetes_cluster
# ==============================================================================

# Most addons are configured directly in main.tf azurerm_kubernetes_cluster resource
# This includes:
# - azure_policy_enabled
# - key_vault_secrets_provider (via key_vault_secrets_provider block)
# - oms_agent (via oms_agent block)
# - microsoft_defender (via microsoft_defender block)

# Additional addon-specific resources can be added here as needed
