# Istio Service Mesh Installation Guide

## Overview
Istio provides advanced traffic management, security, and observability for microservices.

## Prerequisites
- Kubernetes cluster (1.26+)
- kubectl configured
- Helm 3.x installed

## Installation Steps

### 1. Install Istio CLI (istioctl)

```bash
# Download Istio
curl -L https://istio.io/downloadIstio | ISTIO_VERSION=1.20.2 sh -
cd istio-1.20.2
export PATH=$PWD/bin:$PATH

# Verify installation
istioctl version
```

### 2. Install Istio using istioctl

```bash
# Install Istio with production profile
istioctl install --set profile=production -y

# Verify installation
kubectl get pods -n istio-system
```

### 3. Alternative: Install with Helm

```bash
# Add Istio Helm repository
helm repo add istio https://istio-release.storage.googleapis.com/charts
helm repo update

# Create istio-system namespace
kubectl create namespace istio-system

# Install Istio base
helm install istio-base istio/base -n istio-system \
  --set defaultRevision=default

# Install Istiod (control plane)
helm install istiod istio/istiod -n istio-system \
  --wait \
  --set global.proxy.resources.requests.cpu=100m \
  --set global.proxy.resources.requests.memory=128Mi \
  --set global.proxy.resources.limits.cpu=2000m \
  --set global.proxy.resources.limits.memory=1024Mi

# Install Istio Ingress Gateway
helm install istio-ingressgateway istio/gateway -n istio-system \
  --set service.type=LoadBalancer
```

### 4. Enable Automatic Sidecar Injection

```bash
# Label namespace for automatic injection
kubectl label namespace nexusgames-prod istio-injection=enabled
kubectl label namespace nexusgames-staging istio-injection=enabled
kubectl label namespace data istio-injection=enabled
kubectl label namespace messaging istio-injection=enabled

# Verify labels
kubectl get namespace -L istio-injection
```

### 5. Verify Installation

```bash
# Check Istio components
kubectl get pods -n istio-system

# Check injection webhook
kubectl -n istio-system get mutatingwebhookconfigurations

# Analyze installation
istioctl analyze -n nexusgames-prod
```

## Configuration Profile

The production profile includes:
- **Istiod**: Control plane (2 replicas for HA)
- **Ingress Gateway**: Handles external traffic
- **Egress Gateway**: Controls outbound traffic
- **Telemetry**: Metrics, logs, and traces
- **Security**: mTLS, RBAC, and policies

## Resource Requirements

| Component | CPU Request | Memory Request | Replicas |
|-----------|-------------|----------------|----------|
| Istiod | 500m | 512Mi | 2 |
| Ingress Gateway | 100m | 128Mi | 2 |
| Egress Gateway | 100m | 128Mi | 2 |
| Sidecar Proxy | 100m | 128Mi | Per pod |

## Observability Integration

Istio integrates with our existing monitoring stack:

### Prometheus
```bash
# Istio metrics are automatically scraped by Prometheus
# Verify metrics endpoint
kubectl -n istio-system port-forward deployment/istiod 15014:15014
curl http://localhost:15014/metrics
```

### Grafana
```bash
# Import Istio dashboards (pre-configured in Grafana)
# Dashboard IDs:
# - 7639: Istio Control Plane
# - 7636: Istio Service Dashboard
# - 7630: Istio Workload Dashboard
# - 7645: Istio Mesh Dashboard
```

### Jaeger
```bash
# Istio automatically sends traces to Jaeger
# Configured via MeshConfig
```

## Security Configuration

### Enable mTLS (Strict Mode)
```bash
kubectl apply -f infrastructure/istio/policies/mtls-strict.yaml
```

### Create Authorization Policies
```bash
kubectl apply -f infrastructure/istio/policies/
```

## Traffic Management

### Apply Virtual Services
```bash
kubectl apply -f infrastructure/istio/virtual-services/
```

### Apply Destination Rules
```bash
kubectl apply -f infrastructure/istio/destination-rules/
```

### Apply Gateways
```bash
kubectl apply -f infrastructure/istio/gateways/
```

## Uninstallation

```bash
# Uninstall Istio (if needed)
istioctl uninstall --purge -y

# Delete namespace
kubectl delete namespace istio-system

# Remove labels
kubectl label namespace nexusgames-prod istio-injection-
```

## Troubleshooting

### Check Proxy Status
```bash
istioctl proxy-status
```

### View Proxy Configuration
```bash
istioctl proxy-config clusters <pod-name> -n nexusgames-prod
istioctl proxy-config listeners <pod-name> -n nexusgames-prod
istioctl proxy-config routes <pod-name> -n nexusgames-prod
```

### View Logs
```bash
# Istiod logs
kubectl logs -n istio-system deployment/istiod

# Sidecar proxy logs
kubectl logs <pod-name> -c istio-proxy -n nexusgames-prod
```

### Analyze Issues
```bash
istioctl analyze -n nexusgames-prod
```

## Performance Tuning

### Reduce Resource Consumption
```yaml
# In values.yaml or --set flags
global:
  proxy:
    resources:
      requests:
        cpu: 50m
        memory: 64Mi
      limits:
        cpu: 500m
        memory: 256Mi
    concurrency: 2  # Reduce worker threads
```

### Optimize for High Throughput
```yaml
global:
  proxy:
    resources:
      requests:
        cpu: 200m
        memory: 256Mi
    concurrency: 0  # Auto-detect based on CPU
```

## Next Steps

1. Apply custom configurations from `infrastructure/istio/`
2. Configure traffic management policies
3. Enable mTLS for service-to-service communication
4. Set up authorization policies
5. Configure circuit breakers and retry policies
6. Integrate with external monitoring tools
