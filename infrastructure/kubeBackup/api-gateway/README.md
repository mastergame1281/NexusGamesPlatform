# Kubernetes Deployment for API Gateway

Production-ready Kubernetes manifests for the Nexus Games API Gateway.

## Prerequisites

- Kubernetes cluster (1.24+)
- kubectl configured
- NGINX Ingress Controller
- cert-manager (for TLS)
- Prometheus Operator (for monitoring)

## Quick Deploy

```bash
# Deploy everything
kubectl apply -k .

# Or deploy individually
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

## Configuration

### 1. Update Secrets

**IMPORTANT**: Change default secrets before production deployment!

```bash
# Create JWT secret
kubectl create secret generic api-gateway-secrets \
  --from-literal=JWT_SECRET=$(openssl rand -base64 32) \
  --from-literal=JWT_EXPIRES_IN=24h \
  --from-literal=OAUTH_CLIENT_ID=your-client-id \
  --from-literal=OAUTH_CLIENT_SECRET=your-client-secret \
  --from-literal=OAUTH_ISSUER_URL=https://auth.nexusgames.com \
  --namespace=nexus-gateway \
  --dry-run=client -o yaml | kubectl apply -f -

# Create TLS certificate (or use cert-manager)
kubectl create secret tls api-gateway-tls \
  --cert=path/to/tls.crt \
  --key=path/to/tls.key \
  --namespace=nexus-gateway
```

### 2. Update ConfigMap

Edit `configmap.yaml` to customize:
- Service URLs
- Rate limits
- CORS origins
- Environment settings

```bash
kubectl apply -f configmap.yaml
kubectl rollout restart deployment/api-gateway -n nexus-gateway
```

### 3. Update Ingress

Edit `ingress.yaml` to set your domain:

```yaml
spec:
  tls:
    - hosts:
        - api.yourdomain.com  # Change this
      secretName: api-gateway-tls
  rules:
    - host: api.yourdomain.com  # Change this
```

## Scaling

### Manual Scaling

```bash
# Scale to 5 replicas
kubectl scale deployment/api-gateway --replicas=5 -n nexus-gateway
```

### Auto Scaling

HPA is configured to scale based on:
- CPU: 70% target
- Memory: 80% target
- Custom metric: 1000 req/sec per pod

```bash
# View HPA status
kubectl get hpa api-gateway-hpa -n nexus-gateway

# Describe HPA
kubectl describe hpa api-gateway-hpa -n nexus-gateway
```

## Monitoring

### Check Pod Status

```bash
# List pods
kubectl get pods -n nexus-gateway

# Watch pods
kubectl get pods -n nexus-gateway -w

# Pod logs
kubectl logs -f deployment/api-gateway -n nexus-gateway

# Previous pod logs
kubectl logs -f deployment/api-gateway -n nexus-gateway --previous
```

### Health Checks

```bash
# Port forward to test locally
kubectl port-forward svc/api-gateway 3000:80 -n nexus-gateway

# Test health endpoint
curl http://localhost:3000/health

# Test readiness
curl http://localhost:3000/ready

# View metrics
curl http://localhost:3000/metrics
```

### Events

```bash
# View events
kubectl get events -n nexus-gateway --sort-by='.lastTimestamp'

# Watch events
kubectl get events -n nexus-gateway -w
```

## Resource Management

### Resource Requests & Limits

Current settings:
- **Requests**: 200m CPU, 256Mi memory
- **Limits**: 1000m CPU, 512Mi memory

Adjust in `deployment.yaml`:

```yaml
resources:
  requests:
    cpu: 200m
    memory: 256Mi
  limits:
    cpu: 1000m
    memory: 512Mi
```

### View Resource Usage

```bash
# Pod resource usage
kubectl top pods -n nexus-gateway

# Node resource usage
kubectl top nodes
```

## Network Policies

Network policies are configured to:
- Allow ingress from NGINX Ingress Controller
- Allow ingress from Prometheus
- Allow egress to Kong, Redis, Consul, downstream services
- Allow egress to Jaeger (UDP 6831)
- Allow DNS queries
- Allow HTTPS to external services

To disable network policies:

```bash
kubectl delete networkpolicy api-gateway-netpol -n nexus-gateway
```

## High Availability

### Pod Disruption Budget

Ensures minimum 2 pods available during:
- Node maintenance
- Cluster upgrades
- Voluntary disruptions

```bash
# View PDB
kubectl get pdb -n nexus-gateway

# Describe PDB
kubectl describe pdb api-gateway-pdb -n nexus-gateway
```

### Pod Anti-Affinity

Pods are distributed across nodes using preferredDuringSchedulingIgnoredDuringExecution.

## Rolling Updates

```bash
# Update image
kubectl set image deployment/api-gateway \
  api-gateway=nexusgames/api-gateway:1.1.0 \
  -n nexus-gateway

# Check rollout status
kubectl rollout status deployment/api-gateway -n nexus-gateway

# Rollout history
kubectl rollout history deployment/api-gateway -n nexus-gateway

# Rollback
kubectl rollout undo deployment/api-gateway -n nexus-gateway

# Rollback to specific revision
kubectl rollout undo deployment/api-gateway --to-revision=2 -n nexus-gateway
```

## Troubleshooting

### Pod Not Starting

```bash
# Describe pod
kubectl describe pod <pod-name> -n nexus-gateway

# Check events
kubectl get events -n nexus-gateway --field-selector involvedObject.name=<pod-name>

# Check logs
kubectl logs <pod-name> -n nexus-gateway
```

### Init Container Failures

```bash
# Check init container logs
kubectl logs <pod-name> -n nexus-gateway -c wait-for-redis
kubectl logs <pod-name> -n nexus-gateway -c wait-for-kong
```

### Service Not Accessible

```bash
# Check service
kubectl get svc api-gateway -n nexus-gateway

# Check endpoints
kubectl get endpoints api-gateway -n nexus-gateway

# Describe service
kubectl describe svc api-gateway -n nexus-gateway
```

### Ingress Issues

```bash
# Check ingress
kubectl get ingress -n nexus-gateway

# Describe ingress
kubectl describe ingress api-gateway-ingress -n nexus-gateway

# Check ingress controller logs
kubectl logs -n ingress-nginx deployment/ingress-nginx-controller
```

## Security

### Security Context

Pods run with:
- Non-root user (UID 1001)
- Read-only root filesystem
- No privilege escalation
- All capabilities dropped

### RBAC

ServiceAccount with minimal permissions:
- Read ConfigMaps
- Read Secrets
- Read Services/Endpoints (service discovery)
- Read Pods (health checks)

## Cleanup

```bash
# Delete all resources
kubectl delete -k .

# Or delete namespace (removes everything)
kubectl delete namespace nexus-gateway
```

## Production Checklist

- [ ] Update JWT secret
- [ ] Configure OAuth credentials
- [ ] Set up TLS certificates
- [ ] Update domain names in Ingress
- [ ] Configure CORS origins
- [ ] Set resource limits appropriately
- [ ] Enable network policies
- [ ] Configure monitoring alerts
- [ ] Test health/readiness probes
- [ ] Test rolling updates
- [ ] Test pod disruption budget
- [ ] Configure backup strategy
- [ ] Document runbooks

## Architecture

```
┌─────────────────────────────────────────┐
│         NGINX Ingress Controller         │
│    api.nexusgames.com (TLS)             │
└────────────────┬────────────────────────┘
                 │
┌────────────────▼────────────────────────┐
│         Service (ClusterIP)              │
│         api-gateway:80                   │
└────────────────┬────────────────────────┘
                 │
      ┌──────────┼──────────┐
      │          │          │
┌─────▼────┐ ┌──▼──────┐ ┌─▼────────┐
│  Pod 1   │ │  Pod 2  │ │  Pod 3   │
│  (HPA)   │ │  (HPA)  │ │  (HPA)   │
└──────────┘ └─────────┘ └──────────┘
      │          │          │
      └──────────┼──────────┘
                 │
    ┌────────────┼────────────┐
    │            │            │
┌───▼──┐   ┌────▼───┐   ┌───▼────┐
│ Kong │   │ Redis  │   │ Consul │
└──────┘   └────────┘   └────────┘
```

## Support

For issues or questions:
- Check logs: `kubectl logs -f deployment/api-gateway -n nexus-gateway`
- Check events: `kubectl get events -n nexus-gateway`
- View pod status: `kubectl describe pod <pod-name> -n nexus-gateway`
