# ==================================================
# Linode VPC for NexusGames Platform
# ==================================================
# Production-grade VPC with public and private subnets
# Mirrors Azure networking architecture
# ==================================================

resource "linode_vpc" "main" {
  label       = var.vpc_name
  region      = var.region
  description = "VPC for NexusGames ${var.environment} environment"
}

# ==================================================
# Public Subnet - Load Balancer / Ingress
# ==================================================
# Hosts NodeBalancer for Kong API Gateway
# Public-facing traffic enters here

resource "linode_vpc_subnet" "public_lb" {
  vpc_id = linode_vpc.main.id
  label  = "${var.vpc_name}-public-lb"
  ipv4   = var.public_lb_subnet_cidr
}

# ==================================================
# Private Subnet - Kubernetes Nodes
# ==================================================
# LKE worker nodes run here
# All microservices, Redis, internal traffic

resource "linode_vpc_subnet" "k8s_nodes" {
  vpc_id = linode_vpc.main.id
  label  = "${var.vpc_name}-k8s-nodes"
  ipv4   = var.k8s_nodes_subnet_cidr
}

# ==================================================
# Private Subnet - Database
# ==================================================
# Managed PostgreSQL cluster
# Only accessible from K8s nodes subnet

resource "linode_vpc_subnet" "database" {
  vpc_id = linode_vpc.main.id
  label  = "${var.vpc_name}-database"
  ipv4   = var.database_subnet_cidr
}

# ==================================================
# Private Subnet - Internal Services
# ==================================================
# For future internal services, monitoring, etc.

resource "linode_vpc_subnet" "internal" {
  vpc_id = linode_vpc.main.id
  label  = "${var.vpc_name}-internal"
  ipv4   = var.internal_subnet_cidr
}
