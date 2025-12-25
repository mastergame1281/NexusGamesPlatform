# ============================================================================
# AKS Cluster Alerts
# ============================================================================

# AKS CPU Warning Alert
resource "azurerm_monitor_metric_alert" "aks_cpu_warning" {
  count               = var.enable_metric_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-aks-cpu-warning"
  resource_group_name = var.resource_group_name
  scopes              = [var.aks_cluster_id]
  description         = "Alert when AKS node CPU exceeds warning threshold"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.ContainerService/managedClusters"
    metric_name      = "node_cpu_usage_percentage"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = var.cpu_warning_threshold
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}

# AKS CPU Critical Alert
resource "azurerm_monitor_metric_alert" "aks_cpu_critical" {
  count               = var.enable_metric_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-aks-cpu-critical"
  resource_group_name = var.resource_group_name
  scopes              = [var.aks_cluster_id]
  description         = "Critical alert when AKS node CPU is extremely high"
  severity            = 1
  frequency           = "PT1M"
  window_size         = "PT5M"

  criteria {
    metric_namespace = "Microsoft.ContainerService/managedClusters"
    metric_name      = "node_cpu_usage_percentage"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = var.cpu_critical_threshold
  }

  action {
    action_group_id = azurerm_monitor_action_group.critical.id
  }

  tags = var.tags
}

# AKS Memory Warning Alert
resource "azurerm_monitor_metric_alert" "aks_memory_warning" {
  count               = var.enable_metric_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-aks-memory-warning"
  resource_group_name = var.resource_group_name
  scopes              = [var.aks_cluster_id]
  description         = "Alert when AKS node memory exceeds warning threshold"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.ContainerService/managedClusters"
    metric_name      = "node_memory_working_set_percentage"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = var.memory_warning_threshold
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}

# AKS Memory Critical Alert
resource "azurerm_monitor_metric_alert" "aks_memory_critical" {
  count               = var.enable_metric_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-aks-memory-critical"
  resource_group_name = var.resource_group_name
  scopes              = [var.aks_cluster_id]
  description         = "Critical alert when AKS node memory is extremely high"
  severity            = 1
  frequency           = "PT1M"
  window_size         = "PT5M"

  criteria {
    metric_namespace = "Microsoft.ContainerService/managedClusters"
    metric_name      = "node_memory_working_set_percentage"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = var.memory_critical_threshold
  }

  action {
    action_group_id = azurerm_monitor_action_group.critical.id
  }

  tags = var.tags
}

# Pod Failed Alert
resource "azurerm_monitor_metric_alert" "pod_failed" {
  count               = var.enable_metric_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-pod-failed"
  resource_group_name = var.resource_group_name
  scopes              = [var.aks_cluster_id]
  description         = "Alert when pods are in failed state"
  severity            = 1
  frequency           = "PT5M"
  window_size         = "PT5M"

  criteria {
    metric_namespace = "Microsoft.ContainerService/managedClusters"
    metric_name      = "kube_pod_status_phase"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 0

    dimension {
      name     = "phase"
      operator = "Include"
      values   = ["Failed"]
    }
  }

  action {
    action_group_id = azurerm_monitor_action_group.critical.id
  }

  tags = var.tags
}

# Node Not Ready Alert
resource "azurerm_monitor_metric_alert" "node_not_ready" {
  count               = var.enable_metric_alerts && var.aks_cluster_id != "" ? 1 : 0
  name                = "${var.name_prefix}-node-not-ready"
  resource_group_name = var.resource_group_name
  scopes              = [var.aks_cluster_id]
  description         = "Alert when cluster nodes are not ready"
  severity            = 0
  frequency           = "PT1M"
  window_size         = "PT5M"

  criteria {
    metric_namespace = "Microsoft.ContainerService/managedClusters"
    metric_name      = "kube_node_status_condition"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 0

    dimension {
      name     = "status"
      operator = "Include"
      values   = ["NotReady"]
    }
  }

  action {
    action_group_id = azurerm_monitor_action_group.critical.id
  }

  tags = var.tags
}

# ============================================================================
# PostgreSQL Database Alerts
# ============================================================================

# Database CPU Alert
resource "azurerm_monitor_metric_alert" "db_cpu" {
  count               = var.enable_metric_alerts && var.postgresql_server_id != "" ? 1 : 0
  name                = "${var.name_prefix}-db-cpu"
  resource_group_name = var.resource_group_name
  scopes              = [var.postgresql_server_id]
  description         = "Alert when database CPU usage is high"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "cpu_percent"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 80
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}

# Database Active Connections Alert
resource "azurerm_monitor_metric_alert" "db_connections" {
  count               = var.enable_metric_alerts && var.postgresql_server_id != "" ? 1 : 0
  name                = "${var.name_prefix}-db-connections"
  resource_group_name = var.resource_group_name
  scopes              = [var.postgresql_server_id]
  description         = "Alert when database active connections are high"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "active_connections"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = var.db_connection_threshold
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}

# Database Storage Alert
resource "azurerm_monitor_metric_alert" "db_storage" {
  count               = var.enable_metric_alerts && var.postgresql_server_id != "" ? 1 : 0
  name                = "${var.name_prefix}-db-storage"
  resource_group_name = var.resource_group_name
  scopes              = [var.postgresql_server_id]
  description         = "Critical alert when database storage usage is high"
  severity            = 1
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "storage_percent"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 85
  }

  action {
    action_group_id = azurerm_monitor_action_group.critical.id
  }

  tags = var.tags
}

# Database Memory Alert
resource "azurerm_monitor_metric_alert" "db_memory" {
  count               = var.enable_metric_alerts && var.postgresql_server_id != "" ? 1 : 0
  name                = "${var.name_prefix}-db-memory"
  resource_group_name = var.resource_group_name
  scopes              = [var.postgresql_server_id]
  description         = "Alert when database memory usage is high"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.DBforPostgreSQL/flexibleServers"
    metric_name      = "memory_percent"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 85
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}

# ============================================================================
# Redis Cache Alerts (Optional)
# ============================================================================

# Redis Server Load Alert
resource "azurerm_monitor_metric_alert" "redis_server_load" {
  count               = var.enable_metric_alerts && var.redis_cache_id != "" ? 1 : 0
  name                = "${var.name_prefix}-redis-load"
  resource_group_name = var.resource_group_name
  scopes              = [var.redis_cache_id]
  description         = "Alert when Redis server load is high"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.Cache/redis"
    metric_name      = "serverLoad"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 80
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}

# Redis Memory Usage Alert
resource "azurerm_monitor_metric_alert" "redis_memory" {
  count               = var.enable_metric_alerts && var.redis_cache_id != "" ? 1 : 0
  name                = "${var.name_prefix}-redis-memory"
  resource_group_name = var.resource_group_name
  scopes              = [var.redis_cache_id]
  description         = "Alert when Redis memory usage is high"
  severity            = 1
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.Cache/redis"
    metric_name      = "usedmemorypercentage"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 90
  }

  action {
    action_group_id = azurerm_monitor_action_group.critical.id
  }

  tags = var.tags
}

# ============================================================================
# Service Bus Alerts (Optional)
# ============================================================================

# Service Bus Dead Letter Messages
resource "azurerm_monitor_metric_alert" "servicebus_deadletter" {
  count               = var.enable_metric_alerts && var.servicebus_namespace_id != "" ? 1 : 0
  name                = "${var.name_prefix}-servicebus-deadletter"
  resource_group_name = var.resource_group_name
  scopes              = [var.servicebus_namespace_id]
  description         = "Alert when messages are in dead letter queue"
  severity            = 2
  frequency           = "PT5M"
  window_size         = "PT15M"

  criteria {
    metric_namespace = "Microsoft.ServiceBus/namespaces"
    metric_name      = "DeadletteredMessages"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 10
  }

  action {
    action_group_id = azurerm_monitor_action_group.warning.id
  }

  tags = var.tags
}
