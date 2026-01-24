# ==================================================
# VPC Module Outputs
# ==================================================

output "vpc_id" {
  description = "ID of the VPC"
  value       = linode_vpc.main.id
}

output "k8s_subnet_id" {
  description = "ID of the Kubernetes subnet"
  value       = linode_vpc_subnet.k8s.id
}

output "db_subnet_id" {
  description = "ID of the Database subnet"
  value       = linode_vpc_subnet.database.id
}

output "k8s_subnet_cidr" {
  description = "CIDR of the Kubernetes subnet"
  value       = linode_vpc_subnet.k8s.ipv4
}

output "db_subnet_cidr" {
  description = "CIDR of the Database subnet"
  value       = linode_vpc_subnet.database.ipv4
}
