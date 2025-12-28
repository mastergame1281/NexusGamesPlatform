# 📈 Observability & Monitoring Strategy

**Owner:** SRE Team
**Status:** 🔴 Not Started
**Priority:** P0 (Blocker)
**Target Date:** ________
**Last Updated:** 2025-12-28

---

## 📋 Overview

Comprehensive monitoring, logging, and alerting strategy for NexusGamesPlatform production environment.

**Objective:** Achieve observability that enables:
- Early detection of issues (before users notice)
- Rapid troubleshooting (MTTD < 5 min, MTTR < 15 min)
- Capacity planning with data-driven decisions
- SLA/SLO tracking and reporting

---

## 🎯 Monitoring Stack Decision

### Stack Selection

**Decision:** [ ] Option A [ ] Option B [ ] Option C

#### Option A: Self-Hosted (Prometheus + Grafana + Loki)

**Components:**
- Prometheus: Metrics collection
- Grafana: Visualization
- Loki: Log aggregation
- Jaeger/Tempo: Distributed tracing (optional)

**Pros:**
- Full control, customizable
- No per-GB ingestion costs
- Industry standard for Kubernetes
- Large community, many integrations

**Cons:**
- Requires operational overhead
- Need to manage storage, HA
- Team needs to learn stack

**Estimated Cost:** $200-500/month (storage, compute)

---

#### Option B: Azure Monitor + Application Insights

**Components:**
- Azure Monitor: Metrics & logs
- Application Insights: APM
- Log Analytics Workspace: Query engine

**Pros:**
- Fully managed, no ops overhead
- Tight Azure integration
- Good for .NET/Node.js apps

**Cons:**
- Per-GB ingestion costs (can get expensive)
- Limited customization
- Vendor lock-in

**Estimated Cost:** $500-2000/month (depends on log volume)

---

#### Option C: Hybrid (Prometheus + Azure Monitor)

**Components:**
- Prometheus: Metrics (self-hosted)
- Grafana: Dashboards
- Azure Monitor: Logs only
- Cost optimization: Keep metrics local

**Pros:**
- Best of both worlds
- Cost-effective
- Flexibility

**Cons:**
- More complex setup
- Two systems to manage

**Estimated Cost:** $300-800/month

---

**Recommended:** Option C (Hybrid)

**Reasoning:**
- Metrics: High volume, cheap to store locally
- Logs: Lower volume, easier to send to Azure for long-term retention
- Best cost/performance balance

---

## 📊 Metrics Strategy

### Infrastructure Metrics

**Collection Method:** Prometheus with node-exporter, kube-state-metrics

| Metric Category | Specific Metrics | Scrape Interval | Retention |
|----------------|------------------|-----------------|-----------|
| **Node Resources** | CPU, Memory, Disk I/O, Network | 15s | 15 days |
| **Pod Resources** | CPU usage, Memory usage, Restarts | 15s | 15 days |
| **Cluster Health** | Node status, Pod status, API server latency | 30s | 30 days |
| **Persistent Volumes** | Disk usage, IOPS, throughput | 60s | 15 days |

**Prometheus Configuration:**

```yaml
# prometheus-config.yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  # Kubernetes API Server
  - job_name: 'kubernetes-apiservers'
    kubernetes_sd_configs:
    - role: endpoints
    scheme: https
    tls_config:
      ca_file: /var/run/secrets/kubernetes.io/serviceaccount/ca.crt
    bearer_token_file: /var/run/secrets/kubernetes.io/serviceaccount/token

  # Node Exporter
  - job_name: 'kubernetes-nodes'
    kubernetes_sd_configs:
    - role: node
    relabel_configs:
    - action: labelmap
      regex: __meta_kubernetes_node_label_(.+)

  # Pods
  - job_name: 'kubernetes-pods'
    kubernetes_sd_configs:
    - role: pod
    relabel_configs:
    - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_scrape]
      action: keep
      regex: true
    - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_path]
      action: replace
      target_label: __metrics_path__
      regex: (.+)
    - source_labels: [__address__, __meta_kubernetes_pod_annotation_prometheus_io_port]
      action: replace
      regex: ([^:]+)(?::\d+)?;(\d+)
      replacement: $1:$2
      target_label: __address__
```

---

### Application Metrics

**Instrumentation:** Prometheus client libraries

| Service | Metrics Port | Key Metrics |
|---------|--------------|-------------|
| auth-service | 9090 | Login attempts, token validations, failed auths |
| money-matrix | 9090 | Payment attempts, success rate, provider latency |
| gammatrix-core | 9090 | Game launches, active sessions, bet amounts |
| session-service | 9090 | Active connections, WebSocket errors |
| bonus-engine | 9090 | Bonus redemptions, bonus value distributed |

**Standard Metrics (All Services):**

```javascript
// Node.js example with prom-client
const promClient = require('prom-client');

// HTTP request metrics
const httpRequestDuration = new promClient.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.001, 0.01, 0.1, 0.5, 1, 2, 5]
});

const httpRequestTotal = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status_code']
});

// Business metrics
const paymentAttempts = new promClient.Counter({
  name: 'payment_attempts_total',
  help: 'Total payment attempts',
  labelNames: ['provider', 'status', 'tenant_id']
});

const activePlayerSessions = new promClient.Gauge({
  name: 'active_player_sessions',
  help: 'Current active player sessions',
  labelNames: ['tenant_id']
});

// Expose metrics endpoint
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', promClient.register.contentType);
  res.end(await promClient.register.metrics());
});
```

---

### Business Metrics

**Custom Metrics for NexusGamesPlatform:**

| Metric | Type | Labels | Purpose |
|--------|------|--------|---------|
| `payment_attempts_total` | Counter | provider, status, tenant_id | Track payment volume & success rate |
| `payment_amount_total` | Counter | provider, currency, tenant_id | Track revenue |
| `game_launches_total` | Counter | game_id, tenant_id | Track game popularity |
| `active_player_sessions` | Gauge | tenant_id | Real-time player count |
| `bonus_redemptions_total` | Counter | bonus_type, tenant_id | Bonus usage |
| `bonus_value_distributed` | Counter | currency, tenant_id | Bonus liability |
| `affiliate_clicks_total` | Counter | affiliate_id, tenant_id | Affiliate performance |
| `api_request_duration_seconds` | Histogram | method, endpoint, status | API performance |

---

## 📝 Logging Strategy

### Log Levels

**Production Standard:**

| Environment | Default Level | Debug Enabled |
|-------------|--------------|---------------|
| Production | INFO | NO (only via feature flag) |
| Staging | DEBUG | YES |
| Development | DEBUG | YES |

**When to Use Each Level:**

- **ERROR:** Unrecoverable errors, exceptions thrown
- **WARN:** Recoverable errors, degraded functionality
- **INFO:** Business events (payment completed, user logged in)
- **DEBUG:** Detailed troubleshooting (disabled in prod)

---

### Structured Logging

**Format:** JSON (for easy parsing)

**Required Fields:**
```json
{
  "timestamp": "2025-12-28T10:30:45.123Z",
  "level": "INFO",
  "service": "money-matrix",
  "trace_id": "abc123def456",
  "tenant_id": "tenant-1",
  "user_id": "user-123",
  "message": "Payment processed successfully",
  "context": {
    "payment_id": "pay_xyz",
    "amount": 100.00,
    "currency": "BDT",
    "provider": "pay2local"
  }
}
```

**Implementation (Node.js with Winston):**

```javascript
const winston = require('winston');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'money-matrix',
    environment: process.env.NODE_ENV
  },
  transports: [
    new winston.transports.Console(),
    // For production: send to centralized logging
    // new winston.transports.Http({ host: 'logs.example.com' })
  ]
});

// Usage
logger.info('Payment processed successfully', {
  trace_id: req.id,
  tenant_id: req.user.tenantId,
  user_id: req.user.id,
  context: {
    payment_id: payment.id,
    amount: payment.amount,
    currency: payment.currency,
    provider: payment.provider
  }
});
```

---

### Log Aggregation

**Stack:** Loki (lightweight alternative to ELK)

**Architecture:**
```
Application Pods → Promtail (agent) → Loki (server) → Grafana (query UI)
```

**Promtail Configuration:**

```yaml
# promtail-config.yaml
server:
  http_listen_port: 9080
  grpc_listen_port: 0

positions:
  filename: /tmp/positions.yaml

clients:
  - url: http://loki:3100/loki/api/v1/push

scrape_configs:
  - job_name: kubernetes-pods
    kubernetes_sd_configs:
      - role: pod
    pipeline_stages:
      - docker: {}
      - json:
          expressions:
            level: level
            timestamp: timestamp
            service: service
            tenant_id: tenant_id
      - labels:
          level:
          service:
          tenant_id:
    relabel_configs:
      - source_labels: [__meta_kubernetes_pod_label_app]
        target_label: app
      - source_labels: [__meta_kubernetes_namespace]
        target_label: namespace
```

---

### Log Retention

| Log Type | Retention | Storage Tier | Estimated Size | Cost/Month |
|----------|-----------|--------------|----------------|------------|
| Application Logs | 90 days | Hot (Loki) | 50 GB/day | $150 |
| Security Audit Logs | 2 years | Cool (Azure Blob) | 5 GB/day | $50 |
| Financial Transaction Logs | 7 years | Archive (Azure Blob) | 2 GB/day | $20 |
| Infrastructure Logs | 30 days | Hot (Loki) | 20 GB/day | $60 |

**Total Log Storage Cost:** ~$280/month

---

### Sensitive Data Masking

**Never Log:**
- Credit card numbers (PCI DSS violation)
- Passwords
- JWT tokens (full token, only log header)
- API keys
- SSNs, passport numbers

**Masking Example:**

```javascript
function maskSensitiveData(data) {
  const masked = { ...data };

  // Mask credit card
  if (masked.creditCard) {
    masked.creditCard = masked.creditCard.replace(/\d(?=\d{4})/g, '*');
  }

  // Mask JWT (keep first 20 chars for debugging)
  if (masked.token) {
    masked.token = masked.token.substring(0, 20) + '...';
  }

  // Remove sensitive fields entirely
  delete masked.password;
  delete masked.apiKey;

  return masked;
}

logger.info('User action', maskSensitiveData(userData));
```

---

## 🔍 Distributed Tracing (Optional)

**Tool:** Jaeger or Tempo

**Use Case:** Trace requests across microservices

**Example Trace:**
```
Player Login Request
├─ Kong Gateway (10ms)
├─ auth-service /login (50ms)
│  ├─ Database query: check credentials (20ms)
│  ├─ Redis: session create (5ms)
│  └─ JWT token generation (15ms)
└─ Response (200 OK)

Total: 60ms
```

**Implementation (OpenTelemetry):**

```javascript
const { NodeTracerProvider } = require('@opentelemetry/sdk-trace-node');
const { JaegerExporter } = require('@opentelemetry/exporter-jaeger');

const provider = new NodeTracerProvider();
const exporter = new JaegerExporter({
  serviceName: 'auth-service',
  endpoint: 'http://jaeger-collector:14268/api/traces'
});

provider.addSpanProcessor(new BatchSpanProcessor(exporter));
provider.register();

// Instrument Express
const { ExpressInstrumentation } = require('@opentelemetry/instrumentation-express');
new ExpressInstrumentation().enable();
```

**Sampling:** 10% in production (reduce overhead)

---

## 🚨 Alerting Rules

### Critical Alerts (P0 - Page Immediately)

**PagerDuty Integration Required**

| Alert Name | Condition | Threshold | Duration | Action |
|------------|-----------|-----------|----------|--------|
| `ServiceDown` | Pod not ready | 0 healthy pods | 2 min | Page on-call |
| `HighErrorRate` | 5xx error rate | > 5% | 5 min | Page on-call |
| `PaymentFailureSpike` | Payment failures | > 10% | 5 min | Page on-call |
| `DatabaseDown` | DB connection fail | All pods failing | 1 min | Page on-call + DB team |
| `DiskFull` | Disk usage | > 90% | 5 min | Page on-call |
| `SSLExpiring` | Certificate expiry | < 7 days | - | Page on-call |

**Prometheus Alert Rules:**

```yaml
# alerts.yaml
groups:
  - name: critical
    interval: 30s
    rules:
      - alert: ServiceDown
        expr: up{job="kubernetes-pods"} == 0
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Service {{ $labels.app }} is down"
          description: "{{ $labels.app }} has been down for more than 2 minutes"

      - alert: HighErrorRate
        expr: |
          (
            sum(rate(http_requests_total{status_code=~"5.."}[5m])) by (app)
            /
            sum(rate(http_requests_total[5m])) by (app)
          ) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate on {{ $labels.app }}"
          description: "{{ $labels.app }} has {{ $value | humanizePercentage }} error rate"

      - alert: PaymentFailureSpike
        expr: |
          (
            sum(rate(payment_attempts_total{status="failed"}[5m])) by (provider)
            /
            sum(rate(payment_attempts_total[5m])) by (provider)
          ) > 0.10
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Payment failures high for {{ $labels.provider }}"
          description: "{{ $labels.provider }} has {{ $value | humanizePercentage }} failure rate"

      - alert: DatabaseConnectionFailure
        expr: up{job="postgres-exporter"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Database is unreachable"
          description: "PostgreSQL database has been unreachable for 1 minute"

      - alert: DiskSpaceCritical
        expr: |
          (
            node_filesystem_avail_bytes{mountpoint="/"}
            /
            node_filesystem_size_bytes{mountpoint="/"}
          ) < 0.10
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Disk space critical on {{ $labels.instance }}"
          description: "{{ $labels.instance }} has less than 10% disk space remaining"
```

---

### Warning Alerts (P1 - Investigate During Business Hours)

| Alert Name | Condition | Threshold | Action |
|------------|-----------|-----------|--------|
| `HighLatency` | API p95 latency | > 500ms | Slack notification |
| `PodRestartLoop` | Pod restarts | > 5 in 10min | Slack notification |
| `HighMemoryUsage` | Memory usage | > 80% | Slack notification |
| `HighCPUUsage` | CPU usage | > 80% | Slack notification |
| `KafkaConsumerLag` | Consumer lag | > 10,000 msgs | Slack notification |

**Slack Integration:**

```yaml
# alertmanager-config.yaml
global:
  slack_api_url: 'https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK'

route:
  receiver: 'slack-notifications'
  group_by: ['alertname', 'severity']
  group_wait: 10s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - match:
        severity: critical
      receiver: 'pagerduty'
    - match:
        severity: warning
      receiver: 'slack-notifications'

receivers:
  - name: 'pagerduty'
    pagerduty_configs:
      - service_key: 'YOUR_PAGERDUTY_KEY'

  - name: 'slack-notifications'
    slack_configs:
      - channel: '#production-alerts'
        title: '{{ range .Alerts }}{{ .Annotations.summary }}{{ end }}'
        text: '{{ range .Alerts }}{{ .Annotations.description }}{{ end }}'
```

---

## 📊 Dashboards

### Dashboard Inventory

| Dashboard Name | Audience | Key Metrics | Link |
|----------------|----------|-------------|------|
| **Executive Summary** | Leadership | Active players, revenue, uptime | TBD |
| **Operations Overview** | SRE | Service health, resource usage, errors | TBD |
| **Money Matrix** | FinOps | Payment volume, success rate, provider health | TBD |
| **Gammatrix Core** | Product | Game launches, active sessions, popular games | TBD |
| **Infrastructure** | DevOps | Node health, pod status, resource usage | TBD |
| **Tenant Dashboard** | Per-tenant | Tenant-specific metrics, player activity | TBD |

---

### Example: Operations Overview Dashboard

**Panels:**

1. **Service Health**
   - Up/Down status (green/red indicators)
   - Last restart time
   - Current replica count

2. **Request Volume**
   - HTTP requests/second (time series)
   - Breakdown by service
   - Success vs Error rate

3. **Latency**
   - API latency p50, p95, p99 (time series)
   - Breakdown by endpoint
   - Target SLO line (500ms)

4. **Error Rate**
   - 4xx vs 5xx errors (pie chart)
   - Error rate over time (time series)
   - Top error messages (table)

5. **Resource Usage**
   - CPU usage per service (stacked area)
   - Memory usage per service (stacked area)
   - Pod count (auto-scaling visualization)

6. **Database**
   - Connection pool usage
   - Active connections
   - Query latency
   - Locks

**Grafana JSON:** (Template to be created)

---

## 📏 SLI/SLO/SLA Definitions

### Service Level Indicators (SLIs)

**What we measure:**

| SLI | Definition | Measurement |
|-----|------------|-------------|
| **Availability** | % of time service is up | `(uptime / total_time) * 100` |
| **Latency** | % of requests < 500ms | `(requests_under_500ms / total_requests) * 100` |
| **Error Rate** | % of requests that succeed | `((total - errors) / total) * 100` |
| **Throughput** | Requests per second | `rate(http_requests_total[1m])` |

---

### Service Level Objectives (SLOs)

**What we commit to internally:**

| Service | Availability SLO | Latency SLO (p95) | Error Budget |
|---------|-----------------|-------------------|--------------|
| auth-service | 99.9% | < 300ms | 43 min/month |
| money-matrix | 99.9% | < 500ms | 43 min/month |
| gammatrix-core | 99.5% | < 500ms | 3.6 hrs/month |
| session-service | 99.5% | < 200ms | 3.6 hrs/month |

**Error Budget Calculation:**
```
30 days = 43,200 minutes
99.9% uptime = 0.1% downtime allowed
Error budget = 43,200 * 0.001 = 43.2 minutes
```

---

### Service Level Agreements (SLAs)

**What we commit to customers:**

| Tier | Availability | Latency | Support Response |
|------|--------------|---------|------------------|
| **Free** | 95% | Best effort | Community |
| **Starter** | 99% | p95 < 1s | Email (24h) |
| **Professional** | 99.5% | p95 < 500ms | Email (4h) |
| **Enterprise** | 99.9% | p95 < 300ms | Phone (1h) |

**Penalty:** Credits for SLA violations

---

## 🎯 Monitoring Checklist

### Setup Tasks

- [ ] Deploy Prometheus to cluster
- [ ] Deploy Grafana to cluster
- [ ] Deploy Loki for log aggregation
- [ ] Deploy Promtail on all nodes
- [ ] Configure Prometheus scrape configs
- [ ] Create AlertManager configuration
- [ ] Integrate with PagerDuty
- [ ] Integrate with Slack
- [ ] Create all dashboards (6 total)
- [ ] Configure data retention policies
- [ ] Set up backup for metrics data
- [ ] Test alerting (trigger test alerts)
- [ ] Document query examples
- [ ] Train team on Grafana usage

### Application Instrumentation

- [ ] Add Prometheus client to all services
- [ ] Expose /metrics endpoint (port 9090)
- [ ] Implement standard HTTP metrics
- [ ] Implement business metrics
- [ ] Add structured logging (JSON)
- [ ] Add trace_id to all logs
- [ ] Implement log masking for sensitive data
- [ ] Configure log levels (INFO in prod)
- [ ] Test metric collection in staging
- [ ] Validate log aggregation

---

## 📎 Resources

**Prometheus:**
- Docs: https://prometheus.io/docs/
- Best Practices: https://prometheus.io/docs/practices/naming/

**Grafana:**
- Dashboards: https://grafana.com/grafana/dashboards/
- Docs: https://grafana.com/docs/

**Loki:**
- Docs: https://grafana.com/docs/loki/latest/

**OpenTelemetry:**
- Docs: https://opentelemetry.io/docs/

---

**Approvals:**

- [ ] SRE Lead: _________________ Date: _______
- [ ] DevOps Lead: _________________ Date: _______
- [ ] Engineering Lead: _________________ Date: _______
