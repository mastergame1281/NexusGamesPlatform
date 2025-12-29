# infrastructure/terraform/layers/layer2-compute/environments/production.tfvars
environment  = "production"
location           = "centralindia"
project_name = "nexusgames"

# AKS Automatic - fully managed node provisioning
aks_sku_tier           = "Automatic"
enable_private_cluster = true  # Private API server for production security

# ACR - Premium for production (geo-replication, private endpoints)
acr_sku                     = "Premium"
enable_acr_private_endpoint = false  # Can enable for enhanced security

is_production = true

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
