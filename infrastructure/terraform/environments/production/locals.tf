# Production Environment - Local Values
# Common configurations, naming conventions, and computed values

locals {
  # ============================================================================
  # NAMING CONVENTIONS
  # ============================================================================

  # Base naming prefix for all resources
  resource_prefix = "nexusgames-${var.environment}"

  # Resource-specific names
  resource_group_name         = "${local.resource_prefix}-rg"
  vnet_name                   = "${local.resource_prefix}-vnet"
  aks_cluster_name           = "${local.resource_prefix}-aks"
  acr_name                   = replace("${local.resource_prefix}acr", "-", "") # ACR names cannot contain hyphens
  key_vault_name             = "${local.resource_prefix}-kv"
  storage_account_name       = replace("${local.resource_prefix}sa", "-", "") # Storage names cannot contain hyphens
  log_analytics_name         = "${local.resource_prefix}-logs"
  postgresql_server_name     = "${local.resource_prefix}-psql"
  bastion_name               = "${local.resource_prefix}-bastion"

  # ============================================================================
  # COMMON TAGS
  # ============================================================================

  common_tags = merge(
    {
      Environment          = var.environment
      ManagedBy           = "Terraform"
      CostCenter          = var.cost_center
      DataClassification  = var.data_classification
      ComplianceFramework = join(",", var.compliance_frameworks)
      Project             = "NexusGames-Platform"
      Owner               = "Platform-Engineering"
      BusinessUnit        = "Gaming-Operations"
      DisasterRecovery    = "enabled"
      BackupPolicy        = "daily"
      MonitoringEnabled   = "true"
      SecurityLevel       = "high"
      # Compliance and audit tags
      PCICompliant        = "true"
      GDPRCompliant       = "true"
      DataResidency       = var.location
      # Cost optimization tags
      AutoShutdown        = "false" # Never auto-shutdown production
      CostOptimization    = "enabled"
      # Operational tags
      MaintenanceWindow   = "Sunday-02:00-06:00-UTC"
      SupportTier         = "24x7-critical"
      SLA                 = "99.95"
      # Deployment metadata
      TerraformWorkspace  = terraform.workspace
      LastModifiedBy      = "Terraform"
      DeploymentDate      = timestamp()
    },
    var.additional_tags
  )

  # ============================================================================
  # NETWORK CALCULATIONS
  # ============================================================================

  # Availability zones for high availability
  availability_zones = ["1", "2", "3"]

  # Network security groups
  nsg_rules = {
    # Allow HTTPS from internet (Kong API Gateway)
    allow_https = {
      name                       = "AllowHTTPS"
      priority                   = 100
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "443"
      source_address_prefix      = length(var.allowed_ip_ranges) > 0 ? null : "Internet"
      source_address_prefixes    = length(var.allowed_ip_ranges) > 0 ? var.allowed_ip_ranges : null
      destination_address_prefix = "*"
    }

    # Allow HTTP (redirect to HTTPS)
    allow_http = {
      name                       = "AllowHTTP"
      priority                   = 110
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "80"
      source_address_prefix      = length(var.allowed_ip_ranges) > 0 ? null : "Internet"
      source_address_prefixes    = length(var.allowed_ip_ranges) > 0 ? var.allowed_ip_ranges : null
      destination_address_prefix = "*"
    }

    # Allow HTTPS NodePort (ingress controller)
    allow_https_nodeport = {
      name                       = "AllowHTTPSNodePort"
      priority                   = 120
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "32286"
      source_address_prefix      = "Internet"
      destination_address_prefix = "*"
    }

    # Allow HTTP NodePort (for Let's Encrypt ACME challenge)
    allow_http_nodeport = {
      name                       = "AllowHTTPNodePort"
      priority                   = 130
      direction                  = "Inbound"
      access                     = "Allow"
      protocol                   = "Tcp"
      source_port_range          = "*"
      destination_port_range     = "31365"
      source_address_prefix      = "Internet"
      destination_address_prefix = "*"
    }

    # Deny all other inbound traffic (explicit deny)
    deny_all_inbound = {
      name                       = "DenyAllInbound"
      priority                   = 4096
      direction                  = "Inbound"
      access                     = "Deny"
      protocol                   = "*"
      source_port_range          = "*"
      destination_port_range     = "*"
      source_address_prefix      = "*"
      destination_address_prefix = "*"
    }
  }

  # ============================================================================
  # AKS CONFIGURATION
  # ============================================================================

  # Node pool configurations
  aks_node_pools = {
    system = {
      name                = "system"
      vm_size            = var.aks_node_vm_size
      node_count         = var.aks_system_node_count
      min_count          = var.aks_system_node_min_count
      max_count          = var.aks_system_node_max_count
      availability_zones = local.availability_zones
      node_labels = {
        "workload-type" = "system"
        "node-type"     = "system"
      }
      node_taints = [
        "CriticalAddonsOnly=true:NoSchedule"
      ]
    }

    user = {
      name                = "user"
      vm_size            = var.aks_user_node_vm_size
      node_count         = var.aks_user_node_count
      min_count          = var.aks_user_node_min_count
      max_count          = var.aks_user_node_max_count
      availability_zones = local.availability_zones
      node_labels = {
        "workload-type" = "application"
        "node-type"     = "user"
      }
      node_taints = []
    }
  }

  # Spot node pool configuration (optional)
  spot_node_pool = var.enable_spot_node_pool ? {
    name                = "spot"
    vm_size            = var.spot_node_vm_size
    min_count          = 0
    max_count          = var.spot_node_max_count
    priority           = "Spot"
    eviction_policy    = "Delete"
    spot_max_price     = -1 # Pay up to regular price
    availability_zones = local.availability_zones
    node_labels = {
      "workload-type" = "batch"
      "node-type"     = "spot"
      "priority"      = "low"
    }
    node_taints = [
      "kubernetes.azure.com/scalesetpriority=spot:NoSchedule"
    ]
  } : null

  # ============================================================================
  # DATABASE CONFIGURATION
  # ============================================================================

  # PostgreSQL configuration
  postgresql_config = {
    max_connections           = "200"
    shared_buffers           = "2GB"
    effective_cache_size     = "6GB"
    maintenance_work_mem     = "512MB"
    checkpoint_completion_target = "0.9"
    wal_buffers              = "16MB"
    default_statistics_target = "100"
    random_page_cost         = "1.1"
    effective_io_concurrency = "200"
    work_mem                 = "10MB"
    min_wal_size            = "1GB"
    max_wal_size            = "4GB"
    # Logging for compliance
    log_checkpoints         = "on"
    log_connections         = "on"
    log_disconnections      = "on"
    log_duration            = "on"
    log_line_prefix         = "%t [%p]: [%l-1] user=%u,db=%d,app=%a,client=%h "
    # Security
    ssl_min_protocol_version = "TLSv1.2"
  }

  # ============================================================================
  # MONITORING AND ALERTING
  # ============================================================================

  # Alert severity mapping
  alert_severity = {
    critical = 0
    error    = 1
    warning  = 2
    info     = 3
  }

  # Critical alerts configuration
  critical_alerts = {
    aks_node_not_ready = {
      name        = "AKS-Node-Not-Ready"
      description = "AKS node is not in ready state"
      severity    = local.alert_severity.critical
      frequency   = 5
      threshold   = 1
    }

    aks_pod_failed = {
      name        = "AKS-Pod-Failed"
      description = "AKS pod in failed state"
      severity    = local.alert_severity.critical
      frequency   = 5
      threshold   = 5
    }

    postgresql_cpu_high = {
      name        = "PostgreSQL-CPU-High"
      description = "PostgreSQL CPU usage above 80%"
      severity    = local.alert_severity.error
      frequency   = 5
      threshold   = 80
    }

    postgresql_storage_low = {
      name        = "PostgreSQL-Storage-Low"
      description = "PostgreSQL storage usage above 85%"
      severity    = local.alert_severity.error
      frequency   = 5
      threshold   = 85
    }

    storage_availability = {
      name        = "Storage-Availability-Low"
      description = "Storage account availability below 99.9%"
      severity    = local.alert_severity.critical
      frequency   = 5
      threshold   = 99.9
    }
  }

  # ============================================================================
  # SECURITY CONFIGURATION
  # ============================================================================

  # Private endpoint configurations
  private_endpoints = {
    acr = {
      name               = "acr-private-endpoint"
      subresource_names = ["registry"]
    }

    key_vault = {
      name               = "keyvault-private-endpoint"
      subresource_names = ["vault"]
    }

    storage = {
      name               = "storage-private-endpoint"
      subresource_names = ["blob"]
    }

    postgresql = {
      name               = "postgresql-private-endpoint"
      subresource_names = ["postgresqlServer"]
    }
  }

  # Network security policies
  network_policies = {
    enable_private_link                      = true
    enable_service_endpoints                 = true
    disable_public_network_access_by_default = true
    enforce_ssl_tls_1_2_minimum             = true
  }

  # ============================================================================
  # COMPLIANCE CONFIGURATION
  # ============================================================================

  # PCI DSS Requirements
  pci_dss_config = {
    enable_encryption_at_rest     = true
    enable_encryption_in_transit  = true
    enable_access_logging         = true
    enable_audit_logging          = true
    password_rotation_days        = 90
    key_rotation_days            = 365
    log_retention_days           = var.log_analytics_retention_days
    backup_retention_days        = var.postgresql_backup_retention_days
  }

  # GDPR Requirements
  gdpr_config = {
    data_residency_region       = var.location
    enable_data_anonymization   = true
    enable_right_to_erasure     = true
    enable_data_portability     = true
    consent_tracking_enabled    = true
    privacy_by_design           = true
  }

  # ============================================================================
  # DISASTER RECOVERY CONFIGURATION
  # ============================================================================

  disaster_recovery = {
    primary_region      = var.location
    secondary_region    = var.location_secondary
    rpo_minutes        = 15  # Recovery Point Objective: 15 minutes
    rto_minutes        = 60  # Recovery Time Objective: 1 hour
    backup_frequency   = "daily"
    geo_replication    = true
    cross_region_restore = true
  }

  # ============================================================================
  # COST OPTIMIZATION
  # ============================================================================

  cost_optimization = {
    enable_auto_scaling         = true
    enable_spot_instances       = var.enable_spot_node_pool
    enable_reserved_instances   = true # Consider for predictable workloads
    enable_storage_tiering      = true
    enable_log_archival         = true
    archival_after_days        = 90
  }
}
