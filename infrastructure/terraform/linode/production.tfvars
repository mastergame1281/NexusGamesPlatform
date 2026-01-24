# ==================================================
# NexusGames Platform - Linode Production Configuration
# ==================================================

environment = "production"
region      = "ap-south" # Singapore

tags = [
  "nexusgames",
  "production",
  "terraform",
  "igaming"
]

# ==================================================
# LKE Cluster Configuration
# ==================================================

lke_cluster_name   = "nexusgames-prod"
lke_k8s_version    = "1.29"
lke_node_type      = "g6-dedicated-8" # Dedicated 8GB: 4 vCPU, 8GB RAM, $72/mo
lke_node_count     = 3

# Autoscaling
lke_autoscaler_enabled = true
lke_autoscaler_min     = 3
lke_autoscaler_max     = 8

# ==================================================
# Database Configuration
# ==================================================

db_cluster_name   = "nexusgames-prod-db"
db_engine_version = "postgresql/16"
db_node_type      = "g6-dedicated-4" # Dedicated 4GB
db_node_count     = 2                # HA with 2 nodes

# Allow list will be populated after LKE is provisioned
# Add LKE node IPs here or use 0.0.0.0/0 initially (not recommended for production)
db_allow_list = []

# ==================================================
# Object Storage Configuration
# ==================================================

object_storage_cluster = "ap-south-1" # Singapore
backup_bucket_name     = "nexusgames-prod-backups"
assets_bucket_name     = "nexusgames-prod-assets"

# ==================================================
# Firewall Configuration
# ==================================================

enable_firewall = true

# Add your office/VPN IPs for SSH access
allowed_ssh_ips = [
  # "203.0.113.0/24",  # Office network
  # "198.51.100.0/24", # VPN network
]
