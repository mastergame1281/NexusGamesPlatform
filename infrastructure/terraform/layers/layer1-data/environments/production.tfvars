# infrastructure/terraform/layers/layer1-data/environments/production.tfvars
environment  = "production"
location           = "centralindia"
project_name = "nexusgames"

# PostgreSQL - Production-grade sizing
postgres_sku_name       = "GP_Standard_D2s_v3"
postgres_storage_mb     = 65536
postgres_admin_username = "pgadmin"

# Storage - Zone-redundant for production
storage_account_tier             = "Standard"
storage_account_replication_type = "ZRS"

tags = {
  Environment = "production"
  CostCenter  = "production"
  Criticality = "high"
}
