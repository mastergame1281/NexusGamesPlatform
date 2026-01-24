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

variable "object_storage_cluster" {
  description = "Object storage cluster region"
  type        = string
  default     = "ap-south-1" # Singapore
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
