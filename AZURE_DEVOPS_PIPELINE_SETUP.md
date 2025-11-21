# Azure DevOps Pipeline Setup Guide

Complete guide to setting up CI/CD pipeline for NexusGames on Azure DevOps.

## Prerequisites

1. Azure infrastructure already created (run `create-infrastructure.ps1`)
2. Azure DevOps organization: `nexusgames-xyz`
3. Azure DevOps project: `nexus-games-staging`
4. Git repository connected to Azure DevOps

## Step 1: Create Service Connections

### 1.1 Azure Resource Manager Connection

1. Navigate to **Project Settings** → **Service connections**
2. Click **New service connection**
3. Select **Azure Resource Manager**
4. Choose **Service principal (automatic)**
5. Fill in:
   - **Subscription**: Your Azure subscription
   - **Resource group**: `nexusgames-staging-rg`
   - **Service connection name**: `nexusgames-azure-subscription`
6. Check **Grant access permission to all pipelines**
7. Click **Save**

### 1.2 Azure Container Registry Connection

1. Click **New service connection**
2. Select **Docker Registry**
3. Choose **Azure Container Registry**
4. Fill in:
   - **Subscription**: Your Azure subscription
   - **Azure container registry**: `nexusgamesstaging`
   - **Service connection name**: `nexusgames-acr`
6. Check **Grant access permission to all pipelines**
7. Click **Save**

## Step 2: Create Variable Groups

### 2.1 Create Secret Variable Group

1. Navigate to **Pipelines** → **Library**
2. Click **+ Variable group**
3. Name: `nexusgames-staging-secrets`
4. Add variables:

| Variable | Value | Secret |
|----------|-------|--------|
| `KONG_DB_PASSWORD` | (Kong PostgreSQL password) | ✓ |
| `APP_DB_CONNECTION_STRING` | `postgresql://pgadmin:PASSWORD@nexusgames-staging-db.postgres.database.azure.com:5432/nexusgames?sslmode=require` | ✓ |

5. Click **Save**

### 2.2 Get Database Credentials

From `azure-credentials.env`:
```powershell
# View credentials file
cat infrastructure/k8s/scripts/azure-credentials.env
```

Use the `POSTGRES_PASSWORD` for both variables (or set separate passwords).

## Step 3: Create Pipeline

### 3.1 Add Pipeline File

The `azure-pipelines.yml` is already in the repository root.

### 3.2 Create Pipeline in Azure DevOps

1. Navigate to **Pipelines** → **Pipelines**
2. Click **New pipeline**
3. Select **Azure Repos Git**
4. Select repository: `nexus-games-staging`
5. Select **Existing Azure Pipelines YAML file**
6. Branch: `staging`
7. Path: `/azure-pipelines.yml`
8. Click **Continue**
9. Click **Run**

## Step 4: Configure Pipeline Triggers

### 4.1 Branch Triggers (Already Configured)

Pipeline triggers on:
- Push to `staging` branch
- Pull requests to `staging` branch

### 4.2 Manual Trigger

1. Navigate to **Pipelines**
2. Select pipeline
3. Click **Run pipeline**
4. Select branch: `staging`
5. Click **Run**

## Step 5: Configure Pipeline Permissions

### 5.1 Enable Access to Variable Groups

1. Navigate to **Pipelines** → **Library**
2. Select `nexusgames-staging-secrets`
3. Click **Pipeline permissions**
4. Add pipeline: `nexus-games-staging`
5. Click **Save**

### 5.2 Enable Access to Service Connections

Already configured if you checked "Grant access permission to all pipelines".

## Step 6: Create Environment

### 6.1 Create Staging Environment

1. Navigate to **Pipelines** → **Environments**
2. Click **New environment**
3. Name: `staging`
4. Resource: **None**
5. Click **Create**

### 6.2 Add Approval (Optional)

1. Select `staging` environment
2. Click **⋮** → **Approvals and checks**
3. Click **+** → **Approvals**
4. Add approvers
5. Click **Create**

## Step 7: Test Pipeline

### 7.1 Trigger Pipeline

```bash
# Make a change and push
git checkout staging
git add .
git commit -m "test: trigger pipeline"
git push origin staging
```

### 7.2 Monitor Pipeline

1. Navigate to **Pipelines** → **Pipelines**
2. Click on running pipeline
3. View stages:
   - ✓ Build & Test
   - ✓ Build Docker Images
   - ✓ Deploy to AKS
   - ✓ Smoke Tests

### 7.3 Check Logs

Click on each stage/job to view detailed logs.

## Pipeline Stages Explained

### Stage 1: Build & Test
- Installs Node.js 20.x
- Runs `npm install` in each service directory
- Runs `npm test` (if test script exists)

**Time**: ~5 minutes

### Stage 2: Build Docker Images
- Builds Kong Gateway image
- Builds 10 backend microservice images **in parallel**
- Pushes all images to ACR with tags:
  - `staging-$(Build.BuildId)` (e.g., `staging-1234`)
  - `staging-latest`

**Time**: ~10-15 minutes

### Stage 3: Deploy to AKS
- Gets AKS credentials
- Creates namespaces
- Creates Kubernetes secrets
- Deploys Kong infrastructure:
  1. Kong PostgreSQL
  2. Kong migration job
  3. Kong Gateway
  4. Redis
- Configures Kong routes
- Deploys backend services using Kustomize
- Waits for all rollouts to complete

**Time**: ~10-15 minutes

### Stage 4: Smoke Tests
- Gets Kong LoadBalancer IP
- Tests Kong admin API
- Tests all 10 service health endpoints through Kong proxy
- Fails pipeline if any health check fails

**Time**: ~2 minutes

**Total Pipeline Time**: ~30-40 minutes

## Troubleshooting

### Issue: Pipeline Fails at Service Connection
**Error**: `Service connection 'nexusgames-azure-subscription' not found`

**Solution**:
1. Verify service connection name matches exactly
2. Grant pipeline access to service connection

### Issue: Secret Variable Not Found
**Error**: `Variable KONG_DB_PASSWORD is not defined`

**Solution**:
1. Verify variable group name: `nexusgames-staging-secrets`
2. Check variable group is linked to pipeline
3. Ensure variables are defined

### Issue: Docker Build Fails
**Error**: `Dockerfile not found`

**Solution**:
1. Verify Dockerfile paths in `azure-pipelines.yml`
2. Ensure all services have Dockerfiles:
   - `agents/api-gateway/Dockerfile`
   - `agents/gammatrix-core/Dockerfile`
   - etc.

### Issue: AKS Deployment Timeout
**Error**: `Timed out waiting for pod to be ready`

**Solution**:
1. Check pod status: `kubectl get pods -n applications`
2. Check pod logs: `kubectl logs -n applications <pod-name>`
3. Increase timeout in pipeline YAML
4. Check resource limits (may need to reduce)

### Issue: Smoke Tests Fail
**Error**: `Health check failed for service X`

**Solution**:
1. Check service is running: `kubectl get pods -n applications`
2. Check service logs: `kubectl logs -n applications <pod-name>`
3. Test Kong routes: `kubectl port-forward -n gateway service/kong-admin 8001:8001`
   ```bash
   curl http://localhost:8001/routes
   ```
4. Verify service health endpoint works locally

### Issue: LoadBalancer IP Not Assigned
**Error**: `Kong LoadBalancer IP not available`

**Solution**:
1. Wait 2-3 minutes for Azure to assign IP
2. Check LoadBalancer status:
   ```bash
   kubectl describe service kong-proxy -n gateway
   ```
3. Verify AKS has public IP quota

## Pipeline Optimization

### 1. Cache Docker Layers
Add to pipeline:
```yaml
- task: Cache@2
  inputs:
    key: 'docker | "$(Agent.OS)" | **/Dockerfile'
    path: /var/lib/docker
```

### 2. Parallel Service Builds
Already configured - all 10 services build in parallel.

### 3. Conditional Deployment
Add condition to skip deployment on PR:
```yaml
condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/staging'))
```

### 4. Matrix Strategy for Tests
```yaml
strategy:
  matrix:
    node_18:
      nodeVersion: '18.x'
    node_20:
      nodeVersion: '20.x'
```

## Monitoring Pipeline

### 1. View Pipeline Analytics
1. Navigate to **Pipelines** → **Analytics**
2. View:
   - Pass rate
   - Duration trend
   - Failure reasons

### 2. Enable Notifications
1. Navigate to **Project Settings** → **Notifications**
2. Add notification rule:
   - Event: **Build completes**
   - Filter: Pipeline = `nexus-games-staging`
   - Recipients: Your email

### 3. Azure DevOps Dashboard
1. Navigate to **Overview** → **Dashboards**
2. Add widgets:
   - **Build History**
   - **Deployment Status**
   - **Release Pipeline Overview**

## Advanced Configuration

### Multi-Environment Pipeline

Create separate environments:

```yaml
stages:
- stage: DeployStaging
  environment: staging
  # ... staging deployment

- stage: DeploProduction
  environment: production
  dependsOn: DeployStaging
  # ... production deployment
```

### Blue-Green Deployment

```yaml
- script: |
    # Deploy to blue slot
    kubectl apply -k infrastructure/k8s/overlays/blue

    # Verify health

    # Switch traffic to blue
    kubectl patch service kong-proxy -n gateway \
      -p '{"spec":{"selector":{"version":"blue"}}}'
```

### Rollback Strategy

```yaml
- script: |
    # Check deployment health
    if ! curl -sf http://$KONG_IP/health; then
      echo "Health check failed, rolling back..."
      kubectl rollout undo deployment/casino-engine -n applications
    fi
```

## Security Best Practices

### 1. Use Secret Variables
Always mark sensitive values as **Secret** in variable groups.

### 2. Limit Service Connection Scope
- Use resource group-scoped connections
- Don't grant access to all pipelines unless necessary

### 3. Enable Branch Protection
1. Navigate to **Repos** → **Branches**
2. Select `staging` branch → **Branch policies**
3. Enable:
   - **Require pull request reviews**
   - **Build validation** (run pipeline on PR)
   - **Limit merge types**

### 4. Audit Pipeline Runs
```bash
az pipelines runs list \
  --organization https://dev.azure.com/nexusgames-xyz \
  --project nexus-games-staging \
  --output table
```

## Next Steps

1. Set up production environment pipeline
2. Implement automated rollback on failure
3. Add integration tests stage
4. Configure monitoring and alerts
5. Set up deployment slots for zero-downtime deployments

## Resources

- Azure DevOps Documentation: https://docs.microsoft.com/azure/devops
- Pipeline YAML Schema: https://docs.microsoft.com/azure/devops/pipelines/yaml-schema
- Service Connections: https://docs.microsoft.com/azure/devops/pipelines/library/service-endpoints
