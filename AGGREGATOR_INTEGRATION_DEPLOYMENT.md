# Aggregator Integration - Docker Desktop Kubernetes Deployment Guide

## 🚀 Quick Start

### Prerequisites
- Docker Desktop with Kubernetes enabled
- kubectl installed and configured
- PowerShell 5.0+ (Windows)
- Local PostgreSQL running on `localhost:5432` with user `postgres/postgres`

### One-Command Deployment

```powershell
# From the project root
.\scripts\build-and-deploy-aggregator.ps1
```

This single command will:
1. ✓ Verify Docker Desktop Kubernetes is active
2. ✓ Build the Docker image for aggregator-integration
3. ✓ Create a Kubernetes manifest with proper configuration
4. ✓ Deploy to the local Kubernetes cluster
5. ✓ Wait for the pod to be ready
6. ✓ Run verification tests
7. ✓ Show access URLs and useful commands

## 📋 Script Usage

### Build and Deploy (Full Process)
```powershell
# Standard deployment
.\scripts\build-and-deploy-aggregator.ps1

# Force rebuild the Docker image
.\scripts\build-and-deploy-aggregator.ps1 -ForceRebuild

# Clean up old deployment and deploy fresh
.\scripts\build-and-deploy-aggregator.ps1 -Clean

# Only build Docker image, don't deploy
.\scripts\build-and-deploy-aggregator.ps1 -SkipDeploy

# Custom namespace
.\scripts\build-and-deploy-aggregator.ps1 -Namespace applications

# Custom image tag
.\scripts\build-and-deploy-aggregator.ps1 -ImageTag v1.0.0
```

### Verify Deployment
```powershell
# Check deployment status
.\scripts\verify-aggregator-deployment.ps1

# Follow logs in real-time
.\scripts\verify-aggregator-deployment.ps1 -Follow

# Show Kubernetes events
.\scripts\verify-aggregator-deployment.ps1 -Events
```

## 🌐 Access URLs

Once deployed, access the service at:

| Service | URL | Purpose |
|---------|-----|---------|
| **HTTP API** | http://localhost:30007 | Main service endpoint |
| **Health** | http://localhost:30007/v1/api/health | Health check endpoint |
| **GSC Callback** | http://localhost:30007/v1/api/seamless | GSC integration callback |

## 🔧 Manual kubectl Commands

```powershell
# View pods
kubectl get pods -n nexusgames -l app=aggregator-integration

# View services
kubectl get svc -n nexusgames -l app=aggregator-integration

# View deployment
kubectl get deployment aggregator-integration -n nexusgames

# View logs
kubectl logs -f -n nexusgames -l app=aggregator-integration

# Get pod shell access
kubectl exec -it -n nexusgames <pod-name> -- sh

# Port forward (if NodePort not working)
kubectl port-forward svc/aggregator-integration 30007:3007 -n nexusgames

# Restart deployment
kubectl rollout restart deployment/aggregator-integration -n nexusgames

# Delete deployment
kubectl delete deployment aggregator-integration -n nexusgames

# View full deployment YAML
kubectl get deployment aggregator-integration -n nexusgames -o yaml

# Describe pod for detailed status
kubectl describe pod -n nexusgames -l app=aggregator-integration
```

## 📊 What Gets Deployed

### Kubernetes Resources
1. **Deployment** - Single replica aggregator-integration service
2. **Service (NodePort)** - Exposes service on port 30007
3. **Service (Headless)** - For internal DNS resolution

### Container Configuration
- **Image**: `nexusgames/aggregator-integration:local`
- **Port**: 3007 (internal), 30007 (external NodePort)
- **User**: Non-root user (nestjs:1001)
- **Health Checks**: Liveness & readiness probes configured
- **Resources**: 
  - Request: 256Mi memory, 100m CPU
  - Limit: 1Gi memory, 500m CPU

### Environment Variables
```
NODE_ENV=development
DATABASE_URL=postgresql://postgres:postgres@host.docker.internal:5432/casino
GSC_ENVIRONMENT=staging
GSC_OPERATOR_CODE=H9L1
REDIS_URL=redis://redis:6379
MONEY_MATRIX_URL=http://money-matrix:8005
LOG_LEVEL=debug
```

## 🧪 Testing the Deployment

### 1. Check Health Endpoint
```powershell
# From PowerShell
Invoke-WebRequest http://localhost:30007/v1/api/health | Select-Object StatusCode, Content

# From cmd/bash
curl http://localhost:30007/v1/api/health
```

### 2. View Pod Status
```powershell
.\scripts\verify-aggregator-deployment.ps1
```

### 3. Check Database Connectivity
```powershell
# From within pod
kubectl exec -it -n nexusgames <pod-name> -- nc -zv host.docker.internal 5432
```

### 4. Test GSC Callback Endpoint
```powershell
# The endpoint is ready at:
# http://localhost:30007/v1/api/seamless
```

## 🐛 Troubleshooting

### Pod Not Starting (Pending)
```powershell
# Check pod description
kubectl describe pod -n nexusgames -l app=aggregator-integration

# Check Kubernetes events
kubectl get events -n nexusgames --sort-by='.lastTimestamp'

# Check node resources
kubectl describe nodes
```

### Pod Crashes (CrashLoopBackOff)
```powershell
# Check logs
kubectl logs -n nexusgames -l app=aggregator-integration

# Check environment variables
kubectl get deployment aggregator-integration -n nexusgames -o yaml | grep -A 50 'env:'

# Common issue: Database not running
# Ensure PostgreSQL is running on localhost:5432
```

### Cannot Reach http://localhost:30007
```powershell
# Verify service exists
kubectl get svc -n nexusgames aggregator-integration

# Port forward as alternative
kubectl port-forward svc/aggregator-integration 30007:3007 -n nexusgames

# Test from within cluster
kubectl exec -it -n nexusgames <pod-name> -- \
  curl http://aggregator-integration:3007/v1/api/health
```

### Database Connection Issues
```powershell
# Verify PostgreSQL is accessible from container
kubectl exec -it -n nexusgames <pod-name> -- \
  psql -h host.docker.internal -U postgres -c "SELECT 1"

# Check if casino database exists
psql -U postgres -h localhost -c "SELECT datname FROM pg_database WHERE datname = 'casino';"

# Create database if missing
psql -U postgres -h localhost -c "CREATE DATABASE casino;"
```

## 📝 Important Notes

### Docker Desktop vs Minikube
- **Docker Desktop K8s** uses `host.docker.internal` to reach host services
- **Minikube** uses `host.minikube.internal` instead
- This guide is for Docker Desktop

### Image Pull Policy
- The manifest uses `imagePullPolicy: Never` to use local Docker images
- Ensure the image is built before deploying
- For remote registries, change to `Always` or `IfNotPresent`

### Local PostgreSQL Access
```
host.docker.internal:5432
User: postgres
Password: postgres
Database: casino
```

This is configured in the deployment manifest's `DATABASE_URL` environment variable.

## 🔄 Development Workflow

### 1. Make Code Changes
Edit files in `agents/casino-engine/services/aggregator-integration/src/`

### 2. Rebuild and Redeploy
```powershell
# Rebuild Docker image with changes
.\scripts\build-and-deploy-aggregator.ps1 -ForceRebuild -Clean
```

### 3. Watch Logs
```powershell
.\scripts\verify-aggregator-deployment.ps1 -Follow
```

### 4. Test Changes
```powershell
curl http://localhost:30007/v1/api/health
```

## 📦 What's Created

The deployment script creates/updates:

1. **Docker Image**: `nexusgames/aggregator-integration:local`
   - Location: Built from `agents/casino-engine` directory
   - Includes: Service code + shared common package

2. **Kubernetes Manifest**: `infrastructure/local/agents/aggregator-integration-deployment.yaml`
   - Deployment with replicas, probes, resources
   - Service with NodePort exposure
   - Headless service for DNS

3. **Namespace**: `nexusgames`
   - Created if doesn't exist
   - Used to organize all services

## 🎯 Success Criteria

Your deployment is successful when:
- ✓ Pod status shows `Running`
- ✓ Ready shows `1/1`
- ✓ Restarts shows `0`
- ✓ Health endpoint returns 200 OK
- ✓ Logs show application startup complete

## 🚨 Common Errors & Solutions

| Error | Solution |
|-------|----------|
| `docker: image not found` | Run build script: `.\build-and-deploy-aggregator.ps1` |
| `CrashLoopBackOff` | Check logs: `kubectl logs -n nexusgames -l app=aggregator-integration` |
| `Pending` | Check resources: `kubectl describe nodes` |
| `Connection refused` | Ensure PostgreSQL runs on `localhost:5432` |
| `Cannot reach localhost:30007` | Try port-forward: `kubectl port-forward svc/aggregator-integration 30007:3007 -n nexusgames` |

## 📚 Additional Resources

- [Kubernetes Documentation](https://kubernetes.io/docs/)
- [Docker Desktop Kubernetes](https://docs.docker.com/desktop/kubernetes/)
- [kubectl Cheat Sheet](https://kubernetes.io/docs/reference/kubectl/cheatsheet/)
- [NestJS Documentation](https://docs.nestjs.com/)

## 🔗 Related Documentation

- Service: `agents/casino-engine/services/aggregator-integration/`
- Dockerfile: `agents/casino-engine/services/aggregator-integration/Dockerfile`
- Environment: `agents/casino-engine/services/aggregator-integration/.env`
- Master Deployment: `infrastructure/local/master-deploy.ps1`

---

**Last Updated**: November 2025
**Maintained by**: Development Team
