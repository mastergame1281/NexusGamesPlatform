# infrastructure/terraform/layers/layer2-compute/main.tf
locals {
  env_short       = var.environment == "production" ? "prod" : var.environment
  resource_prefix = "${var.project_name}-${local.env_short}"
  foundation      = data.terraform_remote_state.foundation.outputs
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "compute"
  })
}

# Azure Container Registry
module "acr" {
  source = "../../modules/acr"

  name_prefix             = local.resource_prefix
  resource_group_name     = local.foundation.resource_group_name
  location                = var.location
  sku                     = var.acr_sku
  enable_private_endpoint = var.enable_acr_private_endpoint
  subnet_id               = var.enable_acr_private_endpoint ? local.foundation.private_endpoints_subnet_id : null
  private_dns_zone_id     = var.enable_acr_private_endpoint ? local.foundation.private_dns_zone_acr_id : null
  enable_admin            = !var.is_production  # Enable admin only for non-prod
  tags                    = local.common_tags
}

# Azure Kubernetes Service
module "aks" {
  source = "../../modules/aks"

  name_prefix         = local.resource_prefix
  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  environment         = var.environment
  kubernetes_version  = var.aks_kubernetes_version
  sku_tier            = var.aks_sku_tier

  # Networking
  vnet_subnet_id         = local.foundation.aks_subnet_id
  enable_private_cluster = var.enable_private_cluster
  service_cidr           = local.foundation.aks_service_cidr
  dns_service_ip         = local.foundation.aks_dns_service_ip

  # System node pool
  system_node_count   = var.aks_system_node_count
  system_node_vm_size = var.aks_system_node_vm_size

  # User node pool
  user_node_pool_enabled = true
  user_node_min_count    = var.aks_user_node_min_count
  user_node_max_count    = var.aks_user_node_max_count
  user_node_vm_size      = var.aks_user_node_vm_size

  # Security and RBAC
  enable_azure_rbac      = true
  enable_aad_integration = true
  enable_azure_policy    = var.is_production
  enable_defender        = var.enable_defender

  # Workload identity for pod identity
  enable_workload_identity = true
  enable_oidc_issuer       = true

  # Key Vault secrets provider (not available in all regions)
  enable_key_vault_secrets_provider = var.enable_key_vault_secrets_provider

  # Role assignments
  enable_role_assignments = var.enable_aks_role_assignments

  tags = local.common_tags
}

# Grant AKS ACR pull access
resource "azurerm_role_assignment" "aks_acr_pull" {
  count = var.enable_aks_role_assignments ? 1 : 0

  scope                = module.acr.acr_id
  role_definition_name = "AcrPull"
  principal_id         = module.aks.kubelet_identity_object_id

  skip_service_principal_aad_check = true
}

# Jump Box VM for private AKS access and DevOps agent
module "jumpbox" {
  source = "../../modules/jumpbox"

  enabled             = var.enable_jumpbox
  name_prefix         = local.resource_prefix
  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  subnet_id           = local.foundation.aks_subnet_id
  vm_size             = var.jumpbox_vm_size
  admin_username      = var.jumpbox_admin_username
  ssh_public_key      = var.jumpbox_ssh_public_key
  enable_public_ip    = var.jumpbox_enable_public_ip
  enable_auto_shutdown = var.jumpbox_enable_auto_shutdown
  auto_shutdown_time  = var.jumpbox_auto_shutdown_time
  timezone            = "India Standard Time"
  tags                = local.common_tags
}
