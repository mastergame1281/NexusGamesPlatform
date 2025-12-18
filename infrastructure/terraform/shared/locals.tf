# Local Values for Shared Configuration
# Computed values and constants used across Terraform configurations

locals {
  # ============================================================================
  # Naming Conventions
  # ============================================================================

  # Standard naming prefix for all resources
  prefix = "nexusgames-${var.environment}"

  # Resource naming with consistent format
  resource_names = {
    # Resource Group
    resource_group = "${local.prefix}-rg"

    # Networking
    vnet                = "${local.prefix}-vnet"
    aks_subnet          = "${local.prefix}-aks-subnet"
    postgres_subnet     = "${local.prefix}-postgres-subnet"
    redis_subnet        = "${local.prefix}-redis-subnet"
    application_gateway = "${local.prefix}-appgw"
    nsg_aks             = "${local.prefix}-aks-nsg"
    nsg_postgres        = "${local.prefix}-postgres-nsg"
    nsg_redis           = "${local.prefix}-redis-nsg"

    # AKS
    aks_cluster         = "${local.prefix}-aks"
    aks_identity        = "${local.prefix}-aks-identity"
    aks_node_pool       = "${var.environment}pool"

    # Container Registry
    acr = replace("${local.prefix}acr", "-", "")  # ACR doesn't allow hyphens

    # Key Vault
    key_vault = "${local.prefix}-kv"

    # Storage
    storage_account = replace("${local.prefix}sa", "-", "")  # Storage accounts don't allow hyphens
    storage_container_backups = "backups"
    storage_container_logs    = "logs"

    # Databases
    postgres_server = "${local.prefix}-postgres"
    redis_cache     = "${local.prefix}-redis"

    # Monitoring
    log_analytics       = "${local.prefix}-logs"
    application_insights = "${local.prefix}-ai"
    action_group        = "${local.prefix}-alerts"

    # Security
    managed_identity = "${local.prefix}-identity"
  }

  # ============================================================================
  # Network Configuration
  # ============================================================================

  # CIDR blocks for network segmentation
  network_cidrs = {
    vnet            = "10.0.0.0/16"
    aks_subnet      = "10.0.0.0/20"      # 4096 IPs for pods and nodes
    postgres_subnet = "10.0.16.0/24"     # 256 IPs for database
    redis_subnet    = "10.0.17.0/24"     # 256 IPs for cache
    appgw_subnet    = "10.0.18.0/24"     # 256 IPs for application gateway
    bastion_subnet  = "10.0.19.0/27"     # 32 IPs for bastion
  }

  # Service endpoints for subnets
  service_endpoints = {
    aks      = ["Microsoft.Storage", "Microsoft.KeyVault", "Microsoft.ContainerRegistry"]
    postgres = ["Microsoft.Storage"]
    redis    = ["Microsoft.Storage"]
  }

  # ============================================================================
  # AKS Configuration
  # ============================================================================

  # AKS version and configuration
  aks_config = {
    # Kubernetes version (should be updated regularly)
    kubernetes_version = "1.28.3"

    # Network plugin (azure or kubenet)
    network_plugin = "azure"

    # Network policy (azure, calico, or cilium)
    network_policy = "azure"

    # Load balancer SKU
    load_balancer_sku = "standard"

    # DNS service IP (must be within service CIDR)
    dns_service_ip = "10.1.0.10"

    # Service CIDR (must not overlap with VNet)
    service_cidr = "10.1.0.0/16"

    # Docker bridge CIDR
    docker_bridge_cidr = "172.17.0.1/16"

    # Outbound type
    outbound_type = "loadBalancer"
  }

  # Node pool configurations by environment
  node_pool_config = {
    dev = {
      system = {
        vm_size   = "Standard_D4s_v5"
        min_count = 1
        max_count = 3
      }
      user = {
        vm_size   = "Standard_D8s_v5"
        min_count = 2
        max_count = 10
      }
    }
    staging = {
      system = {
        vm_size   = "Standard_D4s_v5"
        min_count = 2
        max_count = 5
      }
      user = {
        vm_size   = "Standard_D8s_v5"
        min_count = 3
        max_count = 15
      }
    }
    prod = {
      system = {
        vm_size   = "Standard_D8s_v5"
        min_count = 3
        max_count = 10
      }
      user = {
        vm_size   = "Standard_D16s_v5"
        min_count = 5
        max_count = 30
      }
    }
  }

  # ============================================================================
  # Database Configuration
  # ============================================================================

  # PostgreSQL configuration by environment
  postgres_config = {
    dev = {
      sku_name                     = "B_Standard_B1ms"  # Burstable tier for dev
      storage_mb                   = 32768              # 32 GB
      backup_retention_days        = 7
      geo_redundant_backup_enabled = false
      high_availability_enabled    = false
    }
    staging = {
      sku_name                     = "GP_Standard_D2s_v3"  # General Purpose
      storage_mb                   = 131072                 # 128 GB
      backup_retention_days        = 14
      geo_redundant_backup_enabled = true
      high_availability_enabled    = true
    }
    prod = {
      sku_name                     = "GP_Standard_D4s_v3"  # General Purpose
      storage_mb                   = 524288                 # 512 GB
      backup_retention_days        = 30
      geo_redundant_backup_enabled = true
      high_availability_enabled    = true
    }
  }

  # Redis configuration by environment
  redis_config = {
    dev = {
      sku_name  = "Basic"
      family    = "C"
      capacity  = 1
      rdb_backup_enabled = false
    }
    staging = {
      sku_name  = "Standard"
      family    = "C"
      capacity  = 2
      rdb_backup_enabled = true
    }
    prod = {
      sku_name  = "Premium"
      family    = "P"
      capacity  = 2
      rdb_backup_enabled = true
    }
  }

  # ============================================================================
  # Monitoring and Alerting
  # ============================================================================

  # Log Analytics retention by environment
  log_retention_config = {
    dev     = 30
    staging = 60
    prod    = 90
  }

  # Alert thresholds by environment
  alert_thresholds = {
    dev = {
      cpu_threshold    = 90
      memory_threshold = 90
      disk_threshold   = 85
    }
    staging = {
      cpu_threshold    = 85
      memory_threshold = 85
      disk_threshold   = 80
    }
    prod = {
      cpu_threshold    = 80
      memory_threshold = 80
      disk_threshold   = 75
    }
  }

  # ============================================================================
  # Security Configuration
  # ============================================================================

  # Allowed IP ranges for management access
  allowed_ip_ranges = [
    # Add your office/VPN IP ranges here
    # "1.2.3.4/32",
  ]

  # Key Vault access policies
  key_vault_permissions = {
    secrets = {
      get     = true
      list    = true
      set     = true
      delete  = false
      recover = true
      backup  = true
      restore = true
    }
    keys = {
      get     = true
      list    = true
      create  = true
      delete  = false
      recover = true
      backup  = true
      restore = true
    }
  }

  # ============================================================================
  # Feature Flags
  # ============================================================================

  # Enable/disable features by environment
  features = {
    dev = {
      enable_private_cluster       = false
      enable_pod_security_policy   = true
      enable_oidc_issuer          = true
      enable_workload_identity    = true
      enable_defender             = false
      enable_image_cleaner        = true
      enable_azure_policy         = false
    }
    staging = {
      enable_private_cluster       = true
      enable_pod_security_policy   = true
      enable_oidc_issuer          = true
      enable_workload_identity    = true
      enable_defender             = true
      enable_image_cleaner        = true
      enable_azure_policy         = true
    }
    prod = {
      enable_private_cluster       = true
      enable_pod_security_policy   = true
      enable_oidc_issuer          = true
      enable_workload_identity    = true
      enable_defender             = true
      enable_image_cleaner        = true
      enable_azure_policy         = true
    }
  }

  # ============================================================================
  # Computed Values
  # ============================================================================

  # Current environment's configuration
  current_node_pool_config = local.node_pool_config[var.environment]
  current_postgres_config  = local.postgres_config[var.environment]
  current_redis_config     = local.redis_config[var.environment]
  current_log_retention    = local.log_retention_config[var.environment]
  current_alert_thresholds = local.alert_thresholds[var.environment]
  current_features         = local.features[var.environment]

  # Environment-specific settings
  is_production = var.environment == "prod"
  is_dev        = var.environment == "dev"

  # Availability zones by environment
  availability_zones = local.is_production ? ["1", "2", "3"] : ["1"]
}
