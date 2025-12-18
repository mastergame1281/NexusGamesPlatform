# Azure Monitoring Module - Deployment Guide

## Quick Start

### 1. Prerequisites

- Azure subscription with appropriate permissions
- Terraform >= 1.5.0
- AzureRM provider ~> 4.0
- Existing resource group
- (Optional) AKS cluster for container monitoring
- (Optional) PostgreSQL server for database monitoring

### 2. Minimal Deployment

```hcl
module "monitoring" {
  source = "../../modules/monitoring"

  name_prefix         = "myapp-staging"
  resource_group_name = "rg-myapp-staging"
  location            = "eastus"
  subscription_id     = "00000000-0000-0000-0000-000000000000"

  warning_email_receivers = [
    {
      name  = "devops"
      email = "devops@example.com"
    }
  ]

  tags = {
    Environment = "Staging"
  }
}
```

### 3. Deploy

```bash
cd infrastructure/terraform/environments/staging
terraform init
terraform plan
terraform apply
```

## Architecture Overview

### Components Created

1. **Log Analytics Workspace**
   - Central log aggregation
   - 30-730 days retention
   - Cost-controlled with daily quotas

2. **Application Insights**
   - APM and distributed tracing
   - Configurable sampling (0-100%)
   - Linked to Log Analytics

3. **Action Groups (3)**
   - Critical: PagerDuty + Email + Slack
   - Warning: Email + Slack
   - Info: Email only

4. **Metric Alerts**
   - AKS: CPU, Memory, Pod Status, Node Health
   - PostgreSQL: CPU, Connections, Storage, Memory
   - Redis: Server Load, Memory Usage
   - Service Bus: Dead Letter Messages

5. **Log Alerts (KQL)**
   - Application Errors
   - High Latency (P99)
   - Failed Requests
   - Container Restarts
   - OOMKilled Pods
   - ImagePullBackOff
   - Slow Queries
   - Unauthorized Access

6. **Azure Portal Dashboard**
   - Customizable monitoring views
   - Pre-configured KQL queries

## Alert Configuration

### Alert Severities

| Level | Response | Channels | Use Case |
|-------|----------|----------|----------|
| 0 - Critical | Immediate | PagerDuty, Email, Slack | Service down, data loss |
| 1 - Error | < 15 min | Email, Slack | Service degraded |
| 2 - Warning | < 1 hour | Email, Slack | Potential issues |
| 3 - Info | Next day | Email | FYI notifications |

### Default Thresholds

#### AKS Cluster
- CPU Warning: 70%
- CPU Critical: 90%
- Memory Warning: 75%
- Memory Critical: 90%

#### Database
- CPU: 80%
- Connections: 80% of max
- Storage: 85%
- Memory: 85%

#### Application
- Error Count: > 10 in 15 minutes
- P99 Latency: > 5000ms
- Failure Rate: > 5%

### Customizing Thresholds

```hcl
module "monitoring" {
  source = "../../modules/monitoring"

  # ... basic config ...

  # Tighter thresholds for production
  cpu_warning_threshold    = 60
  cpu_critical_threshold   = 85
  memory_warning_threshold = 70
  latency_threshold_ms     = 3000
  error_count_threshold    = 5
}
```

## Integration Patterns

### AKS Integration

#### 1. Enable Container Insights

```hcl
resource "azurerm_kubernetes_cluster" "main" {
  name                = "aks-cluster"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  dns_prefix          = "aks"

  default_node_pool {
    name       = "default"
    node_count = 3
    vm_size    = "Standard_D2s_v3"
  }

  oms_agent {
    log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id
  }
}
```

#### 2. Deploy Monitoring Secret

```bash
kubectl create secret generic monitoring-config \
  --from-literal=workspace-id="${workspace_id}" \
  --from-literal=workspace-key="${workspace_key}" \
  --from-literal=appinsights-key="${instrumentation_key}" \
  --namespace=kube-system
```

#### 3. Configure Applications

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api-gateway
spec:
  template:
    spec:
      containers:
      - name: api
        image: myapp:latest
        env:
        - name: APPLICATIONINSIGHTS_CONNECTION_STRING
          valueFrom:
            secretKeyRef:
              name: monitoring-config
              key: appinsights-connection
        - name: APPINSIGHTS_INSTRUMENTATIONKEY
          valueFrom:
            secretKeyRef:
              name: monitoring-config
              key: appinsights-key
```

### Application Code Integration

#### Node.js / TypeScript

```typescript
import { ApplicationInsights } from '@azure/monitor-opentelemetry';

ApplicationInsights.setup()
  .setAutoCollectRequests(true)
  .setAutoCollectPerformance(true)
  .setAutoCollectExceptions(true)
  .setAutoCollectDependencies(true)
  .start();
```

#### Python

```python
from opencensus.ext.azure.log_exporter import AzureLogHandler
import logging

logger = logging.getLogger(__name__)
logger.addHandler(AzureLogHandler(
    connection_string='InstrumentationKey=xxx'
))
```

#### .NET

```csharp
using Microsoft.ApplicationInsights;
using Microsoft.ApplicationInsights.Extensibility;

var config = TelemetryConfiguration.CreateDefault();
config.ConnectionString = Environment.GetEnvironmentVariable(
    "APPLICATIONINSIGHTS_CONNECTION_STRING"
);
var telemetryClient = new TelemetryClient(config);
```

### PostgreSQL Integration

```hcl
resource "azurerm_postgresql_flexible_server" "main" {
  name                = "postgres-server"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location

  # ... other config ...

  # Enable diagnostic settings
  depends_on = [module.monitoring]
}

resource "azurerm_monitor_diagnostic_setting" "postgresql" {
  name                       = "postgres-diagnostics"
  target_resource_id         = azurerm_postgresql_flexible_server.main.id
  log_analytics_workspace_id = module.monitoring.log_analytics_workspace_id

  enabled_log {
    category = "PostgreSQLLogs"
  }

  metric {
    category = "AllMetrics"
    enabled  = true
  }
}
```

## Cost Optimization

### Estimated Monthly Costs (East US)

#### Staging Environment
- Log Analytics (5GB/day): ~$350/month
- Application Insights (100% sampling): ~$150/month
- Alerts (20 rules): ~$2/month
- **Total: ~$500/month**

#### Production Environment
- Log Analytics (unlimited, ~30GB/day): ~$2,100/month
- Application Insights (50% sampling): ~$200/month
- Alerts (30 rules): ~$3/month
- **Total: ~$2,300/month**

### Cost Reduction Strategies

#### 1. Adjust Retention

```hcl
# Staging: 30 days (minimum)
log_retention_days = 30

# Production: 90 days (compliance)
log_retention_days = 90
```

#### 2. Enable Daily Quota

```hcl
# Cap ingestion to prevent overage
daily_quota_gb = 5  # Staging
daily_quota_gb = 30 # Production
```

#### 3. Reduce Sampling

```hcl
# Staging: 100% for debugging
sampling_percentage = 100

# Production: 20-50% for cost control
sampling_percentage = 50
```

#### 4. Selective Diagnostics

Only enable diagnostics for critical resources, not all.

#### 5. Archive to Storage

```hcl
resource "azurerm_log_analytics_storage_insights" "archive" {
  name                = "archive-insights"
  resource_group_name = var.resource_group_name
  workspace_id        = module.monitoring.log_analytics_workspace_id
  storage_account_id  = azurerm_storage_account.archive.id
  storage_account_key = azurerm_storage_account.archive.primary_access_key
}
```

## Querying and Analysis

### Common KQL Queries

#### 1. Container Error Rate

```kql
ContainerLog
| where TimeGenerated > ago(1h)
| where LogEntry contains "error" or LogEntry contains "exception"
| summarize ErrorCount = count() by Namespace, Name
| order by ErrorCount desc
```

#### 2. API Performance

```kql
requests
| where timestamp > ago(24h)
| summarize
    RequestCount = count(),
    AvgDuration = avg(duration),
    P50 = percentile(duration, 50),
    P95 = percentile(duration, 95),
    P99 = percentile(duration, 99),
    FailureRate = (countif(success == false) * 100.0) / count()
    by name
| order by RequestCount desc
```

#### 3. Node Resource Usage

```kql
Perf
| where TimeGenerated > ago(1h)
| where ObjectName == "K8SNode"
| where CounterName in ("cpuUsageNanoCores", "memoryWorkingSetBytes")
| summarize
    AvgCPU = avg(CounterValue) / 1000000000,
    MaxCPU = max(CounterValue) / 1000000000,
    AvgMemoryGB = avg(CounterValue) / 1073741824
    by Computer, bin(TimeGenerated, 5m)
| render timechart
```

#### 4. Database Connection Pool

```kql
AzureMetrics
| where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL"
| where MetricName == "active_connections"
| summarize AvgConnections = avg(Average), MaxConnections = max(Maximum)
    by bin(TimeGenerated, 5m)
| render timechart
```

## Alert Management

### Tuning Alerts

#### 1. Reduce False Positives

```hcl
# Increase evaluation window
window_duration = "PT15M"  # 15 minutes instead of 5

# Require multiple failures
failing_periods {
  minimum_failing_periods_to_trigger_alert = 2
  number_of_evaluation_periods             = 3
}
```

#### 2. Maintenance Windows

Temporarily disable alerts during deployments:

```bash
# Disable action group
az monitor action-group update \
  --name critical-ag \
  --resource-group rg-monitoring \
  --set enabled=false

# Re-enable after maintenance
az monitor action-group update \
  --name critical-ag \
  --resource-group rg-monitoring \
  --set enabled=true
```

### Alert Best Practices

1. **Start Conservative** - Begin with higher thresholds, tune down
2. **Use Actionable Alerts** - Every alert should require action
3. **Document Runbooks** - Include resolution steps in descriptions
4. **Test Regularly** - Verify alert routing works
5. **Review Periodically** - Adjust thresholds based on patterns

## Troubleshooting

### Common Issues

#### 1. No Data Appearing

**Check Container Insights:**
```bash
kubectl get pods -n kube-system | grep omsagent
kubectl logs -n kube-system omsagent-xxxxx
```

**Verify Workspace Connection:**
```bash
az monitor log-analytics workspace show \
  --resource-group rg-monitoring \
  --workspace-name law-monitoring
```

#### 2. Too Many Alerts

- Increase thresholds
- Extend evaluation windows
- Add alert suppression rules

#### 3. Missing Logs

- Check diagnostic settings enabled
- Verify data retention period
- Confirm daily quota not exceeded

#### 4. High Costs

- Review top data sources: `Usage` table in Log Analytics
- Reduce sampling percentage
- Adjust retention periods
- Archive to cheaper storage

### Validation Queries

#### Check Data Ingestion

```kql
Usage
| where TimeGenerated > ago(7d)
| summarize DataSizeGB = sum(Quantity) / 1000 by DataType
| order by DataSizeGB desc
```

#### Verify Alert Coverage

```kql
AzureActivity
| where OperationNameValue contains "Microsoft.Insights/AlertRules"
| summarize Count = count() by OperationNameValue
```

## Security Considerations

### Access Control

```hcl
# Read-only access to monitoring
resource "azurerm_role_assignment" "monitoring_reader" {
  scope                = module.monitoring.log_analytics_workspace_id
  role_definition_name = "Monitoring Reader"
  principal_id         = var.devops_group_id
}

# Contributor for alert management
resource "azurerm_role_assignment" "monitoring_contributor" {
  scope                = module.monitoring.log_analytics_workspace_id
  role_definition_name = "Monitoring Contributor"
  principal_id         = var.sre_group_id
}
```

### Secure Secrets

```hcl
# Store sensitive values in Key Vault
resource "azurerm_key_vault_secret" "appinsights_key" {
  name         = "appinsights-instrumentation-key"
  value        = module.monitoring.application_insights_instrumentation_key
  key_vault_id = azurerm_key_vault.main.id
}
```

### Network Security

```hcl
# Private endpoint for Log Analytics
resource "azurerm_private_endpoint" "log_analytics" {
  name                = "pe-log-analytics"
  location            = var.location
  resource_group_name = var.resource_group_name
  subnet_id           = var.private_endpoint_subnet_id

  private_service_connection {
    name                           = "psc-log-analytics"
    private_connection_resource_id = module.monitoring.log_analytics_workspace_id
    is_manual_connection           = false
    subresource_names              = ["azuremonitor"]
  }
}
```

## Maintenance

### Regular Tasks

#### Weekly
- Review alert frequency and resolution times
- Check for anomalous data ingestion patterns

#### Monthly
- Analyze cost trends
- Tune alert thresholds
- Update dashboard queries

#### Quarterly
- Review retention policies
- Audit access permissions
- Update documentation

### Backup and Disaster Recovery

Log Analytics data is automatically replicated within Azure. For additional protection:

```hcl
# Export critical alerts to Storage
resource "azurerm_monitor_data_collection_rule" "export" {
  name                = "dcr-export-critical"
  resource_group_name = var.resource_group_name
  location            = var.location

  destinations {
    storage_blob {
      storage_account_id = azurerm_storage_account.backup.id
      container_name     = "monitoring-backup"
    }
  }
}
```

## References

- [Azure Monitor Pricing](https://azure.microsoft.com/en-us/pricing/details/monitor/)
- [KQL Quick Reference](https://docs.microsoft.com/en-us/azure/data-explorer/kql-quick-reference)
- [Alert Best Practices](https://docs.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-best-practices)
- [Container Insights](https://docs.microsoft.com/en-us/azure/azure-monitor/containers/container-insights-overview)
