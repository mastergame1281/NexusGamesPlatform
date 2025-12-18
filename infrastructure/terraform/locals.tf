# Local Values and Computed Variables
# Environment-specific naming conventions and common configurations

locals {
  # Environment configuration
  environment = var.environment
  location    = var.location

  # Naming conventions following Azure best practices
  # Format: {project}-{environment}-{resource_type}-{region_code}
  naming_prefix = "nexusgames-${var.environment}"

  # Region codes for naming (shortened Azure region names)
  region_codes = {
    "eastus"        = "eus"
    "eastus2"       = "eus2"
    "westus"        = "wus"
    "westus2"       = "wus2"
    "centralus"     = "cus"
    "southcentralus" = "scus"
    "northeurope"   = "neu"
    "westeurope"    = "weu"
    "southeastasia" = "sea"
    "eastasia"      = "ea"
    "japaneast"     = "jpe"
    "japanwest"     = "jpw"
  }

  region_code = lookup(local.region_codes, var.location, "unk")

  # Resource naming with region code
  resource_prefix = "${local.naming_prefix}-${local.region_code}"

  # Common tags applied to all resources
  # Merged with var.tags for resource-specific customization
  common_tags = merge(
    {
      project      = "nexusgames"
      environment  = var.environment
      managed_by   = "terraform"
      platform     = "azure"
      deployed_by  = "nexusgames-platform-team"
      cost_center  = "engineering"
      created_date = formatdate("YYYY-MM-DD", timestamp())
    },
    var.tags
  )

  # Environment-specific configuration
  is_production = var.environment == "production"
  is_staging    = var.environment == "staging"

  # AKS configuration based on environment
  aks_config = {
    staging = {
      node_count          = 3
      min_count           = 2
      max_count           = 10
      vm_size             = "Standard_D4s_v3"
      max_pods            = 110
      availability_zones  = ["1", "2"]
      enable_auto_scaling = true
    }
    production = {
      node_count          = 5
      min_count           = 3
      max_count           = 20
      vm_size             = "Standard_D8s_v3"
      max_pods            = 110
      availability_zones  = ["1", "2", "3"]
      enable_auto_scaling = true
    }
  }

  current_aks_config = local.aks_config[var.environment]

  # Database configuration based on environment
  postgres_config = {
    staging = {
      sku_name                     = "GP_Standard_D4s_v3"
      storage_mb                   = 131072  # 128 GB
      backup_retention_days        = 7
      geo_redundant_backup_enabled = false
      high_availability_mode       = "Disabled"
    }
    production = {
      sku_name                     = "GP_Standard_D8s_v3"
      storage_mb                   = 524288  # 512 GB
      backup_retention_days        = 30
      geo_redundant_backup_enabled = true
      high_availability_mode       = "ZoneRedundant"
    }
  }

  current_postgres_config = local.postgres_config[var.environment]

  # Redis cache configuration based on environment
  redis_config = {
    staging = {
      capacity = 1
      family   = "C"
      sku_name = "Standard"
    }
    production = {
      capacity = 2
      family   = "P"
      sku_name = "Premium"
    }
  }

  current_redis_config = local.redis_config[var.environment]

  # Network configuration
  vnet_address_space = {
    staging    = ["10.1.0.0/16"]
    production = ["10.0.0.0/16"]
  }

  current_vnet_address_space = local.vnet_address_space[var.environment]

  # Subnet CIDR blocks
  subnet_cidrs = {
    aks_nodes    = local.is_production ? "10.0.1.0/24" : "10.1.1.0/24"
    aks_pods     = local.is_production ? "10.0.16.0/20" : "10.1.16.0/20"
    database     = local.is_production ? "10.0.2.0/24" : "10.1.2.0/24"
    cache        = local.is_production ? "10.0.3.0/24" : "10.1.3.0/24"
    appgw        = local.is_production ? "10.0.4.0/24" : "10.1.4.0/24"
    private_link = local.is_production ? "10.0.5.0/24" : "10.1.5.0/24"
  }

  # Key Vault configuration
  key_vault_name = "${local.resource_prefix}-kv"

  # Storage account names (must be globally unique, alphanumeric only)
  storage_account_name = replace("${local.naming_prefix}${local.region_code}sa", "-", "")

  # Log Analytics workspace
  log_analytics_name = "${local.resource_prefix}-law"

  # Container Registry
  acr_name = replace("${local.naming_prefix}${local.region_code}acr", "-", "")

  # Application Insights
  app_insights_name = "${local.resource_prefix}-ai"
}
