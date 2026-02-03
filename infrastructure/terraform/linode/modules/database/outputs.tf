output "cluster_id" {
  description = "ID of the database cluster"
  value       = linode_database_postgresql_v2.main.id
}

output "host" {
  description = "Primary host for database connections"
  value       = linode_database_postgresql_v2.main.host_primary
  sensitive   = true
}

output "host_secondary" {
  description = "Secondary host (read replica)"
  value       = linode_database_postgresql_v2.main.host_secondary
  sensitive   = true
}

output "port" {
  description = "Database port"
  value       = linode_database_postgresql_v2.main.port
}

output "username" {
  description = "Database admin username"
  value       = linode_database_postgresql_v2.main.root_username
  sensitive   = true
}

output "password" {
  description = "Database admin password"
  value       = linode_database_postgresql_v2.main.root_password
  sensitive   = true
}

output "connection_string" {
  description = "PostgreSQL connection string"
  value       = "postgresql://${linode_database_postgresql_v2.main.root_username}:${linode_database_postgresql_v2.main.root_password}@${linode_database_postgresql_v2.main.host_primary}:${linode_database_postgresql_v2.main.port}/defaultdb?sslmode=require"
  sensitive   = true
}

output "ca_cert" {
  description = "CA certificate for TLS connections"
  value       = linode_database_postgresql_v2.main.ca_cert
  sensitive   = true
}

output "status" {
  description = "Current status of the database"
  value       = linode_database_postgresql_v2.main.status
}
