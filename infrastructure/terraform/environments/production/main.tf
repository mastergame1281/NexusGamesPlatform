# Production Environment - Main Infrastructure Configuration
# Wires together all modules for NexusGames production deployment

# ============================================================================
# RESOURCE GROUP
# ============================================================================

resource "azurerm_resource_group" "main" {
  name     = local.resource_group_name
  location = var.location
  tags     = local.common_tags
}

# ============================================================================
# NETWORKING MODULE
# ============================================================================

module "networking" {
  source = "../../modules/networking"

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Virtual Network Configuration
  vnet_name          = local.vnet_name
  vnet_address_space = var.vnet_address_space

  # Subnet Configuration
  subnets = {
    aks = {
      name             = "aks-subnet"
      address_prefixes = [var.aks_subnet_cidr]
      service_endpoints = [
        "Microsoft.Storage",
        "Microsoft.Sql",
        "Microsoft.KeyVault",
        "Microsoft.ContainerRegistry"
      ]
      # Delegate subnet to AKS
      delegation = {
        name = "aks-delegation"
        service_delegation = {
          name    = "Microsoft.ContainerService/managedClusters"
          actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
        }
      }
    }

    database = {
      name             = "database-subnet"
      address_prefixes = [var.database_subnet_cidr]
      service_endpoints = ["Microsoft.Sql"]
      # Delegate subnet to PostgreSQL
      delegation = {
        name = "postgresql-delegation"
        service_delegation = {
          name    = "Microsoft.DBforPostgreSQL/flexibleServers"
          actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
        }
      }
    }

    private_endpoints = {
      name             = "private-endpoint-subnet"
      address_prefixes = [var.private_endpoint_subnet_cidr]
      # Private endpoint policy must be disabled
      private_endpoint_network_policies_enabled = false
    }

    bastion = {
      name             = "AzureBastionSubnet" # Required name
      address_prefixes = [var.bastion_subnet_cidr]
    }
  }

  # DDoS Protection (Production requirement)
  enable_ddos_protection = var.enable_ddos_protection

  # Network Security Groups
  network_security_groups = {
    aks = {
      name = "aks-nsg"
      rules = merge(
        local.nsg_rules,
        {
          # Allow internal cluster communication
          allow_internal = {
            name                       = "AllowInternalCluster"
            priority                   = 200
            direction                  = "Inbound"
            access                     = "Allow"
            protocol                   = "*"
            source_port_range          = "*"
            destination_port_range     = "*"
            source_address_prefix      = var.aks_subnet_cidr
            destination_address_prefix = var.aks_subnet_cidr
          }
        }
      )
    }

    database = {
      name = "database-nsg"
      rules = {
        # Allow PostgreSQL from AKS subnet only
        allow_postgresql = {
          name                       = "AllowPostgreSQL"
          priority                   = 100
          direction                  = "Inbound"
          access                     = "Allow"
          protocol                   = "Tcp"
          source_port_range          = "*"
          destination_port_range     = "5432"
          source_address_prefix      = var.aks_subnet_cidr
          destination_address_prefix = "*"
        }

        # Deny all other inbound
        deny_all = {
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
    }
  }

  tags = local.common_tags
}

# ============================================================================
# AKS CLUSTER MODULE
# ============================================================================

module "aks" {
  source = "../../modules/aks"

  depends_on = [module.networking]

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Cluster Configuration
  cluster_name       = local.aks_cluster_name
  kubernetes_version = var.aks_kubernetes_version
  dns_prefix        = "${local.resource_prefix}-aks"

  # Network Configuration
  vnet_subnet_id    = module.networking.subnet_ids["aks"]
  pod_cidr          = var.aks_pod_cidr
  service_cidr      = var.aks_service_cidr
  dns_service_ip    = var.aks_dns_service_ip
  network_plugin    = "azure"
  network_policy    = "azure"

  # System Node Pool Configuration
  system_node_pool = {
    name                = "system"
    vm_size            = var.aks_node_vm_size
    node_count         = var.aks_system_node_count
    min_count          = var.aks_system_node_min_count
    max_count          = var.aks_system_node_max_count
    availability_zones = local.availability_zones
    enable_auto_scaling = true
    os_disk_size_gb    = 128
    os_disk_type       = "Managed"
    max_pods           = 50
    node_labels = {
      "workload-type" = "system"
      "node-role"     = "system"
    }
    node_taints = ["CriticalAddonsOnly=true:NoSchedule"]
  }

  # User Node Pools
  user_node_pools = [
    {
      name                = "user"
      vm_size            = var.aks_user_node_vm_size
      node_count         = var.aks_user_node_count
      min_count          = var.aks_user_node_min_count
      max_count          = var.aks_user_node_max_count
      availability_zones = local.availability_zones
      enable_auto_scaling = true
      os_disk_size_gb    = 128
      os_disk_type       = "Managed"
      max_pods           = 110
      mode               = "User"
      node_labels = {
        "workload-type" = "application"
        "node-role"     = "user"
      }
    }
  ]

  # Spot Node Pool (Cost Optimization)
  spot_node_pools = var.enable_spot_node_pool ? [
    {
      name                = "spot"
      vm_size            = var.spot_node_vm_size
      min_count          = 0
      max_count          = var.spot_node_max_count
      priority           = "Spot"
      eviction_policy    = "Delete"
      spot_max_price     = -1
      availability_zones = local.availability_zones
      enable_auto_scaling = true
      os_disk_size_gb    = 128
      max_pods           = 110
      mode               = "User"
      node_labels = {
        "workload-type" = "batch"
        "node-role"     = "spot"
        "priority"      = "low"
      }
      node_taints = ["kubernetes.azure.com/scalesetpriority=spot:NoSchedule"]
    }
  ] : []

  # Identity Configuration
  identity_type = "SystemAssigned"

  # Add-ons
  enable_azure_policy          = var.enable_azure_policy
  enable_azure_monitor         = var.enable_aks_monitoring
  enable_secret_store_csi      = var.enable_secret_store_csi
  enable_oms_agent            = var.enable_aks_monitoring
  log_analytics_workspace_id  = module.monitoring.log_analytics_workspace_id

  # RBAC Configuration
  enable_rbac                   = true
  enable_azure_ad_integration   = true
  azure_ad_admin_group_object_ids = [] # Add Azure AD group IDs

  # Security
  enable_private_cluster        = false # Kong needs public endpoint
  enable_host_encryption       = true

  # Maintenance Window
  maintenance_window = {
    day_of_week = "Sunday"
    start_time  = "02:00"
    duration    = 4
  }

  tags = local.common_tags
}

# ============================================================================
# AZURE CONTAINER REGISTRY (ACR) MODULE
# ============================================================================

module "acr" {
  source = "../../modules/acr"

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # ACR Configuration
  acr_name      = local.acr_name
  sku           = var.acr_sku
  admin_enabled = var.acr_admin_enabled

  # Geo-replication for disaster recovery
  geo_replication_locations = var.acr_geo_replication_locations

  # Security
  public_network_access_enabled = false
  network_rule_bypass_option    = "AzureServices"

  # Content Trust (Image Signing)
  enable_content_trust = var.enable_acr_content_trust

  # Quarantine Policy
  quarantine_policy_enabled = true

  # Retention Policy
  retention_policy = {
    days    = 30
    enabled = true
  }

  # Trust Policy
  trust_policy = {
    enabled = var.enable_acr_content_trust
  }

  # Encryption (Customer-managed keys can be added)
  encryption = {
    enabled = false # Set to true with Key Vault key
  }

  # Network configuration
  virtual_network_id = module.networking.vnet_id
  subnet_id         = module.networking.subnet_ids["private_endpoints"]

  tags = local.common_tags
}

# Grant AKS pull access to ACR
resource "azurerm_role_assignment" "aks_acr_pull" {
  principal_id                     = module.aks.kubelet_identity_object_id
  role_definition_name             = "AcrPull"
  scope                            = module.acr.acr_id
  skip_service_principal_aad_check = true
}

# ============================================================================
# KEY VAULT MODULE
# ============================================================================

module "key_vault" {
  source = "../../modules/key-vault"

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Key Vault Configuration
  key_vault_name = local.key_vault_name
  sku_name       = var.key_vault_sku
  tenant_id      = var.tenant_id

  # Security Settings
  enabled_for_disk_encryption     = true
  enabled_for_deployment          = true
  enabled_for_template_deployment = true
  enable_rbac_authorization       = true

  # Soft Delete and Purge Protection (Compliance)
  soft_delete_retention_days = var.key_vault_soft_delete_retention
  purge_protection_enabled   = var.enable_key_vault_purge_protection

  # Network Configuration
  public_network_access_enabled = false
  network_acls = {
    bypass                     = "AzureServices"
    default_action            = "Deny"
    ip_rules                  = var.allowed_ip_ranges
    virtual_network_subnet_ids = [module.networking.subnet_ids["private_endpoints"]]
  }

  # Private Endpoint
  virtual_network_id = module.networking.vnet_id
  subnet_id         = module.networking.subnet_ids["private_endpoints"]

  tags = local.common_tags
}

# Grant AKS access to Key Vault
resource "azurerm_role_assignment" "aks_keyvault_secrets_user" {
  principal_id                     = module.aks.kubelet_identity_object_id
  role_definition_name             = "Key Vault Secrets User"
  scope                            = module.key_vault.key_vault_id
  skip_service_principal_aad_check = true
}

# ============================================================================
# POSTGRESQL MODULE
# ============================================================================

module "postgresql" {
  source = "../../modules/postgresql"

  depends_on = [module.networking]

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Server Configuration
  server_name = local.postgresql_server_name
  sku_name    = var.postgresql_sku_name
  version     = var.postgresql_version
  storage_mb  = var.postgresql_storage_mb

  # High Availability
  high_availability_enabled = var.postgresql_high_availability
  standby_availability_zone = "2" # Different from primary zone

  # Backup Configuration
  backup_retention_days  = var.postgresql_backup_retention_days
  geo_redundant_backup   = var.postgresql_geo_redundant_backup

  # Auto-grow Storage
  auto_grow_enabled = var.postgresql_auto_grow

  # Network Configuration
  delegated_subnet_id = module.networking.subnet_ids["database"]
  private_dns_zone_id = azurerm_private_dns_zone.postgresql.id

  # Authentication
  authentication = {
    active_directory_auth_enabled = true
    password_auth_enabled        = true
    tenant_id                    = var.tenant_id
  }

  # PostgreSQL Configuration
  postgresql_configurations = local.postgresql_config

  # Databases
  databases = var.postgresql_databases

  # Firewall Rules (None - private only)
  firewall_rules = []

  # Maintenance Window
  maintenance_window = {
    day_of_week  = 0 # Sunday
    start_hour   = 2
    start_minute = 0
  }

  tags = local.common_tags
}

# Private DNS Zone for PostgreSQL
resource "azurerm_private_dns_zone" "postgresql" {
  name                = "privatelink.postgres.database.azure.com"
  resource_group_name = azurerm_resource_group.main.name
  tags                = local.common_tags
}

resource "azurerm_private_dns_zone_virtual_network_link" "postgresql" {
  name                  = "postgresql-dns-link"
  resource_group_name   = azurerm_resource_group.main.name
  private_dns_zone_name = azurerm_private_dns_zone.postgresql.name
  virtual_network_id    = module.networking.vnet_id
  tags                  = local.common_tags
}

# ============================================================================
# STORAGE ACCOUNT MODULE
# ============================================================================

module "storage" {
  source = "../../modules/storage"

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Storage Account Configuration
  storage_account_name = local.storage_account_name
  account_tier         = var.storage_account_tier
  replication_type     = var.storage_replication_type

  # Security
  min_tls_version               = "TLS1_2"
  enable_https_traffic_only     = true
  allow_nested_items_to_be_public = false

  # Network Configuration
  public_network_access_enabled = false
  network_rules = {
    default_action             = "Deny"
    bypass                     = ["AzureServices"]
    ip_rules                  = var.allowed_ip_ranges
    virtual_network_subnet_ids = [module.networking.subnet_ids["private_endpoints"]]
  }

  # Blob Properties
  blob_properties = {
    versioning_enabled       = var.enable_storage_versioning
    change_feed_enabled      = true
    last_access_time_enabled = true

    delete_retention_policy = {
      days = var.storage_soft_delete_days
    }

    container_delete_retention_policy = {
      days = var.storage_soft_delete_days
    }
  }

  # Containers
  containers = var.storage_containers

  # Private Endpoint
  virtual_network_id = module.networking.vnet_id
  subnet_id         = module.networking.subnet_ids["private_endpoints"]

  tags = local.common_tags
}

# ============================================================================
# MONITORING MODULE
# ============================================================================

module "monitoring" {
  source = "../../modules/monitoring"

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Log Analytics Workspace
  log_analytics_name      = local.log_analytics_name
  retention_in_days       = var.log_analytics_retention_days
  sku                     = "PerGB2018"

  # Application Insights
  enable_application_insights = var.enable_application_insights
  application_type           = "web"

  # Alert Action Groups
  action_groups = [
    {
      name       = "critical-alerts"
      short_name = "critical"

      email_receivers = [
        for email in var.alert_email_receivers : {
          name          = replace(email, "@", "-at-")
          email_address = email
        }
      ]

      webhook_receivers = var.pagerduty_integration_key != "" ? [
        {
          name        = "pagerduty"
          service_uri = "https://events.pagerduty.com/integration/${var.pagerduty_integration_key}/enqueue"
        }
      ] : []
    }
  ]

  # Metric Alerts
  metric_alerts = {
    for alert_key, alert_config in local.critical_alerts : alert_key => {
      name                = alert_config.name
      description         = alert_config.description
      severity            = alert_config.severity
      frequency           = "PT${alert_config.frequency}M"
      window_size         = "PT${alert_config.frequency * 2}M"
      target_resource_id  = module.aks.cluster_id
      criteria            = {}
    }
  }

  # Diagnostic Settings
  diagnostic_settings = {
    aks = {
      target_resource_id = module.aks.cluster_id
      logs = [
        "kube-apiserver",
        "kube-controller-manager",
        "kube-scheduler",
        "kube-audit",
        "cluster-autoscaler"
      ]
      metrics = ["AllMetrics"]
    }

    postgresql = {
      target_resource_id = module.postgresql.server_id
      logs = [
        "PostgreSQLLogs"
      ]
      metrics = ["AllMetrics"]
    }

    acr = {
      target_resource_id = module.acr.acr_id
      logs = [
        "ContainerRegistryRepositoryEvents",
        "ContainerRegistryLoginEvents"
      ]
      metrics = ["AllMetrics"]
    }
  }

  tags = local.common_tags
}

# ============================================================================
# BASTION MODULE
# ============================================================================

module "bastion" {
  source = "../../modules/bastion"

  resource_group_name = azurerm_resource_group.main.name
  location           = var.location
  environment        = var.environment

  # Bastion Configuration
  bastion_name = local.bastion_name
  sku          = var.bastion_sku

  # Network Configuration
  subnet_id = module.networking.subnet_ids["bastion"]

  # Features
  copy_paste_enabled     = true
  file_copy_enabled      = var.bastion_sku == "Standard"
  ip_connect_enabled     = var.bastion_sku == "Standard"
  shareable_link_enabled = var.enable_bastion_shareable_link
  tunneling_enabled      = var.enable_bastion_tunneling

  tags = local.common_tags
}

# ============================================================================
# KUBERNETES RESOURCES (Redis, Kafka)
# ============================================================================

# Redis StatefulSet via Helm
resource "helm_release" "redis" {
  depends_on = [module.aks]

  name       = "redis"
  repository = "https://charts.bitnami.com/bitnami"
  chart      = "redis"
  version    = "18.4.0"
  namespace  = "data"

  create_namespace = true

  values = [
    yamlencode({
      architecture = "replication"

      auth = {
        enabled  = true
        sentinel = true
      }

      master = {
        count = 1
        persistence = {
          enabled      = true
          storageClass = "managed-premium"
          size         = var.redis_storage_size
        }
        resources = {
          limits = {
            memory = var.redis_memory_limit
            cpu    = "1000m"
          }
          requests = {
            memory = "1Gi"
            cpu    = "500m"
          }
        }
      }

      replica = {
        replicaCount = var.redis_replicas
        persistence = {
          enabled      = true
          storageClass = "managed-premium"
          size         = var.redis_storage_size
        }
        resources = {
          limits = {
            memory = var.redis_memory_limit
            cpu    = "1000m"
          }
          requests = {
            memory = "1Gi"
            cpu    = "500m"
          }
        }
      }

      sentinel = {
        enabled      = true
        replicaCount = 3
      }

      metrics = {
        enabled = true
        serviceMonitor = {
          enabled = true
        }
      }
    })
  ]
}

# Kafka StatefulSet via Strimzi Operator
resource "helm_release" "strimzi_operator" {
  depends_on = [module.aks]

  name       = "strimzi-kafka-operator"
  repository = "https://strimzi.io/charts/"
  chart      = "strimzi-kafka-operator"
  version    = "0.39.0"
  namespace  = "kafka"

  create_namespace = true
}

# Kafka Cluster Custom Resource
resource "kubernetes_manifest" "kafka_cluster" {
  depends_on = [helm_release.strimzi_operator]

  manifest = {
    apiVersion = "kafka.strimzi.io/v1beta2"
    kind       = "Kafka"

    metadata = {
      name      = "nexusgames-kafka"
      namespace = "kafka"
    }

    spec = {
      kafka = {
        version  = "3.6.0"
        replicas = var.kafka_replicas

        listeners = [
          {
            name = "plain"
            port = 9092
            type = "internal"
            tls  = false
          },
          {
            name = "tls"
            port = 9093
            type = "internal"
            tls  = true
          }
        ]

        config = {
          "offsets.topic.replication.factor"         = 3
          "transaction.state.log.replication.factor" = 3
          "transaction.state.log.min.isr"           = 2
          "default.replication.factor"              = 3
          "min.insync.replicas"                     = 2
          "log.retention.hours"                     = 168
        }

        storage = {
          type = "persistent-claim"
          size = var.kafka_storage_size
          class = "managed-premium"
        }

        resources = {
          limits = {
            memory = var.kafka_memory_limit
            cpu    = "2000m"
          }
          requests = {
            memory = "2Gi"
            cpu    = "1000m"
          }
        }
      }

      zookeeper = {
        replicas = var.kafka_zookeeper_replicas

        storage = {
          type = "persistent-claim"
          size = "10Gi"
          class = "managed-premium"
        }

        resources = {
          limits = {
            memory = "1Gi"
            cpu    = "500m"
          }
          requests = {
            memory = "512Mi"
            cpu    = "250m"
          }
        }
      }

      entityOperator = {
        topicOperator   = {}
        userOperator    = {}
      }
    }
  }
}

# ============================================================================
# LOKI STORAGE MODULE
# ============================================================================

module "loki_storage" {
  source = "../../modules/loki-storage"

  depends_on = [module.key_vault]

  name_prefix         = "nexusgames"
  environment         = var.environment
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location

  # Storage Configuration
  account_tier     = "Standard"
  replication_type = var.loki_storage_replication_type
  container_name   = "loki-logs"

  # Lifecycle Management
  enable_lifecycle_management = true
  log_retention_days          = var.loki_log_retention_days
  tier_to_cool_days           = 7
  enable_archive_tier         = false

  # Network Configuration (private access in production)
  public_network_access_enabled = false
  enable_network_rules          = true
  allowed_subnet_ids            = [module.networking.subnet_ids["aks"]]

  # Private Endpoint
  enable_private_endpoint    = true
  private_endpoint_subnet_id = module.networking.subnet_ids["private_endpoints"]
  private_dns_zone_id        = azurerm_private_dns_zone.storage_blob.id

  # Key Vault Integration (for External Secrets)
  key_vault_id = module.key_vault.key_vault_id

  # Monitoring
  log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id

  tags = local.common_tags
}

# Private DNS Zone for Blob Storage
resource "azurerm_private_dns_zone" "storage_blob" {
  name                = "privatelink.blob.core.windows.net"
  resource_group_name = azurerm_resource_group.main.name
  tags                = local.common_tags
}

resource "azurerm_private_dns_zone_virtual_network_link" "storage_blob" {
  name                  = "storage-blob-dns-link"
  resource_group_name   = azurerm_resource_group.main.name
  private_dns_zone_name = azurerm_private_dns_zone.storage_blob.name
  virtual_network_id    = module.networking.vnet_id
  tags                  = local.common_tags
}

# ============================================================================
# MONITORING SECRETS (Grafana, AlertManager)
# ============================================================================
# These secrets are created by Terraform and consumed by External Secrets Operator
# Pipeline variables: TF_VAR_slack_webhook_url, TF_VAR_pagerduty_service_key

# Generate secure random password for Grafana admin
resource "random_password" "grafana_admin" {
  length           = 24
  special          = true
  override_special = "!@#$%&*"
}

# Grafana Admin Username
resource "azurerm_key_vault_secret" "grafana_admin_user" {
  depends_on   = [module.key_vault]
  name         = "grafana-admin-user"
  value        = var.grafana_admin_username
  key_vault_id = module.key_vault.key_vault_id

  tags = merge(local.common_tags, {
    Purpose = "Grafana-Admin"
  })
}

# Grafana Admin Password (auto-generated)
resource "azurerm_key_vault_secret" "grafana_admin_password" {
  depends_on   = [module.key_vault]
  name         = "grafana-admin-password"
  value        = random_password.grafana_admin.result
  key_vault_id = module.key_vault.key_vault_id

  tags = merge(local.common_tags, {
    Purpose   = "Grafana-Admin"
    Generated = "true"
  })
}

# AlertManager Slack Webhook URL
resource "azurerm_key_vault_secret" "alertmanager_slack_webhook" {
  count        = var.slack_webhook_url != "" ? 1 : 0
  depends_on   = [module.key_vault]
  name         = "alertmanager-slack-webhook"
  value        = var.slack_webhook_url
  key_vault_id = module.key_vault.key_vault_id

  tags = merge(local.common_tags, {
    Purpose = "AlertManager-Slack"
  })
}

# AlertManager PagerDuty Service Key
resource "azurerm_key_vault_secret" "alertmanager_pagerduty_key" {
  count        = var.pagerduty_service_key != "" ? 1 : 0
  depends_on   = [module.key_vault]
  name         = "alertmanager-pagerduty-key"
  value        = var.pagerduty_service_key
  key_vault_id = module.key_vault.key_vault_id

  tags = merge(local.common_tags, {
    Purpose = "AlertManager-PagerDuty"
  })
}
