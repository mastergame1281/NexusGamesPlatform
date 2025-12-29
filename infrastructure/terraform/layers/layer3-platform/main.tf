# infrastructure/terraform/layers/layer3-platform/main.tf
locals {
  env_short       = var.environment == "production" ? "prod" : var.environment
  resource_prefix = "${var.project_name}-${local.env_short}"
  foundation      = data.terraform_remote_state.foundation.outputs
  compute         = data.terraform_remote_state.compute.outputs
  common_tags = merge(var.tags, {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "terraform"
    Layer       = "platform"
  })
}

# Monitoring: Log Analytics and Application Insights
module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix         = local.resource_prefix
  resource_group_name = local.foundation.resource_group_name
  location            = var.location
  subscription_id     = data.azurerm_subscription.current.subscription_id

  # Log Analytics
  log_retention_days = var.log_retention_days
  daily_quota_gb     = var.daily_quota_gb

  # Application Insights
  sampling_percentage = var.sampling_percentage

  # AKS Monitoring
  aks_cluster_id   = local.compute.aks_cluster_id
  aks_cluster_name = local.compute.aks_cluster_name

  # Alerts Configuration
  critical_email_receivers = var.critical_email_receivers
  warning_email_receivers  = var.warning_email_receivers

  # Feature Flags
  enable_dashboard     = var.enable_dashboard
  enable_log_alerts    = var.enable_log_alerts
  enable_metric_alerts = var.enable_metric_alerts

  tags = local.common_tags
}
