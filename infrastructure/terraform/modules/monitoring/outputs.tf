output "log_analytics_workspace_id" {
  description = "The ID of the Log Analytics Workspace"
  value       = azurerm_log_analytics_workspace.main.id
}

output "log_analytics_workspace_name" {
  description = "The name of the Log Analytics Workspace"
  value       = azurerm_log_analytics_workspace.main.name
}

output "log_analytics_workspace_key" {
  description = "The primary shared key for the Log Analytics Workspace"
  value       = azurerm_log_analytics_workspace.main.primary_shared_key
  sensitive   = true
}

output "log_analytics_workspace_workspace_id" {
  description = "The Workspace (customer) ID for the Log Analytics Workspace"
  value       = azurerm_log_analytics_workspace.main.workspace_id
}

output "application_insights_id" {
  description = "The ID of the Application Insights component"
  value       = azurerm_application_insights.main.id
}

output "application_insights_name" {
  description = "The name of the Application Insights component"
  value       = azurerm_application_insights.main.name
}

output "application_insights_instrumentation_key" {
  description = "The Instrumentation Key for Application Insights"
  value       = azurerm_application_insights.main.instrumentation_key
  sensitive   = true
}

output "application_insights_connection_string" {
  description = "The Connection String for Application Insights"
  value       = azurerm_application_insights.main.connection_string
  sensitive   = true
}

output "application_insights_app_id" {
  description = "The App ID associated with this Application Insights component"
  value       = azurerm_application_insights.main.app_id
}

output "action_group_ids" {
  description = "Map of action group IDs by severity level"
  value = {
    critical = azurerm_monitor_action_group.critical.id
    warning  = azurerm_monitor_action_group.warning.id
    info     = azurerm_monitor_action_group.info.id
  }
}

output "action_group_names" {
  description = "Map of action group names by severity level"
  value = {
    critical = azurerm_monitor_action_group.critical.name
    warning  = azurerm_monitor_action_group.warning.name
    info     = azurerm_monitor_action_group.info.name
  }
}

output "dashboard_id" {
  description = "The ID of the Azure Portal Dashboard"
  value       = var.enable_dashboard ? azurerm_portal_dashboard.main[0].id : null
}

# Configuration values for Kubernetes deployments
output "monitoring_config" {
  description = "Configuration values for integrating monitoring with workloads"
  value = {
    workspace_id           = azurerm_log_analytics_workspace.main.workspace_id
    workspace_key          = azurerm_log_analytics_workspace.main.primary_shared_key
    appinsights_key        = azurerm_application_insights.main.instrumentation_key
    appinsights_connection = azurerm_application_insights.main.connection_string
  }
  sensitive = true
}

# For Helm chart values
output "helm_values" {
  description = "Values for Helm chart integration"
  value = {
    logAnalytics = {
      workspaceId = azurerm_log_analytics_workspace.main.workspace_id
      workspaceKey = azurerm_log_analytics_workspace.main.primary_shared_key
    }
    applicationInsights = {
      instrumentationKey = azurerm_application_insights.main.instrumentation_key
      connectionString   = azurerm_application_insights.main.connection_string
    }
  }
  sensitive = true
}
