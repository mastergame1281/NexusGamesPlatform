# Loki Storage Module - Outputs

# ============================================================================
# STORAGE ACCOUNT
# ============================================================================

output "storage_account_id" {
  description = "ID of the Loki storage account"
  value       = azurerm_storage_account.loki.id
}

output "storage_account_name" {
  description = "Name of the Loki storage account"
  value       = azurerm_storage_account.loki.name
}

output "primary_blob_endpoint" {
  description = "Primary blob endpoint URL"
  value       = azurerm_storage_account.loki.primary_blob_endpoint
}

output "primary_blob_host" {
  description = "Primary blob host"
  value       = azurerm_storage_account.loki.primary_blob_host
}

# ============================================================================
# ACCESS CREDENTIALS (Sensitive)
# ============================================================================

output "primary_access_key" {
  description = "Primary access key for the storage account"
  value       = azurerm_storage_account.loki.primary_access_key
  sensitive   = true
}

output "secondary_access_key" {
  description = "Secondary access key for the storage account"
  value       = azurerm_storage_account.loki.secondary_access_key
  sensitive   = true
}

output "primary_connection_string" {
  description = "Primary connection string for the storage account"
  value       = azurerm_storage_account.loki.primary_connection_string
  sensitive   = true
}

# ============================================================================
# CONTAINER
# ============================================================================

output "container_name" {
  description = "Name of the Loki logs container"
  value       = azurerm_storage_container.loki_logs.name
}

output "container_id" {
  description = "ID of the Loki logs container"
  value       = azurerm_storage_container.loki_logs.id
}

# ============================================================================
# KEY VAULT SECRETS
# ============================================================================

output "key_vault_secret_account_name_id" {
  description = "ID of the Key Vault secret containing storage account name"
  value       = var.key_vault_id != "" ? azurerm_key_vault_secret.loki_storage_account_name[0].id : null
}

output "key_vault_secret_account_key_id" {
  description = "ID of the Key Vault secret containing storage account key"
  value       = var.key_vault_id != "" ? azurerm_key_vault_secret.loki_storage_account_key[0].id : null
}

# ============================================================================
# PRIVATE ENDPOINT
# ============================================================================

output "private_endpoint_id" {
  description = "ID of the private endpoint (if enabled)"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.loki_storage[0].id : null
}

output "private_endpoint_ip_address" {
  description = "Private IP address of the private endpoint"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.loki_storage[0].private_service_connection[0].private_ip_address : null
}

# ============================================================================
# LOKI CONFIGURATION VALUES
# ============================================================================

output "loki_azure_config" {
  description = "Configuration values for Loki Azure storage backend"
  value = {
    container_name = azurerm_storage_container.loki_logs.name
    account_name   = azurerm_storage_account.loki.name
    endpoint_suffix = "blob.core.windows.net"
  }
}
