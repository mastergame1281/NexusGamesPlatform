# ==============================================================================
# Terraform Outputs - Staging Environment
# ==============================================================================
# Important values for application deployment and operations
# ==============================================================================

# ------------------------------------------------------------------------------
# Resource Group
# ------------------------------------------------------------------------------

output "resource_group_name" {
  description = "Name of the main resource group"
  value       = azurerm_resource_group.main.name
}

output "resource_group_id" {
  description = "ID of the main resource group"
  value       = azurerm_resource_group.main.id
}

output "location" {
  description = "Azure region where resources are deployed"
  value       = var.location
}

# ------------------------------------------------------------------------------
# Networking Outputs
# ------------------------------------------------------------------------------

output "vnet_id" {
  description = "Virtual Network ID"
  value       = module.networking.vnet_id
}

output "vnet_name" {
  description = "Virtual Network name"
  value       = module.networking.vnet_name
}

output "aks_subnet_id" {
  description = "AKS subnet ID"
  value       = module.networking.aks_subnet_id
}

output "database_subnet_id" {
  description = "Database subnet ID"
  value       = module.networking.database_subnet_id
}

output "private_endpoints_subnet_id" {
  description = "Private endpoints subnet ID"
  value       = module.networking.private_endpoints_subnet_id
}

# ------------------------------------------------------------------------------
# AKS Outputs
# ------------------------------------------------------------------------------

output "aks_cluster_name" {
  description = "AKS cluster name"
  value       = module.aks.cluster_name
}

output "aks_cluster_id" {
  description = "AKS cluster ID"
  value       = module.aks.cluster_id
}

output "aks_cluster_fqdn" {
  description = "AKS cluster FQDN"
  value       = module.aks.cluster_fqdn
}

output "aks_node_resource_group" {
  description = "AKS node resource group name"
  value       = module.aks.node_resource_group
}

output "aks_kubelet_identity_object_id" {
  description = "AKS kubelet identity object ID"
  value       = module.aks.kubelet_identity_object_id
}

output "aks_oidc_issuer_url" {
  description = "AKS OIDC issuer URL for workload identity"
  value       = module.aks.oidc_issuer_url
}

output "aks_get_credentials_command" {
  description = "Command to get AKS credentials"
  value       = "az aks get-credentials --resource-group ${azurerm_resource_group.main.name} --name ${module.aks.cluster_name}"
}

# ------------------------------------------------------------------------------
# PostgreSQL Outputs
# ------------------------------------------------------------------------------

output "postgresql_server_name" {
  description = "PostgreSQL server name"
  value       = module.postgresql.postgresql_server_name
}

output "postgresql_fqdn" {
  description = "PostgreSQL fully qualified domain name"
  value       = module.postgresql.postgresql_fqdn
}

output "postgresql_admin_username" {
  description = "PostgreSQL administrator username"
  value       = var.postgres_admin_username
  sensitive   = true
}

output "postgresql_databases" {
  description = "List of created databases"
  value       = var.postgres_databases
}

output "postgresql_connection_string" {
  description = "PostgreSQL connection string template"
  value       = "Host=${module.postgresql.postgresql_fqdn};Database=<dbname>;Username=${var.postgres_admin_username};Password=<password>;SSL Mode=Require;"
  sensitive   = true
}

# ------------------------------------------------------------------------------
# Storage Outputs
# ------------------------------------------------------------------------------

output "storage_account_name" {
  description = "Storage account name"
  value       = module.storage.storage_account_name
}

output "storage_account_id" {
  description = "Storage account ID"
  value       = module.storage.storage_account_id
}

output "storage_primary_blob_endpoint" {
  description = "Storage account primary blob endpoint"
  value       = module.storage.primary_blob_endpoint
}

output "velero_container_name" {
  description = "Velero backup container name"
  value       = module.storage.velero_container_name
}

# ------------------------------------------------------------------------------
# Container Registry Outputs
# ------------------------------------------------------------------------------

output "acr_name" {
  description = "Azure Container Registry name"
  value       = module.acr.acr_name
}

output "acr_id" {
  description = "Azure Container Registry ID"
  value       = module.acr.acr_id
}

output "acr_login_server" {
  description = "Azure Container Registry login server"
  value       = module.acr.login_server
}

output "acr_admin_username" {
  description = "ACR admin username (for staging only)"
  value       = module.acr.admin_username
  sensitive   = true
}

output "acr_admin_password" {
  description = "ACR admin password (for staging only)"
  value       = module.acr.admin_password
  sensitive   = true
}

output "docker_login_command" {
  description = "Command to login to ACR"
  value       = "az acr login --name ${module.acr.acr_name}"
}

# ------------------------------------------------------------------------------
# Key Vault Outputs
# ------------------------------------------------------------------------------

output "key_vault_name" {
  description = "Key Vault name"
  value       = module.key_vault.key_vault_name
}

output "key_vault_id" {
  description = "Key Vault ID"
  value       = module.key_vault.key_vault_id
}

output "key_vault_uri" {
  description = "Key Vault URI"
  value       = module.key_vault.key_vault_uri
}

# ------------------------------------------------------------------------------
# Monitoring Outputs
# ------------------------------------------------------------------------------

output "log_analytics_workspace_name" {
  description = "Log Analytics workspace name"
  value       = module.monitoring.log_analytics_workspace_name
}

output "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID"
  value       = module.monitoring.log_analytics_workspace_id
}

output "application_insights_name" {
  description = "Application Insights name"
  value       = module.monitoring.application_insights_name
}

output "application_insights_instrumentation_key" {
  description = "Application Insights instrumentation key"
  value       = module.monitoring.instrumentation_key
  sensitive   = true
}

output "application_insights_connection_string" {
  description = "Application Insights connection string"
  value       = module.monitoring.connection_string
  sensitive   = true
}

# ------------------------------------------------------------------------------
# Bastion Outputs (if enabled)
# ------------------------------------------------------------------------------

output "bastion_enabled" {
  description = "Whether Azure Bastion is enabled"
  value       = var.enable_bastion
}

output "bastion_name" {
  description = "Azure Bastion name (if enabled)"
  value       = var.enable_bastion ? module.bastion.bastion_name : null
}

# ------------------------------------------------------------------------------
# Quick Reference Commands
# ------------------------------------------------------------------------------

output "quick_start_commands" {
  description = "Quick reference commands for staging environment"
  value = {
    get_aks_credentials = "az aks get-credentials --resource-group ${azurerm_resource_group.main.name} --name ${module.aks.cluster_name}"
    login_to_acr        = "az acr login --name ${module.acr.acr_name}"
    connect_to_postgres = "psql 'host=${module.postgresql.postgresql_fqdn} port=5432 dbname=gammatrix user=${var.postgres_admin_username} sslmode=require'"
    view_logs           = "az monitor log-analytics workspace show --resource-group ${azurerm_resource_group.main.name} --workspace-name ${module.monitoring.log_analytics_workspace_name}"
    stop_aks            = "./scripts/stop-staging.sh"
    start_aks           = "./scripts/start-staging.sh"
  }
}

# ------------------------------------------------------------------------------
# Cost Optimization Info
# ------------------------------------------------------------------------------

output "cost_optimization_info" {
  description = "Cost optimization features enabled in staging"
  value = {
    aks_sku                = "Free tier"
    aks_autoscaling        = "1-2 nodes"
    postgres_sku           = var.postgres_sku_name
    storage_replication    = var.storage_replication_type
    bastion_enabled        = var.enable_bastion
    nat_gateway_enabled    = false
    private_cluster        = var.enable_private_cluster
    log_retention_days     = var.log_retention_days
    backup_retention_days  = var.backup_retention_days
  }
}
