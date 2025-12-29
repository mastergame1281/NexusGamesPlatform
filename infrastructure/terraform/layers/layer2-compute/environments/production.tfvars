# infrastructure/terraform/layers/layer2-compute/environments/production.tfvars
environment  = "production"
location           = "centralindia"
project_name = "nexusgames"

# AKS - Production-grade configuration
aks_kubernetes_version  = "1.32"
aks_system_node_count   = 2
aks_system_node_vm_size = "Standard_D4s_v3"
aks_user_node_min_count = 2
aks_user_node_max_count = 10
aks_user_node_vm_size   = "Standard_D4s_v3"
aks_sku_tier            = "Standard"
enable_private_cluster  = false  # Can enable for enhanced security

# ACR - Premium for production (geo-replication, private endpoints)
acr_sku                     = "Premium"
enable_acr_private_endpoint = false  # Can enable for enhanced security

is_production = true

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
