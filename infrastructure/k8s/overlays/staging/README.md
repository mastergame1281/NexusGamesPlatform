# NexusGames Staging Environment - Kustomize Overlay

This directory contains Kubernetes Kustomize overlays for the **Staging** environment of the NexusGames iGaming platform.

## Overview

The staging environment is designed for:
- Pre-production testing
- Integration testing
- Quality assurance validation
- Performance testing under realistic conditions
- Cost-optimized single-replica deployments

## Directory Structure

```
staging/
├── kustomization.yaml           # Main Kustomize configuration
├── namespace.yaml               # Namespace definitions
├── README.md                    # This file
├── patches/
│   ├── replicas.yaml           # Single replica configuration
│   ├── resources.yaml          # Resource limits and requests
│   └── env-config.yaml         # Environment variables
├── configmaps/
│   ├── kong-config.yaml        # Kong Gateway routes and config
│   └── app-config.yaml         # Application-wide configuration
└── secrets/
    └── external-secrets.yaml   # Azure Key Vault integration
```

## Configuration

### Resource Allocation

**Gateway Layer:**
- Kong Gateway: 250m CPU / 512Mi RAM (requests), 1000m CPU / 1Gi RAM (limits)
- Kong PostgreSQL: 100m CPU / 256Mi RAM (requests), 500m CPU / 512Mi RAM (limits)
- Redis: 100m CPU / 256Mi RAM (requests), 500m CPU / 512Mi RAM (limits)

**Application Services (Core):**
- GammaMatrix Core, Game Catalog, Aggregator, Money Matrix, Partner Matrix:
  - Requests: 150m CPU / 512Mi RAM
  - Limits: 500m CPU / 1Gi RAM

**Application Services (Standard):**
- All other microservices:
  - Requests: 100m CPU / 256Mi RAM
  - Limits: 400m CPU / 512Mi RAM

**Messaging Layer:**
- Zookeeper: 100m CPU / 256Mi RAM (requests), 500m CPU / 512Mi RAM (limits)
- Kafka: 250m CPU / 512Mi RAM (requests), 1000m CPU / 1Gi RAM (limits)

### Replica Configuration

All deployments and statefulsets run with **1 replica** for cost savings:
- Gateway services: 1 replica
- Application services: 1 replica each
- Messaging services: 1 replica (Kafka single broker, Zookeeper single node)
- Redis: 1 replica (no persistence)

### Environment Variables

All services are configured with:
- `NODE_ENV=staging`
- `LOG_LEVEL=info`
- `API_URL=https://api.staging.nexusgames.xyz`

### DNS & Domains

- API Gateway: `https://api.staging.nexusgames.xyz`
- Frontend: `https://staging.nexusgames.xyz`
- Admin Panel: `https://admin.staging.nexusgames.xyz`
- Wildcard: `*.staging.nexusgames.xyz`

## Secrets Management

Secrets are managed using **External Secrets Operator** with **Azure Key Vault** integration.

### Required Azure Key Vault Secrets

**Database Secrets:**
- `gammatrix-db-host`, `gammatrix-db-port`, `gammatrix-db-user`, `gammatrix-db-password`, `gammatrix-db-name`, `gammatrix-db-ssl`
- `money-matrix-db-host`, `money-matrix-db-port`, `money-matrix-db-user`, `money-matrix-db-password`, `money-matrix-db-name`
- `aggregator-db-host`, `aggregator-db-port`, `aggregator-db-user`, `aggregator-db-password`, `aggregator-db-name`

**Authentication Secrets:**
- `jwt-secret`
- `jwt-refresh-secret`
- `internal-api-key`

**Gateway Secrets:**
- `kong-postgres-password`
- `redis-password`

**Payment Secrets:**
- `payment-api-key`
- `crypto-wallet-key`

**Game Provider API Keys:**
- `pragmatic-api-key`
- `evolution-api-key`
- `netent-api-key`
- `game-aggregator-key`
- `softswiss-api-key`
- `softswiss-secret-key`

### Setting up External Secrets

1. Install External Secrets Operator:
```bash
helm repo add external-secrets https://charts.external-secrets.io
helm install external-secrets external-secrets/external-secrets -n kube-system
```

2. Configure Azure Key Vault access with Workload Identity:
```bash
# Create service account
kubectl create serviceaccount external-secrets-sa -n kube-system

# Annotate with Azure identity
kubectl annotate serviceaccount external-secrets-sa -n kube-system \
  azure.workload.identity/client-id="<YOUR_CLIENT_ID>"
```

3. Apply the External Secrets configuration:
```bash
kubectl apply -f secrets/external-secrets.yaml
```

## Deployment

### Prerequisites

- `kubectl` configured with AKS cluster access
- `kustomize` CLI installed (or use `kubectl` with `-k` flag)
- Azure Key Vault populated with required secrets
- External Secrets Operator installed

### Build and Preview

Preview the generated manifests without applying:

```bash
kustomize build infrastructure/k8s/overlays/staging
```

Or with kubectl:

```bash
kubectl kustomize infrastructure/k8s/overlays/staging
```

### Apply to Cluster

Deploy the staging environment:

```bash
kustomize build infrastructure/k8s/overlays/staging | kubectl apply -f -
```

Or with kubectl:

```bash
kubectl apply -k infrastructure/k8s/overlays/staging
```

### Verify Deployment

Check deployment status:

```bash
# All pods
kubectl get pods -n applications
kubectl get pods -n gateway
kubectl get pods -n messaging

# All services
kubectl get svc -n applications
kubectl get svc -n gateway

# External secrets status
kubectl get externalsecrets -A
kubectl get secretstores -A

# Check specific deployment
kubectl describe deployment gammatrix-core -n applications
```

### Rolling Update

Update image tags in `kustomization.yaml` and re-apply:

```bash
kubectl apply -k infrastructure/k8s/overlays/staging
kubectl rollout status deployment/gammatrix-core -n applications
```

## ArgoCD Integration

This overlay is designed to work with ArgoCD for GitOps-based deployments.

### ArgoCD Application

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: nexusgames-staging
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/your-org/nexusgames-platform
    targetRevision: main
    path: infrastructure/k8s/overlays/staging
  destination:
    server: https://kubernetes.default.svc
    namespace: applications
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

### Sync Waves

Resources are deployed in waves using annotations:
- Wave 0: Namespaces, storage classes
- Wave 1: ConfigMaps, Secrets
- Wave 2: Databases, messaging (Kafka, Redis)
- Wave 3: Application services
- Wave 4: Gateway (Kong)

## Monitoring

### Health Checks

All services expose health check endpoints:
- `/health` - Basic health check
- `/api/v1/health` - Detailed health status

### Metrics

Services expose Prometheus metrics on port `9090`:
```bash
kubectl port-forward -n applications svc/gammatrix-core 9090:9090
curl http://localhost:9090/metrics
```

### Logs

View logs for services:
```bash
# Tail logs
kubectl logs -f deployment/gammatrix-core -n applications

# All logs from namespace
kubectl logs -l app=gammatrix-core -n applications --tail=100
```

## Troubleshooting

### Pods not starting

Check pod status and events:
```bash
kubectl get pods -n applications
kubectl describe pod <pod-name> -n applications
kubectl logs <pod-name> -n applications
```

### Secrets not syncing

Check External Secrets status:
```bash
kubectl get externalsecrets -n applications
kubectl describe externalsecret gammatrix-core-db-secret -n applications
kubectl get secretstores -A
```

### Service connectivity issues

Test service connectivity:
```bash
# Port forward to service
kubectl port-forward -n applications svc/gammatrix-core 8001:8001

# Test from within cluster
kubectl run -it --rm debug --image=busybox --restart=Never -- \
  wget -O- http://gammatrix-core.applications.svc.cluster.local:8001/health
```

### Database connection issues

Check database secrets and environment variables:
```bash
kubectl get secret gammatrix-core-db-secret -n applications -o yaml
kubectl exec -it deployment/gammatrix-core -n applications -- env | grep DB_
```

## Cost Optimization

Staging environment is optimized for cost:
- Single replica for all services (no HA)
- Minimal resource requests and limits
- Single Kafka broker (no replication)
- Redis without persistence
- Auto-shutdown during non-business hours (optional)

Estimated monthly cost: ~$200-300 on Azure AKS (Standard_D2s_v3 nodes)

## Scaling

To temporarily scale up for load testing:

```bash
# Scale specific deployment
kubectl scale deployment gammatrix-core -n applications --replicas=3

# Scale all deployments
kubectl scale deployment --all -n applications --replicas=2
```

Remember to scale back down after testing:

```bash
kubectl apply -k infrastructure/k8s/overlays/staging
```

## Next Steps

1. **Development Environment**: See `../development/` for local development setup
2. **Production Environment**: See `../production/` for production configuration
3. **CI/CD Pipeline**: Configure GitHub Actions or Azure DevOps to auto-deploy on merge to `staging` branch
4. **Monitoring Setup**: Deploy Prometheus, Grafana, and alerting
5. **Ingress Controller**: Configure NGINX or Azure Application Gateway for external access

## Support

For issues or questions:
- Open an issue in the repository
- Contact DevOps team
- Check platform documentation in `/docs`
