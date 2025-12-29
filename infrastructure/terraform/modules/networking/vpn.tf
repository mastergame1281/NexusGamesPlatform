# ==============================================================================
# Azure VPN Gateway for Private AKS Access
# ==============================================================================
# Basic SKU VPN Gateway with Point-to-Site configuration
# Enables secure access to private AKS cluster for developers
# ==============================================================================

# ------------------------------------------------------------------------------
# Gateway Subnet (required - must be named "GatewaySubnet")
# ------------------------------------------------------------------------------

resource "azurerm_subnet" "gateway" {
  count                = var.enable_vpn_gateway ? 1 : 0
  name                 = "GatewaySubnet"
  resource_group_name  = var.resource_group_name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [var.gateway_subnet_cidr]
}

# ------------------------------------------------------------------------------
# VPN Gateway Public IP
# ------------------------------------------------------------------------------

resource "azurerm_public_ip" "vpn" {
  count               = var.enable_vpn_gateway ? 1 : 0
  name                = "${var.project_name}-${var.environment}-vpn-pip"
  location            = var.location
  resource_group_name = var.resource_group_name
  allocation_method   = "Static"
  sku                 = "Standard"

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-vpn-pip"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "VPN Gateway"
    }
  )
}

# ------------------------------------------------------------------------------
# VPN Gateway (Basic SKU for cost optimization)
# ------------------------------------------------------------------------------

resource "azurerm_virtual_network_gateway" "main" {
  count               = var.enable_vpn_gateway ? 1 : 0
  name                = "${var.project_name}-${var.environment}-vpn-gw"
  location            = var.location
  resource_group_name = var.resource_group_name

  type     = "Vpn"
  vpn_type = "RouteBased"
  sku      = var.vpn_gateway_sku

  active_active = false
  enable_bgp    = false

  ip_configuration {
    name                          = "vnetGatewayConfig"
    public_ip_address_id          = azurerm_public_ip.vpn[0].id
    private_ip_address_allocation = "Dynamic"
    subnet_id                     = azurerm_subnet.gateway[0].id
  }

  # Point-to-Site VPN Configuration
  vpn_client_configuration {
    address_space        = var.vpn_client_address_space
    vpn_client_protocols = ["OpenVPN", "IkeV2"]

    # Azure AD Authentication (recommended for enterprise)
    dynamic "root_certificate" {
      for_each = var.vpn_root_certificate_name != null ? [1] : []
      content {
        name             = var.vpn_root_certificate_name
        public_cert_data = var.vpn_root_certificate_data
      }
    }
  }

  tags = merge(
    var.tags,
    {
      Name        = "${var.project_name}-${var.environment}-vpn-gw"
      Environment = var.environment
      ManagedBy   = "Terraform"
      Purpose     = "Private AKS Access"
    }
  )

  # VPN Gateway takes 30-45 minutes to provision
  timeouts {
    create = "60m"
    update = "60m"
    delete = "60m"
  }
}
