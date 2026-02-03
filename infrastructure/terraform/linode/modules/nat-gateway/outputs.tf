output "public_ip" {
  description = "Public static IP of the NAT Gateway"
  value       = linode_instance.nat_gateway.ip_address
}

output "reserved_ip" {
  description = "Reserved (static) IP address"
  value       = linode_instance_ip.nat_static_ip.address
}

output "private_ip" {
  description = "Private IP of the NAT Gateway"
  value       = linode_instance.nat_gateway.private_ip_address
}

output "instance_id" {
  description = "Linode instance ID of the NAT Gateway"
  value       = linode_instance.nat_gateway.id
}

output "label" {
  description = "Label of the NAT Gateway instance"
  value       = linode_instance.nat_gateway.label
}
