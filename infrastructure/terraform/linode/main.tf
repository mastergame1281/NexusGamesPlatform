# ==================================================
# NexusGames Platform - Linode Production Infrastructure
# ==================================================

locals {
  common_tags = concat(var.tags, [var.environment])
}

# ==================================================
# LKE Cluster (managed via Linode UI)
# ==================================================
# Cluster ID: 560311 - created manually
# Using data source to get node IPs for database allowlist

data "linode_lke_cluster" "main" {
  id = 560311
}

locals {
  lke_node_ids = flatten([
    for pool in data.linode_lke_cluster.main.pools : [
      for node in pool.nodes : node.instance_id
    ]
  ])
}

data "linode_instances" "lke_nodes" {
  filter {
    name   = "id"
    values = local.lke_node_ids
  }
}

locals {
  lke_node_public_ips = [for instance in data.linode_instances.lke_nodes.instances : instance.ip_address]
}

# ==================================================
# Managed PostgreSQL Database
# ==================================================
# Database access restricted via allow_list
# Will be populated with LKE node IPs after cluster creation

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

module "firewall" {
  source = "./modules/firewall"
  count  = var.enable_firewall ? 1 : 0

  name            = "${var.lke_cluster_name}-firewall"
  lke_node_ids    = local.lke_node_ids
  allowed_ssh_ips = var.allowed_ssh_ips
  tags            = local.common_tags
}
