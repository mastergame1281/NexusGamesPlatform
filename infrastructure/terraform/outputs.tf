# Output Values
# Export important resource attributes for use by other modules or external systems

# ==========================================
# Core Infrastructure Outputs
# ==========================================

output "environment" {
  description = "Current environment name"
  value       = var.environment
}

output "location" {
  description = "Azure region where resources are deployed"
  value       = local.computed_location
}

output "resource_group_name" {
  description = "Name of the resource group"
  value       = coalesce(var.resource_group_name, "${local.naming_prefix}-rg")
}

output "resource_prefix" {
  description = "Common resource naming prefix"
  value       = local.resource_prefix
}

output "common_tags" {
  description = "Common tags applied to all resources"
  value       = local.common_tags
}

# ==========================================
# Network Outputs
# ==========================================

output "vnet_name" {
  description = "Virtual Network name"
  value       = "${local.resource_prefix}-vnet"
}

output "vnet_address_space" {
  description = "Virtual Network address space"
  value       = coalesce(var.vnet_address_space, local.current_vnet_address_space)
}

output "subnet_cidrs" {
  description = "Subnet CIDR blocks for all subnets"
  value       = local.subnet_cidrs
  sensitive   = false
}

output "aks_subnet_name" {
  description = "AKS nodes subnet name"
  value       = "${local.resource_prefix}-aks-subnet"
}

output "database_subnet_name" {
  description = "Database subnet name"
  value       = "${local.resource_prefix}-db-subnet"
}

output "cache_subnet_name" {
  description = "Cache subnet name"
  value       = "${local.resource_prefix}-cache-subnet"
}

# ==========================================
# AKS Cluster Outputs
# ==========================================

output "aks_cluster_name" {
  description = "AKS cluster name"
  value       = coalesce(var.aks_cluster_name, "${local.resource_prefix}-aks")
}

output "aks_kubernetes_version" {
  description = "Kubernetes version for AKS"
  value       = var.aks_kubernetes_version
}

output "aks_config" {
  description = "AKS cluster configuration"
  value = {
    node_count          = coalesce(var.aks_node_count, local.current_aks_config.node_count)
    min_count           = coalesce(var.aks_min_count, local.current_aks_config.min_count)
    max_count           = coalesce(var.aks_max_count, local.current_aks_config.max_count)
    vm_size             = coalesce(var.aks_vm_size, local.current_aks_config.vm_size)
    enable_auto_scaling = var.aks_enable_auto_scaling
    network_plugin      = var.aks_network_plugin
    network_policy      = var.aks_network_policy
    availability_zones  = local.current_aks_config.availability_zones
  }
}

output "aks_node_resource_group" {
  description = "AKS node resource group name"
  value       = "${local.resource_prefix}-aks-nodes-rg"
}

# ==========================================
# Database Outputs
# ==========================================

output "postgres_server_name" {
  description = "PostgreSQL server name"
  value       = "${local.resource_prefix}-psql"
}

output "postgres_version" {
  description = "PostgreSQL version"
  value       = var.postgres_version
}

output "postgres_admin_username" {
  description = "PostgreSQL administrator username"
  value       = var.postgres_admin_username
  sensitive   = true
}

output "postgres_config" {
  description = "PostgreSQL server configuration"
  value = {
    sku_name              = coalesce(var.postgres_sku_name, local.current_postgres_config.sku_name)
    storage_mb            = coalesce(var.postgres_storage_mb, local.current_postgres_config.storage_mb)
    backup_retention_days = coalesce(var.postgres_backup_retention_days, local.current_postgres_config.backup_retention_days)
  }
}

output "postgres_fqdn" {
  description = "PostgreSQL server fully qualified domain name"
  value       = "${local.resource_prefix}-psql.postgres.database.azure.com"
}

# ==========================================
# Redis Cache Outputs
# ==========================================

output "redis_cache_name" {
  description = "Redis Cache name"
  value       = "${local.resource_prefix}-redis"
}

output "redis_config" {
  description = "Redis Cache configuration"
  value = {
    sku_name = coalesce(var.redis_sku_name, local.current_redis_config.sku_name)
    family   = local.current_redis_config.family
    capacity = coalesce(var.redis_capacity, local.current_redis_config.capacity)
  }
}

output "redis_hostname" {
  description = "Redis Cache hostname"
  value       = "${local.resource_prefix}-redis.redis.cache.windows.net"
}

# ==========================================
# Security Outputs
# ==========================================

output "key_vault_name" {
  description = "Key Vault name"
  value       = local.key_vault_name
}

output "key_vault_uri" {
  description = "Key Vault URI"
  value       = "https://${local.key_vault_name}.vault.azure.net/"
}

output "key_vault_sku" {
  description = "Key Vault SKU"
  value       = var.key_vault_sku
}

# ==========================================
# Container Registry Outputs
# ==========================================

output "acr_name" {
  description = "Azure Container Registry name"
  value       = local.acr_name
}

output "acr_login_server" {
  description = "Azure Container Registry login server"
  value       = "${local.acr_name}.azurecr.io"
}

output "acr_sku" {
  description = "Azure Container Registry SKU"
  value       = var.acr_sku
}

# ==========================================
# Monitoring Outputs
# ==========================================

output "log_analytics_workspace_name" {
  description = "Log Analytics workspace name"
  value       = local.log_analytics_name
}

output "log_analytics_retention_days" {
  description = "Log Analytics data retention period"
  value       = var.log_analytics_retention_days
}

output "application_insights_name" {
  description = "Application Insights name"
  value       = local.app_insights_name
}

output "application_insights_instrumentation_key" {
  description = "Application Insights instrumentation key"
  value       = "output_from_actual_resource"
  sensitive   = true
}

# ==========================================
# Storage Outputs
# ==========================================

output "storage_account_name" {
  description = "Storage account name"
  value       = local.storage_account_name
}

output "storage_account_primary_endpoint" {
  description = "Storage account primary blob endpoint"
  value       = "https://${local.storage_account_name}.blob.core.windows.net/"
}

# ==========================================
# Cost Management Outputs
# ==========================================

output "monthly_budget_amount" {
  description = "Monthly budget amount in USD"
  value       = var.monthly_budget_amount
}

output "budget_notification_emails" {
  description = "Email addresses receiving budget notifications"
  value       = var.budget_notification_emails
  sensitive   = true
}

# ==========================================
# Configuration Summary Outputs
# ==========================================

output "deployment_summary" {
  description = "Summary of deployed infrastructure configuration"
  value = {
    environment            = var.environment
    location               = local.computed_location
    is_production          = local.is_production
    aks_cluster            = coalesce(var.aks_cluster_name, "${local.resource_prefix}-aks")
    postgres_server        = "${local.resource_prefix}-psql"
    redis_cache            = "${local.resource_prefix}-redis"
    container_registry     = "${local.acr_name}.azurecr.io"
    key_vault              = local.key_vault_name
    log_analytics          = local.log_analytics_name
    ddos_protection        = var.enable_ddos_protection
    azure_policy_enabled   = var.aks_enable_azure_policy
    backup_retention_days  = coalesce(var.postgres_backup_retention_days, local.current_postgres_config.backup_retention_days)
  }
}

# ==========================================
# Kubernetes Configuration Outputs
# ==========================================

output "kubeconfig_command" {
  description = "Command to get AKS credentials"
  value       = "az aks get-credentials --resource-group ${coalesce(var.resource_group_name, "${local.naming_prefix}-rg")} --name ${coalesce(var.aks_cluster_name, "${local.resource_prefix}-aks")}"
}

output "kubectl_context_name" {
  description = "kubectl context name for AKS cluster"
  value       = coalesce(var.aks_cluster_name, "${local.resource_prefix}-aks")
}

# ==========================================
# Connection Strings (for reference)
# ==========================================

output "connection_string_references" {
  description = "Reference for where to find connection strings (stored in Key Vault)"
  value = {
    postgres = "Secret: ${local.key_vault_name}/secrets/postgres-connection-string"
    redis    = "Secret: ${local.key_vault_name}/secrets/redis-connection-string"
    storage  = "Secret: ${local.key_vault_name}/secrets/storage-connection-string"
  }
}
