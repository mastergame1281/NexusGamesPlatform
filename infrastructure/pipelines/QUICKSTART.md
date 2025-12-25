# Azure DevOps Pipeline - Quick Start Guide

Get the NexusGames CI/CD pipeline running in 30 minutes.

## Prerequisites Checklist

- [ ] Azure DevOps organization and project
- [ ] Azure subscription with AKS clusters (staging + production)
- [ ] Azure Container Registry (ACR)
- [ ] Service Principal with required permissions
- [ ] kubectl and Azure CLI installed locally

## 5-Step Setup

### Step 1: Create Service Connections (5 minutes)

In Azure DevOps → Project Settings → Service Connections:

1. **Azure Resource Manager Connection**
   - Name: `nexusgames-azure-connection`
   - Type: Service Principal (automatic)
   - Scope: Subscription
   - ✓ Grant access to all pipelines

2. **Docker Registry Connection**
   - Name: `nexusgames-acr-connection`
   - Registry Type: Azure Container Registry
   - Select your ACR instance
   - ✓ Grant access to all pipelines

3. **Kubernetes Connection**
   - Name: `nexusgames-aks-connection`
   - Authentication: Azure Subscription
   - Select your AKS clusters
   - ✓ Grant access to all pipelines

### Step 2: Create Variable Groups (10 minutes)

In Azure DevOps → Pipelines → Library → Variable Groups:

#### Group 1: nexusgames-common
```yaml
acrName: your-acr-name                              # Replace with your ACR
dockerRegistryServiceConnection: nexusgames-acr-connection
kubernetesServiceConnection: nexusgames-aks-connection
azureSubscription: nexusgames-azure-connection
TEAMS_WEBHOOK_URL: https://...                      # Optional: Teams notifications
```

#### Group 2: nexusgames-staging-secrets
```yaml
DATABASE_URL: postgresql://user:pass@host:5432/db   # Replace with your staging DB
REDIS_URL: redis://host:6379
KAFKA_BROKERS: kafka-staging:9092
JWT_SECRET: your-jwt-secret                         # Mark as secret
API_KEY: your-api-key                               # Mark as secret
```

#### Group 3: nexusgames-prod-secrets
```yaml
DATABASE_URL: postgresql://user:pass@host:5432/db   # Replace with your production DB
REDIS_URL: redis://host:6379
KAFKA_BROKERS: kafka-prod:9092
JWT_SECRET: your-jwt-secret                         # Mark as secret
API_KEY: your-api-key                               # Mark as secret
```

**Important**: Click the lock icon to mark sensitive values as secrets.

### Step 3: Create Environments (5 minutes)

In Azure DevOps → Pipelines → Environments:

#### 1. nexusgames-staging
- Click "New environment"
- Name: `nexusgames-staging`
- Resource type: None
- Approvals: None (automatic deployment)

#### 2. nexusgames-production
- Click "New environment"
- Name: `nexusgames-production`
- Resource type: None
- Approvals: **Add approval**
  - Approvers: Add CTO and DevOps Lead
  - Require minimum: 2 approvers
  - Timeout: 72 hours
  - Instructions: "Review changes before production deployment"

#### 3. nexusgames-production-rollback
- Name: `nexusgames-production-rollback`
- Approvals: **Add approval**
  - Approvers: DevOps team members
  - Require minimum: 1 approver
  - Timeout: 1 hour

#### 4. terraform-approval
- Name: `terraform-approval`
- Approvals: **Add approval**
  - Approvers: DevOps Lead
  - Timeout: 24 hours

### Step 4: Update Pipeline Variables (5 minutes)

Edit `infrastructure/pipelines/azure-pipelines.yml`:

```yaml
variables:
  # Update these with your values
  - name: acrName
    value: 'your-acr-name'                          # Replace
  - name: terraformBackendResourceGroup
    value: 'your-terraform-rg'                      # Replace
  - name: terraformBackendStorageAccount
    value: 'your-tfstate-storage'                   # Replace

  # Staging configuration
  - ${{ if eq(variables['Build.SourceBranchName'], 'staging') }}:
    - name: aksResourceGroup
      value: 'your-staging-rg'                      # Replace
    - name: aksClusterName
      value: 'your-staging-aks'                     # Replace

  # Production configuration
  - ${{ if eq(variables['Build.SourceBranchName'], 'main') }}:
    - name: aksResourceGroup
      value: 'your-prod-rg'                         # Replace
    - name: aksClusterName
      value: 'your-prod-aks'                        # Replace
```

### Step 5: Import Pipeline (5 minutes)

1. In Azure DevOps → Pipelines → New Pipeline
2. Select your repository
3. Choose "Existing Azure Pipelines YAML file"
4. Branch: `main` (or your default branch)
5. Path: `/infrastructure/pipelines/azure-pipelines.yml`
6. Click "Continue" → "Run"

**First Run**: The pipeline will fail some stages - this is expected. You need to:
- Approve resource access when prompted
- Grant permissions to environments
- Verify service connections work

## Quick Test

### Test Build Stage (develop branch)

```bash
# Create feature branch from develop
git checkout develop
git pull origin develop
git checkout -b test/pipeline-setup

# Make a small change
echo "# Pipeline test" >> README.md
git add README.md
git commit -m "test: verify pipeline build stage"
git push origin test/pipeline-setup

# Create PR to develop
# Pipeline should trigger and run build + test stages only
```

### Test Staging Deployment

```bash
# Merge to staging branch
git checkout staging
git pull origin staging
git merge develop
git push origin staging

# Pipeline should:
# 1. Build & test
# 2. Security scan
# 3. Terraform plan
# 4. Deploy to staging (automatic)
# 5. Run integration tests
```

### Test Production Deployment

```bash
# Merge to main branch
git checkout main
git pull origin main
git merge staging
git push origin main

# Pipeline should:
# 1. Build & test
# 2. Security scan
# 3. Terraform plan
# 4. Wait for approval (check Azure DevOps Environments)
# 5. Deploy to production (after approval)
# 6. Run smoke tests
```

## Common Issues

### Issue: "Service connection not found"

**Solution**: Grant pipeline access to service connections
1. Go to Project Settings → Service Connections
2. Select the connection
3. Enable "Grant access permission to all pipelines"

### Issue: "Environment not found"

**Solution**: Create the environment first
1. Go to Pipelines → Environments
2. Create missing environment
3. Re-run pipeline

### Issue: "Permission denied on AKS"

**Solution**: Grant AKS permissions to service principal
```bash
# Get service principal ID from service connection
SP_ID="your-service-principal-id"

# Grant AKS admin access
az role assignment create \
  --assignee $SP_ID \
  --role "Azure Kubernetes Service Cluster Admin Role" \
  --scope /subscriptions/{subscription-id}/resourceGroups/{rg}/providers/Microsoft.ContainerService/managedClusters/{aks-name}
```

### Issue: "Cannot pull image from ACR"

**Solution**: Attach ACR to AKS
```bash
az aks update \
  --name your-aks-cluster \
  --resource-group your-rg \
  --attach-acr your-acr-name
```

### Issue: "Terraform backend not found"

**Solution**: Create Terraform backend storage
```bash
# Create resource group
az group create --name nexusgames-terraform-rg --location eastus

# Create storage account
az storage account create \
  --name nexusgamestfstate \
  --resource-group nexusgames-terraform-rg \
  --location eastus \
  --sku Standard_LRS

# Create container
az storage container create \
  --name tfstate \
  --account-name nexusgamestfstate
```

## Pipeline Commands

### Run Pipeline Manually

1. Go to Pipelines → Select pipeline
2. Click "Run pipeline"
3. Select branch
4. (Optional) Add variables
5. Click "Run"

### Stop Staging Cluster (Save Costs)

```powershell
# From local machine or Azure Cloud Shell
./infrastructure/pipelines/scripts/stop-staging.ps1 `
  -ResourceGroup nexusgames-staging-rg `
  -ClusterName nexusgames-staging-aks
```

### Start Staging Cluster

```powershell
./infrastructure/pipelines/scripts/start-staging.ps1 `
  -ResourceGroup nexusgames-staging-rg `
  -ClusterName nexusgames-staging-aks
```

### Manual Health Check

```powershell
./infrastructure/pipelines/scripts/health-check.ps1 `
  -Environment staging `
  -ResourceGroup nexusgames-staging-rg `
  -ClusterName nexusgames-staging-aks `
  -DetailedOutput
```

### Trigger Rollback

1. Go to Pipelines → Select pipeline
2. Click "Run pipeline"
3. Select `main` branch
4. Under "Stages to run":
   - Uncheck all except "Rollback"
5. Click "Run"
6. Approve rollback in environment

## Branch Strategy

```
develop (feature development)
   │
   │ PR + auto-build
   ▼
staging (QA testing)
   │
   │ PR + auto-deploy to staging
   ▼
main (production)
   │
   │ Manual approval + deploy to production
   ▼
Production environment
```

## Monitoring

### View Pipeline Runs

Azure DevOps → Pipelines → Select pipeline → Runs

### View Deployment History

Azure DevOps → Pipelines → Environments → Select environment → Deployments

### View Test Results

Pipeline run → Tests tab

### View Code Coverage

Pipeline run → Code Coverage tab

### View Security Scan Results

Pipeline run → Artifacts → Download security reports

## Next Steps

After successful setup:

1. **Configure monitoring**: Set up Azure Monitor and Application Insights
2. **Enable alerts**: Configure build/deployment failure notifications
3. **Branch policies**: Require PR reviews and status checks
4. **Documentation**: Update team runbooks with pipeline procedures
5. **Training**: Conduct team training on pipeline usage and troubleshooting

## Support

- **Documentation**: See full `README.md` in this directory
- **DevOps Team**: devops@nexusgames.com
- **Teams Channel**: #devops-support
- **Azure DevOps**: Create work item and link to pipeline run

## Useful Links

- [Azure DevOps Documentation](https://docs.microsoft.com/azure/devops/)
- [AKS Documentation](https://docs.microsoft.com/azure/aks/)
- [Kubernetes Documentation](https://kubernetes.io/docs/)
- [Terraform Documentation](https://www.terraform.io/docs/)
- [Kustomize Documentation](https://kustomize.io/)

---

**Estimated Setup Time**: 30 minutes
**Estimated First Successful Run**: +15 minutes
**Total**: ~45 minutes to first successful deployment
