# NexusGames - Azure AKS Deployment

Complete deployment guide for NexusGames microservices platform on Azure Kubernetes Service (AKS) with Kong API Gateway.

## Architecture Overview

```
Internet → Azure LoadBalancer → Kong Gateway (Port 8000)
                                      ↓
                            Kong Routes All Traffic
                                      ↓
                    ┌─────────────────┴─────────────────┐
                    │                                   │
            Gateway Namespace              Applications Namespace
                    │                                   │
        ┌───────────┼───────────┐          ┌───────────┴───────────┐
        │           │           │          │                       │
    Kong DB     Kong 3.4     Redis    10 Backend Services:
   (PostgreSQL)              (Cache)   - gammatrix-core (8001)
                                       - casino-engine (8002)
                                       - odds-matrix (8003)
                                       - bonus-engine (8004)
                                       - money-matrix (8005)
                                       - partner-matrix (8006)
                                       - data-hub (8007)
                                       - compliance-engine (8008)
                                       - analytics-platform (8009)
                                       - white-label-engine (8010)
                                              ↓
                                   Azure PostgreSQL (nexusgames DB)
```

## Quick Start

### Prerequisites
- Azure account with active subscription
- Azure CLI installed and logged in
- kubectl installed
- PowerShell 7+
- Docker (for local builds)

### Deploy in 5 Steps

```powershell
# 1. Create Azure infrastructure (15-20 min)
cd infrastructure/k8s/scripts
.\create-infrastructure.ps1

# 2. Configure kubectl
az aks get-credentials --resource-group nexusgames-staging-rg --name nexusgames-staging-aks

# 3. Set up Kubernetes secrets
.\setup-secrets.ps1

# 4. Deploy everything (20-30 min)
.\deploy.ps1

# 5. Get Kong IP and test
kubectl get service kong-proxy -n gateway
curl http://KONG_IP/casino/health
```

## Infrastructure Specifications

### Free-Tier Configuration

| Resource | Configuration | Monthly Cost |
|----------|--------------|--------------|
| **AKS Cluster** | 2x Standard_B2s (2 vCPU, 4GB each) | ~$30 |
| **Container Registry** | Basic tier (10GB storage) | ~$5 |
| **PostgreSQL** | B1ms Burstable (1 vCore, 2GB RAM) | ~$25 |
| **Load Balancer** | Standard (for Kong Gateway) | ~$10 |
| **Total** | | **~$60-80/month** |

### Resource Allocation (2 nodes, 8GB RAM total)

**Gateway Layer:**
- Kong Gateway: 250m CPU, 512Mi RAM
- Kong PostgreSQL: 100m CPU, 256Mi RAM
- Redis: 50m CPU, 128Mi RAM

**Application Layer:**
- Each service: 75m CPU, 128Mi RAM (10 services)

**Total allocation:** ~3.5 vCPU, ~6.5GB RAM (leaving headroom for system pods)

## Project Structure

```
nexusgames/
├── agents/                              # Microservices
│   ├── api-gateway/                    # Kong Gateway
│   │   └── Dockerfile
│   ├── gammatrix-core/
│   │   └── Dockerfile
│   ├── casino-engine/
│   │   └── Dockerfile
│   └── ... (8 more services)
│
├── infrastructure/k8s/
│   ├── base/                           # Base Kubernetes manifests
│   │   ├── namespaces.yaml
│   │   ├── storage-classes.yaml
│   │   ├── gateway/                   # Kong infrastructure
│   │   │   ├── kong-postgres-deployment.yaml
│   │   │   ├── kong-postgres-service.yaml
│   │   │   ├── kong-migration-job.yaml
│   │   │   ├── kong-deployment.yaml
│   │   │   ├── kong-service.yaml
│   │   │   ├── redis-deployment.yaml
│   │   │   └── redis-service.yaml
│   │   ├── data/
│   │   │   └── postgres-service.yaml  # External Azure PostgreSQL
│   │   ├── agents/                    # Backend services
│   │   │   ├── gammatrix-deployment.yaml
│   │   │   ├── gammatrix-service.yaml
│   │   │   └── ... (18 more files)
│   │   └── kustomization.yaml
│   │
│   ├── overlays/
│   │   └── staging/                   # Staging environment
│   │       ├── kustomization.yaml
│   │       ├── replicas-patch.yaml
│   │       ├── resources-patch.yaml
│   │       ├── env-patch.yaml
│   │       └── kong-routes.json
│   │
│   └── scripts/
│       ├── create-infrastructure.ps1   # Create Azure resources
│       ├── setup-secrets.ps1          # Configure K8s secrets
│       ├── configure-kong-routes.sh    # Configure Kong routing
│       ├── deploy.ps1                 # Full deployment
│       └── cleanup.ps1                # Delete resources
│
├── azure-pipelines.yml                 # CI/CD pipeline
├── AZURE_FREE_TIER_SETUP.md           # Infrastructure guide
├── AZURE_DEVOPS_PIPELINE_SETUP.md     # Pipeline guide
├── KUBECTL_COMMANDS.md                # kubectl reference
└── README_DEPLOYMENT.md               # This file
```

## Deployment Methods

### Method 1: Manual Deployment (Local)

**Best for:** Initial setup, testing, development

```powershell
# Full deployment
cd infrastructure/k8s/scripts
.\deploy.ps1

# Skip Docker build (use existing images)
.\deploy.ps1 -SkipBuild
```

### Method 2: Azure DevOps Pipeline (Automated)

**Best for:** Continuous deployment, production

1. Set up service connections and variable groups (see [AZURE_DEVOPS_PIPELINE_SETUP.md](AZURE_DEVOPS_PIPELINE_SETUP.md))
2. Push to `staging` branch
3. Pipeline automatically:
   - Builds 11 Docker images in parallel
   - Pushes to ACR
   - Deploys to AKS
   - Runs smoke tests

```bash
git checkout staging
git add .
git commit -m "deploy: update services"
git push origin staging
```

## Deployment Order (Critical)

Kong Gateway must be deployed **before** backend services:

1. ✅ **Kong PostgreSQL** → Stores Kong configuration
2. ✅ **Kong Migration Job** → Initializes Kong database schema
3. ✅ **Kong Gateway** → API Gateway (entry point)
4. ✅ **Redis** → Rate limiting cache
5. ✅ **Configure Kong Routes** → Map paths to services
6. ✅ **Backend Services** → 10 microservices

**Why this order matters:**
- Kong routes traffic to backend services
- Backend services are NOT directly accessible from internet
- All external traffic goes through Kong LoadBalancer

## Kong Gateway Configuration

### Kong Routes

| Path | Service | Port | Description |
|------|---------|------|-------------|
| `/casino` | casino-engine | 8002 | Game integration |
| `/gammatrix` | gammatrix-core | 8001 | Player management |
| `/odds` | odds-matrix | 8003 | Sports betting |
| `/bonus` | bonus-engine | 8004 | Promotions |
| `/money` | money-matrix | 8005 | Payments |
| `/partner` | partner-matrix | 8006 | Affiliates |
| `/datahub` | data-hub | 8007 | Analytics |
| `/compliance` | compliance-engine | 8008 | Regulatory |
| `/analytics` | analytics-platform | 8009 | Business intelligence |
| `/whitelabel` | white-label-engine | 8010 | Multi-brand |

### Kong Plugins Enabled

- **CORS**: Cross-origin resource sharing
- **Rate Limiting**: 100 req/min, 5000 req/hour (Redis-backed)
- **Request Transformer**: Header/body transformation
- **Response Transformer**: Response modification

### Accessing Kong

```bash
# Get Kong LoadBalancer IP
KONG_IP=$(kubectl get service kong-proxy -n gateway -o jsonpath='{.status.loadBalancer.ingress[0].ip}')

# Test through Kong proxy
curl http://$KONG_IP/casino/health
curl http://$KONG_IP/gammatrix/health

# Access Kong Admin API (port-forward)
kubectl port-forward -n gateway service/kong-admin 8001:8001
curl http://localhost:8001/status
curl http://localhost:8001/routes | jq
```

## Monitoring Deployment

### Check Pod Status

```bash
# Gateway namespace
kubectl get pods -n gateway
# Expected: kong-gateway, kong-postgres, redis (all Running)

# Applications namespace
kubectl get pods -n applications
# Expected: 10 services (all Running)
```

### View Logs

```bash
# Kong Gateway
kubectl logs -f $(kubectl get pod -l app=kong-gateway -n gateway -o jsonpath='{.items[0].metadata.name}') -n gateway

# Specific service
kubectl logs -f $(kubectl get pod -l app=casino-engine -n applications -o jsonpath='{.items[0].metadata.name}') -n applications
```

### Check Resources

```bash
# Node resource usage
kubectl top nodes

# Pod resource usage
kubectl top pods -n applications
kubectl top pods -n gateway
```

## Testing Deployment

### Health Checks (Through Kong)

```bash
KONG_IP=$(kubectl get service kong-proxy -n gateway -o jsonpath='{.status.loadBalancer.ingress[0].ip}')

# Test all services
for service in casino gammatrix odds bonus money partner datahub compliance analytics whitelabel; do
  echo "Testing $service..."
  curl -sf http://$KONG_IP/$service/health && echo "✓ $service" || echo "✗ $service"
done
```

### Kong Admin Checks

```bash
# Port forward Kong admin
kubectl port-forward -n gateway service/kong-admin 8001:8001

# Check Kong status
curl http://localhost:8001/status

# List configured routes
curl http://localhost:8001/routes | jq '.data[] | {name, paths, service}'

# List services
curl http://localhost:8001/services | jq '.data[] | {name, host, port}'
```

## Troubleshooting

### Pods Not Starting

```bash
# Check pod status
kubectl get pods -n applications

# Describe pod (view events)
kubectl describe pod <pod-name> -n applications

# Check logs
kubectl logs <pod-name> -n applications

# Common issues:
# - ImagePullBackOff: Check ACR credentials
# - CrashLoopBackOff: Check logs for application errors
# - OOMKilled: Reduce resource limits or add more nodes
# - Pending: Check node resources (kubectl top nodes)
```

### Kong Not Accessible

```bash
# 1. Check Kong pod
kubectl get pods -n gateway -l app=kong-gateway

# 2. Check Kong logs
kubectl logs -f <kong-pod> -n gateway

# 3. Check LoadBalancer status
kubectl describe service kong-proxy -n gateway

# 4. Check if IP assigned
kubectl get service kong-proxy -n gateway

# 5. Test Kong admin locally
kubectl port-forward -n gateway service/kong-admin 8001:8001
curl http://localhost:8001/status
```

### Service Health Checks Failing

```bash
# 1. Check if pod is running
kubectl get pod -l app=casino-engine -n applications

# 2. Check service logs
kubectl logs -f <pod-name> -n applications

# 3. Test service directly (bypass Kong)
kubectl port-forward -n applications service/casino-engine 8002:8002
curl http://localhost:8002/health

# 4. Check Kong routes
kubectl port-forward -n gateway service/kong-admin 8001:8001
curl http://localhost:8001/routes | jq
```

### Database Connection Issues

```bash
# 1. Check database secret
kubectl get secret app-db-secret -n applications -o yaml

# 2. Test connection from pod
kubectl exec -it <pod-name> -n applications -- sh
# Inside pod: check DATABASE_URL env var
env | grep DATABASE_URL

# 3. Check Azure PostgreSQL firewall
az postgres flexible-server firewall-rule list \
  --resource-group nexusgames-staging-rg \
  --name nexusgames-staging-db
```

### Out of Resources

```bash
# Check node resources
kubectl top nodes
kubectl describe nodes

# Reduce resource limits
# Edit: infrastructure/k8s/overlays/staging/resources-patch.yaml
# Then reapply:
kubectl apply -k infrastructure/k8s/overlays/staging

# Or scale down services
kubectl scale deployment --replicas=0 <service-name> -n applications
```

See [KUBECTL_COMMANDS.md](KUBECTL_COMMANDS.md) for full troubleshooting reference.

## Updating Services

### Update Single Service

```bash
# Build new image
docker build -t nexusgamesstaging.azurecr.io/casino-engine:staging-123 agents/casino-engine/
docker push nexusgamesstaging.azurecr.io/casino-engine:staging-123

# Update deployment
kubectl set image deployment/casino-engine \
  casino-engine=nexusgamesstaging.azurecr.io/casino-engine:staging-123 \
  -n applications

# Watch rollout
kubectl rollout status deployment/casino-engine -n applications
```

### Rollback Deployment

```bash
# Rollback to previous version
kubectl rollout undo deployment/casino-engine -n applications

# View rollout history
kubectl rollout history deployment/casino-engine -n applications
```

### Update All Services (Pipeline)

```bash
# Push to staging branch
git checkout staging
git add .
git commit -m "feat: update services"
git push origin staging

# Pipeline automatically deploys
```

## Scaling

### Horizontal Scaling (More Replicas)

```bash
# Scale single service
kubectl scale deployment casino-engine --replicas=2 -n applications

# Scale all services
kubectl scale deployment --replicas=2 --all -n applications
```

**Note**: 2x B2s nodes may not support many replicas. Monitor resources.

### Vertical Scaling (Larger Nodes)

```bash
# Upgrade to B4ms (4 vCPU, 16GB RAM) - ~$120/month
az aks nodepool update \
  --resource-group nexusgames-staging-rg \
  --cluster-name nexusgames-staging-aks \
  --name nodepool1 \
  --node-vm-size Standard_B4ms
```

## Cleanup

### Delete Deployment (Keep Infrastructure)

```bash
# Delete all services
kubectl delete -k infrastructure/k8s/overlays/staging

# Delete namespaces
kubectl delete namespace gateway
kubectl delete namespace applications
```

### Delete Everything

```powershell
cd infrastructure/k8s/scripts

# Delete Azure resources
.\cleanup.ps1

# Delete resource group (everything)
.\cleanup.ps1 -DeleteResourceGroup
```

## Cost Management

### Monitor Costs

```bash
# View cost analysis in Azure Portal
# Navigate to: Cost Management + Billing → Cost Analysis
# Filter by resource group: nexusgames-staging-rg
```

### Reduce Costs

**Stop AKS cluster when not in use:**
```bash
az aks stop --name nexusgames-staging-aks --resource-group nexusgames-staging-rg
az aks start --name nexusgames-staging-aks --resource-group nexusgames-staging-rg
```

**Scale down services:**
```bash
kubectl scale deployment --replicas=0 --all -n applications
```

**Delete unused ACR images:**
```bash
az acr repository list --name nexusgamesstaging --output table
az acr repository delete --name nexusgamesstaging --repository <repo> --yes
```

## Documentation

- **[AZURE_FREE_TIER_SETUP.md](AZURE_FREE_TIER_SETUP.md)** - Infrastructure setup guide
- **[AZURE_DEVOPS_PIPELINE_SETUP.md](AZURE_DEVOPS_PIPELINE_SETUP.md)** - CI/CD pipeline guide
- **[KUBECTL_COMMANDS.md](KUBECTL_COMMANDS.md)** - kubectl command reference

## Support

- Azure Docs: https://docs.microsoft.com/azure
- Kubernetes Docs: https://kubernetes.io/docs
- Kong Gateway Docs: https://docs.konghq.com
- AKS Troubleshooting: https://docs.microsoft.com/azure/aks/troubleshooting

## Next Steps

1. ✅ Deploy to staging (this guide)
2. Set up custom domain with Azure DNS
3. Enable HTTPS with Let's Encrypt
4. Configure Azure Monitor and Application Insights
5. Set up production environment
6. Implement blue-green deployments
7. Add integration tests to pipeline
8. Configure automated backups

---

**Quick Links:**
- [Infrastructure Setup](AZURE_FREE_TIER_SETUP.md)
- [Pipeline Setup](AZURE_DEVOPS_PIPELINE_SETUP.md)
- [kubectl Reference](KUBECTL_COMMANDS.md)
