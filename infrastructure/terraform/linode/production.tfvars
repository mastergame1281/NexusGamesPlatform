# ==================================================
# NexusGames Platform - Linode Production Configuration
# ==================================================

environment = "production"
region      = "in-maa" # Chennai, India

tags = [
  "nexusgames",
  "production",
  "terraform",
  "igaming"
]

# ==================================================
# LKE Cluster Configuration
# ==================================================

lke_cluster_name      = "nexusgames-prod"
lke_k8s_version       = "1.33"
lke_node_type         = "g7-dedicated-8" # G7 Dedicated 8GB: 4 vCPU, 8GB RAM
lke_node_count        = 3
lke_high_availability = false # No HA control plane

# Autoscaling
lke_autoscaler_enabled = true
lke_autoscaler_min     = 3
lke_autoscaler_max     = 6

# Block Storage Volumes
lke_create_volumes = true
lke_volume_size_gb = 10 # 10GB per node

# ==================================================
# VPC Configuration (mirrors Azure architecture)
# ==================================================

vpc_public_lb_subnet_cidr = "10.0.1.0/24"  # Public - Kong Ingress / NodeBalancer
vpc_k8s_nodes_subnet_cidr = "10.0.2.0/24"  # Private - LKE worker nodes
vpc_database_subnet_cidr  = "10.0.3.0/24"  # Private - PostgreSQL
vpc_internal_subnet_cidr  = "10.0.4.0/24"  # Private - Internal services

# ==================================================
# Database Configuration
# ==================================================

db_cluster_name   = "nexusgames-prod-db"
db_engine_version = "postgresql/18"
db_node_type      = "g6-dedicated-4" # Dedicated 4GB - $143/mo for 2 nodes HA
db_node_count     = 3                # HA requires 3 nodes (Linode limitation)

# Allow list will be populated after LKE is provisioned
# Add LKE node IPs here or use 0.0.0.0/0 initially (not recommended for production)
db_allow_list = []

# ==================================================
# Object Storage Configuration
# ==================================================

object_storage_region = "in-maa" # Chennai, India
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
