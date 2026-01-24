# ==================================================
# VPC Module Outputs
# ==================================================

output "vpc_id" {
  description = "ID of the VPC"
  value       = linode_vpc.main.id
}

# ==================================================
# Subnet IDs
# ==================================================

output "public_lb_subnet_id" {
  description = "ID of the Public Load Balancer subnet"
  value       = linode_vpc_subnet.public_lb.id
}

output "k8s_nodes_subnet_id" {
  description = "ID of the Kubernetes nodes subnet"
  value       = linode_vpc_subnet.k8s_nodes.id
}

output "database_subnet_id" {
  description = "ID of the Database subnet"
  value       = linode_vpc_subnet.database.id
}

output "internal_subnet_id" {
  description = "ID of the Internal services subnet"
  value       = linode_vpc_subnet.internal.id
}

# ==================================================
# Subnet CIDRs
# ==================================================

output "public_lb_subnet_cidr" {
  description = "CIDR of the Public Load Balancer subnet"
  value       = linode_vpc_subnet.public_lb.ipv4
}

output "k8s_nodes_subnet_cidr" {
  description = "CIDR of the Kubernetes nodes subnet"
  value       = linode_vpc_subnet.k8s_nodes.ipv4
}

output "database_subnet_cidr" {
  description = "CIDR of the Database subnet"
  value       = linode_vpc_subnet.database.ipv4
}

output "internal_subnet_cidr" {
  description = "CIDR of the Internal services subnet"
  value       = linode_vpc_subnet.internal.ipv4
}

# ==================================================
# All Subnet IDs (for firewall rules)
# ==================================================

output "all_subnet_ids" {
  description = "All subnet IDs in the VPC"
  value = [
    linode_vpc_subnet.public_lb.id,
    linode_vpc_subnet.k8s_nodes.id,
    linode_vpc_subnet.database.id,
    linode_vpc_subnet.internal.id,
  ]
}

output "private_subnet_ids" {
  description = "Private subnet IDs (excludes public LB)"
  value = [
    linode_vpc_subnet.k8s_nodes.id,
    linode_vpc_subnet.database.id,
    linode_vpc_subnet.internal.id,
  ]
}
