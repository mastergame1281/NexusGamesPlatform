# Storage Account Outputs
output "storage_account_id" {
  description = "The ID of the storage account"
  value       = azurerm_storage_account.main.id
}

output "storage_account_name" {
  description = "The name of the storage account"
  value       = azurerm_storage_account.main.name
}

output "primary_location" {
  description = "The primary location of the storage account"
  value       = azurerm_storage_account.main.primary_location
}

output "secondary_location" {
  description = "The secondary location of the storage account (for geo-redundant accounts)"
  value       = azurerm_storage_account.main.secondary_location
}

# Blob Storage Endpoints
output "primary_blob_endpoint" {
  description = "The endpoint URL for blob storage in the primary location"
  value       = azurerm_storage_account.main.primary_blob_endpoint
}

output "primary_blob_host" {
  description = "The hostname with port if applicable for blob storage in the primary location"
  value       = azurerm_storage_account.main.primary_blob_host
}

output "secondary_blob_endpoint" {
  description = "The endpoint URL for blob storage in the secondary location"
  value       = azurerm_storage_account.main.secondary_blob_endpoint
}

# Access Keys (Sensitive)
output "primary_access_key" {
  description = "The primary access key for the storage account"
  value       = azurerm_storage_account.main.primary_access_key
  sensitive   = true
}

output "secondary_access_key" {
  description = "The secondary access key for the storage account"
  value       = azurerm_storage_account.main.secondary_access_key
  sensitive   = true
}

# Connection Strings (Sensitive)
output "primary_connection_string" {
  description = "The primary connection string for the storage account"
  value       = azurerm_storage_account.main.primary_connection_string
  sensitive   = true
}

output "secondary_connection_string" {
  description = "The secondary connection string for the storage account"
  value       = azurerm_storage_account.main.secondary_connection_string
  sensitive   = true
}

output "primary_blob_connection_string" {
  description = "The primary blob connection string"
  value       = azurerm_storage_account.main.primary_blob_connection_string
  sensitive   = true
}

output "secondary_blob_connection_string" {
  description = "The secondary blob connection string"
  value       = azurerm_storage_account.main.secondary_blob_connection_string
  sensitive   = true
}

# Container Information
output "container_ids" {
  description = "Map of container names to their IDs"
  value = merge(
    var.create_tfstate_container ? { tfstate = azurerm_storage_container.tfstate[0].id } : {},
    var.create_velero_container ? { velero = azurerm_storage_container.velero[0].id } : {},
    var.create_assets_container ? { assets = azurerm_storage_container.assets[0].id } : {},
    var.create_audit_container ? { audit_logs = azurerm_storage_container.audit_logs[0].id } : {},
    var.create_db_backup_container ? { db_backups = azurerm_storage_container.db_backups[0].id } : {},
    { for k, v in azurerm_storage_container.additional : k => v.id }
  )
}

output "container_names" {
  description = "Map of container names to their resource names"
  value = merge(
    var.create_tfstate_container ? { tfstate = azurerm_storage_container.tfstate[0].name } : {},
    var.create_velero_container ? { velero = azurerm_storage_container.velero[0].name } : {},
    var.create_assets_container ? { assets = azurerm_storage_container.assets[0].name } : {},
    var.create_audit_container ? { audit_logs = azurerm_storage_container.audit_logs[0].name } : {},
    var.create_db_backup_container ? { db_backups = azurerm_storage_container.db_backups[0].name } : {},
    { for k, v in azurerm_storage_container.additional : k => v.name }
  )
}

# Managed Identity
output "identity_principal_id" {
  description = "The principal ID of the system assigned identity"
  value       = local.has_identity ? azurerm_storage_account.main.identity[0].principal_id : null
}

output "identity_tenant_id" {
  description = "The tenant ID of the system assigned identity"
  value       = local.has_identity ? azurerm_storage_account.main.identity[0].tenant_id : null
}

# Private Endpoint
output "private_endpoint_id" {
  description = "The ID of the private endpoint (if enabled)"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.storage_blob[0].id : null
}

output "private_endpoint_ip_addresses" {
  description = "The private IP addresses of the private endpoint"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.storage_blob[0].private_service_connection[0].private_ip_address : null
}

# Velero Configuration Outputs
output "velero_config" {
  description = "Configuration values for Velero backup"
  value = var.create_velero_container ? {
    storage_account   = azurerm_storage_account.main.name
    resource_group    = var.resource_group_name
    container         = azurerm_storage_container.velero[0].name
    subscription_id   = data.azurerm_client_config.current.subscription_id
    retention_days    = var.backup_retention_days
  } : null
}

# Terraform Backend Configuration
output "terraform_backend_config" {
  description = "Configuration for Terraform backend (use in backend.tf)"
  value = var.create_tfstate_container ? {
    resource_group_name  = var.resource_group_name
    storage_account_name = azurerm_storage_account.main.name
    container_name       = azurerm_storage_container.tfstate[0].name
    key                  = "terraform.tfstate"
  } : null
}

# Storage Account Properties
output "account_tier" {
  description = "The account tier of the storage account"
  value       = azurerm_storage_account.main.account_tier
}

output "account_replication_type" {
  description = "The replication type of the storage account"
  value       = azurerm_storage_account.main.account_replication_type
}

output "access_tier" {
  description = "The access tier of the storage account"
  value       = azurerm_storage_account.main.access_tier
}

output "is_hns_enabled" {
  description = "Is Hierarchical Namespace enabled (Data Lake Gen2)"
  value       = azurerm_storage_account.main.is_hns_enabled
}

# Client Config Data Source
data "azurerm_client_config" "current" {}
