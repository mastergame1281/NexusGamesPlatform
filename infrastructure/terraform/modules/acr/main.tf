# Azure Container Registry Module
# Provides Docker container image storage for NexusGames Platform
# Supports Basic SKU for staging and Premium SKU for production with zone redundancy

terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
}

# Container Registry resource
resource "azurerm_container_registry" "main" {
  name                = "${replace(var.name_prefix, "-", "")}acr"
  resource_group_name = var.resource_group_name
  location            = var.location

  # SKU Configuration
  # Basic: For staging/development (low cost, basic features)
  # Premium: For production (zone redundancy, private endpoints, geo-replication support)
  sku = var.sku

  # Admin User Configuration
  # Enabled in staging for local development convenience
  # Disabled in production - use Azure AD authentication instead
  admin_enabled = var.enable_admin

  # Zone Redundancy (Premium SKU only)
  # Provides high availability within a region
  zone_redundancy_enabled = var.sku == "Premium" ? true : false

  # Network Access Control
  # Production: Deny by default, access via private endpoint
  # Staging: Allow public access for easier development
  public_network_access_enabled = !var.enable_private_endpoint

  # Disable geo-replication for cost optimization
  # Can be enabled later if multi-region deployment is required
  georeplications = []

  tags = var.tags
}

# Private Endpoint for Production
# Provides secure, private connectivity to ACR over Azure backbone
resource "azurerm_private_endpoint" "acr" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-acr-pe"
  location            = var.location
  resource_group_name = var.resource_group_name
  subnet_id           = var.subnet_id

  private_service_connection {
    name                           = "${var.name_prefix}-acr-psc"
    private_connection_resource_id = azurerm_container_registry.main.id
    subresource_names              = ["registry"]
    is_manual_connection           = false
  }

  tags = var.tags
}

# Private DNS Zone Group for Private Endpoint
# Automatically registers private endpoint in DNS for seamless resolution
resource "azurerm_private_dns_zone_group" "acr" {
  count               = var.enable_private_endpoint ? 1 : 0
  name                = "${var.name_prefix}-acr-dns-group"
  private_endpoint_id = azurerm_private_endpoint.acr[0].id

  private_dns_zone_ids = [var.private_dns_zone_id]
}
