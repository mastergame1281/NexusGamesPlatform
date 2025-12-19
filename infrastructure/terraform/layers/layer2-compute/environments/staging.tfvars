# infrastructure/terraform/layers/layer2-compute/environments/staging.tfvars
environment  = "staging"
location     = "westus2"
project_name = "nexusgames"

# AKS - Cost-optimized for staging
aks_kubernetes_version  = "1.32"
aks_system_node_count   = 1
aks_system_node_vm_size = "Standard_B2als_v2"
aks_user_node_min_count = 1
aks_user_node_max_count = 3
aks_user_node_vm_size   = "Standard_B4als_v2"
aks_sku_tier            = "Free"
enable_private_cluster  = false

# ACR - Basic tier for staging
acr_sku                     = "Basic"
enable_acr_private_endpoint = false

is_production = false

tags = {
  Environment = "staging"
  CostCenter  = "development"
}
