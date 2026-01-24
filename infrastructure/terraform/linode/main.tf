# ==================================================
# NexusGames Platform - Linode Production Infrastructure
# ==================================================
# LKE Cluster and Database are managed via Linode UI
# Terraform only manages: Object Storage, Firewall
# ==================================================

locals {
  common_tags = concat(var.tags, [var.environment])
}

# ==================================================
# LKE Cluster - READ ONLY (managed via Linode UI)
# ==================================================

variable "lke_cluster_id" {
  description = "LKE cluster ID (from Linode UI)"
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
# Database - READ ONLY (managed via Linode UI)
# ==================================================
# Database was previously imported but we want Terraform
# to stop managing it WITHOUT deleting it

removed {
  from = module.database.linode_database_postgresql_v2.main
  lifecycle {
    destroy = false
  }
}

variable "db_cluster_id" {
  description = "Database cluster ID (from Linode UI)"
  type        = string
  default     = ""
}

data "linode_database_postgresql_v2" "main" {
  count = var.db_cluster_id != "" ? 1 : 0
  id    = var.db_cluster_id
}

# ==================================================
# Object Storage - MANAGED BY TERRAFORM
# ==================================================

module "object_storage" {
  source = "./modules/object-storage"

  region             = var.object_storage_region
  backup_bucket_name = var.backup_bucket_name
  assets_bucket_name = var.assets_bucket_name
}

# ==================================================
# Cloud Firewall - MANAGED BY TERRAFORM
# ==================================================

module "firewall" {
  source = "./modules/firewall"
  count  = var.enable_firewall && var.lke_cluster_id != "" ? 1 : 0

  name            = "${var.lke_cluster_name}-firewall"
  lke_node_ids    = local.lke_node_ids
  allowed_ssh_ips = var.allowed_ssh_ips
  tags            = local.common_tags
}
