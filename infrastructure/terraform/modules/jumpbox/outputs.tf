# ==============================================================================
# Jump Box Outputs
# ==============================================================================

output "vm_id" {
  description = "Jump Box VM ID"
  value       = var.enabled ? azurerm_linux_virtual_machine.jumpbox[0].id : null
}

output "private_ip" {
  description = "Jump Box private IP address"
  value       = var.enabled ? azurerm_network_interface.jumpbox[0].private_ip_address : null
}

output "public_ip" {
  description = "Jump Box public IP address"
  value       = var.enabled && var.enable_public_ip ? azurerm_public_ip.jumpbox[0].ip_address : null
}

output "admin_username" {
  description = "Admin username for SSH"
  value       = var.enabled ? var.admin_username : null
}

output "ssh_command" {
  description = "SSH command to connect"
  value       = var.enabled && var.enable_public_ip ? "ssh ${var.admin_username}@${azurerm_public_ip.jumpbox[0].ip_address}" : null
}
