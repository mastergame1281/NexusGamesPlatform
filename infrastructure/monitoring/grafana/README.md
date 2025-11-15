# Grafana Dashboards for API Gateway

Pre-configured Grafana dashboards for monitoring the Nexus Games API Gateway.

## Dashboards

### 1. API Gateway - Overview
**File:** `dashboards/api-gateway-overview.json`

**Metrics:**
- Request rate (req/s)
- Request duration (p50, p95, p99)
- Total requests
- Error rate %
- Active connections
- Cache hit rate %
- Status code distribution
- Rate limit hits
- Top routes by request count

**Use Case:** General health monitoring and quick status overview.

---

### 2. API Gateway - Performance
**File:** `dashboards/api-gateway-performance.json`

**Metrics:**
- Request duration heatmap
- CPU & memory usage
- Throughput by route
- Average response time by status code
- Cache performance (hits/misses)
- Authentication attempts
- p99 latency
- Total throughput
- Average response time

**Use Case:** Performance analysis and optimization.

---

### 3. API Gateway - Errors & Alerts
**File:** `dashboards/api-gateway-errors.json`

**Metrics:**
- Error rate by status code
- 4xx errors
- 5xx errors
- Failed authentication attempts
- Circuit breaker status
- Recent errors table

**Alerts:**
- High error rate (> 5%)

**Use Case:** Error monitoring and debugging.

---

## Installation

### Option 1: Import via Grafana UI

1. Open Grafana
2. Go to **Dashboards** → **Import**
3. Upload JSON file or paste JSON content
4. Select Prometheus datasource
5. Click **Import**

### Option 2: Provision via ConfigMap (Kubernetes)

```bash
# Create ConfigMap with dashboard JSONs
kubectl create configmap grafana-dashboards \
  --from-file=dashboards/ \
  --namespace=monitoring

# Update Grafana deployment to mount ConfigMap
kubectl edit deployment grafana -n monitoring
```

Add volume mount:
```yaml
volumes:
  - name: dashboards
    configMap:
      name: grafana-dashboards
volumeMounts:
  - name: dashboards
    mountPath: /etc/grafana/provisioning/dashboards
```

### Option 3: Provision via File (Docker)

```yaml
# docker-compose.yml
services:
  grafana:
    image: grafana/grafana:latest
    volumes:
      - ./grafana/dashboards:/etc/grafana/provisioning/dashboards
      - ./grafana/provisioning/dashboards.yaml:/etc/grafana/provisioning/dashboards/dashboards.yaml
      - ./grafana/provisioning/datasources.yaml:/etc/grafana/provisioning/datasources/datasources.yaml
    ports:
      - "3001:3000"
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin
```

## Datasources

### Prometheus
- **URL:** http://prometheus:9090
- **Type:** Prometheus
- **Scrape Interval:** 30s

### Jaeger (Optional)
- **URL:** http://jaeger-query:16686
- **Type:** Jaeger
- **Traces to Logs:** Enabled

## Alerts

### High Error Rate
- **Condition:** Error rate > 5%
- **Duration:** 5 minutes
- **Severity:** Warning

### High p99 Latency
- **Condition:** p99 latency > 500ms
- **Duration:** 5 minutes
- **Severity:** Warning

### Low Cache Hit Rate
- **Condition:** Cache hit rate < 50%
- **Duration:** 10 minutes
- **Severity:** Info

## Customization

### Add New Panel

1. Click **Add Panel**
2. Select **Query** type
3. Enter PromQL query:
   ```promql
   rate(http_requests_total{job="api-gateway"}[5m])
   ```
4. Configure visualization
5. Click **Apply**

### Example PromQL Queries

**Request Rate:**
```promql
rate(http_requests_total{job="api-gateway"}[5m])
```

**Error Rate:**
```promql
sum(rate(http_requests_total{job="api-gateway",status_code=~"5.."}[5m]))
/
sum(rate(http_requests_total{job="api-gateway"}[5m])) * 100
```

**p95 Latency:**
```promql
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job="api-gateway"}[5m]))
```

**Cache Hit Rate:**
```promql
sum(rate(cache_hits_total[5m]))
/
(sum(rate(cache_hits_total[5m])) + sum(rate(cache_misses_total[5m]))) * 100
```

## Dashboard Variables

Create variables for filtering:

**Service:**
```
label_values(http_requests_total{job="api-gateway"}, service)
```

**Route:**
```
label_values(http_requests_total{job="api-gateway"}, route)
```

**Status Code:**
```
label_values(http_requests_total{job="api-gateway"}, status_code)
```

## Best Practices

1. **Use Time Ranges Wisely**
   - Short-term (5m-1h): Real-time monitoring
   - Medium-term (1h-6h): Performance analysis
   - Long-term (24h+): Trend analysis

2. **Set Appropriate Refresh Rates**
   - Overview: 10s
   - Performance: 30s
   - Errors: 10s

3. **Configure Alerts**
   - Critical: Immediate notification
   - Warning: 5-10 minute delay
   - Info: 15+ minute delay

4. **Use Panel Links**
   - Link overview → detailed dashboards
   - Link errors → logs/traces

5. **Organize Panels**
   - Group related metrics
   - Most important metrics at top
   - Use rows for logical separation

## Troubleshooting

### No Data Displayed

1. **Check Prometheus Connection:**
   ```bash
   curl http://localhost:9090/api/v1/query?query=up
   ```

2. **Verify Metrics Endpoint:**
   ```bash
   curl http://api-gateway:3000/metrics
   ```

3. **Check Job Label:**
   ```promql
   up{job="api-gateway"}
   ```

### Incorrect Values

1. **Check Time Range**
2. **Verify PromQL Query**
3. **Check Metric Labels**

### Performance Issues

1. **Reduce Query Range**
2. **Use Recording Rules**
3. **Increase Scrape Interval**

## Recording Rules

For better performance, create recording rules:

```yaml
groups:
  - name: api_gateway
    interval: 30s
    rules:
      - record: api_gateway:request_rate:5m
        expr: rate(http_requests_total{job="api-gateway"}[5m])

      - record: api_gateway:error_rate:5m
        expr: sum(rate(http_requests_total{job="api-gateway",status_code=~"5.."}[5m])) / sum(rate(http_requests_total{job="api-gateway"}[5m]))

      - record: api_gateway:p99_latency:5m
        expr: histogram_quantile(0.99, rate(http_request_duration_seconds_bucket{job="api-gateway"}[5m]))
```

## Support

- Grafana Docs: https://grafana.com/docs/
- Prometheus Query: https://prometheus.io/docs/prometheus/latest/querying/basics/
- Dashboard Examples: https://grafana.com/grafana/dashboards/
