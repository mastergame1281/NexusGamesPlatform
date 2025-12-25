# Azure Monitoring Terraform Module

Production-ready Azure monitoring infrastructure with comprehensive alerting for AKS clusters, databases, and applications.

## Features

- **Log Analytics Workspace** - Centralized log aggregation and analysis
- **Application Insights** - Application performance monitoring and distributed tracing
- **Metric Alerts** - Real-time monitoring of infrastructure and application metrics
- **Log Alerts** - KQL-based alerts for complex patterns and anomalies
- **Action Groups** - Multi-channel alerting (email, PagerDuty, Slack)
- **Azure Portal Dashboard** - Customizable monitoring dashboard

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   Azure Monitor Ecosystem                    │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────┐    ┌───────────────────────┐     │
│  │  Log Analytics       │    │ Application Insights  │     │
│  │  Workspace           │◄───┤                       │     │
│  │                      │    │ - Telemetry           │     │
│  │ - Container Logs     │    │ - Performance         │     │
│  │ - Metrics            │    │ - Distributed Tracing │     │
│  │ - Diagnostics        │    │ - Exceptions          │     │
│  └──────────┬───────────┘    └───────────────────────┘     │
│             │                                               │
│  ┌──────────▼──────────────────────────────────────┐       │
│  │          Alert Rules & Queries                  │       │
│  ├─────────────────────────────────────────────────┤       │
│  │ Metric Alerts    │ Log Alerts (KQL)             │       │
│  │ - AKS CPU/Memory │ - Error Rate                 │       │
│  │ - DB Performance │ - High Latency               │       │
│  │ - Pod Status     │ - Container Restarts         │       │
│  │ - Node Health    │ - OOMKilled                  │       │
│  └──────────┬──────────────────────────────────────┘       │
│             │                                               │
│  ┌──────────▼──────────────────────────────────────┐       │
│  │             Action Groups                       │       │
│  ├─────────────────────────────────────────────────┤       │
│  │ Critical │ Warning │ Info                       │       │
│  │ - Email  │ - Email │ - Email                    │       │
│  │ - PagerDuty       │                             │       │
│  │ - Slack           │ - Slack                     │       │
│  └─────────────────────────────────────────────────┘       │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Usage

### Basic Configuration

```hcl
module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix         = "nexusgames-staging"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  subscription_id     = data.azurerm_client_config.current.subscription_id

  # Log Analytics
  log_retention_days = 30
  daily_quota_gb     = 5  # Cost control

  # Application Insights
  sampling_percentage = 100  # 100% for staging

  # AKS Monitoring
  aks_cluster_id   = module.aks.cluster_id
  aks_cluster_name = module.aks.cluster_name

  # Database Monitoring
  postgresql_server_id     = module.postgresql.server_id
  db_connection_threshold  = 80

  # Alert Recipients
  critical_email_receivers = [
    {
      name  = "oncall"
      email = "oncall@example.com"
    }
  ]

  warning_email_receivers = [
    {
      name  = "devops"
      email = "devops@example.com"
    }
  ]

  # Integrations
  pagerduty_integration_url = var.pagerduty_webhook
  slack_webhook_url         = var.slack_webhook

  tags = var.tags
}
```

### Production Configuration

```hcl
module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix         = "nexusgames-prod"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  subscription_id     = data.azurerm_client_config.current.subscription_id

  # Extended retention for compliance
  log_retention_days = 90
  daily_quota_gb     = -1  # Unlimited

  # Reduced sampling for cost optimization
  sampling_percentage = 50

  # Stricter thresholds for production
  cpu_warning_threshold    = 60
  cpu_critical_threshold   = 85
  memory_warning_threshold = 70
  memory_critical_threshold = 85

  # Lower latency requirements
  latency_threshold_ms = 3000
  error_count_threshold = 5

  # Optional resources
  redis_cache_id          = module.redis.cache_id
  servicebus_namespace_id = module.servicebus.namespace_id

  aks_cluster_id   = module.aks.cluster_id
  aks_cluster_name = module.aks.cluster_name

  postgresql_server_id = module.postgresql.server_id

  critical_email_receivers = [
    {
      name  = "oncall-primary"
      email = "oncall-primary@example.com"
    },
    {
      name  = "oncall-secondary"
      email = "oncall-secondary@example.com"
    }
  ]

  warning_email_receivers = [
    {
      name  = "devops-team"
      email = "devops@example.com"
    }
  ]

  pagerduty_integration_url = var.pagerduty_webhook
  slack_webhook_url         = var.slack_webhook

  tags = merge(var.tags, {
    Environment = "Production"
    Criticality = "High"
  })
}
```

## Alerts Overview

### Metric Alerts

#### AKS Cluster Alerts
- **CPU Usage** - Warning at 70%, Critical at 90%
- **Memory Usage** - Warning at 75%, Critical at 90%
- **Pod Failed** - Critical when pods in Failed state
- **Node Not Ready** - Critical when nodes unavailable

#### Database Alerts
- **CPU Usage** - Warning at 80%
- **Active Connections** - Warning when approaching limit
- **Storage Usage** - Critical at 85%
- **Memory Usage** - Warning at 85%

#### Redis Cache Alerts (Optional)
- **Server Load** - Warning at 80%
- **Memory Usage** - Critical at 90%

#### Service Bus Alerts (Optional)
- **Dead Letter Messages** - Warning when messages dead-lettered

### Log Alerts (KQL-based)

#### Application Monitoring
- **High Error Rate** - Multiple errors in 15-minute window
- **High Latency** - P99 latency exceeds threshold
- **Failed Requests** - Request failure rate > 5%
- **Unauthorized Access** - Multiple 401/403 responses

#### Container Monitoring
- **Container Restarts** - Pods restarting frequently
- **OOMKilled** - Pods killed due to out of memory
- **ImagePullBackOff** - Image pull failures

#### Database Monitoring
- **Slow Queries** - Queries exceeding 1 second

## Integration with AKS

### Enable Container Insights

```hcl
resource "azurerm_kubernetes_cluster" "main" {
  # ... other configuration ...

  oms_agent {
    log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id
  }
}
```

### Configure Application Insights in Kubernetes

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: appinsights-secret
  namespace: default
type: Opaque
stringData:
  instrumentation-key: "${appinsights_instrumentation_key}"
  connection-string: "${appinsights_connection_string}"
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
spec:
  template:
    spec:
      containers:
      - name: app
        env:
        - name: APPLICATIONINSIGHTS_CONNECTION_STRING
          valueFrom:
            secretKeyRef:
              name: appinsights-secret
              key: connection-string
```

## Alert Severity Levels

| Severity | Description | Response Time | Action Group |
|----------|-------------|---------------|--------------|
| 0 (Critical) | Service down, data loss | Immediate | PagerDuty + Email |
| 1 (Error) | Service degraded | < 15 minutes | Email + Slack |
| 2 (Warning) | Potential issue | < 1 hour | Email + Slack |
| 3 (Informational) | Notification only | Next business day | Email |

## Cost Optimization

### Log Analytics
- **Data Ingestion** - $2.30/GB after free tier (5GB/month)
- **Data Retention** - First 31 days free, then $0.12/GB/month
- **Daily Quota** - Set `daily_quota_gb` to prevent runaway costs

### Application Insights
- **Sampling** - Reduce telemetry volume with `sampling_percentage`
  - Staging: 100%
  - Production: 10-50%
- **Smart Detection** - Free anomaly detection included

### Best Practices
1. Use appropriate retention periods (30 days staging, 90 days production)
2. Enable sampling in high-traffic environments
3. Use diagnostic settings selectively
4. Archive old logs to Azure Storage if needed

## KQL Query Examples

### Find Error Spikes
```kql
ContainerLog
| where TimeGenerated > ago(1h)
| where LogEntry contains "error"
| summarize ErrorCount = count() by bin(TimeGenerated, 5m), ContainerID
| render timechart
```

### Top Slow Requests
```kql
requests
| where timestamp > ago(24h)
| where duration > 1000
| summarize Count = count(), AvgDuration = avg(duration) by name
| top 10 by AvgDuration desc
```

### Container Restart Analysis
```kql
KubePodInventory
| where TimeGenerated > ago(24h)
| where PodRestartCount > 0
| summarize RestartCount = max(PodRestartCount) by Name, Namespace
| order by RestartCount desc
```

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|----------|
| name_prefix | Prefix for resource names | string | - | yes |
| resource_group_name | Resource group name | string | - | yes |
| location | Azure region | string | - | yes |
| subscription_id | Azure subscription ID | string | - | yes |
| log_retention_days | Log retention (30-730 days) | number | 90 | no |
| daily_quota_gb | Daily ingestion quota | number | -1 | no |
| sampling_percentage | App Insights sampling (0-100) | number | 100 | no |
| aks_cluster_id | AKS cluster resource ID | string | "" | no |
| postgresql_server_id | PostgreSQL server resource ID | string | "" | no |
| critical_email_receivers | Critical alert emails | list(object) | [] | no |
| warning_email_receivers | Warning alert emails | list(object) | [] | no |
| pagerduty_integration_url | PagerDuty webhook URL | string | "" | no |
| slack_webhook_url | Slack webhook URL | string | "" | no |

## Outputs

| Name | Description |
|------|-------------|
| log_analytics_workspace_id | Log Analytics Workspace ID |
| log_analytics_workspace_key | Workspace shared key (sensitive) |
| application_insights_instrumentation_key | App Insights instrumentation key (sensitive) |
| application_insights_connection_string | App Insights connection string (sensitive) |
| action_group_ids | Map of action group IDs |
| monitoring_config | Complete monitoring configuration |
| helm_values | Helm chart integration values |

## Workbook Templates

The module includes pre-configured Azure Monitor Workbooks for:
- AKS cluster health and performance
- Application performance monitoring
- Database performance analysis
- Cost analysis and optimization

Access workbooks in Azure Portal under Monitor > Workbooks.

## References

- [Azure Monitor Documentation](https://docs.microsoft.com/en-us/azure/azure-monitor/)
- [Container Insights](https://docs.microsoft.com/en-us/azure/azure-monitor/containers/container-insights-overview)
- [Application Insights](https://docs.microsoft.com/en-us/azure/azure-monitor/app/app-insights-overview)
- [KQL Reference](https://docs.microsoft.com/en-us/azure/data-explorer/kusto/query/)
- [Alert Best Practices](https://docs.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-overview)

## License

Copyright (c) 2024 NexusGames Platform
