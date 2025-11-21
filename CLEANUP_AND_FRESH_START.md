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
- ✅ Project structure exists with **Kong API Gateway + 10 backend microservices** in `agents/` directory

## What I Need

### 1. Azure Infrastructure (Free-Tier Only)
Create the following Azure resources using **free-tier SKUs only**:

**Resource Group:**
- Name: `nexusgames-staging-rg`
- Location: `southeastasia` (or cheapest region)

**Azure Kubernetes Service (AKS):**
- Cluster name: `nexusgames-staging-aks`
- Node count: **2 nodes** (required for Kong + 10 services)
- VM size: **Standard_B2s** (2 vCPU, 4GB RAM each = 8GB total)
- Enable autoscaling: **No** (to stay free-tier)
- Kubernetes version: **Latest stable**
- **Note**: With Kong Gateway, 1 node is insufficient. Use 2 B2s nodes with tight resource limits.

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
- **Databases to create**:
  - `kong` - Kong Gateway configuration storage
  - `nexusgames` - Application database (shared by all services)
  - **Note**: Using single PostgreSQL instance with multiple databases to minimize cost

**Storage:**
- Use Azure Disk (comes with AKS)
- No separate storage account needed

### 2. Kubernetes Manifests
Create production-ready Kubernetes manifests using **Kustomize** structure:

```
infrastructure/k8s/
├── base/                          # Base configurations
│   ├── namespaces.yaml           # gateway, data, applications, monitoring
│   ├── storage-classes.yaml      # Azure Disk storage
│   ├── gateway/                  # Kong API Gateway (CRITICAL - Entry Point)
│   │   ├── kong-postgres-deployment.yaml  # Kong config DB
│   │   ├── kong-postgres-service.yaml
│   │   ├── kong-migration-job.yaml        # Run migrations first
│   │   ├── kong-deployment.yaml           # Kong Gateway 3.4
│   │   ├── kong-service.yaml             # Expose ports 8000, 8001
│   │   ├── redis-deployment.yaml         # Rate limiting
│   │   └── redis-service.yaml
│   ├── data/                     # Infrastructure services
│   │   ├── postgres-service.yaml # External service pointing to Azure PostgreSQL
│   │   └── [Redis moved to gateway/]
│   ├── agents/                   # Backend Microservices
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
        ├── resources-patch.yaml  # Resource limits for 2x B2s nodes
        ├── env-patch.yaml        # Staging environment variables
        └── kong-routes-configmap.yaml  # Kong service routing config
```

**Requirements:**
- All deployments use `nexusgamesstaging.azurecr.io/<service>:latest` images
- Resource limits appropriate for 2x B2s nodes (4 vCPU, 8GB RAM total across cluster)
- **Kong Gateway resources**: `requests: {cpu: 250m, memory: 512Mi}`, `limits: {cpu: 1000m, memory: 1Gi}`
- **Kong PostgreSQL**: `requests: {cpu: 100m, memory: 256Mi}`, `limits: {cpu: 500m, memory: 512Mi}`
- **Redis**: `requests: {cpu: 50m, memory: 128Mi}`, `limits: {cpu: 200m, memory: 256Mi}`
- **Each backend service**: `requests: {cpu: 75m, memory: 128Mi}`, `limits: {cpu: 200m, memory: 256Mi}`
- Use PostgreSQL external service (Azure PostgreSQL with `kong` and `nexusgames` databases)
- Redis as StatefulSet with persistent volume (for Kong rate limiting)
- Health checks (readiness, liveness) for all services
- Rolling update strategy with maxUnavailable=0
- **Kong as single entry point** - All external traffic goes through Kong:8000
- **NetworkPolicy**: Block direct access to backend services (only Kong can access them)

### 3. Azure DevOps Pipeline
Create `azure-pipelines.yml` for the **staging** branch that:

**Stage 1: Build & Test**
- Checkout code from `staging` branch
- Install Node.js 20.x
- Run `npm install` in each service directory
- Run `npm test` (if exists)
- Publish test results

**Stage 2: Build Docker Images**
- Build **Kong API Gateway + 10 backend microservices** in **parallel** (11 total)
- Kong image from: `agents/api-gateway/Dockerfile`
- Use multi-stage Dockerfiles for smaller images
- Tag images with: `staging-$(Build.BuildId)` and `staging-latest`
- Push to ACR
- **Images to build**:
  1. `kong-gateway` (api-gateway)
  2. `gammatrix-core`
  3. `casino-engine`
  4. `odds-matrix`
  5. `bonus-engine`
  6. `money-matrix`
  7. `partner-matrix`
  8. `data-hub`
  9. `compliance-engine`
  10. `analytics-platform`
  11. `white-label-engine`

**Stage 3: Deploy to AKS**
- Trigger only on `staging` branch
- Get AKS credentials
- Create namespaces (gateway, data, applications)
- **Deploy in order**:
  1. Deploy Kong PostgreSQL + wait for ready
  2. Run Kong migration job + wait for completion
  3. Deploy Kong Gateway + wait for ready
  4. Deploy Redis + wait for ready
  5. Configure Kong routes (script: `scripts/configure-kong-routes.sh`)
  6. Deploy backend services using Kustomize
- Deploy using Kustomize: `kubectl apply -k infrastructure/k8s/overlays/staging`
- Wait for all rollouts to complete
- Show deployment status
- Get Kong external IP/LoadBalancer

**Stage 4: Smoke Tests**
- Get Kong Gateway external IP (LoadBalancer on port 8000)
- **Test through Kong proxy** (NOT direct service access):
  - `http://KONG_IP:8000/casino/health`
  - `http://KONG_IP:8000/gammatrix/health`
  - `http://KONG_IP:8000/bonus/health`
  - `http://KONG_IP:8000/money/health`
  - [... all services through Kong]
- Test Kong admin API: `http://KONG_IP:8001/status`
- Verify all routes configured: `http://KONG_IP:8001/routes`
- Fail pipeline if any health checks fail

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
- Create AKS cluster (2 B2s nodes)
- Create PostgreSQL server
- Create databases: `kong` and `nexusgames`
- Configure AKS to pull from ACR
- Configure firewall rules for AKS to access PostgreSQL
- Output connection strings and endpoints

**setup-secrets.ps1:**
- Prompt for PostgreSQL password, JWT secret, Kong database credentials
- Create Kubernetes secrets in `gateway` namespace (Kong DB connection)
- Create Kubernetes secrets in `data` namespace (App DB connection)
- Create Kubernetes secrets in `applications` namespace (service secrets)
- Create secrets for ACR pull credentials

**configure-kong-routes.sh:**
- Wait for Kong to be ready
- Configure Kong services and routes for all 10 backend microservices:
  - `/casino` → casino-engine.applications:8002
  - `/gammatrix` → gammatrix-core.applications:8001
  - `/odds` → odds-matrix.applications:8003
  - `/bonus` → bonus-engine.applications:8004
  - `/money` → money-matrix.applications:8005
  - `/partner` → partner-matrix.applications:8006
  - `/datahub` → data-hub.applications:8007
  - `/compliance` → compliance-engine.applications:8008
  - `/analytics` → analytics-platform.applications:8009
  - `/whitelabel` → white-label-engine.applications:8010
- Configure Kong plugins (rate-limiting, JWT, CORS)
- Verify route configuration

**deploy.ps1:**
- Build and push Docker images to ACR (Kong + 10 services)
- Deploy Kong infrastructure first (PostgreSQL, Kong, Redis)
- Run Kong migrations
- Configure Kong routes
- Deploy backend services using Kustomize
- Wait for all rollouts
- Show Kong external IP and service endpoints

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
- **AKS**: 2 B2s nodes (no cluster autoscaling) - Required for Kong + 10 services
- **ACR**: Basic tier (10 GB storage, 10 webhooks)
- **PostgreSQL**: B1ms Burstable tier (1 vCore, 2 GB RAM) with 2 databases (kong, nexusgames)
- **Storage**: Standard HDD (no premium SSD)
- **Load Balancer**: Azure LoadBalancer for Kong Gateway (port 8000) - minimal cost
- **Total estimated cost**: ~$60-80/month (2x AKS nodes ~$30 + PostgreSQL ~$25 + ACR ~$5 + LoadBalancer ~$10)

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
- ~~Ingress controller~~ **NOT NEEDED - Kong handles routing**
- Monitoring with Prometheus/Grafana (lightweight) - Kong exposes Prometheus metrics on :8001

## Deliverables

1. **PowerShell script**: `create-infrastructure.ps1` - Create all Azure resources
2. **Kubernetes manifests**: Complete Kustomize structure in `infrastructure/k8s/`
3. **Azure Pipeline**: `azure-pipelines.yml` - Full CI/CD pipeline
4. **Setup scripts**: Secret management, deployment, cleanup
5. **Documentation**: 3 markdown guides (setup, pipeline, kubectl)
6. **README**: Single entry point explaining the deployment process

## Success Criteria

The deployment is successful when:
1. ✅ All Azure resources created (2x B2s nodes, ACR Basic, PostgreSQL B1ms)
2. ✅ AKS cluster running with 2 nodes
3. ✅ **Kong Gateway deployed and healthy** in `gateway` namespace
4. ✅ Kong PostgreSQL and Redis running in `gateway` namespace
5. ✅ **All Kong routes configured** for 10 backend services
6. ✅ All 10 backend microservices deployed to `applications` namespace
7. ✅ PostgreSQL external service connected (kong + nexusgames databases)
8. ✅ All pods in `Running` state
9. ✅ **Kong LoadBalancer has external IP** (port 8000)
10. ✅ Azure Pipeline triggers on push to `staging` branch
11. ✅ Pipeline builds all 11 images (Kong + 10 services) in < 20 minutes
12. ✅ **Health endpoints return 200 OK through Kong proxy** (http://KONG_IP:8000/*/health)
13. ✅ Total monthly cost < $80

## Additional Context

**Azure DevOps Details:**
- Organization: `nexusgames-xyz`
- Project: `nexus-games-staging`
- Repository: Same as project, `staging` branch is main deployment branch

**Architecture - Layered with Kong Gateway:**
```
Internet Traffic
       ↓
Azure LoadBalancer (port 80/443)
       ↓
Kong Gateway (port 8000) ← **SINGLE ENTRY POINT**
  ├── Kong Admin API (8001)
  ├── Kong PostgreSQL (config storage)
  └── Redis (rate limiting)
       ↓
Kong Routes All Traffic to Backend Services:
  ├── /casino       → casino-engine.applications:8002
  ├── /gammatrix    → gammatrix-core.applications:8001
  ├── /odds         → odds-matrix.applications:8003
  ├── /bonus        → bonus-engine.applications:8004
  ├── /money        → money-matrix.applications:8005
  ├── /partner      → partner-matrix.applications:8006
  ├── /datahub      → data-hub.applications:8007
  ├── /compliance   → compliance-engine.applications:8008
  ├── /analytics    → analytics-platform.applications:8009
  └── /whitelabel   → white-label-engine.applications:8010
```

**Services to Deploy:**
0. **kong-gateway** (api-gateway) - **REQUIRED FIRST**
   - Ports: 8000 (proxy), 8001 (admin)
   - Dockerfile: `agents/api-gateway/Dockerfile`
   - Handles: Routing, auth, rate limiting, CORS, monitoring

**Backend Services** (all Node.js/TypeScript):
1. gammatrix-core (port 8001) - Player management
2. casino-engine (port 8002) - Game integration
3. odds-matrix (port 8003) - Sports betting
4. bonus-engine (port 8004) - Promotions
5. money-matrix (port 8005) - Payments
6. partner-matrix (port 8006) - Affiliates
7. data-hub (port 8007) - Analytics
8. compliance-engine (port 8008) - Regulatory
9. analytics-platform (port 8009) - Business intelligence
10. white-label-engine (port 8010) - Multi-brand

All backend services have Dockerfiles in `agents/<service>/Dockerfile`.
**Backend services are NOT directly accessible** - all traffic goes through Kong.

## What NOT to Do
- ❌ Don't create Docker Swarm setup (use AKS/Kubernetes only)
- ❌ Don't create separate VMs (use AKS managed nodes)
- ❌ Don't use premium storage or SKUs (B2s nodes, Basic ACR, B1ms PostgreSQL)
- ❌ Don't create separate infrastructure for each environment
- ❌ Don't hardcode credentials in YAML files (use Kubernetes Secrets)
- ❌ Don't create resources outside the resource group
- ❌ **Don't allow direct access to backend services** - Kong Gateway is the ONLY entry point
- ❌ Don't deploy backend services before Kong - deployment order matters
- ❌ Don't skip Kong route configuration - services won't be accessible without routes

## Execution Instructions

Please create files in this order:
1. **Infrastructure script** - `create-infrastructure.ps1` (2x B2s nodes, PostgreSQL with kong+nexusgames databases)
2. **Kong manifests** - All gateway/ Kubernetes manifests (PostgreSQL, migration job, Kong, Redis)
3. **Backend service manifests** - All agents/ Kubernetes manifests (10 services)
4. **Kustomize overlays** - staging/ with resource patches
5. **Kong route configuration** - `configure-kong-routes.sh` script
6. **Azure Pipeline** - `azure-pipelines.yml` with Kong + 10 services
7. **Helper scripts** - `setup-secrets.ps1`, `deploy.ps1`, `cleanup.ps1`
8. **Documentation** - All 3 markdown guides

**Critical Requirements:**
- Kong Gateway manifests MUST include migration job that runs before Kong starts
- Kong service MUST be LoadBalancer type (not NodePort) on port 8000
- Backend services MUST be ClusterIP only (not exposed externally)
- NetworkPolicy to restrict backend service access (only from Kong)
- Kong routes configuration script is REQUIRED - creates all service routes
- All 11 Dockerfiles must be referenced in pipeline (Kong + 10 services)

For each file, provide the complete content (not excerpts). Organize files in the correct directory structure.

Start with: "I'll help you set up NexusGames on Azure AKS with Kong Gateway and free-tier resources. Let me create..."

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
