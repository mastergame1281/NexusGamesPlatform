# ==================================================
# General Configuration
# ==================================================

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

variable "region" {
  description = "Linode region"
  type        = string
  default     = "in-maa" # Chennai, India
}

variable "tags" {
  description = "Tags to apply to all resources"
  type        = list(string)
  default     = ["nexusgames", "production", "terraform"]
}

# ==================================================
# LKE Cluster Configuration
# ==================================================

variable "lke_cluster_name" {
  description = "Name of the LKE cluster"
  type        = string
  default     = "nexusgames-prod"
}

variable "lke_k8s_version" {
  description = "Kubernetes version for LKE"
  type        = string
  default     = "1.29"
}

variable "lke_node_type" {
  description = "Linode instance type for LKE nodes"
  type        = string
  default     = "g6-dedicated-8" # Dedicated 8GB: 4 vCPU, 8GB RAM
}

variable "lke_node_count" {
  description = "Number of nodes in the LKE cluster"
  type        = number
  default     = 3
}

variable "lke_autoscaler_enabled" {
  description = "Enable cluster autoscaler"
  type        = bool
  default     = true
}

variable "lke_autoscaler_min" {
  description = "Minimum nodes for autoscaler"
  type        = number
  default     = 3
}

variable "lke_autoscaler_max" {
  description = "Maximum nodes for autoscaler"
  type        = number
  default     = 8
}

variable "lke_high_availability" {
  description = "Enable HA control plane for LKE cluster"
  type        = bool
  default     = false
}

variable "lke_create_volumes" {
  description = "Create block storage volumes for LKE nodes"
  type        = bool
  default     = true
}

variable "lke_volume_size_gb" {
  description = "Size of each block storage volume in GB"
  type        = number
  default     = 100
}

# ==================================================
# VPC Configuration
# ==================================================
# Mirrors Azure subnet architecture:
# - Public LB: Kong Ingress / NodeBalancer
# - K8s Nodes: LKE worker nodes (private)
# - Database: PostgreSQL (private)
# - Internal: Future internal services (private)

variable "vpc_public_lb_subnet_cidr" {
  description = "CIDR block for Public Load Balancer subnet (Kong Ingress)"
  type        = string
  default     = "10.0.1.0/24"
}

variable "vpc_k8s_nodes_subnet_cidr" {
  description = "CIDR block for Kubernetes nodes subnet (private)"
  type        = string
  default     = "10.0.2.0/24"
}

variable "vpc_database_subnet_cidr" {
  description = "CIDR block for Database subnet (private)"
  type        = string
  default     = "10.0.3.0/24"
}

variable "vpc_internal_subnet_cidr" {
  description = "CIDR block for Internal services subnet (private)"
  type        = string
  default     = "10.0.4.0/24"
}

# ==================================================
# Database Configuration
# ==================================================

variable "db_cluster_name" {
  description = "Name of the PostgreSQL database cluster"
  type        = string
  default     = "nexusgames-prod-db"
}

variable "db_engine_version" {
  description = "PostgreSQL version"
  type        = string
  default     = "postgresql/16"
}

variable "db_node_type" {
  description = "Linode instance type for database nodes"
  type        = string
  default     = "g6-dedicated-4" # Dedicated 4GB
}

variable "db_node_count" {
  description = "Number of database nodes (1 for standalone, 2+ for HA)"
  type        = number
  default     = 2
}

variable "db_storage_engine" {
  description = "Storage engine for database"
  type        = string
  default     = "mysql" # Options: mysql, postgresql
}

variable "db_allow_list" {
  description = "List of IP addresses/ranges allowed to access the database"
  type        = list(string)
  default     = [] # Will be populated with LKE node IPs
}

# ==================================================
# Object Storage Configuration
# ==================================================

variable "object_storage_region" {
  description = "Object storage region (e.g., in-maa)"
  type        = string
  default     = "in-maa" # Chennai, India
}

variable "backup_bucket_name" {
  description = "Name of the backup bucket"
  type        = string
  default     = "nexusgames-prod-backups"
}

variable "assets_bucket_name" {
  description = "Name of the assets bucket"
  type        = string
  default     = "nexusgames-prod-assets"
}

# ==================================================
# Firewall Configuration
# ==================================================

variable "enable_firewall" {
  description = "Enable Linode Cloud Firewall"
  type        = bool
  default     = true
}

variable "allowed_ssh_ips" {
  description = "IP addresses allowed for SSH access"
  type        = list(string)
  default     = []
}

variable "authorized_keys" {
  description = "SSH public keys for server access"
  type        = list(string)
  default     = []
}

# ==================================================
# Egress Proxy Configuration
# ==================================================

variable "enable_egress_proxy" {
  description = "Enable egress proxy for static outbound IP"
  type        = bool
  default     = false
}

variable "egress_proxy_instance_type" {
  description = "Linode instance type for egress proxy"
  type        = string
  default     = "g6-nanode-1" # 1GB RAM, sufficient for proxy
}

variable "egress_proxy_root_password" {
  description = "Root password for egress proxy instance"
  type        = string
  sensitive   = true
  default     = ""
}
