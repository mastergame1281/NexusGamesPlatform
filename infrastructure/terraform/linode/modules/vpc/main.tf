# ==================================================
# Linode VPC for NexusGames Platform
# ==================================================

resource "linode_vpc" "main" {
  label       = var.vpc_name
  region      = var.region
  description = "VPC for NexusGames ${var.environment} environment"
}

# Subnet for Kubernetes nodes
resource "linode_vpc_subnet" "k8s" {
  vpc_id = linode_vpc.main.id
  label  = "${var.vpc_name}-k8s-subnet"
  ipv4   = var.k8s_subnet_cidr
}

# Subnet for Database
resource "linode_vpc_subnet" "database" {
  vpc_id = linode_vpc.main.id
  label  = "${var.vpc_name}-db-subnet"
  ipv4   = var.db_subnet_cidr
}
