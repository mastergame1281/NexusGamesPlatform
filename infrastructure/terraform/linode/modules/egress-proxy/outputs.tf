output "static_ip" {
  description = "Public IP of the egress proxy - WHITELIST THIS WITH GSC"
  value       = tolist(linode_instance.egress_proxy.ipv4)[0]
}

output "proxy_endpoint" {
  description = "HTTP proxy endpoint for applications (use private IP)"
  value       = "http://${linode_instance.egress_proxy.private_ip_address}:8888"
}

output "instance_id" {
  description = "Linode instance ID"
  value       = linode_instance.egress_proxy.id
}

output "private_ip" {
  description = "Private IP of the proxy instance"
  value       = linode_instance.egress_proxy.private_ip_address
}
