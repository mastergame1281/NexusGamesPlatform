# infrastructure/terraform/layers/layer0-foundation/outputs.tf
output "resource_group_name" {
  description = "Resource group name"
  value       = azurerm_resource_group.main.name
}

output "resource_group_id" {
  description = "Resource group ID"
  value       = azurerm_resource_group.main.id
}

output "location" {
  description = "Azure region"
  value       = azurerm_resource_group.main.location
}

# Virtual Network outputs
output "vnet_id" {
  description = "Virtual network ID"
  value       = module.networking.vnet_id
}

output "vnet_name" {
  description = "Virtual network name"
  value       = module.networking.vnet_name
}

# Subnet outputs (individual IDs for downstream layers)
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

output "bastion_subnet_id" {
  description = "Bastion subnet ID"
  value       = module.networking.bastion_subnet_id
}

# Key Vault outputs
output "key_vault_id" {
  description = "Key Vault ID"
  value       = module.key_vault.vault_id
}

output "key_vault_uri" {
  description = "Key Vault URI"
  value       = module.key_vault.vault_uri
}

output "key_vault_name" {
  description = "Key Vault name"
  value       = module.key_vault.vault_name
}

# Private DNS Zone outputs (production only)
output "private_dns_zone_postgres_id" {
  description = "PostgreSQL private DNS zone ID"
  value       = module.networking.private_dns_zone_postgres_id
}

output "private_dns_zone_keyvault_id" {
  description = "Key Vault private DNS zone ID"
  value       = module.networking.private_dns_zone_keyvault_id
}

output "private_dns_zone_acr_id" {
  description = "ACR private DNS zone ID"
  value       = module.networking.private_dns_zone_acr_id
}

# Network configuration for AKS
output "aks_service_cidr" {
  description = "AKS service CIDR"
  value       = module.networking.aks_service_cidr
}

output "aks_dns_service_ip" {
  description = "AKS DNS service IP"
  value       = module.networking.aks_dns_service_ip
}
