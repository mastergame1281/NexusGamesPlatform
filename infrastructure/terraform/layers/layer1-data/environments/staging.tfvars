# infrastructure/terraform/layers/layer1-data/environments/staging.tfvars
environment  = "staging"
location     = "westus2"
project_name = "nexusgames"

# PostgreSQL - Cost-optimized for staging
postgres_sku_name       = "B_Standard_B1ms"
postgres_storage_mb     = 32768
postgres_admin_username = "pgadmin"

# Storage - Basic tier
storage_account_tier             = "Standard"
storage_account_replication_type = "LRS"

tags = {
  Environment = "staging"
  CostCenter  = "development"
}
