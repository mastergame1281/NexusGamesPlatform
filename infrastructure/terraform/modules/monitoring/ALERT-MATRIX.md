# Alert Matrix - Azure Monitoring Module

## Alert Coverage Overview

This matrix shows all alerts configured by the monitoring module, their triggers, severity, and response requirements.

## Alert Categories

```
┌─────────────────────────────────────────────────────────────────────┐
│                        ALERT CATEGORIES                              │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐       │
│  │   AKS Cluster  │  │   PostgreSQL   │  │   Application  │       │
│  │   10 Alerts    │  │    4 Alerts    │  │    4 Alerts    │       │
│  └────────────────┘  └────────────────┘  └────────────────┘       │
│                                                                      │
│  ┌────────────────┐  ┌────────────────┐                            │
│  │  Redis Cache   │  │  Service Bus   │                            │
│  │   2 Alerts     │  │    1 Alert     │                            │
│  └────────────────┘  └────────────────┘                            │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

## AKS Cluster Alerts (Metric-Based)

| Alert Name | Metric | Threshold | Severity | Evaluation | Action Group |
|------------|--------|-----------|----------|------------|--------------|
| **aks-cpu-warning** | node_cpu_usage_percentage | > 70% | Warning (2) | 15m window, 5m freq | Warning |
| **aks-cpu-critical** | node_cpu_usage_percentage | > 90% | Critical (1) | 5m window, 1m freq | Critical |
| **aks-memory-warning** | node_memory_working_set_percentage | > 75% | Warning (2) | 15m window, 5m freq | Warning |
| **aks-memory-critical** | node_memory_working_set_percentage | > 90% | Critical (1) | 5m window, 1m freq | Critical |
| **pod-failed** | kube_pod_status_phase[Failed] | > 0 | Critical (1) | 5m window, 5m freq | Critical |
| **node-not-ready** | kube_node_status_condition[NotReady] | > 0 | Critical (0) | 5m window, 1m freq | Critical |

## AKS Container Alerts (Log-Based / KQL)

| Alert Name | Query Pattern | Threshold | Severity | Evaluation | Action Group |
|------------|---------------|-----------|----------|------------|--------------|
| **container-restarts** | PodRestartCount > 3 in 15m | > 1 match | Warning (2) | 15m window, 5m freq | Warning |
| **oom-killed** | ContainerStatusReason == "OOMKilled" | > 0 | Critical (1) | 15m window, 5m freq | Critical |
| **image-pull-backoff** | ContainerStatusReason == "ImagePullBackOff" | > 0 | Warning (2) | 15m window, 5m freq | Warning |
| **app-errors** | LogEntry contains "error" or "exception" | > 10 errors | Warning (2) | 15m window, 5m freq | Warning |

## PostgreSQL Database Alerts (Metric-Based)

| Alert Name | Metric | Threshold | Severity | Evaluation | Action Group |
|------------|--------|-----------|----------|------------|--------------|
| **db-cpu** | cpu_percent | > 80% | Warning (2) | 15m window, 5m freq | Warning |
| **db-connections** | active_connections | > 80 connections | Warning (2) | 15m window, 5m freq | Warning |
| **db-storage** | storage_percent | > 85% | Critical (1) | 15m window, 5m freq | Critical |
| **db-memory** | memory_percent | > 85% | Warning (2) | 15m window, 5m freq | Warning |
| **slow-queries** | Query duration > 1000ms, count > 10 | > 1 match | Warning (2) | 15m window, 5m freq | Warning |

## Application Performance Alerts (Log-Based / KQL)

| Alert Name | Query Pattern | Threshold | Severity | Evaluation | Action Group |
|------------|---------------|-----------|----------|------------|--------------|
| **high-latency** | requests P99 duration | > 5000ms | Warning (2) | 15m window, 5m freq | Warning |
| **failed-requests** | Failure rate > 5% | > 1 match | Warning (2) | 15m window, 5m freq | Warning |
| **unauthorized-access** | 401/403 responses > 20 per IP | > 1 match | Critical (1) | 15m window, 5m freq | Critical |

## Redis Cache Alerts (Metric-Based)

| Alert Name | Metric | Threshold | Severity | Evaluation | Action Group |
|------------|--------|-----------|----------|------------|--------------|
| **redis-server-load** | serverLoad | > 80% | Warning (2) | 15m window, 5m freq | Warning |
| **redis-memory** | usedmemorypercentage | > 90% | Critical (1) | 15m window, 5m freq | Critical |

## Service Bus Alerts (Metric-Based)

| Alert Name | Metric | Threshold | Severity | Evaluation | Action Group |
|------------|--------|-----------|----------|------------|--------------|
| **servicebus-deadletter** | DeadletteredMessages | > 10 | Warning (2) | 15m window, 5m freq | Warning |

## Alert Severity Levels

| Severity | Level | Response Time | Notification Channels | On-Call? | Use Case |
|----------|-------|---------------|----------------------|----------|----------|
| **0** | Critical | Immediate | PagerDuty + Email + Slack | Yes | Node down, cluster unavailable |
| **1** | Error | < 15 minutes | Email + Slack | Yes | Service degraded, data risk |
| **2** | Warning | < 1 hour | Email + Slack | No | Potential issues, trends |
| **3** | Info | Next business day | Email | No | FYI notifications |

## Action Group Routing

```
┌──────────────────────────────────────────────────────────────────┐
│                     Alert Routing Flow                            │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Alert Triggered                                                  │
│       ↓                                                           │
│  ┌────┴────────────────────────────────────────┐                 │
│  │  Severity Check                             │                 │
│  └────┬─────────┬─────────┬────────────────────┘                 │
│       ↓         ↓         ↓                                       │
│  Critical   Warning    Info                                       │
│       ↓         ↓         ↓                                       │
│  ┌────┴───┐ ┌──┴────┐ ┌──┴────┐                                  │
│  │PagerDuty│ │Email  │ │Email  │                                  │
│  │  +      │ │  +    │ │       │                                  │
│  │Email    │ │Slack  │ │       │                                  │
│  │  +      │ └───────┘ └───────┘                                  │
│  │Slack    │                                                      │
│  └─────────┘                                                      │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

## Alert Tuning Guide

### When to Adjust Thresholds

#### Too Many False Positives
```hcl
# Increase threshold
cpu_warning_threshold = 80  # was 70

# Extend evaluation window
window_size = "PT30M"  # was PT15M

# Require sustained condition
failing_periods {
  minimum_failing_periods_to_trigger_alert = 2
  number_of_evaluation_periods             = 3
}
```

#### Missing Real Issues
```hcl
# Decrease threshold
cpu_warning_threshold = 60  # was 70

# Shorten evaluation window
window_size = "PT5M"  # was PT15M

# Trigger on first occurrence
failing_periods {
  minimum_failing_periods_to_trigger_alert = 1
  number_of_evaluation_periods             = 1
}
```

## Environment-Specific Configurations

### Development
```hcl
# Relaxed thresholds, email only
cpu_warning_threshold = 85
memory_warning_threshold = 85
error_count_threshold = 50
enable_log_alerts = false  # Reduce noise
```

### Staging
```hcl
# Production-like thresholds, email + Slack
cpu_warning_threshold = 70
memory_warning_threshold = 75
error_count_threshold = 10
enable_log_alerts = true
```

### Production
```hcl
# Strict thresholds, full alerting
cpu_warning_threshold = 60
cpu_critical_threshold = 85
memory_warning_threshold = 70
error_count_threshold = 5
latency_threshold_ms = 3000
# All channels enabled
```

## Alert Response Runbooks

### Node Not Ready
1. Check node status: `kubectl get nodes`
2. Check node events: `kubectl describe node <node-name>`
3. Check kubelet logs: `kubectl logs -n kube-system <kubelet-pod>`
4. If unrecoverable, drain and replace node

### OOMKilled Pods
1. Identify pod: Check alert details
2. Check resource limits: `kubectl describe pod <pod-name>`
3. Review memory usage: Check Application Insights
4. Increase memory limits or optimize application
5. Redeploy with adjusted resources

### High Database CPU
1. Check active queries: `SELECT * FROM pg_stat_activity`
2. Identify slow queries: Review Log Analytics
3. Check for missing indexes
4. Consider scaling up database tier
5. Review application query patterns

### High API Latency
1. Check Application Insights for slow endpoints
2. Review database query performance
3. Check external dependency latency
4. Review cache hit rates (Redis)
5. Consider scaling resources or optimizing code

## Alert Maintenance Schedule

### Weekly
- [ ] Review alert frequency report
- [ ] Check for flapping alerts (firing/resolving repeatedly)
- [ ] Verify on-call rotation is current

### Monthly
- [ ] Analyze alert response times
- [ ] Review and tune thresholds based on trends
- [ ] Update runbook documentation
- [ ] Test alert routing (PagerDuty, Slack, Email)

### Quarterly
- [ ] Review all alert rules for relevance
- [ ] Audit action group memberships
- [ ] Test disaster recovery procedures
- [ ] Update cost optimization settings

## Testing Alerts

### Manual Testing

```bash
# Test PagerDuty integration
curl -X POST "${pagerduty_webhook_url}" \
  -H "Content-Type: application/json" \
  -d '{
    "schemaVersion": "azureMonitorCommonAlertSchema",
    "data": {
      "essentials": {
        "alertRule": "Test Alert",
        "severity": "Sev1"
      }
    }
  }'

# Test Slack integration
curl -X POST "${slack_webhook_url}" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Test alert from Azure Monitoring"
  }'
```

### Create Test Conditions

```bash
# Trigger high CPU alert
kubectl run cpu-stress --image=containerstack/cpustress -- --cpu 4 --timeout 300s

# Trigger OOM alert
kubectl run memory-stress --image=polinux/stress -- --vm 1 --vm-bytes 2G

# Trigger failed pod alert
kubectl run failing-pod --image=busybox --restart=Never -- sh -c "exit 1"
```

## Cost Impact by Alert Type

| Category | Alerts | Approximate Monthly Cost |
|----------|--------|-------------------------|
| Metric Alerts (AKS, DB, Redis) | 15 | $1.50 (15 × $0.10) |
| Log Alerts (KQL-based) | 8 | $2.00 (8 × $0.25) |
| Action Groups | 3 | Free |
| **Total** | **26** | **~$3.50/month** |

Note: Alert costs are minimal compared to Log Analytics ingestion costs ($2.30/GB).

## Key Performance Indicators (KPIs)

Track these metrics to measure alerting effectiveness:

1. **Mean Time to Detect (MTTD)** - How quickly issues are detected
2. **Mean Time to Acknowledge (MTTA)** - Response time to alerts
3. **Mean Time to Resolve (MTTR)** - Time to fix issues
4. **False Positive Rate** - Percentage of non-actionable alerts
5. **Alert Coverage** - Percentage of incidents detected by alerts

## References

- [Azure Monitor Alert Pricing](https://azure.microsoft.com/en-us/pricing/details/monitor/)
- [KQL Query Best Practices](https://docs.microsoft.com/en-us/azure/data-explorer/kusto/query/best-practices)
- [Alert Management Best Practices](https://docs.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-best-practices)
