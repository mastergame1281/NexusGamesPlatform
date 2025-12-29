# infrastructure/terraform/layers/layer0-foundation/environments/production.tfvars
environment        = "production"
location           = "centralindia"
project_name       = "nexusgames"
vnet_address_space = "10.1.0.0/16"

# Production: Enable private endpoints for security
enable_key_vault_private_endpoint = true

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
