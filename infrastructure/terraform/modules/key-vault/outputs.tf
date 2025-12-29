# Key Vault Module Outputs
# Exposes essential Key Vault information for consumption by other modules

output "vault_id" {
  description = "Azure resource ID of the Key Vault"
  value       = azurerm_key_vault.main.id
}

output "vault_uri" {
  description = "URI of the Key Vault for API access (e.g., https://nexus-prod-kv.vault.azure.net/)"
  value       = azurerm_key_vault.main.vault_uri
}

output "vault_name" {
  description = "Name of the Key Vault resource"
  value       = azurerm_key_vault.main.name
}

output "private_endpoint_id" {
  description = "Resource ID of the Key Vault private endpoint (null if not enabled)"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.vault[0].id : null
}

output "private_endpoint_ip" {
  description = "Private IP address of the Key Vault private endpoint (null if not enabled)"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.vault[0].private_service_connection[0].private_ip_address : null
}

output "secrets_officer_role_assignment_id" {
  description = "ID of the Key Vault Secrets Officer role assignment for the pipeline SP (null if not created)"
  value       = var.create_role_assignment ? azurerm_role_assignment.pipeline_secrets_officer[0].id : null
}
