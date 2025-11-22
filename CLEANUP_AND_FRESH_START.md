# NexusGames - Clean Up and Fresh Start Guide

## Step 1: Delete All Current Azure Resources

Run this command to delete everything in the resource group:

```bash
# Verify what will be deleted
az resource list --resource-group nexusgames-rg --output table

# Delete the entire resource group (WARNING: This deletes EVERYTHING)
az group delete --name nexusgames-rg --yes --no-wait

# Monitor deletion progress
az group exists --name nexusgames-rg
# Returns "false" when complete (takes 5-10 minutes)
```

**Alternative**: Delete via Azure Portal
1. Go to https://portal.azure.com
2. Search for "Resource groups"
3. Find `nexusgames-rg`
4. Click "Delete resource group"
5. Type the resource group name to confirm
6. Click "Delete"

---

## Step 2: Use This Optimized Prompt for Fresh Start

Copy and paste this entire prompt to Claude Code:

---

# FRESH START: NexusGames Azure AKS Free-Tier Deployment

## Context
I'm deploying the NexusGames microservices platform to Azure using **AKS (Azure Kubernetes Service)** with **Azure DevOps CI/CD pipeline**. I want to use **only Azure free-tier resources** to minimize costs.

## Current State
- ✅ GitHub/Azure DevOps repository: `staging` branch at https://dev.azure.com/nexusgames-xyz/nexus-games-staging
- ✅ Azure subscription authenticated (Azure CLI logged in)
- ✅ All previous Azure resources have been deleted (clean slate)
- ✅ Project structure exists with 10 microservices in `agents/` directory

## What I Need

### 1. Azure Infrastructure (Free-Tier Only)
Create the following Azure resources using **free-tier SKUs only**:

**Resource Group:**
- Name: `nexusgames-staging-rg`
- Location: `southeastasia` (or cheapest region)

**Azure Kubernetes Service (AKS):**
- Cluster name: `nexusgames-staging-aks`
- Node count: **2 node** (free tier)
- VM size: **Standard_B2s** (cheapest that works with AKS)
- Enable autoscaling: **yes** (to stay free-tier)
- Kubernetes version: **Latest stable**

**Azure Container Registry (ACR):**
- Name: `nexusgamesstaging` (must be globally unique, lowercase, no hyphens)
- SKU: **Basic** (lowest cost, sufficient for staging)
- Admin access: **Enabled**

**Azure Database for PostgreSQL - Flexible Server:**
- Server name: `nexusgames-staging-db`
- SKU: **Burstable, B1ms** (free-tier eligible)
- Storage: **32 GB** (minimum)
- Version: **14** or **15**
- High availability: **Disabled** (to stay free-tier)
- Backup retention: **7 days** (minimum)

**Storage:**
- Use Azure Disk (comes with AKS)
- No separate storage account needed

### 2. Kubernetes Manifests
Create production-ready Kubernetes manifests using **Kustomize** structure:

```
infrastructure/k8s/
├── base/                          # Base configurations
│   ├── namespaces.yaml           # data, applications, monitoring
│   ├── storage-classes.yaml      # Azure Disk storage
│   ├── data/                     # Infrastructure services
│   │   ├── postgres-service.yaml # External service pointing to Azure PostgreSQL
│   │   ├── redis-deployment.yaml # Redis cache
│   │   └── redis-service.yaml
│   ├── agents/                   # Microservices
│   │   ├── gammatrix-deployment.yaml
│   │   ├── gammatrix-service.yaml
│   │   ├── casino-deployment.yaml
│   │   ├── casino-service.yaml
│   │   └── [... other 8 services]
│   └── kustomization.yaml
└── overlays/
    └── staging/                  # Staging environment
        ├── kustomization.yaml    # References base + patches
        ├── replicas-patch.yaml   # Set replicas=1 for all
        ├── resources-patch.yaml  # Resource limits for B2s nodes
        └── env-patch.yaml        # Staging environment variables
```

**Requirements:**
- All deployments use `nexusgamesstaging.azurecr.io/<service>:latest` images
- Resource limits appropriate for B2s nodes (2 vCPU, 4GB RAM total)
- Each service gets: `limits: {cpu: 200m, memory: 256Mi}`, `requests: {cpu: 100m, memory: 128Mi}`
- Use PostgreSQL external service (not in-cluster)
- Redis as StatefulSet with persistent volume
- Health checks (readiness, liveness) for all services
- Rolling update strategy with maxUnavailable=0

### 3. Azure DevOps Pipeline
Create `azure-pipelines.yml` for the **staging** branch that:

**Stage 1: Build & Test**
- Checkout code from `staging` branch
- Install Node.js 20.x
- Run `npm install` in each service directory
- Run `npm test` (if exists)
- Publish test results

**Stage 2: Build Docker Images**
- Build all 10 microservices in **parallel**
- Use multi-stage Dockerfiles for smaller images
- Tag images with: `staging-$(Build.BuildId)` and `staging-latest`
- Push to ACR

**Stage 3: Deploy to AKS**
- Trigger only on `staging` branch
- Get AKS credentials
- Create namespaces
- Deploy using Kustomize: `kubectl apply -k infrastructure/k8s/overlays/staging`
- Wait for rollout to complete
- Show deployment status

**Stage 4: Smoke Tests**
- Get service external IP or ingress URL
- Test health endpoints for all services
- Fail pipeline if health checks fail

**Requirements:**
- Use service connections (not hardcoded credentials)
- Use variable groups for secrets
- Enable PR validation (run on PRs to staging)
- Cache Docker layers for faster builds

### 4. Deployment Scripts
Provide PowerShell scripts in `infrastructure/k8s/scripts/`:

**create-infrastructure.ps1:**
- Create resource group
- Create ACR
- Create AKS cluster
- Create PostgreSQL server
- Configure AKS to pull from ACR
- Output connection strings and endpoints

**setup-secrets.ps1:**
- Prompt for PostgreSQL password, JWT secret, etc.
- Create Kubernetes secrets in `data` namespace
- Create secrets for ACR pull credentials

**deploy.ps1:**
- Build and push Docker images to ACR
- Apply Kustomize manifests
- Wait for rollout
- Show service endpoints

**cleanup.ps1:**
- Delete AKS cluster
- Delete ACR
- Delete PostgreSQL
- Delete resource group

### 5. Documentation
Create these documentation files:

**AZURE_FREE_TIER_SETUP.md:**
- Step-by-step guide to create infrastructure
- Cost breakdown and free-tier limits
- How to monitor costs
- Troubleshooting common issues

**AZURE_DEVOPS_PIPELINE_SETUP.md:**
- How to create service connections
- How to create variable groups
- How to configure pipeline triggers
- How to monitor pipeline runs

**KUBECTL_COMMANDS.md:**
- Common kubectl commands for monitoring
- How to view logs, exec into pods, port-forward
- How to scale deployments
- How to troubleshoot

## Constraints & Requirements

### Free-Tier Limits
- **AKS**: 3 B2s node only ( cluster autoscaling)
- **ACR**: Basic tier (10 GB storage, 10 webhooks)
- **PostgreSQL**: B1ms Burstable tier (1 vCore, 2 GB RAM)
- **Storage**: Standard HDD (no premium SSD)
- **No Load Balancer**: Use NodePort or Ingress with shared IP
- **Total estimated cost**: ~$30-50/month (mostly AKS node + PostgreSQL)

### Must-Haves
- ✅ All resources in a single resource group for easy cleanup
- ✅ Idempotent scripts (can re-run safely)
- ✅ Clear error messages and logging
- ✅ Secrets stored in Kubernetes Secrets (not in YAML)
- ✅ Resource limits to prevent out-of-memory issues
- ✅ Health checks on all services
- ✅ Pipeline that builds images in parallel
- ✅ Staging environment isolated from production

### Nice-to-Haves (Optional)
- Horizontal Pod Autoscaler (if resources allow)
- Ingress controller (NGINX) for better routing
- Monitoring with Prometheus/Grafana (lightweight)

## Deliverables

1. **PowerShell script**: `create-infrastructure.ps1` - Create all Azure resources
2. **Kubernetes manifests**: Complete Kustomize structure in `infrastructure/k8s/`
3. **Azure Pipeline**: `azure-pipelines.yml` - Full CI/CD pipeline
4. **Setup scripts**: Secret management, deployment, cleanup
5. **Documentation**: 3 markdown guides (setup, pipeline, kubectl)
6. **README**: Single entry point explaining the deployment process

## Success Criteria

The deployment is successful when:
1. ✅ All Azure resources created with free-tier SKUs
2. ✅ AKS cluster running with 3 node
3. ✅ All 10 microservices deployed to `applications` namespace
4. ✅ PostgreSQL external service connected
5. ✅ Redis running in `data` namespace
6. ✅ All pods in `Running` state
7. ✅ Azure Pipeline triggers on push to `staging` branch
8. ✅ Pipeline builds all images in < 15 minutes
9. ✅ Health endpoints return 200 OK
10. ✅ Total monthly cost < $50

## Additional Context

**Azure DevOps Details:**
- Organization: `nexusgames-xyz`
- Project: `nexus-games-staging`
- Repository: Same as project, `staging` branch is main deployment branch

**Services to Deploy:**
1. gammatrix-core (port 8001)
2. casino-engine (port 8002)
3. odds-matrix (port 8003)
4. bonus-engine (port 8004)
5. money-matrix (port 8005)
6. partner-matrix (port 8006)
7. data-hub (port 8007)
8. compliance-engine (port 8008)
9. analytics-platform (port 8009)
10. white-label-engine (port 8010)

All services are Node.js/TypeScript with Dockerfiles in `agents/<service>/Dockerfile`.

## What NOT to Do
- ❌ Don't create Docker Swarm setup
- ❌ Don't create multiple VMs
- ❌ Don't use premium storage or SKUs
- ❌ Don't create separate infrastructure for each environment
- ❌ Don't hardcode credentials in YAML files
- ❌ Don't create resources outside the resource group

## Execution Instructions

Please:
1. Create the infrastructure creation script first
2. Then create all Kubernetes manifests
3. Then create the Azure Pipeline
4. Then create helper scripts
5. Finally create documentation

For each file, provide the complete content (not excerpts). Organize files in the correct directory structure.

Start with: "I'll help you set up NexusGames on Azure AKS with free-tier resources. Let me create..."

---

## Step 3: After Getting Response

Once Claude creates everything:

1. **Create infrastructure:**
   ```powershell
   cd infrastructure/k8s/scripts
   .\create-infrastructure.ps1
   ```

2. **Set up Azure DevOps:**
   - Follow the generated `AZURE_DEVOPS_PIPELINE_SETUP.md`

3. **Deploy:**
   ```bash
   git checkout staging
   git add .
   git commit -m "Add AKS deployment configuration"
   git push origin staging
   ```

4. **Monitor deployment:**
   - Watch pipeline in Azure DevOps
   - Check pods: `kubectl get pods -n applications`

---

**This prompt is optimized for:**
- ✅ Clear, specific requirements
- ✅ Free-tier constraints emphasized
- ✅ Complete deliverables list
- ✅ Success criteria defined
- ✅ Context provided
- ✅ Anti-patterns specified
- ✅ Execution order clarified
