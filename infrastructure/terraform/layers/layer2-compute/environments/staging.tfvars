# infrastructure/terraform/layers/layer2-compute/environments/staging.tfvars
environment  = "staging"
location     = "westus2"
project_name = "nexusgames"

# AKS - Cost-optimized for staging
aks_kubernetes_version  = "1.32"
aks_system_node_count   = 1
aks_system_node_vm_size = "Standard_D2s_v3"
aks_user_node_min_count = 1
aks_user_node_max_count = 2
aks_user_node_vm_size   = "Standard_D2s_v3"
aks_sku_tier            = "Free"
enable_private_cluster  = false

# ACR - Basic tier for staging
acr_sku                     = "Basic"
enable_acr_private_endpoint = false

is_production = false

# Disable features not supported in westus2 or requiring extra permissions
enable_key_vault_secrets_provider = false
enable_aks_role_assignments       = false

tags = {
  Environment = "staging"
  CostCenter  = "development"
}
