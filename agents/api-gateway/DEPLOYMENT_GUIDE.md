# Nexus API Gateway - Complete Deployment Guide

Comprehensive guide for deploying the API Gateway to production.

## 📋 Table of Contents

1. [Prerequisites](#prerequisites)
2. [Local Development](#local-development)
3. [Kubernetes Deployment](#kubernetes-deployment)
4. [Monitoring Setup](#monitoring-setup)
5. [SDK Generation](#sdk-generation)
6. [Testing](#testing)
7. [Production Checklist](#production-checklist)
8. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Tools

- **Docker** 20.10+
- **Docker Compose** 2.0+
- **Node.js** 18+
- **npm** 9+
- **kubectl** 1.24+ (for Kubernetes)
- **Helm** 3.0+ (optional, for Kubernetes)

### Optional Tools

- **k9s** - Kubernetes CLI dashboard
- **kubectx** - Switch between Kubernetes contexts
- **stern** - Multi-pod log tailing

---

## Local Development

### 1. Quick Start (5 minutes)

```bash
# Clone repository
cd agents/api-gateway

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Start infrastructure
npm run kong:start

# Wait for services to be healthy (30-60 seconds)
docker-compose ps

# Configure Kong Gateway
npm run kong:configure

# Build TypeScript
npm run build

# Start gateway
npm run dev
```

### 2. Verify Installation

```bash
# Health check
curl http://localhost:3000/health

# Readiness check
curl http://localhost:3000/ready

# Metrics
curl http://localhost:3000/metrics

# Documentation
open http://localhost:3000/docs
```

### 3. Start GraphQL Gateway (Optional)

```bash
# In a new terminal
npm run graphql:start

# Access playground
open http://localhost:4000/graphql
```

### 4. Access Monitoring Tools

| Service | URL | Purpose |
|---------|-----|---------|
| API Gateway | http://localhost:3000 | Main gateway |
| Swagger UI | http://localhost:3000/docs/swagger | API documentation |
| GraphQL Playground | http://localhost:4000 | GraphQL explorer |
| Kong Admin | http://localhost:8001 | Kong management |
| Jaeger UI | http://localhost:16686 | Distributed tracing |
| Prometheus | http://localhost:9090 | Metrics database |

---

## Kubernetes Deployment

### 1. Build Docker Image

```bash
# Build image
docker build -t nexusgames/api-gateway:1.0.0 .

# Test image locally
docker run -p 3000:3000 \
  -e JWT_SECRET=test-secret \
  nexusgames/api-gateway:1.0.0

# Push to registry
docker push nexusgames/api-gateway:1.0.0
```

### 2. Update Secrets

**CRITICAL: Change secrets before deploying!**

```bash
# Create namespace
kubectl create namespace nexus-gateway

# Generate and create JWT secret
kubectl create secret generic api-gateway-secrets \
  --from-literal=JWT_SECRET=$(openssl rand -base64 32) \
  --from-literal=JWT_EXPIRES_IN=24h \
  --from-literal=OAUTH_CLIENT_ID=your-oauth-client-id \
  --from-literal=OAUTH_CLIENT_SECRET=your-oauth-client-secret \
  --from-literal=OAUTH_ISSUER_URL=https://auth.nexusgames.com \
  --namespace=nexus-gateway

# Create TLS certificate
kubectl create secret tls api-gateway-tls \
  --cert=path/to/tls.crt \
  --key=path/to/tls.key \
  --namespace=nexus-gateway
```

### 3. Update Configuration

Edit `infrastructure/kubernetes/api-gateway/configmap.yaml`:

```yaml
data:
  # Update service URLs
  ANALYTICS_SERVICE_URL: "http://analytics-service:4001/graphql"
  CASINO_SERVICE_URL: "http://casino-service:4002/graphql"

  # Update CORS origins
  CORS_ALLOWED_ORIGINS: "https://nexusgames.com,https://www.nexusgames.com"
```

Edit `infrastructure/kubernetes/api-gateway/ingress.yaml`:

```yaml
spec:
  tls:
    - hosts:
        - api.nexusgames.com  # Your domain
  rules:
    - host: api.nexusgames.com  # Your domain
```

### 4. Deploy to Kubernetes

```bash
# Using kubectl
cd infrastructure/kubernetes/api-gateway
kubectl apply -k .

# Or apply individually
kubectl apply -f namespace.yaml
kubectl apply -f configmap.yaml
kubectl apply -f secret.yaml
kubectl apply -f serviceaccount.yaml
kubectl apply -f deployment.yaml
kubectl apply -f service.yaml
kubectl apply -f ingress.yaml
kubectl apply -f hpa.yaml
kubectl apply -f poddisruptionbudget.yaml
kubectl apply -f networkpolicy.yaml
```

### 5. Verify Deployment

```bash
# Check pods
kubectl get pods -n nexus-gateway

# Check services
kubectl get svc -n nexus-gateway

# Check ingress
kubectl get ingress -n nexus-gateway

# View logs
kubectl logs -f deployment/api-gateway -n nexus-gateway

# Check HPA
kubectl get hpa -n nexus-gateway
```

### 6. Test Deployment

```bash
# Port forward for testing
kubectl port-forward svc/api-gateway 3000:80 -n nexus-gateway

# Test health
curl http://localhost:3000/health

# Test via ingress (if DNS configured)
curl https://api.nexusgames.com/health
```

---

## Monitoring Setup

### 1. Deploy Prometheus

```bash
# Add Prometheus Helm repo
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

# Install Prometheus
helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace \
  --set prometheus.prometheusSpec.serviceMonitorSelectorNilUsesHelmValues=false
```

### 2. Deploy Grafana Dashboards

```bash
# Create ConfigMap with dashboards
kubectl create configmap grafana-dashboards \
  --from-file=infrastructure/monitoring/grafana/dashboards/ \
  --namespace=monitoring

# Update Grafana deployment to mount dashboards
kubectl edit deployment prometheus-grafana -n monitoring
```

Add to volumes:
```yaml
volumes:
  - name: dashboards
    configMap:
      name: grafana-dashboards
```

Add to volumeMounts:
```yaml
volumeMounts:
  - name: dashboards
    mountPath: /etc/grafana/provisioning/dashboards
```

### 3. Access Grafana

```bash
# Get Grafana admin password
kubectl get secret prometheus-grafana \
  -n monitoring \
  -o jsonpath="{.data.admin-password}" | base64 --decode

# Port forward
kubectl port-forward svc/prometheus-grafana 3001:80 -n monitoring

# Open browser
open http://localhost:3001
# Login: admin / <password from above>
```

### 4. Import Dashboards

1. Go to **Dashboards** → **Import**
2. Upload JSON files from `infrastructure/monitoring/grafana/dashboards/`
3. Select **Prometheus** as datasource
4. Click **Import**

---

## SDK Generation

### 1. Install SDK Generator

```bash
cd sdk-generator
npm install
```

### 2. Generate SDKs

```bash
# Generate all SDKs
npm run generate:all

# Or generate specific language
npm run generate:typescript
npm run generate:javascript
npm run generate:python
npm run generate:go
```

### 3. Test Generated SDKs

**TypeScript:**
```bash
cd output/typescript
npm install
npm run build
```

**Python:**
```bash
cd output/python
pip install -e .
python setup.py test
```

**Go:**
```bash
cd output/go
go mod tidy
go test ./...
```

### 4. Publish SDKs

**TypeScript (npm):**
```bash
cd output/typescript
npm publish --access public
```

**Python (PyPI):**
```bash
cd output/python
python setup.py sdist bdist_wheel
twine upload dist/*
```

**Go (GitHub):**
```bash
cd output/go
git init
git add .
git commit -m "Initial SDK"
git push -u origin main
git tag v1.0.0
git push origin v1.0.0
```

---

## Testing

### 1. Run Unit Tests

```bash
cd agents/api-gateway

# All tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage
```

### 2. Run Integration Tests

```bash
# Start services first
npm run kong:start
npm run dev

# Run integration tests (in another terminal)
npm run test:integration
```

### 3. Load Testing (Optional)

```bash
# Install k6
brew install k6  # macOS
# or download from https://k6.io

# Run load test
k6 run tests/load/basic-load-test.js
```

Example load test:
```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
};

export default function() {
  const res = http.get('http://localhost:3000/health');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

---

## Production Checklist

### Security

- [ ] Change JWT secret
- [ ] Configure OAuth credentials
- [ ] Set up TLS certificates
- [ ] Enable network policies
- [ ] Review RBAC permissions
- [ ] Enable pod security policies
- [ ] Configure secrets rotation
- [ ] Set up WAF (if needed)

### Configuration

- [ ] Update service URLs
- [ ] Configure CORS origins
- [ ] Set appropriate rate limits
- [ ] Configure resource limits
- [ ] Set up DNS records
- [ ] Configure CDN (if needed)

### Monitoring

- [ ] Deploy Prometheus
- [ ] Deploy Grafana
- [ ] Import dashboards
- [ ] Configure alerts
- [ ] Set up log aggregation
- [ ] Configure tracing

### High Availability

- [ ] Set minimum replicas (3+)
- [ ] Configure HPA
- [ ] Set up PodDisruptionBudget
- [ ] Configure health probes
- [ ] Set up backup strategy
- [ ] Test failover scenarios

### Performance

- [ ] Configure caching
- [ ] Set resource requests/limits
- [ ] Enable compression
- [ ] Configure connection pooling
- [ ] Test under load

### Operations

- [ ] Document runbooks
- [ ] Set up CI/CD
- [ ] Configure backup/restore
- [ ] Plan upgrade strategy
- [ ] Set up monitoring alerts
- [ ] Train operations team

---

## Troubleshooting

### Pods Not Starting

```bash
# Check pod status
kubectl get pods -n nexus-gateway

# Describe pod
kubectl describe pod <pod-name> -n nexus-gateway

# Check logs
kubectl logs <pod-name> -n nexus-gateway

# Check events
kubectl get events -n nexus-gateway --sort-by='.lastTimestamp'
```

### Service Not Accessible

```bash
# Check service
kubectl get svc -n nexus-gateway

# Check endpoints
kubectl get endpoints api-gateway -n nexus-gateway

# Test from within cluster
kubectl run test-pod --rm -it --image=curlimages/curl -- curl http://api-gateway/health
```

### High Memory/CPU Usage

```bash
# Check resource usage
kubectl top pods -n nexus-gateway

# Adjust resource limits
kubectl edit deployment api-gateway -n nexus-gateway

# Scale up
kubectl scale deployment api-gateway --replicas=5 -n nexus-gateway
```

### Database Connection Issues

```bash
# Check Redis connection
kubectl exec -it deployment/api-gateway -n nexus-gateway -- sh
# nc -zv redis-master 6379

# Check Kong database
kubectl logs deployment/kong -n nexus-gateway
```

### Ingress Issues

```bash
# Check ingress
kubectl describe ingress api-gateway-ingress -n nexus-gateway

# Check ingress controller logs
kubectl logs -n ingress-nginx deployment/ingress-nginx-controller
```

---

## Support

### Documentation

- **README.md** - Complete setup guide
- **QUICKSTART.md** - 5-minute setup
- **FEATURES.md** - Feature reference
- **IMPLEMENTATION_SUMMARY.md** - Implementation details

### Monitoring

- **Grafana Dashboards** - Pre-configured dashboards
- **Prometheus Alerts** - Alert rules
- **Jaeger Tracing** - Distributed tracing

### Community

- GitHub Issues: Report bugs
- Documentation: Detailed guides
- Examples: Usage examples

---

## Next Steps

1. **Production Deployment**: Follow production checklist
2. **Monitoring**: Set up alerts and dashboards
3. **SDK Distribution**: Publish client SDKs
4. **Documentation**: Update API documentation
5. **Training**: Train development team

---

**Status:** ✅ Production Ready

This deployment guide covers all aspects of deploying and operating the Nexus Games API Gateway in production environments.
