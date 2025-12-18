# infrastructure/terraform/layers/layer0-foundation/environments/staging.tfvars
environment        = "staging"
location           = "eastus"
project_name       = "nexusgames"
vnet_address_space = ["10.0.0.0/16"]

# Staging: Basic Key Vault without private endpoints
enable_key_vault_private_endpoint = false

tags = {
  Environment = "staging"
  CostCenter  = "development"
}
