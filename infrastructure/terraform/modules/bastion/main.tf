# ==============================================================================
# Azure Bastion Module - Main Configuration
# ==============================================================================
# Provides secure RDP/SSH access to Azure VMs without exposing public IPs
#
# Key Features:
# - Pay-per-use model (~$0.19/hr when used)
# - Native client support (SSH/RDP tunneling) for cost optimization
# - Production-only deployment (not staging)
# - Integrated with AzureBastionSubnet from networking module
#
# Cost Optimization:
# - Basic SKU: Fixed ~$5/day + data transfer
# - Standard SKU with tunneling: Pay-per-use when used
# - Developer SKU (future): Cheaper option for dev/test
# ==============================================================================

# ------------------------------------------------------------------------------
# Public IP for Azure Bastion
# ------------------------------------------------------------------------------
# Standard SKU Static IP required for Azure Bastion
# This IP is used for inbound connections from the internet

resource "azurerm_public_ip" "bastion" {
  count               = var.enabled ? 1 : 0
  name                = "${var.project_name}-${var.environment}-bastion-pip"
  location            = var.location
  resource_group_name = var.resource_group_name
  allocation_method   = var.public_ip_allocation_method # Must be Static
  sku                 = var.public_ip_sku                 # Must be Standard
  zones               = ["1", "2", "3"]                   # Zone-redundant for high availability

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-bastion-pip"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Azure Bastion Public IP"
    }
  )
}

# ------------------------------------------------------------------------------
# Azure Bastion Host
# ------------------------------------------------------------------------------
# Managed service for secure RDP/SSH access to VMs
# No need to expose VMs with public IPs or open ports 22/3389 to internet
#
# SKU Comparison:
# - Basic:
#   * Fixed cost (~$140/month)
#   * Portal-based access only
#   * No native client support
# - Standard:
#   * Supports native client (az network bastion tunnel)
#   * Pay-per-use with tunneling enabled
#   * Copy/paste, file transfer features
#   * IP-based connections
# - Developer (not yet GA):
#   * Lower cost for dev/test
#   * Limited features

resource "azurerm_bastion_host" "main" {
  count               = var.enabled ? 1 : 0
  name                = "${var.project_name}-${var.environment}-bastion"
  location            = var.location
  resource_group_name = var.resource_group_name
  sku                 = var.sku

  # Scale units only apply to Standard SKU
  # Each unit supports ~20 concurrent connections
  scale_units = var.sku == "Standard" ? var.scale_units : null

  # IP configuration - connects Bastion to the AzureBastionSubnet
  ip_configuration {
    name                 = "bastion-ip-config"
    subnet_id            = var.subnet_id
    public_ip_address_id = azurerm_public_ip.bastion[0].id
  }

  # Feature flags - Standard SKU only
  # Basic SKU ignores these settings
  copy_paste_enabled     = var.sku == "Standard" ? var.copy_paste_enabled : null
  file_copy_enabled      = var.sku == "Standard" ? var.file_copy_enabled : null
  ip_connect_enabled     = var.sku == "Standard" ? var.ip_connect_enabled : null
  shareable_link_enabled = var.sku == "Standard" ? var.shareable_link_enabled : null

  # Native client support (tunneling) - CRITICAL for pay-per-use
  # Enables: az network bastion tunnel --name <bastion> --resource-group <rg> \
  #          --target-resource-id <vm-id> --resource-port 22 --port 2222
  # This allows SSH/RDP through Azure CLI instead of portal
  # Pay-per-use only works when tunneling is enabled
  tunneling_enabled = var.sku == "Standard" ? var.tunneling_enabled : null

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-bastion"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Secure VM Access"
      CostModel   = var.sku == "Standard" && var.tunneling_enabled ? "Pay-per-use" : "Fixed"
    }
  )
}

# ------------------------------------------------------------------------------
# Diagnostic Settings
# ------------------------------------------------------------------------------
# Monitor Bastion access logs and performance metrics
# Logs include: successful/failed connections, user sessions, data transfer

resource "azurerm_monitor_diagnostic_setting" "bastion" {
  count                      = var.enabled && var.enable_diagnostic_logs && var.log_analytics_workspace_id != null ? 1 : 0
  name                       = "${var.project_name}-${var.environment}-bastion-diagnostics"
  target_resource_id         = azurerm_bastion_host.main[0].id
  log_analytics_workspace_id = var.log_analytics_workspace_id

  # Bastion access logs
  enabled_log {
    category = "BastionAuditLogs"

    retention_policy {
      enabled = true
      days    = var.diagnostic_logs_retention_days
    }
  }

  # Bastion performance metrics
  metric {
    category = "AllMetrics"
    enabled  = true

    retention_policy {
      enabled = true
      days    = var.diagnostic_logs_retention_days
    }
  }
}

# ------------------------------------------------------------------------------
# Outputs
# ------------------------------------------------------------------------------
# Note: Outputs are in outputs.tf for better organization
