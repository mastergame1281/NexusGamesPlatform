output "firewall_id" {
  description = "ID of the firewall"
  value       = linode_firewall.main.id
}

output "firewall_status" {
  description = "Status of the firewall"
  value       = linode_firewall.main.status
}
