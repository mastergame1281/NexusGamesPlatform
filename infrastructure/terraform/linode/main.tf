# ==================================================
# NexusGames Platform - Linode Production Infrastructure
# ==================================================

locals {
  common_tags = concat(var.tags, [var.environment])
}

# ==================================================
# VPC (Virtual Private Cloud)
# ==================================================

module "vpc" {
  source = "./modules/vpc"

  vpc_name              = "${var.lke_cluster_name}-vpc"
  region                = var.region
  environment           = var.environment
  public_lb_subnet_cidr = var.vpc_public_lb_subnet_cidr
  k8s_nodes_subnet_cidr = var.vpc_k8s_nodes_subnet_cidr
  database_subnet_cidr  = var.vpc_database_subnet_cidr
  internal_subnet_cidr  = var.vpc_internal_subnet_cidr
}

# ==================================================
# LKE Kubernetes Cluster
# ==================================================

module "lke" {
  source = "./modules/lke"

  cluster_name       = var.lke_cluster_name
  region             = var.region
  k8s_version        = var.lke_k8s_version
  node_type          = var.lke_node_type
  node_count         = var.lke_node_count
  autoscaler_enabled = var.lke_autoscaler_enabled
  autoscaler_min     = var.lke_autoscaler_min
  autoscaler_max     = var.lke_autoscaler_max
  tags               = local.common_tags

  # Volume configuration
  create_volumes = var.lke_create_volumes
  volume_size_gb = var.lke_volume_size_gb

  depends_on = [module.vpc]
}

# ==================================================
# Managed PostgreSQL Database
# ==================================================

module "database" {
  source = "./modules/database"

  cluster_name   = var.db_cluster_name
  region         = var.region
  engine_version = var.db_engine_version
  node_type      = var.db_node_type
  node_count     = var.db_node_count
  allow_list     = var.db_allow_list
  tags           = local.common_tags

  depends_on = [module.vpc]
}

# ==================================================
# Object Storage
# ==================================================

module "object_storage" {
  source = "./modules/object-storage"

  cluster            = var.object_storage_cluster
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
  lke_node_ids    = module.lke.node_ids
  allowed_ssh_ips = var.allowed_ssh_ips
  tags            = local.common_tags
}
