# Production Environment Configuration
# NexusGames Platform - Production

# ==========================================
# Core Configuration
# ==========================================

environment = "production"
location    = "southeastasia"

# Additional tags for production resources
tags = {
  team           = "platform-engineering"
  environment    = "production"
  critical       = "true"
  compliance     = "required"
  cost_center    = "engineering-prod"
  backup_policy  = "enterprise"
  dr_tier        = "tier1"
}

# ==========================================
# Network Configuration
# ==========================================

vnet_address_space     = ["10.0.0.0/16"]
enable_ddos_protection = true   # Required for production
enable_network_watcher = true

# ==========================================
# AKS Configuration
# ==========================================

aks_kubernetes_version  = "1.29"
aks_node_count          = 5
aks_min_count           = 3
aks_max_count           = 20
aks_vm_size             = "Standard_D8s_v3"
aks_enable_auto_scaling = true
aks_network_plugin      = "azure"
aks_network_policy      = "azure"
aks_enable_azure_policy = true

# ==========================================
# PostgreSQL Configuration
# ==========================================

postgres_admin_username        = "pgadmin"
postgres_version               = "16"
postgres_sku_name              = "GP_Standard_D8s_v3"
postgres_storage_mb            = 524288  # 512 GB
postgres_backup_retention_days = 30

# ==========================================
# Redis Cache Configuration
# ==========================================

redis_sku_name = "Premium"
redis_capacity = 2

# ==========================================
# Security Configuration
# ==========================================

enable_key_vault        = true
key_vault_sku           = "premium"  # HSM-backed keys for production
enable_purge_protection = true       # Prevent accidental deletion
enable_jumpbox_ssh      = true       # Allow SSH from internet for jumpbox access

# Allowed IP ranges (update with actual production IPs)
allowed_ip_ranges = [
  # "203.0.113.0/24",    # Office network
  # "198.51.100.0/24",   # VPN network
  # "192.0.2.0/24"       # Partner network
]

# ==========================================
# Monitoring Configuration
# ==========================================

enable_log_analytics         = true
log_analytics_retention_days = 90  # Extended retention for compliance
enable_application_insights  = true

# ==========================================
# Container Registry Configuration
# ==========================================

acr_sku           = "Premium"  # Geo-replication support
acr_admin_enabled = false

# ==========================================
# Cost Management
# ==========================================

enable_cost_anomaly_alerts = true
monthly_budget_amount      = 20000  # Higher budget for production

budget_notification_emails = [
  "devops@nexusgames.io",
  "finance@nexusgames.io",
  "cto@nexusgames.io"
]
