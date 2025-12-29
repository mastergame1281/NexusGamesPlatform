# infrastructure/terraform/layers/layer0-foundation/main.tf
locals {
  resource_prefix = "${var.project_name}-${var.environment}"
  env_short       = var.environment == "production" ? "prod" : var.environment
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "foundation"
  })
}

# Resource Group
resource "azurerm_resource_group" "main" {
  name     = "${local.resource_prefix}-rg"
  location = var.location
  tags     = local.common_tags
}

# Networking module
module "networking" {
  source = "../../modules/networking"

  resource_group_name  = azurerm_resource_group.main.name
  location             = azurerm_resource_group.main.location
  environment          = var.environment
  project_name         = var.project_name
  vnet_address_space   = var.vnet_address_space
  is_production        = var.is_production
  enable_jumpbox_ssh   = var.enable_jumpbox_ssh
  tags                 = local.common_tags

  # Subnet CIDRs
  public_lb_subnet_cidr         = var.public_lb_subnet_cidr
  aks_subnet_cidr               = var.aks_subnet_cidr
  database_subnet_cidr          = var.database_subnet_cidr
  private_endpoints_subnet_cidr = var.private_endpoints_subnet_cidr
  bastion_subnet_cidr           = var.bastion_subnet_cidr

  # VPN Gateway for private AKS access
  enable_vpn_gateway   = var.enable_vpn_gateway
  gateway_subnet_cidr  = var.gateway_subnet_cidr
  vpn_gateway_sku      = var.vpn_gateway_sku
}

# Key Vault module
module "key_vault" {
  source = "../../modules/key-vault"

  name_prefix             = "${var.project_name}-${local.env_short}2"
  resource_group_name     = azurerm_resource_group.main.name
  location                = azurerm_resource_group.main.location
  enable_private_endpoint = var.enable_private_endpoint
  subnet_id               = var.is_production ? module.networking.private_endpoints_subnet_id : null
  private_dns_zone_id     = var.is_production ? module.networking.private_dns_zone_keyvault_id : null
  enable_purge_protection = var.is_production
  soft_delete_days        = var.is_production ? 90 : 7
  tags                    = local.common_tags

  # Role assignment done manually via Azure Portal (SP lacks permission to create)
  create_role_assignment = false
}

# Current client (pipeline service principal)
data "azurerm_client_config" "current" {}

# Grant pipeline SP "User Access Administrator" on Key Vault
# This allows layer2-compute to create role assignments for workload identities
# NOTE: Set create_pipeline_role_assignment=false in tfvars if role already exists
resource "azurerm_role_assignment" "pipeline_keyvault_admin" {
  count = try(var.create_pipeline_role_assignment, false) ? 1 : 0

  scope                            = module.key_vault.vault_id
  role_definition_name             = "User Access Administrator"
  principal_id                     = data.azurerm_client_config.current.object_id
  skip_service_principal_aad_check = true
}
