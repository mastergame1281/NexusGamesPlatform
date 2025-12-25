# ==============================================================================
# Azure Bastion Module - Outputs
# ==============================================================================
# Outputs for consumption by other modules and documentation
# ==============================================================================

# ------------------------------------------------------------------------------
# Bastion Host Outputs
# ------------------------------------------------------------------------------

output "bastion_id" {
  description = "The ID of the Azure Bastion host"
  value       = var.enabled ? azurerm_bastion_host.main[0].id : null
}

output "bastion_name" {
  description = "The name of the Azure Bastion host"
  value       = var.enabled ? azurerm_bastion_host.main[0].name : null
}

output "bastion_dns_name" {
  description = "The DNS name of the Azure Bastion host"
  value       = var.enabled ? azurerm_bastion_host.main[0].dns_name : null
}

output "bastion_sku" {
  description = "The SKU of the Azure Bastion host"
  value       = var.enabled ? azurerm_bastion_host.main[0].sku : null
}

output "bastion_scale_units" {
  description = "The number of scale units for the Azure Bastion host"
  value       = var.enabled && var.sku == "Standard" ? azurerm_bastion_host.main[0].scale_units : null
}

# ------------------------------------------------------------------------------
# Public IP Outputs
# ------------------------------------------------------------------------------

output "bastion_public_ip_id" {
  description = "The ID of the Bastion public IP address"
  value       = var.enabled ? azurerm_public_ip.bastion[0].id : null
}

output "bastion_public_ip_address" {
  description = "The public IP address assigned to Azure Bastion"
  value       = var.enabled ? azurerm_public_ip.bastion[0].ip_address : null
}

output "bastion_public_ip_fqdn" {
  description = "The FQDN of the Bastion public IP (if configured)"
  value       = var.enabled ? azurerm_public_ip.bastion[0].fqdn : null
}

# ------------------------------------------------------------------------------
# Feature Status Outputs
# ------------------------------------------------------------------------------

output "bastion_features" {
  description = "Enabled features for Azure Bastion (Standard SKU only)"
  value = var.enabled && var.sku == "Standard" ? {
    copy_paste_enabled     = var.copy_paste_enabled
    file_copy_enabled      = var.file_copy_enabled
    ip_connect_enabled     = var.ip_connect_enabled
    shareable_link_enabled = var.shareable_link_enabled
    tunneling_enabled      = var.tunneling_enabled
  } : null
}

# ------------------------------------------------------------------------------
# Connection Information
# ------------------------------------------------------------------------------

output "bastion_connection_info" {
  description = "Connection information and usage instructions for Azure Bastion"
  value = var.enabled ? {
    dns_name       = azurerm_bastion_host.main[0].dns_name
    public_ip      = azurerm_public_ip.bastion[0].ip_address
    sku            = var.sku
    cost_model     = var.sku == "Standard" && var.tunneling_enabled ? "pay-per-use" : "fixed"
    portal_access  = "https://portal.azure.com - Navigate to VM and click 'Connect' -> 'Bastion'"
    cli_tunnel_ssh = var.sku == "Standard" && var.tunneling_enabled ? "az network bastion tunnel --name ${azurerm_bastion_host.main[0].name} --resource-group ${var.resource_group_name} --target-resource-id <vm-id> --resource-port 22 --port 2222" : "Not available (requires Standard SKU with tunneling)"
    cli_tunnel_rdp = var.sku == "Standard" && var.tunneling_enabled ? "az network bastion tunnel --name ${azurerm_bastion_host.main[0].name} --resource-group ${var.resource_group_name} --target-resource-id <vm-id> --resource-port 3389 --port 3389" : "Not available (requires Standard SKU with tunneling)"
  } : null
}

# ------------------------------------------------------------------------------
# Deployment Status
# ------------------------------------------------------------------------------

output "bastion_enabled" {
  description = "Whether Azure Bastion is enabled and deployed"
  value       = var.enabled
}

output "deployment_summary" {
  description = "Summary of Bastion deployment configuration"
  value = var.enabled ? {
    environment     = var.environment
    location        = var.location
    sku             = var.sku
    tunneling       = var.sku == "Standard" ? var.tunneling_enabled : false
    cost_estimate   = var.sku == "Standard" && var.tunneling_enabled ? "~$0.19/hr when used" : "~$140/month fixed"
    high_availability = "Zone-redundant (zones 1, 2, 3)"
  } : {
    environment = var.environment
    status      = "disabled"
    reason      = "Bastion only deployed in production environment"
  }
}

# ------------------------------------------------------------------------------
# Cost Optimization Notes
# ------------------------------------------------------------------------------

output "cost_optimization_notes" {
  description = "Cost optimization recommendations for Azure Bastion"
  value = var.enabled ? {
    current_configuration = var.sku == "Standard" && var.tunneling_enabled ? "Optimized - Pay-per-use enabled" : "Fixed cost - Consider enabling tunneling on Standard SKU"
    recommendations = var.sku == "Basic" ? [
      "Consider upgrading to Standard SKU with tunneling enabled for pay-per-use pricing",
      "Use native client (Azure CLI) instead of portal for cost savings",
      "Monitor usage patterns to determine if upgrade is cost-effective"
    ] : var.tunneling_enabled ? [
      "Already optimized with pay-per-use model",
      "Use 'az network bastion tunnel' command for connections",
      "Monitor concurrent connections to optimize scale_units"
    ] : [
      "Enable tunneling to switch to pay-per-use pricing",
      "Current configuration: Fixed cost ~$140/month",
      "Pay-per-use: Only ~$0.19/hr when actively used"
    ]
  } : {
    status = "Bastion not deployed - no cost incurred"
  }
}
