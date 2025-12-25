# Common Resource Tagging Strategy
# Consistent tags applied across all Azure resources for cost tracking,
# compliance, and resource management

locals {
  # Base tags applied to all resources
  common_tags = merge(
    {
      # Project identification
      Project     = "NexusGames"
      Platform    = "iGaming"

      # Infrastructure management
      ManagedBy   = "Terraform"
      Repository  = "NexusGamesPlatform"

      # Environment classification
      Environment = var.environment

      # Cost allocation and tracking
      CostCenter  = "Platform-${var.environment}"
      BillingCode = var.billing_code

      # Compliance and regulatory requirements
      Compliance  = "PCI-DSS,GDPR,ISO27001"
      DataClass   = "Sensitive"

      # Operational metadata
      CreatedBy   = data.azurerm_client_config.current.client_id
      CreatedDate = formatdate("YYYY-MM-DD", timestamp())

      # Support and contact information
      Owner       = var.owner_email
      Team        = var.team_name

      # Backup and disaster recovery
      BackupPolicy = var.backup_enabled ? "enabled" : "disabled"
      DRRegion     = var.dr_region
    },
    var.additional_tags
  )

  # AKS-specific tags
  aks_tags = merge(
    local.common_tags,
    {
      Service         = "AKS"
      Orchestration   = "Kubernetes"
      NodePoolType    = "system"
    }
  )

  # Database-specific tags
  database_tags = merge(
    local.common_tags,
    {
      Service         = "Database"
      BackupRetention = "${var.db_backup_retention_days}days"
      HighAvailability = var.db_ha_enabled ? "enabled" : "disabled"
    }
  )

  # Networking-specific tags
  network_tags = merge(
    local.common_tags,
    {
      Service         = "Network"
      NetworkTier     = var.network_tier
      SecurityLevel   = "high"
    }
  )

  # Storage-specific tags
  storage_tags = merge(
    local.common_tags,
    {
      Service         = "Storage"
      Replication     = var.storage_replication_type
      AccessTier      = var.storage_access_tier
    }
  )

  # Monitoring and observability tags
  monitoring_tags = merge(
    local.common_tags,
    {
      Service         = "Monitoring"
      RetentionDays   = var.log_retention_days
      AlertingEnabled = var.alerting_enabled ? "true" : "false"
    }
  )

  # Security-specific tags
  security_tags = merge(
    local.common_tags,
    {
      Service            = "Security"
      ThreatProtection   = "enabled"
      VulnerabilityScans = "enabled"
    }
  )
}

# Tag validation - ensure required tags are present
resource "null_resource" "validate_tags" {
  lifecycle {
    precondition {
      condition     = length(var.environment) > 0
      error_message = "Environment tag must be specified."
    }

    precondition {
      condition     = can(regex("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$", var.owner_email))
      error_message = "Owner email must be a valid email address."
    }

    precondition {
      condition     = contains(["dev", "staging", "prod"], var.environment)
      error_message = "Environment must be one of: dev, staging, prod."
    }
  }
}
