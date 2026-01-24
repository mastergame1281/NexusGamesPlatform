# ==================================================
# NexusGames Platform - Linode Production Infrastructure
# ==================================================

locals {
  common_tags = concat(var.tags, [var.environment])
}

# ==================================================
# LKE Cluster - Managed via Linode UI
# ==================================================
# Create your LKE cluster in the Linode Cloud Manager
# Then add the cluster ID below to enable data lookups
#
# To get node IPs for database allowlist after creating cluster:
# 1. Set lke_cluster_id variable to your cluster ID
# 2. Run terraform apply to update database allowlist

variable "lke_cluster_id" {
  description = "LKE cluster ID (from Linode UI). Leave empty if no cluster yet."
  type        = string
  default     = ""
}

data "linode_lke_cluster" "main" {
  count = var.lke_cluster_id != "" ? 1 : 0
  id    = var.lke_cluster_id
}

locals {
  lke_node_ids = var.lke_cluster_id != "" ? flatten([
    for pool in data.linode_lke_cluster.main[0].pools : [
      for node in pool.nodes : node.instance_id
    ]
  ]) : []
}

data "linode_instances" "lke_nodes" {
  count = var.lke_cluster_id != "" ? 1 : 0

  filter {
    name   = "id"
    values = local.lke_node_ids
  }
}

locals {
  lke_node_public_ips = var.lke_cluster_id != "" ? [
    for instance in data.linode_instances.lke_nodes[0].instances : instance.ip_address
  ] : []
}

# ==================================================
# Managed PostgreSQL Database
# ==================================================
# Database access restricted via allow_list
# Will be populated with LKE node IPs after cluster creation

# Import existing database created via UI
import {
  to = module.database.linode_database_postgresql_v2.main
  id = "419278"
}

module "database" {
  source = "./modules/database"

  cluster_name   = var.db_cluster_name
  region         = var.region
  engine_version = var.db_engine_version
  node_type      = var.db_node_type
  node_count     = var.db_node_count
  allow_list     = concat(var.db_allow_list, formatlist("%s/32", local.lke_node_public_ips))
  tags           = local.common_tags
}

# ==================================================
# Object Storage
# ==================================================

module "object_storage" {
  source = "./modules/object-storage"

  region             = var.object_storage_region
  backup_bucket_name = var.backup_bucket_name
  assets_bucket_name = var.assets_bucket_name
}

# ==================================================
# Cloud Firewall (Optional)
# ==================================================

# Firewall requires LKE cluster to exist
module "firewall" {
  source = "./modules/firewall"
  count  = var.enable_firewall && var.lke_cluster_id != "" ? 1 : 0

  name            = "${var.lke_cluster_name}-firewall"
  lke_node_ids    = local.lke_node_ids
  allowed_ssh_ips = var.allowed_ssh_ips
  tags            = local.common_tags
}
