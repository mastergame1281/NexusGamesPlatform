# infrastructure/terraform/layers/layer1-data/main.tf
locals {
  # Keep full 'production' in prefix - PostgreSQL server already created with this name
  resource_prefix = "${var.project_name}-${var.environment}"
  foundation      = data.terraform_remote_state.foundation.outputs
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "data"
  })
  # Storage account name must be alphanumeric, 3-24 chars
  storage_name_prefix = substr(replace(var.project_name, "-", ""), 0, 10)
}

# PostgreSQL Flexible Server
module "postgresql" {
  source = "../../modules/postgresql"

  name_prefix            = local.resource_prefix
  resource_group_name    = local.foundation.resource_group_name
  location               = var.location
  administrator_login    = var.postgres_admin_username
  administrator_password = var.postgres_admin_password
  databases              = var.postgres_databases

  # SKU and storage
  sku_name       = var.postgres_sku_name
  storage_mb     = var.postgres_storage_mb
  postgres_version = var.postgres_version

  # High availability (production only)
  enable_high_availability = var.enable_postgres_ha

  # Private access (production only)
  enable_private_access = var.is_production
  subnet_id             = var.is_production ? local.foundation.database_subnet_id : null
  private_dns_zone_id   = var.is_production ? local.foundation.private_dns_zone_postgres_id : null

  # Backup configuration
  backup_retention_days = var.is_production ? 35 : 7
  geo_redundant_backup  = var.is_production

  tags = local.common_tags
}

# Storage Account for application assets, backups, etc.
module "storage" {
  source = "../../modules/storage"

  name_prefix         = local.storage_name_prefix
  environment         = var.environment
  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  replication_type    = var.storage_replication_type

  # Private endpoint (production only)
  enable_private_endpoint    = var.is_production
  private_endpoint_subnet_id = var.is_production ? local.foundation.private_endpoints_subnet_id : ""

  # Containers
  create_tfstate_container   = false  # Already exists separately
  create_velero_container    = true
  create_assets_container    = true
  create_audit_container     = var.is_production
  create_db_backup_container = true

  # Lifecycle management
  enable_lifecycle_management = true
  backup_retention_days       = var.is_production ? 90 : 30

  tags = local.common_tags
}
