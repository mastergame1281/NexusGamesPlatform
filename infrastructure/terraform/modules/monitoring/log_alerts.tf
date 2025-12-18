# ============================================================================
# Log-based Alerts using KQL Queries
# ============================================================================

# Application Error Rate Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "app_errors" {
  count               = var.enable_log_alerts ? 1 : 0
  name                = "${var.name_prefix}-app-errors"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_log_analytics_workspace.main.id]
  description         = "Alert when application error rate exceeds threshold"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      ContainerLog
      | where LogEntry contains "error" or LogEntry contains "exception" or LogEntry contains "ERROR" or LogEntry contains "EXCEPTION"
      | where TimeGenerated > ago(15m)
      | summarize ErrorCount = count() by ContainerID, _ResourceId
      | where ErrorCount > ${var.error_count_threshold}
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.warning.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# High API Latency Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "high_latency" {
  count               = var.enable_log_alerts ? 1 : 0
  name                = "${var.name_prefix}-high-latency"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_application_insights.main.id]
  description         = "Alert when API p99 latency exceeds threshold"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      requests
      | where timestamp > ago(15m)
      | summarize p99 = percentile(duration, 99) by bin(timestamp, 5m)
      | where p99 > ${var.latency_threshold_ms}
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.warning.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# Failed Requests Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "failed_requests" {
  count               = var.enable_log_alerts ? 1 : 0
  name                = "${var.name_prefix}-failed-requests"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_application_insights.main.id]
  description         = "Alert when request failure rate is high"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      requests
      | where timestamp > ago(15m)
      | summarize
          TotalRequests = count(),
          FailedRequests = countif(success == false)
      | extend FailureRate = (FailedRequests * 100.0) / TotalRequests
      | where FailureRate > 5
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.warning.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# Container Restart Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "container_restarts" {
  count               = var.enable_log_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-container-restarts"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_log_analytics_workspace.main.id]
  description         = "Alert when containers are restarting frequently"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      KubePodInventory
      | where TimeGenerated > ago(15m)
      | where Namespace !in ('kube-system', 'gatekeeper-system', 'azure-arc')
      | summarize RestartCount = max(PodRestartCount) by Computer, Name, Namespace
      | where RestartCount > 3
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.warning.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# OOMKilled Pods Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "oom_killed" {
  count               = var.enable_log_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-oom-killed"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_log_analytics_workspace.main.id]
  description         = "Alert when pods are killed due to out of memory"
  severity            = 1
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      KubePodInventory
      | where TimeGenerated > ago(15m)
      | where PodStatus == "Failed"
      | where ContainerStatusReason == "OOMKilled"
      | summarize Count = count() by Computer, Name, Namespace
    KQL

    time_aggregation_method = "Count"
    threshold               = 0
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.critical.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# ImagePullBackOff Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "image_pull_backoff" {
  count               = var.enable_log_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-image-pull-backoff"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_log_analytics_workspace.main.id]
  description         = "Alert when containers fail to pull images"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      KubePodInventory
      | where TimeGenerated > ago(15m)
      | where ContainerStatus in ("Waiting", "Failed")
      | where ContainerStatusReason in ("ImagePullBackOff", "ErrImagePull")
      | summarize Count = count() by Computer, Name, Namespace, ContainerStatusReason
    KQL

    time_aggregation_method = "Count"
    threshold               = 0
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.warning.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# Database Slow Query Alert
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "slow_queries" {
  count               = var.enable_log_alerts && var.postgresql_server_id != "" ? 1 : 0
  name                = "${var.name_prefix}-slow-queries"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_log_analytics_workspace.main.id]
  description         = "Alert when database queries are slow"
  severity            = 2
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      AzureDiagnostics
      | where ResourceType == "SERVERS"
      | where Category == "PostgreSQLLogs"
      | where Message contains "duration:"
      | extend duration_ms = extract("duration: ([0-9.]+) ms", 1, Message)
      | where todouble(duration_ms) > 1000
      | summarize SlowQueryCount = count() by bin(TimeGenerated, 5m)
      | where SlowQueryCount > 10
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.warning.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}

# Security Alert - Unauthorized Access Attempts
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "unauthorized_access" {
  count               = var.enable_log_alerts ? 1 : 0
  name                = "${var.name_prefix}-unauthorized-access"
  resource_group_name = var.resource_group_name
  location            = var.location

  scopes              = [azurerm_application_insights.main.id]
  description         = "Alert on multiple unauthorized access attempts"
  severity            = 1
  evaluation_frequency = "PT5M"
  window_duration      = "PT15M"

  criteria {
    query = <<-KQL
      requests
      | where timestamp > ago(15m)
      | where resultCode in ("401", "403")
      | summarize UnauthorizedCount = count() by client_IP
      | where UnauthorizedCount > 20
    KQL

    time_aggregation_method = "Count"
    threshold               = 1
    operator                = "GreaterThan"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.critical.id]
  }

  auto_mitigation_enabled = true

  tags = var.tags
}
