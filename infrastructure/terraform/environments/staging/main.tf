# ==============================================================================
# Main Terraform Configuration - Staging Environment
# ==============================================================================
# NexusGames iGaming Platform - Staging Infrastructure
# Cost-optimized Azure deployment for testing and QA
# ==============================================================================

locals {
  # Resource naming convention: nexusgames-staging-<resource>
  name_prefix        = "${var.project_name}-${var.environment}"
  resource_group_name = "${local.name_prefix}-rg"

  # Common tags for all resources
  common_tags = merge(var.tags, {
    Environment = var.environment
    ManagedBy   = "Terraform"
    Workspace   = terraform.workspace
    DeployedAt  = timestamp()
  })
}

# ==============================================================================
# Resource Group
# ==============================================================================

resource "azurerm_resource_group" "main" {
  name     = local.resource_group_name
  location = var.location
  tags     = local.common_tags
}

# ==============================================================================
# Networking Module
# ==============================================================================

module "networking" {
  source = "../../modules/networking"

  project_name        = var.project_name
  environment         = var.environment
  is_production       = false
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network configuration - staging uses smaller address space
  vnet_address_space = var.vnet_address_space

  # Subnet configuration
  public_lb_subnet_cidr        = var.public_lb_subnet_cidr
  aks_subnet_cidr              = var.aks_subnet_cidr
  database_subnet_cidr         = var.database_subnet_cidr
  private_endpoints_subnet_cidr = var.private_endpoints_subnet_cidr
  bastion_subnet_cidr          = var.bastion_subnet_cidr

  # Cost optimization - disable NAT Gateway in staging
  enable_nat_gateway     = false
  enable_network_watcher = true
  enable_ddos_protection = false

  # Security - allow all IPs in staging for easier testing
  allowed_source_ip_ranges = []

  # Disable private DNS zones in staging
  enable_private_dns_zones = false

  # AKS network configuration
  aks_service_cidr       = "172.16.0.0/16"
  aks_dns_service_ip     = "172.16.0.10"
  aks_docker_bridge_cidr = "172.17.0.1/16"

  tags = local.common_tags

  depends_on = [azurerm_resource_group.main]
}

# ==============================================================================
# Monitoring Module (Deploy First - Required by Other Modules)
# ==============================================================================

module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  subscription_id     = var.subscription_id

  # Cost optimization - minimal retention
  log_retention_days = var.log_retention_days
  daily_quota_gb     = 1  # 1GB daily limit for staging

  # Sampling to reduce costs
  sampling_percentage = 50  # Sample 50% of telemetry

  # Alert thresholds - relaxed for staging
  cpu_warning_threshold    = 80
  cpu_critical_threshold   = 95
  memory_warning_threshold = 85
  memory_critical_threshold = 95

  # Alert receivers
  critical_email_receivers = var.alert_email_receivers
  warning_email_receivers  = var.alert_email_receivers

  # Enable features
  enable_dashboard      = true
  enable_log_alerts     = true
  enable_metric_alerts  = true

  tags = local.common_tags

  depends_on = [azurerm_resource_group.main]
}

# ==============================================================================
# AKS Cluster Module
# ==============================================================================

module "aks" {
  source = "../../modules/aks"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  environment         = var.environment

  # Kubernetes configuration
  kubernetes_version         = var.kubernetes_version
  automatic_channel_upgrade  = "stable"
  sku_tier                   = var.aks_sku_tier  # Free tier for staging

  # Network configuration
  vnet_subnet_id     = module.networking.aks_subnet_id
  network_plugin     = "azure"
  network_policy     = "azure"
  service_cidr       = "172.16.0.0/16"
  dns_service_ip     = "172.16.0.10"
  load_balancer_sku  = "standard"
  outbound_type      = "loadBalancer"

  # Security - disabled private cluster for easier staging access
  enable_private_cluster = var.enable_private_cluster
  authorized_ip_ranges   = var.authorized_ip_ranges
  enable_azure_policy    = true
  enable_defender        = false  # Disable Defender for cost savings

  # Identity and RBAC
  enable_azure_rbac       = true
  enable_aad_integration  = true
  admin_group_object_ids  = []  # Add AAD group IDs if needed
  local_account_disabled  = false  # Enable local account for staging

  # System node pool - minimal for cost optimization
  system_node_count        = var.system_node_count
  system_node_min_count    = 1
  system_node_max_count    = 2
  system_node_vm_size      = var.system_node_vm_size
  system_node_os_disk_type = "Managed"
  system_node_os_disk_size_gb = 64  # Smaller disk for staging

  # User node pool - minimal autoscaling
  user_node_pool_enabled   = true
  user_node_min_count      = var.user_node_min_count
  user_node_max_count      = var.user_node_max_count
  user_node_vm_size        = var.user_node_vm_size
  user_node_os_disk_type   = "Managed"
  user_node_os_disk_size_gb = 64
  user_node_labels = {
    workload = "general"
    environment = "staging"
  }

  # Spot instances disabled for staging (free tier doesn't support)
  enable_spot_pool = false

  # Addons
  enable_key_vault_secrets_provider = true
  enable_secret_rotation            = true
  secret_rotation_interval          = "2m"
  enable_monitoring                 = true
  log_analytics_workspace_id        = module.monitoring.log_analytics_workspace_id

  # Workload identity
  enable_workload_identity = true
  enable_oidc_issuer       = true

  tags = local.common_tags

  depends_on = [
    module.networking,
    module.monitoring
  ]
}

# ==============================================================================
# PostgreSQL Flexible Server Module
# ==============================================================================

module "postgresql" {
  source = "../../modules/postgresql"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location

  # Administrator credentials
  administrator_login    = var.postgres_admin_username
  administrator_password = var.postgres_admin_password

  # Database configuration
  databases = var.postgres_databases

  # SKU - smallest tier for staging
  sku_name        = var.postgres_sku_name
  postgres_version = var.postgres_version
  storage_mb       = var.postgres_storage_mb
  storage_tier     = "P10"

  # Backup configuration - minimal retention
  backup_retention_days = var.postgres_backup_retention_days
  geo_redundant_backup  = false

  # High availability disabled for staging cost optimization
  enable_high_availability = false
  availability_zone        = "1"

  # Network configuration - public access for staging
  enable_private_access = false
  subnet_id             = null
  private_dns_zone_id   = null

  # Firewall rules - allow Azure services
  firewall_rules = {
    "AllowAzureServices" = {
      start_ip = "0.0.0.0"
      end_ip   = "0.0.0.0"
    }
  }

  # Performance tuning disabled for staging
  enable_performance_tuning = false

  # Maintenance window - Sunday 2 AM UTC
  maintenance_window = {
    day_of_week  = 0
    start_hour   = 2
    start_minute = 0
  }

  # Monitoring
  log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id

  tags = local.common_tags

  depends_on = [
    module.networking,
    module.monitoring
  ]
}

# ==============================================================================
# Storage Account Module
# ==============================================================================

module "storage" {
  source = "../../modules/storage"

  name_prefix         = substr(replace(local.name_prefix, "-", ""), 0, 10)  # Storage account naming limits
  environment         = var.environment
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location

  # Storage configuration - cost optimized
  account_tier     = "Standard"
  replication_type = var.storage_replication_type
  access_tier      = "Hot"

  # Security configuration
  min_tls_version               = "TLS1_2"
  shared_access_key_enabled     = true
  public_network_access_enabled = true
  allow_nested_items_to_be_public = false
  infrastructure_encryption_enabled = false

  # Blob properties - minimal retention
  enable_versioning            = true
  enable_change_feed           = false
  soft_delete_retention_days   = 7
  container_soft_delete_days   = 7

  # Network rules disabled for staging
  enable_network_rules = false

  # Private endpoint disabled for cost optimization
  enable_private_endpoint = false

  # Container creation
  create_velero_container    = true
  create_assets_container    = true
  create_audit_container     = true
  create_db_backup_container = true

  # Lifecycle management - aggressive cleanup for staging
  enable_lifecycle_management = true
  backup_retention_days       = var.backup_retention_days
  audit_log_cool_tier_days    = 7
  audit_log_archive_tier_days = 30
  audit_log_deletion_days     = 90
  db_backup_cool_tier_days    = 3
  db_backup_archive_tier_days = 7
  db_backup_deletion_days     = 30

  # Identity
  identity_type = "SystemAssigned"

  # Monitoring
  enable_diagnostic_settings = true
  log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id

  tags = local.common_tags

  depends_on = [
    module.monitoring
  ]
}

# ==============================================================================
# Azure Container Registry Module
# ==============================================================================

module "acr" {
  source = "../../modules/acr"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location

  # Basic SKU for staging cost optimization
  sku = "Basic"

  # Enable admin user for easier local development
  enable_admin = true

  # Private endpoint disabled for cost optimization
  enable_private_endpoint = false

  tags = local.common_tags

  depends_on = [azurerm_resource_group.main]
}

# ==============================================================================
# Azure Key Vault Module
# ==============================================================================

module "key_vault" {
  source = "../../modules/key-vault"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location

  # Soft delete - minimal retention for staging
  soft_delete_days = 7

  # Purge protection disabled for staging (allows full cleanup)
  enable_purge_protection = false

  # Private endpoint disabled for cost optimization
  enable_private_endpoint = false

  tags = local.common_tags

  depends_on = [azurerm_resource_group.main]
}

# ==============================================================================
# Azure Bastion Module (Optional - Disabled by Default)
# ==============================================================================

module "bastion" {
  source = "../../modules/bastion"

  enabled = var.enable_bastion

  project_name        = var.project_name
  environment         = var.environment
  location            = var.location
  resource_group_name = azurerm_resource_group.main.name

  # Network configuration
  subnet_id = module.networking.bastion_subnet_id

  # Basic SKU for staging cost optimization
  sku = "Basic"

  # Monitoring
  log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id

  tags = local.common_tags

  depends_on = [
    module.networking,
    module.monitoring
  ]
}

# ==============================================================================
# AKS-ACR Integration
# ==============================================================================

# Grant AKS pull access to ACR
resource "azurerm_role_assignment" "aks_acr_pull" {
  principal_id                     = module.aks.kubelet_identity_object_id
  role_definition_name             = "AcrPull"
  scope                            = module.acr.acr_id
  skip_service_principal_aad_check = true
}

# ==============================================================================
# Store Secrets in Key Vault
# ==============================================================================

resource "azurerm_key_vault_secret" "postgres_admin_password" {
  name         = "postgres-admin-password"
  value        = var.postgres_admin_password
  key_vault_id = module.key_vault.key_vault_id

  depends_on = [module.key_vault]
}

resource "azurerm_key_vault_secret" "postgres_connection_string" {
  name  = "postgres-connection-string"
  value = "Host=${module.postgresql.postgresql_fqdn};Database=gammatrix;Username=${var.postgres_admin_username};Password=${var.postgres_admin_password};SSL Mode=Require;"
  key_vault_id = module.key_vault.key_vault_id

  depends_on = [module.key_vault, module.postgresql]
}

resource "azurerm_key_vault_secret" "acr_username" {
  name         = "acr-username"
  value        = module.acr.admin_username
  key_vault_id = module.key_vault.key_vault_id

  depends_on = [module.key_vault]
}

resource "azurerm_key_vault_secret" "acr_password" {
  name         = "acr-password"
  value        = module.acr.admin_password
  key_vault_id = module.key_vault.key_vault_id

  depends_on = [module.key_vault]
}
