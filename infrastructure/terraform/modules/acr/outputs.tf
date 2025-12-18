# Azure Container Registry Module Outputs
# Exposes essential ACR information for consumption by other modules

output "acr_id" {
  description = "Azure resource ID of the Container Registry"
  value       = azurerm_container_registry.main.id
}

output "acr_login_server" {
  description = "Login server URL for the Container Registry (e.g., nexusprodacr.azurecr.io)"
  value       = azurerm_container_registry.main.login_server
}

output "acr_name" {
  description = "Name of the Container Registry resource"
  value       = azurerm_container_registry.main.name
}

output "acr_admin_username" {
  description = "Admin username for Container Registry (null if admin not enabled)"
  value       = var.enable_admin ? azurerm_container_registry.main.admin_username : null
  sensitive   = true
}

output "acr_admin_password" {
  description = "Admin password for Container Registry (null if admin not enabled)"
  value       = var.enable_admin ? azurerm_container_registry.main.admin_password : null
  sensitive   = true
}

output "private_endpoint_id" {
  description = "Resource ID of the ACR private endpoint (null if not enabled)"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.acr[0].id : null
}

output "private_endpoint_ip" {
  description = "Private IP address of the ACR private endpoint (null if not enabled)"
  value       = var.enable_private_endpoint ? azurerm_private_endpoint.acr[0].private_service_connection[0].private_ip_address : null
}
