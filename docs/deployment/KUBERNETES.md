# Kubernetes Deployment Guide

## Overview

NexusGames Platform uses **Kustomize** for Kubernetes manifest management with a base + overlay pattern. The platform runs on Azure Kubernetes Service (AKS) with Kong Gateway as the API gateway layer.

## Architecture

### Namespace Structure

```yaml
gateway      # Kong Gateway, Redis
data         # PostgreSQL external services
applications # All backend microservices
messaging    # Kafka, Zookeeper
monitoring   # Observability stack
```

### Infrastructure Components

**Gateway Layer (namespace: gateway)**
- Kong Gateway (v3.4) - API Gateway with JWT, CORS, rate limiting
- Kong PostgreSQL - Gateway configuration database
- Redis - Session cache and rate limiting

**Messaging Layer (namespace: messaging)**
- Kafka (Confluent 7.5.0) - Event streaming
- Zookeeper - Kafka coordination

**Data Layer (namespace: data)**
- PostgreSQL External Service (Azure PostgreSQL Flexible Server)

**Application Layer (namespace: applications)**

Core Services:
- `gammatrix-core` - Core gaming platform (port 8001)
- `auth-service` - Centralized authentication
- `casino-engine` - Casino operations (see Casino Microservices)
- `bonus-engine` - Bonus management (port 8004)
- `money-matrix` - Payment orchestration (port 8005)
- `partner-matrix` - Partner/affiliate management
- `odds-matrix` - Odds management (port 8003)
- `data-hub` - Analytics and data streaming
- `compliance-engine` - Regulatory compliance
- `analytics-platform` - Business intelligence
- `white-label-engine` - Multi-tenant white-labeling
- `notification-gateway` - Email/SMS/Push notifications

Casino Microservices:
- `aggregator-integration` - Game aggregator integrations (Pragmatic, Evolution, etc.)
- `game-catalog` - Game library management
- `session-service` - Game session lifecycle
- `provider-integration` - Provider API integrations
- `lobby-service` - Game lobby and filtering
- `free-rounds` - Free spins management
- `content-service` - CMS for casino content

## Kustomize Structure

### Base Configuration

Location: `infrastructure/k8s/base/`

```
base/
├── namespaces.yaml              # All namespace definitions
├── storage-classes.yaml         # PVC storage classes
├── kustomization.yaml          # Base kustomization manifest
├── gateway/                    # Kong, Redis
│   ├── kong-deployment.yaml
│   ├── kong-service.yaml
│   ├── kong-postgres-deployment.yaml
│   ├── kong-postgres-service.yaml
│   ├── kong-migration-job.yaml
│   ├── redis-deployment.yaml
│   ├── redis-service.yaml
│   ├── kong-api-ingress.yaml
│   ├── callback-ingress.yaml
│   └── letsencrypt-issuer.yaml
├── messaging/                  # Kafka, Zookeeper
│   ├── kafka-deployment.yaml
│   ├── kafka-service.yaml
│   ├── zookeeper-deployment.yaml
│   └── zookeeper-service.yaml
├── data/                       # Database services
│   └── postgres-service.yaml  # ExternalName to Azure PostgreSQL
├── agents/                     # All microservices
│   ├── gammatrix-deployment.yaml
│   ├── gammatrix-service.yaml
│   ├── gammatrix-core-configmap.yaml
│   ├── gammatrix-core-hpa.yaml
│   ├── gammatrix-core-networkpolicy.yaml
│   ├── gammatrix-core-pdb.yaml
│   ├── gammatrix-core-serviceaccount.yaml
│   ├── bonus-deployment.yaml
│   ├── bonus-service.yaml
│   ├── money-deployment.yaml
│   ├── money-matrix-configmap.yaml
│   ├── money-matrix-hpa.yaml
│   ├── money-matrix-networkpolicy.yaml
│   ├── money-matrix-pdb.yaml
│   ├── money-matrix-serviceaccount.yaml
│   ├── money-matrix-migration-job.yaml
│   ├── aggregator-integration-deployment.yaml
│   ├── aggregator-integration-service.yaml
│   ├── game-catalog-deployment.yaml
│   ├── game-catalog-service.yaml
│   ├── session-service-deployment.yaml
│   ├── session-service-service.yaml
│   ├── provider-integration-deployment.yaml
│   ├── provider-integration-service.yaml
│   ├── lobby-service-deployment.yaml
│   ├── lobby-service-service.yaml
│   ├── free-rounds-deployment.yaml
│   ├── free-rounds-service.yaml
│   ├── content-service-deployment.yaml
│   ├── content-service-service.yaml
│   ├── notification-gateway/
│   │   ├── deployment.yaml
│   │   └── kong-route.yaml
│   └── ... (other services)
└── auth-service/              # Centralized auth service
    └── deployment.yaml
```

### Overlays (Environment-Specific)

Location: `infrastructure/k8s/overlays/`

```
overlays/
├── development/               # Local dev cluster (not committed)
├── staging/                   # Staging environment
│   ├── kustomization.yaml
│   ├── replicas-patch.yaml
│   ├── resources-patch.yaml
│   ├── env-patch.yaml
│   ├── aggregator-secrets.yaml
│   ├── casino-secrets.yaml
│   └── money-matrix-secrets.yaml
└── production/                # Production environment
    ├── kustomization.yaml
    ├── replicas-patch.yaml
    └── resources-patch.yaml
```

## Deployment Commands

### Prerequisites

```bash
# Install kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
chmod +x kubectl && sudo mv kubectl /usr/local/bin/

# Install kustomize
curl -s "https://raw.githubusercontent.com/kubernetes-sigs/kustomize/master/hack/install_kustomize.sh" | bash
sudo mv kustomize /usr/local/bin/

# Configure kubectl for AKS (Azure)
az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks
```

### Full Stack Deployment

**Staging Environment:**

```bash
# Deploy entire stack using kustomize
kubectl apply -k infrastructure/k8s/overlays/staging

# Check deployment status
kubectl get pods -n gateway
kubectl get pods -n applications
kubectl get pods -n messaging

# Wait for rollouts
kubectl rollout status deployment/kong-gateway -n gateway --timeout=300s
kubectl rollout status deployment/gammatrix-core -n applications --timeout=300s
kubectl rollout status deployment/money-matrix -n applications --timeout=300s
```

**Production Environment:**

```bash
# Production deployment (pinned image tags)
kubectl apply -k infrastructure/k8s/overlays/production

# Verify all pods running
kubectl get pods -A | grep -v Running
```

### Individual Service Deployment

```bash
# Deploy specific service
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-deployment.yaml
kubectl apply -f infrastructure/k8s/base/agents/gammatrix-service.yaml

# Check deployment
kubectl get deployment gammatrix-core -n applications
kubectl rollout status deployment/gammatrix-core -n applications

# Restart deployment
kubectl rollout restart deployment/gammatrix-core -n applications

# Scale deployment
kubectl scale deployment gammatrix-core -n applications --replicas=5
```

### Kong Gateway Setup

```bash
# Deploy Kong infrastructure
kubectl apply -f infrastructure/k8s/base/gateway/kong-postgres-deployment.yaml
kubectl apply -f infrastructure/k8s/base/gateway/kong-postgres-service.yaml

# Wait for PostgreSQL
kubectl wait --for=condition=ready pod -l app=kong-postgres -n gateway --timeout=300s

# Run Kong migrations
kubectl apply -f infrastructure/k8s/base/gateway/kong-migration-job.yaml
kubectl wait --for=condition=complete job/kong-migration -n gateway --timeout=300s

# Deploy Kong Gateway
kubectl apply -f infrastructure/k8s/base/gateway/kong-deployment.yaml
kubectl apply -f infrastructure/k8s/base/gateway/kong-service.yaml
kubectl wait --for=condition=ready pod -l app=kong-gateway -n gateway --timeout=300s

# Configure routes (requires port-forward)
kubectl port-forward -n gateway service/kong-admin 8001:8001
bash infrastructure/k8s/scripts/configure-kong-routes.sh
```

### Database Setup

```bash
# PostgreSQL runs on Azure - configure ExternalName service
kubectl apply -f infrastructure/k8s/base/data/postgres-service.yaml

# Run migrations for Money Matrix
kubectl apply -f infrastructure/k8s/base/agents/money-matrix-migration-job.yaml
kubectl logs -n applications job/money-matrix-migration
```

## Common Operations

### Viewing Resources

```bash
# List all deployments
kubectl get deployments -n applications

# List all services
kubectl get services -n applications

# List all pods with labels
kubectl get pods -n applications --show-labels

# Get pod details
kubectl describe pod <pod-name> -n applications

# View logs
kubectl logs <pod-name> -n applications
kubectl logs -f <pod-name> -n applications  # Follow logs

# View logs for all replicas
kubectl logs -n applications -l app=gammatrix-core --all-containers=true

# Previous container logs (after crash)
kubectl logs <pod-name> -n applications --previous
```

### Debugging

```bash
# Execute commands in pod
kubectl exec -it <pod-name> -n applications -- /bin/sh

# Check environment variables
kubectl exec <pod-name> -n applications -- env

# Port forward to local machine
kubectl port-forward -n applications service/gammatrix-core 8001:8001
kubectl port-forward -n gateway service/kong-proxy 8000:80

# Copy files from pod
kubectl cp applications/<pod-name>:/app/logs ./local-logs

# Check resource usage
kubectl top pod <pod-name> -n applications
kubectl top nodes
```

### ConfigMaps and Secrets

```bash
# View ConfigMap
kubectl get configmap gammatrix-core-config -n applications -o yaml

# Edit ConfigMap
kubectl edit configmap gammatrix-core-config -n applications

# Create secret from file
kubectl create secret generic db-credentials \
  --from-literal=username=admin \
  --from-literal=password=secret123 \
  -n applications

# View secrets (base64 encoded)
kubectl get secret db-credentials -n applications -o yaml

# Decode secret
kubectl get secret db-credentials -n applications -o jsonpath='{.data.password}' | base64 -d
```

### Scaling and Updates

```bash
# Manual scaling
kubectl scale deployment/gammatrix-core -n applications --replicas=5

# Autoscaling (HPA)
kubectl get hpa -n applications
kubectl describe hpa gammatrix-core-hpa -n applications

# Rolling update
kubectl set image deployment/gammatrix-core -n applications \
  gammatrix-core=nexusgamesstaging.azurecr.io/gammatrix-core:v2.0.1

# Check rollout status
kubectl rollout status deployment/gammatrix-core -n applications

# Rollback deployment
kubectl rollout undo deployment/gammatrix-core -n applications
kubectl rollout undo deployment/gammatrix-core -n applications --to-revision=3

# Pause/Resume rollout
kubectl rollout pause deployment/gammatrix-core -n applications
kubectl rollout resume deployment/gammatrix-core -n applications
```

### Network Policies

```bash
# View network policies
kubectl get networkpolicy -n applications

# Describe network policy
kubectl describe networkpolicy gammatrix-core-netpol -n applications

# Test connectivity between pods
kubectl run -it --rm debug --image=busybox --restart=Never -n applications -- \
  wget -O- http://gammatrix-core.applications.svc.cluster.local:8001/health
```

### Jobs and CronJobs

```bash
# List jobs
kubectl get jobs -n applications

# View job logs
kubectl logs -n applications job/money-matrix-migration

# Delete completed jobs
kubectl delete job money-matrix-migration -n applications

# Create one-time job from CronJob
kubectl create job --from=cronjob/backup-job manual-backup -n applications
```

### Resource Cleanup

```bash
# Delete specific deployment
kubectl delete deployment gammatrix-core -n applications

# Delete all resources in namespace
kubectl delete all --all -n applications

# Delete namespace (cascades all resources)
kubectl delete namespace applications

# Delete resources by label
kubectl delete deployment,service -l app=gammatrix-core -n applications

# Force delete stuck pods
kubectl delete pod <pod-name> -n applications --grace-period=0 --force
```

## Health Checks

### Liveness and Readiness Probes

All services implement health check endpoints:

```yaml
# Example from gammatrix-deployment.yaml
livenessProbe:
  httpGet:
    path: /api/v1/health
    port: 8001
  initialDelaySeconds: 90
  periodSeconds: 15
  timeoutSeconds: 10
  failureThreshold: 5

readinessProbe:
  httpGet:
    path: /api/v1/health
    port: 8001
  initialDelaySeconds: 30
  periodSeconds: 10
  timeoutSeconds: 5
  failureThreshold: 3
```

### Testing Health Endpoints

```bash
# From within cluster
kubectl run -it --rm curl --image=curlimages/curl --restart=Never -- \
  curl http://gammatrix-core.applications.svc.cluster.local:8001/api/v1/health

# Via port-forward
kubectl port-forward -n applications service/gammatrix-core 8001:8001
curl http://localhost:8001/api/v1/health
```

## Ingress and External Access

### Kong Proxy Service

```bash
# Get LoadBalancer IP
kubectl get service kong-proxy -n gateway

# Example output:
# NAME         TYPE           EXTERNAL-IP     PORT(S)
# kong-proxy   LoadBalancer   20.195.x.x      80:30080/TCP,443:30443/TCP

# Test via Kong
curl http://<EXTERNAL-IP>/casino/health
curl http://<EXTERNAL-IP>/gammatrix/health
curl http://<EXTERNAL-IP>/bonus/health
```

### Ingress Configuration

```bash
# View ingresses
kubectl get ingress -n gateway

# Describe ingress
kubectl describe ingress kong-api-ingress -n gateway

# Check TLS certificates
kubectl get certificate -n gateway
kubectl describe certificate api-tls-secret -n gateway
```

## Resource Limits and Requests

### Typical Resource Allocation

**Gateway Services:**
```yaml
kong-gateway:
  requests: { cpu: 250m, memory: 512Mi }
  limits: { cpu: 1000m, memory: 1Gi }
```

**Application Services:**
```yaml
gammatrix-core:
  requests: { cpu: 100m, memory: 256Mi }
  limits: { cpu: 500m, memory: 512Mi }

money-matrix:
  requests: { cpu: 150m, memory: 512Mi }
  limits: { cpu: 800m, memory: 1Gi }
```

**Messaging:**
```yaml
kafka:
  requests: { cpu: 250m, memory: 512Mi }
  limits: { cpu: 1000m, memory: 2Gi }
```

## High Availability Configuration

### Horizontal Pod Autoscaling

```bash
# Check HPA status
kubectl get hpa -n applications

# Example HPA for gammatrix-core:
# - Min replicas: 2
# - Max replicas: 10
# - Target CPU: 70%
# - Target Memory: 80%

# View HPA details
kubectl describe hpa gammatrix-core-hpa -n applications
```

### Pod Disruption Budgets

```yaml
# Ensures minimum availability during disruptions
money-matrix-pdb:
  minAvailable: 1

gammatrix-core-pdb:
  minAvailable: 1
```

### Network Policies

Money Matrix and GamMatrix Core have NetworkPolicy resources that restrict traffic to authorized services only.

## Persistent Storage

```yaml
# Kafka storage
kafka-data:
  size: 10Gi
  accessMode: ReadWriteOnce
```

```bash
# List PVCs
kubectl get pvc -n messaging

# Describe PVC
kubectl describe pvc kafka-data -n messaging

# List PVs
kubectl get pv
```

## Troubleshooting

### Common Issues

**Pods Not Starting:**
```bash
# Check pod events
kubectl describe pod <pod-name> -n applications

# Common causes:
# - ImagePullBackOff: Check ACR credentials
# - CrashLoopBackOff: Check logs
# - Pending: Check resources/PVC availability
```

**Image Pull Errors:**
```bash
# Verify ACR secret
kubectl get secret acr-registry-secret -n applications -o yaml

# Recreate ACR secret
kubectl create secret docker-registry acr-registry-secret \
  --docker-server=nexusgamesstaging.azurecr.io \
  --docker-username=<username> \
  --docker-password=<password> \
  -n applications
```

**Database Connection Issues:**
```bash
# Check PostgreSQL ExternalName service
kubectl get service postgres-external -n data

# Test connectivity from pod
kubectl run -it --rm psql-test --image=postgres:14 --restart=Never -n applications -- \
  psql -h postgres-external.data.svc.cluster.local -U pgadmin -d nexusgames
```

**Kong Gateway Not Working:**
```bash
# Check Kong logs
kubectl logs -n gateway -l app=kong-gateway

# Verify Kong database
kubectl exec -it -n gateway <kong-postgres-pod> -- psql -U kong -d kong -c "\dt"

# Re-run migrations
kubectl delete job kong-migration -n gateway
kubectl apply -f infrastructure/k8s/base/gateway/kong-migration-job.yaml
```

## GitOps with ArgoCD

The platform supports GitOps deployments using ArgoCD.

```bash
# Install ArgoCD
kubectl apply -f infrastructure/argocd/install-argocd.yaml

# Create ArgoCD project
kubectl apply -f infrastructure/argocd/projects/nexusgames-project.yaml

# Deploy application via ArgoCD
kubectl apply -f infrastructure/argocd/applications/gammatrix-prod.yaml

# Access ArgoCD UI
kubectl port-forward svc/argocd-server -n argocd 8080:443
# Login: admin / <get-password>
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d
```

## Scripts

Automated deployment scripts are available in `infrastructure/k8s/scripts/`:

- `create-infrastructure.ps1` - Provision Azure infrastructure (AKS, ACR, PostgreSQL)
- `setup-secrets.ps1` - Create Kubernetes secrets
- `deploy.ps1` - Full deployment pipeline
- `configure-kong-routes.sh` - Configure Kong Gateway routes
- `cleanup.ps1` - Clean up resources

## Image Naming Convention

All images are stored in Azure Container Registry:

```
nexusgamesstaging.azurecr.io/<service-name>:<tag>

Examples:
nexusgamesstaging.azurecr.io/gammatrix-core:staging-latest
nexusgamesstaging.azurecr.io/gammatrix-core:28cd0e6
nexusgamesstaging.azurecr.io/money-matrix:28cd0e6-fix
nexusgamesstaging.azurecr.io/casino-engine:staging-latest
```

Tags:
- `staging-latest` - Latest staging build (auto-deployed)
- `<commit-sha>` - Specific commit (e.g., 28cd0e6)
- `<commit-sha>-<suffix>` - Hotfix/patch (e.g., 28cd0e6-fix)
- `v<semver>` - Versioned release (e.g., v1.2.3)

## Service Communication

### Internal DNS

Services communicate via Kubernetes DNS:

```
<service-name>.<namespace>.svc.cluster.local:<port>

Examples:
gammatrix-core.applications.svc.cluster.local:8001
redis.gateway.svc.cluster.local:6379
kafka.messaging.svc.cluster.local:9092
postgres-external.data.svc.cluster.local:5432
```

### Service Ports

| Service | Port | Protocol |
|---------|------|----------|
| gammatrix-core | 8001 | HTTP |
| casino-engine | 8002 | HTTP |
| odds-matrix | 8003 | HTTP |
| bonus-engine | 8004 | HTTP |
| money-matrix | 8005 | HTTP |
| kong-proxy | 80/443 | HTTP/HTTPS |
| kong-admin | 8001 | HTTP |
| redis | 6379 | TCP |
| kafka | 9092 | TCP |
| postgres | 5432 | TCP |

## Monitoring and Observability

```bash
# Check pod resource usage
kubectl top pod -n applications
kubectl top node

# View HPA metrics
kubectl get hpa -n applications --watch

# Check service endpoints
kubectl get endpoints -n applications

# View events
kubectl get events -n applications --sort-by='.lastTimestamp'
```

## References

- Kustomize: https://kustomize.io/
- Kong Gateway: https://docs.konghq.com/gateway/
- AKS Documentation: https://learn.microsoft.com/en-us/azure/aks/
