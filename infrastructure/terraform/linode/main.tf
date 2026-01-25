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
# Create database via Linode UI, then add ID here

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

# ==================================================
# Egress Proxy - MANAGED BY TERRAFORM
# ==================================================
# Provides a static IP for outbound API calls (GSC)

module "egress_proxy" {
  source = "./modules/egress-proxy"
  count  = var.enable_egress_proxy ? 1 : 0

  label           = "${var.lke_cluster_name}-egress-proxy"
  region          = var.region
  instance_type   = var.egress_proxy_instance_type
  root_password   = var.egress_proxy_root_password
  authorized_keys = var.authorized_keys
  tags            = local.common_tags
}
