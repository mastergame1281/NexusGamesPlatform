# =========================================================================
# Azure PostgreSQL Flexible Server Module - Outputs
# =========================================================================
# Description: Output values for PostgreSQL Flexible Server
# Module: infrastructure/terraform/modules/postgresql
# =========================================================================

# -------------------------------------------------------------------------
# Server Identity
# -------------------------------------------------------------------------

output "server_id" {
  description = "The ID of the PostgreSQL Flexible Server"
  value       = azurerm_postgresql_flexible_server.main.id
}

output "server_name" {
  description = "The name of the PostgreSQL Flexible Server"
  value       = azurerm_postgresql_flexible_server.main.name
}

output "server_fqdn" {
  description = "The fully qualified domain name (FQDN) of the PostgreSQL server"
  value       = azurerm_postgresql_flexible_server.main.fqdn
}

# -------------------------------------------------------------------------
# Connection Information
# -------------------------------------------------------------------------

output "connection_string" {
  description = "PostgreSQL connection string (SENSITIVE - contains password)"
  value       = "postgresql://${var.administrator_login}:${var.administrator_password}@${azurerm_postgresql_flexible_server.main.fqdn}:5432/postgres?sslmode=require"
  sensitive   = true
}

output "connection_string_template" {
  description = "PostgreSQL connection string template without password"
  value       = "postgresql://${var.administrator_login}:<PASSWORD>@${azurerm_postgresql_flexible_server.main.fqdn}:5432/<DATABASE>?sslmode=require"
}

output "jdbc_connection_string" {
  description = "JDBC connection string template for Java applications"
  value       = "jdbc:postgresql://${azurerm_postgresql_flexible_server.main.fqdn}:5432/<DATABASE>?user=${var.administrator_login}&password=<PASSWORD>&sslmode=require"
}

output "host" {
  description = "PostgreSQL server hostname (FQDN)"
  value       = azurerm_postgresql_flexible_server.main.fqdn
}

output "port" {
  description = "PostgreSQL server port"
  value       = 5432
}

output "administrator_login" {
  description = "Administrator username for the PostgreSQL server"
  value       = var.administrator_login
}

# -------------------------------------------------------------------------
# Database Information
# -------------------------------------------------------------------------

output "database_names" {
  description = "List of created database names"
  value       = [for db in azurerm_postgresql_flexible_server_database.databases : db.name]
}

output "database_ids" {
  description = "Map of database names to their resource IDs"
  value       = { for db in azurerm_postgresql_flexible_server_database.databases : db.name => db.id }
}

# -------------------------------------------------------------------------
# Connection Strings per Database
# -------------------------------------------------------------------------

output "database_connection_strings" {
  description = "Map of database names to their connection strings (SENSITIVE)"
  value = {
    for db in azurerm_postgresql_flexible_server_database.databases :
    db.name => "postgresql://${var.administrator_login}:${var.administrator_password}@${azurerm_postgresql_flexible_server.main.fqdn}:5432/${db.name}?sslmode=require"
  }
  sensitive = true
}

output "database_connection_string_templates" {
  description = "Map of database names to connection string templates (without password)"
  value = {
    for db in azurerm_postgresql_flexible_server_database.databases :
    db.name => "postgresql://${var.administrator_login}:<PASSWORD>@${azurerm_postgresql_flexible_server.main.fqdn}:5432/${db.name}?sslmode=require"
  }
}

# -------------------------------------------------------------------------
# Server Configuration
# -------------------------------------------------------------------------

output "sku_name" {
  description = "The SKU name of the PostgreSQL server"
  value       = azurerm_postgresql_flexible_server.main.sku_name
}

output "postgres_version" {
  description = "PostgreSQL version"
  value       = azurerm_postgresql_flexible_server.main.version
}

output "storage_mb" {
  description = "Storage size in MB"
  value       = azurerm_postgresql_flexible_server.main.storage_mb
}

output "storage_tier" {
  description = "Storage performance tier"
  value       = azurerm_postgresql_flexible_server.main.storage_tier
}

# -------------------------------------------------------------------------
# High Availability Status
# -------------------------------------------------------------------------

output "high_availability_enabled" {
  description = "Whether high availability is enabled"
  value       = var.enable_high_availability
}

output "high_availability_mode" {
  description = "High availability mode (null if HA disabled)"
  value       = var.enable_high_availability ? "ZoneRedundant" : null
}

output "primary_availability_zone" {
  description = "Primary availability zone"
  value       = azurerm_postgresql_flexible_server.main.zone
}

output "standby_availability_zone" {
  description = "Standby availability zone (null if HA disabled)"
  value       = var.enable_high_availability ? var.standby_zone : null
}

# -------------------------------------------------------------------------
# Backup Configuration
# -------------------------------------------------------------------------

output "backup_retention_days" {
  description = "Backup retention period in days"
  value       = azurerm_postgresql_flexible_server.main.backup_retention_days
}

output "geo_redundant_backup_enabled" {
  description = "Whether geo-redundant backups are enabled"
  value       = azurerm_postgresql_flexible_server.main.geo_redundant_backup_enabled
}

# -------------------------------------------------------------------------
# Network Configuration
# -------------------------------------------------------------------------

output "private_access_enabled" {
  description = "Whether private endpoint access is enabled"
  value       = var.enable_private_access
}

output "public_network_access_enabled" {
  description = "Whether public network access is enabled"
  value       = azurerm_postgresql_flexible_server.main.public_network_access_enabled
}

output "delegated_subnet_id" {
  description = "The delegated subnet ID (null if public access)"
  value       = azurerm_postgresql_flexible_server.main.delegated_subnet_id
}

output "private_dns_zone_id" {
  description = "The private DNS zone ID (null if public access)"
  value       = azurerm_postgresql_flexible_server.main.private_dns_zone_id
}

# -------------------------------------------------------------------------
# Environment Configuration
# -------------------------------------------------------------------------

output "environment_variables" {
  description = "Environment variables for application configuration (non-sensitive)"
  value = {
    POSTGRES_HOST     = azurerm_postgresql_flexible_server.main.fqdn
    POSTGRES_PORT     = "5432"
    POSTGRES_USER     = var.administrator_login
    POSTGRES_SSL_MODE = "require"
  }
}

output "kubernetes_secret_data" {
  description = "Data for Kubernetes secret creation (SENSITIVE)"
  value = {
    for db in azurerm_postgresql_flexible_server_database.databases :
    db.name => {
      host              = azurerm_postgresql_flexible_server.main.fqdn
      port              = "5432"
      database          = db.name
      username          = var.administrator_login
      password          = var.administrator_password
      connection_string = "postgresql://${var.administrator_login}:${var.administrator_password}@${azurerm_postgresql_flexible_server.main.fqdn}:5432/${db.name}?sslmode=require"
      ssl_mode          = "require"
    }
  }
  sensitive = true
}

# -------------------------------------------------------------------------
# Resource Metadata
# -------------------------------------------------------------------------

output "resource_group_name" {
  description = "Resource group name where PostgreSQL is deployed"
  value       = azurerm_postgresql_flexible_server.main.resource_group_name
}

output "location" {
  description = "Azure region where PostgreSQL is deployed"
  value       = azurerm_postgresql_flexible_server.main.location
}

output "tags" {
  description = "Resource tags applied to PostgreSQL server"
  value       = azurerm_postgresql_flexible_server.main.tags
}
