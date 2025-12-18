# Production Environment - Variable Definitions
# All production-specific configurations and constraints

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
  description = "Enable DDoS Protection Standard (recommended for production)"
  type        = bool
  default     = true
}

variable "allowed_ip_ranges" {
  description = "IP ranges allowed to access public endpoints (office, VPN, etc.)"
  type        = list(string)
  default     = []
}

# ============================================================================
# AKS CLUSTER CONFIGURATION
# ============================================================================

variable "aks_kubernetes_version" {
  description = "Kubernetes version (use LTS version for production)"
  type        = string
  default     = "1.28.3" # LTS version
}

variable "aks_node_vm_size" {
  description = "VM size for AKS system nodes (cost-optimized B4als_v2)"
  type        = string
  default     = "Standard_B4als_v2" # 4 vCPU, 8 GB RAM, ~$77/month
}

variable "aks_system_node_count" {
  description = "Number of system nodes (minimum 3 for HA across AZs)"
  type        = number
  default     = 3

  validation {
    condition     = var.aks_system_node_count >= 3
    error_message = "Production requires minimum 3 system nodes for high availability."
  }
}

variable "aks_system_node_min_count" {
  description = "Minimum system nodes for autoscaling"
  type        = number
  default     = 3
}

variable "aks_system_node_max_count" {
  description = "Maximum system nodes for autoscaling"
  type        = number
  default     = 5
}

variable "aks_user_node_vm_size" {
  description = "VM size for user workload nodes"
  type        = string
  default     = "Standard_D4s_v3" # 4 vCPU, 16 GB RAM
}

variable "aks_user_node_count" {
  description = "Initial number of user nodes"
  type        = number
  default     = 3
}

variable "aks_user_node_min_count" {
  description = "Minimum user nodes for autoscaling"
  type        = number
  default     = 3
}

variable "aks_user_node_max_count" {
  description = "Maximum user nodes for autoscaling (peak load capacity)"
  type        = number
  default     = 10
}

variable "enable_spot_node_pool" {
  description = "Enable spot instance pool for batch/non-critical workloads"
  type        = bool
  default     = true
}

variable "spot_node_vm_size" {
  description = "VM size for spot nodes"
  type        = string
  default     = "Standard_D4s_v3"
}

variable "spot_node_max_count" {
  description = "Maximum spot nodes (cost savings for batch jobs)"
  type        = number
  default     = 5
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
# ============================================================================

variable "postgresql_sku_name" {
  description = "PostgreSQL SKU (General Purpose for production)"
  type        = string
  default     = "GP_Standard_D2s_v3" # 2 vCPU, 8 GB RAM
}

variable "postgresql_storage_mb" {
  description = "PostgreSQL storage in MB (256 GB for production)"
  type        = number
  default     = 262144 # 256 GB
}

variable "postgresql_version" {
  description = "PostgreSQL version"
  type        = string
  default     = "14"
}

variable "postgresql_high_availability" {
  description = "Enable high availability with zone redundancy"
  type        = bool
  default     = true
}

variable "postgresql_backup_retention_days" {
  description = "Backup retention period (compliance requirement: 30 days minimum)"
  type        = number
  default     = 35

  validation {
    condition     = var.postgresql_backup_retention_days >= 30
    error_message = "Production backup retention must be at least 30 days."
  }
}

variable "postgresql_geo_redundant_backup" {
  description = "Enable geo-redundant backups for disaster recovery"
  type        = bool
  default     = true
}

variable "postgresql_auto_grow" {
  description = "Enable storage auto-grow"
  type        = bool
  default     = true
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
# ============================================================================

variable "redis_replicas" {
  description = "Number of Redis replicas for HA"
  type        = number
  default     = 3
}

variable "redis_memory_limit" {
  description = "Memory limit per Redis instance"
  type        = string
  default     = "2Gi"
}

variable "redis_storage_size" {
  description = "Persistent storage size for Redis"
  type        = string
  default     = "10Gi"
}

# ============================================================================
# KAFKA CONFIGURATION (Kubernetes)
# ============================================================================

variable "kafka_replicas" {
  description = "Number of Kafka brokers for HA"
  type        = number
  default     = 3
}

variable "kafka_zookeeper_replicas" {
  description = "Number of Zookeeper instances"
  type        = number
  default     = 3
}

variable "kafka_storage_size" {
  description = "Storage size per Kafka broker"
  type        = string
  default     = "100Gi"
}

variable "kafka_memory_limit" {
  description = "Memory limit per Kafka broker"
  type        = string
  default     = "4Gi"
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
  description = "Storage replication (GRS for production geo-redundancy)"
  type        = string
  default     = "GRS" # Geo-Redundant Storage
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
# ============================================================================

variable "acr_sku" {
  description = "ACR SKU (Premium for geo-replication and advanced features)"
  type        = string
  default     = "Premium"
}

variable "acr_admin_enabled" {
  description = "Enable ACR admin user (use managed identity instead)"
  type        = bool
  default     = false
}

variable "acr_geo_replication_locations" {
  description = "Additional regions for ACR geo-replication"
  type        = list(string)
  default     = ["eastasia"] # Replicate to secondary region
}

variable "enable_acr_content_trust" {
  description = "Enable content trust (image signing) for security"
  type        = bool
  default     = true
}

# ============================================================================
# KEY VAULT CONFIGURATION
# ============================================================================

variable "key_vault_sku" {
  description = "Key Vault SKU (Premium for HSM-backed keys)"
  type        = string
  default     = "premium"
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
# ============================================================================

variable "log_analytics_retention_days" {
  description = "Log retention period (compliance requirement: 90 days)"
  type        = number
  default     = 90

  validation {
    condition     = var.log_analytics_retention_days >= 90
    error_message = "Production log retention must be at least 90 days."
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
# ============================================================================

variable "bastion_sku" {
  description = "Azure Bastion SKU (Standard for advanced features)"
  type        = string
  default     = "Standard"
}

variable "enable_bastion_shareable_link" {
  description = "Enable shareable links for Bastion access"
  type        = bool
  default     = false # Security consideration
}

variable "enable_bastion_tunneling" {
  description = "Enable native client tunneling"
  type        = bool
  default     = true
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
