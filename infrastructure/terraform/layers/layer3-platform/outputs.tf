# infrastructure/terraform/layers/layer3-platform/outputs.tf

# Log Analytics Outputs
output "log_analytics_workspace_id" {
  description = "Log Analytics workspace ID"
  value       = module.monitoring.log_analytics_workspace_id
}

output "log_analytics_workspace_name" {
  description = "Log Analytics workspace name"
  value       = module.monitoring.log_analytics_workspace_name
}

output "log_analytics_workspace_key" {
  description = "Log Analytics workspace key"
  value       = module.monitoring.log_analytics_workspace_key
  sensitive   = true
}

# Application Insights Outputs
output "application_insights_id" {
  description = "Application Insights ID"
  value       = module.monitoring.application_insights_id
}

output "application_insights_name" {
  description = "Application Insights name"
  value       = module.monitoring.application_insights_name
}

output "application_insights_instrumentation_key" {
  description = "Application Insights instrumentation key"
  value       = module.monitoring.application_insights_instrumentation_key
  sensitive   = true
}

output "application_insights_connection_string" {
  description = "Application Insights connection string"
  value       = module.monitoring.application_insights_connection_string
  sensitive   = true
}

# Monitoring Config for Helm/K8s
output "monitoring_config" {
  description = "Monitoring configuration for workloads"
  value       = module.monitoring.monitoring_config
  sensitive   = true
}

# Helm Values Export
output "helm_values" {
  description = "Values for Helm chart integration"
  value       = module.monitoring.helm_values
  sensitive   = true
}
