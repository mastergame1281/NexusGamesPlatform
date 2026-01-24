# ==================================================
# NexusGames Platform - Linode Production Infrastructure
# ==================================================

locals {
  common_tags = concat(var.tags, [var.environment])
}

# ==================================================
# Import existing LKE cluster created via UI
# ==================================================
import {
  to = module.lke.linode_lke_cluster.main
  id = "560311"
}

# ==================================================
# VPC (Virtual Private Cloud)
# ==================================================
# NOTE: Standard LKE does NOT support VPC integration.
# VPC module is kept for future LKE-Enterprise migration.
# Currently using Cloud Firewall for network security.
# ==================================================

# module "vpc" {
#   source = "./modules/vpc"
#
#   vpc_name              = "${var.lke_cluster_name}-vpc"
#   region                = var.region
#   environment           = var.environment
#   public_lb_subnet_cidr = var.vpc_public_lb_subnet_cidr
#   k8s_nodes_subnet_cidr = var.vpc_k8s_nodes_subnet_cidr
#   database_subnet_cidr  = var.vpc_database_subnet_cidr
#   internal_subnet_cidr  = var.vpc_internal_subnet_cidr
# }

# ==================================================
# LKE Kubernetes Cluster
# ==================================================
# Standard LKE with public IPs + Cloud Firewall
# Security via firewall rules (see firewall module)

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
  high_availability  = var.lke_high_availability
  tags               = local.common_tags

  # Volume configuration
  create_volumes = var.lke_create_volumes
  volume_size_gb = var.lke_volume_size_gb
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
  allow_list     = concat(var.db_allow_list, formatlist("%s/32", module.lke.node_public_ips))
  tags           = local.common_tags

  depends_on = [module.lke]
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
  lke_node_ids    = module.lke.node_ids
  allowed_ssh_ips = var.allowed_ssh_ips
  tags            = local.common_tags
}
