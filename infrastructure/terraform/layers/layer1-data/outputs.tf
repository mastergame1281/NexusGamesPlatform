# infrastructure/terraform/layers/layer1-data/outputs.tf

# PostgreSQL outputs
output "postgres_server_name" {
  description = "PostgreSQL server name"
  value       = module.postgresql.server_name
}

output "postgres_server_fqdn" {
  description = "PostgreSQL server FQDN"
  value       = module.postgresql.server_fqdn
}

output "postgres_server_id" {
  description = "PostgreSQL server ID"
  value       = module.postgresql.server_id
}

output "postgres_connection_string" {
  description = "PostgreSQL connection string template"
  value       = module.postgresql.connection_string_template
}

output "postgres_database_names" {
  description = "List of database names"
  value       = module.postgresql.database_names
}

output "postgres_administrator_login" {
  description = "PostgreSQL administrator login"
  value       = module.postgresql.administrator_login
}

# Storage outputs
output "storage_account_name" {
  description = "Storage account name"
  value       = module.storage.storage_account_name
}

output "storage_account_id" {
  description = "Storage account ID"
  value       = module.storage.storage_account_id
}

output "storage_primary_blob_endpoint" {
  description = "Storage account blob endpoint"
  value       = module.storage.primary_blob_endpoint
}

output "storage_primary_connection_string" {
  description = "Storage account connection string"
  value       = module.storage.primary_connection_string
  sensitive   = true
}

output "velero_config" {
  description = "Velero backup configuration"
  value       = module.storage.velero_config
}

# Container names for reference
output "container_names" {
  description = "Map of container names"
  value       = module.storage.container_names
}
