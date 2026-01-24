# ==================================================
# NexusGames Platform - Linode Production Configuration
# ==================================================

environment    = "production"
region         = "in-maa" # Chennai, India
lke_cluster_id = "560323" # LKE cluster (managed via UI)
db_cluster_id  = ""       # Add database ID after creating via UI

tags = [
  "nexusgames",
  "production",
  "terraform",
  "igaming"
]

# ==================================================
# LKE Cluster Configuration
# ==================================================

lke_cluster_name      = "nexus-production"
lke_k8s_version       = "1.34"
lke_node_type         = "g6-dedicated-16" # Dedicated 16GB: 8 vCPU, 16GB RAM
lke_node_count        = 1
lke_high_availability = false # No HA control plane

# Autoscaling disabled for imported cluster
lke_autoscaler_enabled = false
lke_autoscaler_min     = 1
lke_autoscaler_max     = 3

# Block Storage Volumes (disabled for imported cluster)
lke_create_volumes = false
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
db_engine_version = "postgresql/17"
db_node_type      = "g6-dedicated-2" # Dedicated 4GB (2 vCPU)
db_node_count     = 2                # 2 nodes HA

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
