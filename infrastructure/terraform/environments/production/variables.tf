# Production Environment - Variable Definitions
# Cost-optimized configuration for 100-300 users (~$289/month)
# Last updated: Cost optimization for startup phase

# ============================================================================
# ENVIRONMENT CONFIGURATION
# ============================================================================

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"

  validation {
    condition     = var.environment == "production"
    error_message = "This configuration is for production environment only."
  }
}

variable "location" {
  description = "Primary Azure region for production deployment (Southeast Asia market)"
  type        = string
  default     = "southeastasia"
}

variable "location_secondary" {
  description = "Secondary region for disaster recovery and geo-redundancy"
  type        = string
  default     = "eastasia"
}

# ============================================================================
# AZURE AUTHENTICATION
# ============================================================================

variable "subscription_id" {
  description = "Azure Subscription ID for production environment"
  type        = string
  sensitive   = true
}

variable "tenant_id" {
  description = "Azure AD Tenant ID"
  type        = string
  sensitive   = true
}

# ============================================================================
# NETWORKING CONFIGURATION
# ============================================================================

variable "vnet_address_space" {
  description = "Address space for production VNet (large enough for growth)"
  type        = list(string)
  default     = ["10.0.0.0/14"] # 262,144 IPs (10.0.0.0 - 10.3.255.255)
}

variable "aks_subnet_cidr" {
  description = "Subnet for AKS nodes (supports ~16k nodes)"
  type        = string
  default     = "10.0.0.0/18" # 16,384 IPs
}

variable "aks_pod_cidr" {
  description = "Pod IP range for Azure CNI overlay"
  type        = string
  default     = "10.1.0.0/16" # 65,536 pod IPs
}

variable "aks_service_cidr" {
  description = "Service IP range for AKS"
  type        = string
  default     = "10.2.0.0/20" # 4,096 service IPs
}

variable "aks_dns_service_ip" {
  description = "DNS service IP (must be within service CIDR)"
  type        = string
  default     = "10.2.0.10"
}

variable "database_subnet_cidr" {
  description = "Subnet for PostgreSQL and other database services"
  type        = string
  default     = "10.0.64.0/24" # 256 IPs
}

variable "private_endpoint_subnet_cidr" {
  description = "Subnet for private endpoints (ACR, Key Vault, Storage)"
  type        = string
  default     = "10.0.65.0/24" # 256 IPs
}

variable "bastion_subnet_cidr" {
  description = "Dedicated subnet for Azure Bastion (required name: AzureBastionSubnet)"
  type        = string
  default     = "10.0.66.0/27" # 32 IPs (minimum required for Bastion)
}

variable "enable_ddos_protection" {
  description = "Enable DDoS Protection Standard (disabled for cost optimization - saves ~$2,944/month)"
  type        = bool
  default     = false  # COST OPTIMIZATION: Using free Basic DDoS protection
}

variable "allowed_ip_ranges" {
  description = "IP ranges allowed to access public endpoints (office, VPN, etc.)"
  type        = list(string)
  default     = []
}

# ============================================================================
# AKS CLUSTER CONFIGURATION
# Cost-optimized: 2x B2als_v2 (system) + 2x B4als_v2 (workload) = ~$214/month
# ============================================================================

variable "aks_kubernetes_version" {
  description = "Kubernetes version (use LTS version for production)"
  type        = string
  default     = "1.28.3" # LTS version
}

variable "aks_node_vm_size" {
  description = "VM size for AKS system nodes (cost-optimized B2als_v2)"
  type        = string
  default     = "Standard_B2als_v2" # 2 vCPU, 4 GB RAM, ~$30/month - COST OPTIMIZED
}

variable "aks_system_node_count" {
  description = "Number of system nodes (2 for HA)"
  type        = number
  default     = 2  # COST OPTIMIZATION: Reduced from 3 to 2

  validation {
    condition     = var.aks_system_node_count >= 2
    error_message = "Production requires minimum 2 system nodes for high availability."
  }
}

variable "aks_system_node_min_count" {
  description = "Minimum system nodes for autoscaling"
  type        = number
  default     = 2  # COST OPTIMIZATION: Reduced from 3
}

variable "aks_system_node_max_count" {
  description = "Maximum system nodes for autoscaling"
  type        = number
  default     = 3  # COST OPTIMIZATION: Reduced from 5
}

variable "aks_user_node_vm_size" {
  description = "VM size for user workload nodes (cost-optimized B4als_v2)"
  type        = string
  default     = "Standard_B4als_v2" # 4 vCPU, 8 GB RAM, ~$77/month - COST OPTIMIZED
}

variable "aks_user_node_count" {
  description = "Initial number of user nodes"
  type        = number
  default     = 2  # COST OPTIMIZATION: Reduced from 3
}

variable "aks_user_node_min_count" {
  description = "Minimum user nodes for autoscaling"
  type        = number
  default     = 2  # COST OPTIMIZATION: Reduced from 3
}

variable "aks_user_node_max_count" {
  description = "Maximum user nodes for autoscaling (peak load capacity)"
  type        = number
  default     = 4  # COST OPTIMIZATION: Reduced from 10
}

variable "enable_spot_node_pool" {
  description = "Enable spot instance pool for batch/non-critical workloads"
  type        = bool
  default     = false  # COST OPTIMIZATION: Disabled - not needed for 100-300 users
}

variable "spot_node_vm_size" {
  description = "VM size for spot nodes"
  type        = string
  default     = "Standard_B4als_v2"  # Updated to match workload nodes
}

variable "spot_node_max_count" {
  description = "Maximum spot nodes (cost savings for batch jobs)"
  type        = number
  default     = 0  # COST OPTIMIZATION: Disabled
}

variable "enable_aks_monitoring" {
  description = "Enable Azure Monitor for AKS"
  type        = bool
  default     = true
}

variable "enable_azure_policy" {
  description = "Enable Azure Policy for compliance enforcement"
  type        = bool
  default     = true
}

variable "enable_secret_store_csi" {
  description = "Enable Secret Store CSI driver for Key Vault integration"
  type        = bool
  default     = true
}

# ============================================================================
# POSTGRESQL CONFIGURATION
# Cost-optimized: Burstable tier with 3-tier backup strategy (~$28/month total)
# ============================================================================

variable "postgresql_sku_name" {
  description = "PostgreSQL SKU (Burstable for cost optimization)"
  type        = string
  default     = "B_Standard_B1ms" # 1 vCPU, 2 GB RAM, ~$25/month - COST OPTIMIZED
  # UPGRADE PATH: GP_Standard_D2s_v3 when traffic increases
}

variable "postgresql_storage_mb" {
  description = "PostgreSQL storage in MB (32 GB for startup phase)"
  type        = number
  default     = 32768 # 32 GB - COST OPTIMIZED (auto-grow enabled)
}

variable "postgresql_version" {
  description = "PostgreSQL version"
  type        = string
  default     = "15"  # Updated to latest stable
}

variable "postgresql_high_availability" {
  description = "Enable high availability with zone redundancy"
  type        = bool
  default     = false  # COST OPTIMIZATION: Disabled for startup phase
  # UPGRADE PATH: Enable when traffic grows beyond 500 users
}

variable "postgresql_backup_retention_days" {
  description = "Backup retention period (35 days for comprehensive backup)"
  type        = number
  default     = 35  # Maximum for built-in backup

  validation {
    condition     = var.postgresql_backup_retention_days >= 7
    error_message = "Backup retention must be at least 7 days."
  }
}

variable "postgresql_geo_redundant_backup" {
  description = "Enable geo-redundant backups for disaster recovery (3-tier backup strategy)"
  type        = bool
  default     = true  # ENABLED: Critical for database safety (~$2/month for small DB)
}

variable "postgresql_auto_grow" {
  description = "Enable storage auto-grow"
  type        = bool
  default     = true  # Important for Burstable tier
}

variable "postgresql_databases" {
  description = "List of databases to create"
  type        = list(string)
  default = [
    "gammatrix",
    "bonusengine",
    "moneymatrix",
    "partnermatrix",
    "casinoengine",
    "datahub"
  ]
}

# ============================================================================
# REDIS CONFIGURATION (Kubernetes)
# Cost-optimized: 2 replicas for HA (~$7/month storage)
# ============================================================================

variable "redis_replicas" {
  description = "Number of Redis replicas for HA"
  type        = number
  default     = 2  # COST OPTIMIZATION: Reduced from 3 (still HA)
}

variable "redis_memory_limit" {
  description = "Memory limit per Redis instance"
  type        = string
  default     = "512Mi"  # COST OPTIMIZATION: Reduced from 2Gi (sufficient for 100-300 users)
}

variable "redis_storage_size" {
  description = "Persistent storage size for Redis"
  type        = string
  default     = "5Gi"  # COST OPTIMIZATION: Reduced from 10Gi
}

# ============================================================================
# KAFKA CONFIGURATION (Kubernetes)
# Cost-optimized: 2 brokers with KRaft mode (no Zookeeper) (~$7/month storage)
# ============================================================================

variable "kafka_replicas" {
  description = "Number of Kafka brokers for HA"
  type        = number
  default     = 2  # 2 brokers for HA
}

variable "kafka_zookeeper_replicas" {
  description = "Number of Zookeeper instances (0 for KRaft mode)"
  type        = number
  default     = 0  # COST OPTIMIZATION: Using KRaft mode - no Zookeeper needed
}

variable "kafka_storage_size" {
  description = "Storage size per Kafka broker"
  type        = string
  default     = "10Gi"  # COST OPTIMIZATION: Reduced from 100Gi (sufficient for startup)
}

variable "kafka_memory_limit" {
  description = "Memory limit per Kafka broker"
  type        = string
  default     = "1Gi"  # COST OPTIMIZATION: Reduced from 4Gi (sufficient for low traffic)
}

# ============================================================================
# STORAGE ACCOUNT CONFIGURATION
# ============================================================================

variable "storage_account_tier" {
  description = "Storage account tier"
  type        = string
  default     = "Standard"
}

variable "storage_replication_type" {
  description = "Storage replication type"
  type        = string
  default     = "LRS"  # Locally Redundant Storage - cost optimized
}

variable "enable_storage_versioning" {
  description = "Enable blob versioning for compliance"
  type        = bool
  default     = true
}

variable "storage_soft_delete_days" {
  description = "Soft delete retention for blobs and containers"
  type        = number
  default     = 30
}

variable "storage_containers" {
  description = "Storage containers to create"
  type        = list(string)
  default = [
    "game-assets",
    "player-data",
    "reports",
    "backups",
    "audit-logs"
  ]
}

# ============================================================================
# AZURE CONTAINER REGISTRY (ACR)
# Cost-optimized: Basic SKU (~$5/month)
# ============================================================================

variable "acr_sku" {
  description = "ACR SKU (Basic for cost optimization)"
  type        = string
  default     = "Basic"  # COST OPTIMIZATION: Reduced from Premium (~$5/month vs $50/month)
  # UPGRADE PATH: Standard or Premium when you need geo-replication
}

variable "acr_admin_enabled" {
  description = "Enable ACR admin user (use managed identity instead)"
  type        = bool
  default     = false
}

variable "acr_geo_replication_locations" {
  description = "Additional regions for ACR geo-replication (not available in Basic SKU)"
  type        = list(string)
  default     = []  # COST OPTIMIZATION: Disabled - requires Premium SKU
}

variable "enable_acr_content_trust" {
  description = "Enable content trust (image signing) - requires Premium SKU"
  type        = bool
  default     = false  # COST OPTIMIZATION: Not available in Basic SKU
}

# ============================================================================
# KEY VAULT CONFIGURATION
# Cost-optimized: Standard SKU (~$1/month)
# ============================================================================

variable "key_vault_sku" {
  description = "Key Vault SKU (Standard for cost optimization)"
  type        = string
  default     = "standard"  # COST OPTIMIZATION: Reduced from Premium (HSM not needed)
}

variable "key_vault_soft_delete_retention" {
  description = "Soft delete retention in days (compliance requirement)"
  type        = number
  default     = 90
}

variable "enable_key_vault_purge_protection" {
  description = "Enable purge protection (cannot be disabled once enabled)"
  type        = bool
  default     = true
}

variable "key_vault_secrets" {
  description = "Initial secrets to create (values provided separately)"
  type        = list(string)
  default = [
    "database-admin-password",
    "redis-password",
    "kafka-admin-password",
    "jwt-signing-key",
    "encryption-key"
  ]
}

# ============================================================================
# MONITORING CONFIGURATION
# Cost-optimized: 30 days retention (~$20/month)
# ============================================================================

variable "log_analytics_retention_days" {
  description = "Log retention period (30 days for cost optimization)"
  type        = number
  default     = 30  # COST OPTIMIZATION: Reduced from 90 days

  validation {
    condition     = var.log_analytics_retention_days >= 7
    error_message = "Log retention must be at least 7 days."
  }
}

variable "enable_application_insights" {
  description = "Enable Application Insights for APM"
  type        = bool
  default     = true
}

variable "alert_email_receivers" {
  description = "Email addresses for alert notifications"
  type        = list(string)
  default     = []
}

variable "pagerduty_integration_key" {
  description = "PagerDuty integration key for critical alerts"
  type        = string
  default     = ""
  sensitive   = true
}

# ============================================================================
# BASTION CONFIGURATION
# Cost-optimized: Disabled - use 'az aks command invoke' instead (FREE)
# ============================================================================

variable "enable_bastion" {
  description = "Enable Azure Bastion (disabled for cost optimization - use az aks command invoke)"
  type        = bool
  default     = false  # COST OPTIMIZATION: Saves ~$38/month
  # ACCESS ALTERNATIVE: Use 'az aks command invoke' for kubectl access to private AKS
}

variable "bastion_sku" {
  description = "Azure Bastion SKU (Basic for cost optimization if enabled)"
  type        = string
  default     = "Basic"  # COST OPTIMIZATION: Reduced from Standard
}

variable "enable_bastion_shareable_link" {
  description = "Enable shareable links for Bastion access"
  type        = bool
  default     = false
}

variable "enable_bastion_tunneling" {
  description = "Enable native client tunneling (requires Standard SKU)"
  type        = bool
  default     = false  # Not available in Basic SKU
}

# ============================================================================
# COMPLIANCE AND TAGGING
# ============================================================================

variable "cost_center" {
  description = "Cost center for billing and chargeback"
  type        = string
  default     = "gaming-operations"
}

variable "data_classification" {
  description = "Data classification level (PCI DSS, GDPR)"
  type        = string
  default     = "confidential"
}

variable "compliance_frameworks" {
  description = "Applicable compliance frameworks"
  type        = list(string)
  default     = ["PCI-DSS", "GDPR", "ISO-27001"]
}

variable "additional_tags" {
  description = "Additional tags for resources"
  type        = map(string)
  default     = {}
}

# ============================================================================
# LOKI STORAGE CONFIGURATION
# ============================================================================

variable "loki_storage_replication_type" {
  description = "Replication type for Loki storage (LRS for cost, GRS for redundancy)"
  type        = string
  default     = "LRS" # Cost-optimized for startup phase

  validation {
    condition     = contains(["LRS", "ZRS", "GRS", "RAGRS"], var.loki_storage_replication_type)
    error_message = "loki_storage_replication_type must be LRS, ZRS, GRS, or RAGRS."
  }
}

variable "loki_log_retention_days" {
  description = "Days to retain Loki logs before deletion"
  type        = number
  default     = 30 # 30 days for cost optimization

  validation {
    condition     = var.loki_log_retention_days >= 30 && var.loki_log_retention_days <= 365
    error_message = "loki_log_retention_days must be between 30 and 365."
  }
}

# ============================================================================
# MONITORING SECRETS CONFIGURATION
# ============================================================================
# These variables are set via Azure DevOps pipeline secret variables:
#   - TF_VAR_slack_webhook_url
#   - TF_VAR_pagerduty_service_key

variable "grafana_admin_username" {
  description = "Grafana admin username"
  type        = string
  default     = "admin"
}

variable "slack_webhook_url" {
  description = "Slack incoming webhook URL for AlertManager notifications. Set via TF_VAR_slack_webhook_url pipeline variable."
  type        = string
  default     = ""
  sensitive   = true
}

variable "pagerduty_service_key" {
  description = "PagerDuty service integration key for AlertManager. Set via TF_VAR_pagerduty_service_key pipeline variable."
  type        = string
  default     = ""
  sensitive   = true
}
