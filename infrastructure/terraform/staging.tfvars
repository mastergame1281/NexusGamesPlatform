# Staging Environment Configuration
# NexusGames Platform - Staging

# ==========================================
# Core Configuration
# ==========================================

environment = "staging"
location    = "eastus"

# Additional tags for staging resources
tags = {
  team           = "platform-engineering"
  environment    = "staging"
  auto_shutdown  = "true"
  cost_center    = "engineering-dev"
  backup_policy  = "standard"
}

# ==========================================
# Network Configuration
# ==========================================

vnet_address_space     = ["10.1.0.0/16"]
enable_ddos_protection = false  # Cost savings for staging
enable_network_watcher = true

# ==========================================
# AKS Configuration
# ==========================================

aks_kubernetes_version  = "1.29"
aks_node_count          = 3
aks_min_count           = 2
aks_max_count           = 10
aks_vm_size             = "Standard_D4s_v3"
aks_enable_auto_scaling = true
aks_network_plugin      = "azure"
aks_network_policy      = "azure"
aks_enable_azure_policy = true

# ==========================================
# PostgreSQL Configuration
# ==========================================

postgres_admin_username        = "pgadmin"
postgres_version               = "16"
postgres_sku_name              = "GP_Standard_D4s_v3"
postgres_storage_mb            = 131072  # 128 GB
postgres_backup_retention_days = 7

# ==========================================
# Redis Cache Configuration
# ==========================================

redis_sku_name = "Standard"
redis_capacity = 1

# ==========================================
# Security Configuration
# ==========================================

enable_key_vault        = true
key_vault_sku           = "standard"
enable_purge_protection = false

# Allowed IP ranges (example - update with actual IPs)
allowed_ip_ranges = [
  # "203.0.113.0/24",  # Office network
  # "198.51.100.0/24"  # VPN network
]

# ==========================================
# Monitoring Configuration
# ==========================================

enable_log_analytics         = true
log_analytics_retention_days = 30
enable_application_insights  = true

# ==========================================
# Container Registry Configuration
# ==========================================

acr_sku           = "Standard"
acr_admin_enabled = false

# ==========================================
# Cost Management
# ==========================================

enable_cost_anomaly_alerts = true
monthly_budget_amount      = 5000  # Lower budget for staging

budget_notification_emails = [
  "devops@nexusgames.io"
]
