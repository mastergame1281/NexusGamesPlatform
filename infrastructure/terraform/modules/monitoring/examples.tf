# ============================================================================
# Azure Monitoring Module - Usage Examples
# ============================================================================

# Example 1: Staging Environment - Basic Monitoring
# ============================================================================
module "monitoring_staging" {
  source = "../../modules/monitoring"

  name_prefix         = "nexusgames-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = "eastus"
  subscription_id     = data.azurerm_client_config.current.subscription_id

  # Cost-controlled configuration
  log_retention_days  = 30
  daily_quota_gb      = 5
  sampling_percentage = 100

  # AKS monitoring
  aks_cluster_id   = module.aks_staging.cluster_id
  aks_cluster_name = module.aks_staging.cluster_name

  # Database monitoring
  postgresql_server_id = module.postgresql_staging.server_id

  # Basic alerting
  warning_email_receivers = [
    {
      name  = "devops"
      email = "devops@example.com"
    }
  ]

  slack_webhook_url = var.slack_webhook_staging

  tags = {
    Environment = "Staging"
    ManagedBy   = "Terraform"
  }
}

# Example 2: Production Environment - Comprehensive Monitoring
# ============================================================================
module "monitoring_production" {
  source = "../../modules/monitoring"

  name_prefix         = "nexusgames-prod"
  resource_group_name = azurerm_resource_group.production.name
  location            = "eastus"
  subscription_id     = data.azurerm_client_config.current.subscription_id

  # Extended retention for compliance
  log_retention_days  = 90
  daily_quota_gb      = -1 # Unlimited
  sampling_percentage = 50 # Reduced for cost optimization

  # Stricter production thresholds
  cpu_warning_threshold      = 60
  cpu_critical_threshold     = 85
  memory_warning_threshold   = 70
  memory_critical_threshold  = 85
  latency_threshold_ms       = 3000
  error_count_threshold      = 5
  db_connection_threshold    = 80

  # Infrastructure resources
  aks_cluster_id          = module.aks_production.cluster_id
  aks_cluster_name        = module.aks_production.cluster_name
  postgresql_server_id    = module.postgresql_production.server_id
  redis_cache_id          = module.redis_production.cache_id
  servicebus_namespace_id = module.servicebus_production.namespace_id

  # Multi-tier alerting
  critical_email_receivers = [
    {
      name  = "oncall-primary"
      email = "oncall-primary@example.com"
    },
    {
      name  = "oncall-secondary"
      email = "oncall-secondary@example.com"
    },
    {
      name  = "management"
      email = "management@example.com"
    }
  ]

  warning_email_receivers = [
    {
      name  = "devops-team"
      email = "devops@example.com"
    },
    {
      name  = "sre-team"
      email = "sre@example.com"
    }
  ]

  # External integrations
  pagerduty_integration_url = var.pagerduty_webhook_production
  slack_webhook_url         = var.slack_webhook_production

  # Enable all features
  enable_dashboard     = true
  enable_log_alerts    = true
  enable_metric_alerts = true

  tags = {
    Environment = "Production"
    Criticality = "High"
    Compliance  = "Required"
    ManagedBy   = "Terraform"
  }
}

# Example 3: Development Environment - Minimal Monitoring
# ============================================================================
module "monitoring_dev" {
  source = "../../modules/monitoring"

  name_prefix         = "nexusgames-dev"
  resource_group_name = azurerm_resource_group.dev.name
  location            = "eastus"
  subscription_id     = data.azurerm_client_config.current.subscription_id

  # Minimal retention for dev
  log_retention_days  = 30
  daily_quota_gb      = 2
  sampling_percentage = 100

  # Only AKS monitoring
  aks_cluster_id   = module.aks_dev.cluster_id
  aks_cluster_name = module.aks_dev.cluster_name

  # Simple email notification
  warning_email_receivers = [
    {
      name  = "developer"
      email = "dev-team@example.com"
    }
  ]

  # Disable expensive features
  enable_dashboard     = false
  enable_log_alerts    = true
  enable_metric_alerts = true

  tags = {
    Environment = "Development"
    ManagedBy   = "Terraform"
  }
}

# Example 4: Using Outputs for Kubernetes Integration
# ============================================================================

# Create Kubernetes secret with monitoring credentials
resource "kubernetes_secret" "monitoring" {
  metadata {
    name      = "monitoring-config"
    namespace = "kube-system"
  }

  data = {
    workspace-id           = module.monitoring_production.log_analytics_workspace_workspace_id
    workspace-key          = module.monitoring_production.log_analytics_workspace_key
    appinsights-key        = module.monitoring_production.application_insights_instrumentation_key
    appinsights-connection = module.monitoring_production.application_insights_connection_string
  }

  type = "Opaque"
}

# Example 5: Export for External Use
# ============================================================================

output "monitoring_endpoints" {
  description = "Monitoring endpoints for application configuration"
  value = {
    log_analytics_workspace_id = module.monitoring_production.log_analytics_workspace_id
    application_insights_key   = module.monitoring_production.application_insights_instrumentation_key
  }
  sensitive = true
}

# Example 6: Helm Chart Integration
# ============================================================================

resource "helm_release" "app_with_monitoring" {
  name       = "my-app"
  repository = "https://charts.example.com"
  chart      = "my-app"
  namespace  = "default"

  # Pass monitoring configuration to Helm chart
  values = [
    yamlencode({
      monitoring = {
        applicationInsights = {
          enabled          = true
          instrumentationKey = module.monitoring_production.application_insights_instrumentation_key
          connectionString   = module.monitoring_production.application_insights_connection_string
        }
        logAnalytics = {
          enabled     = true
          workspaceId = module.monitoring_production.log_analytics_workspace_workspace_id
        }
      }
    })
  ]
}

# Example 7: Custom Alert Configuration
# ============================================================================

# Create additional custom alert rules if needed
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "custom_business_metric" {
  name                = "nexusgames-custom-business-alert"
  resource_group_name = azurerm_resource_group.production.name
  location            = "eastus"

  scopes              = [module.monitoring_production.log_analytics_workspace_id]
  description         = "Custom business metric alert"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      customEvents
      | where name == "TransactionFailed"
      | where timestamp > ago(15m)
      | summarize FailedTransactions = count()
      | where FailedTransactions > 100
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"
  }

  action {
    action_groups = [module.monitoring_production.action_group_ids["critical"]]
  }
}
