# Pipeline Template Usage Examples

This document provides examples of how to use the pipeline templates in Azure DevOps.

## Terraform Templates

### terraform-plan.yml

Generate and validate Terraform infrastructure changes before applying them.

**Example Usage:**

```yaml
# In your azure-pipelines.yml
stages:
  - stage: TerraformPlan
    displayName: 'Terraform Plan - Staging'
    jobs:
      - job: PlanStaging
        displayName: 'Plan Staging Infrastructure'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/terraform-plan.yml
            parameters:
              environment: 'staging'
              workingDirectory: 'infrastructure/terraform'
              azureSubscription: 'NexusGames-Azure-Connection'
              backendResourceGroup: 'nexusgames-tfstate-rg'
              backendStorageAccount: 'nexusgamestfstate'
              backendContainer: 'tfstate'
              enableInfracost: true  # Optional: Enable cost estimation
```

**Parameters:**

- `environment` (required): Environment name (`staging` or `production`)
- `workingDirectory` (optional): Path to Terraform files (default: `infrastructure/terraform`)
- `azureSubscription` (required): Azure service connection name
- `backendResourceGroup` (required): Resource group containing state storage
- `backendStorageAccount` (required): Storage account for Terraform state
- `backendContainer` (optional): Container name (default: `tfstate`)
- `enableInfracost` (optional): Enable cost estimation with Infracost (default: `false`)

**Outputs:**

- Artifact: `terraform-plan-{environment}` - Binary plan file
- Artifact: `terraform-plan-summary-{environment}` - Human-readable plan summary
- Artifact: `terraform-plan-metadata-{environment}` - Plan metadata JSON
- Artifact: `infracost-report-{environment}` - Cost estimation report (if enabled)

---

### terraform-apply.yml

Apply Terraform infrastructure changes from a previously generated plan.

**Example Usage:**

```yaml
# In your azure-pipelines.yml
stages:
  - stage: TerraformApply
    displayName: 'Terraform Apply - Staging'
    dependsOn: TerraformPlan
    condition: succeeded()
    jobs:
      - job: ApplyStaging
        displayName: 'Apply Staging Infrastructure'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/terraform-apply.yml
            parameters:
              environment: 'staging'
              workingDirectory: 'infrastructure/terraform'
              azureSubscription: 'NexusGames-Azure-Connection'
              backendResourceGroup: 'nexusgames-tfstate-rg'
              backendStorageAccount: 'nexusgamestfstate'
              backendContainer: 'tfstate'
              requireManualApproval: false  # true for production
```

**Parameters:**

- `environment` (required): Environment name (`staging` or `production`)
- `workingDirectory` (optional): Path to Terraform files (default: `infrastructure/terraform`)
- `azureSubscription` (required): Azure service connection name
- `backendResourceGroup` (required): Resource group containing state storage
- `backendStorageAccount` (required): Storage account for Terraform state
- `backendContainer` (optional): Container name (default: `tfstate`)
- `requireManualApproval` (optional): Require manual approval before apply (default: `true`)

**Outputs:**

- Artifact: `terraform-outputs-{environment}` - Terraform outputs JSON
- Artifact: `terraform-apply-metadata-{environment}` - Apply metadata JSON
- Pipeline Variables:
  - `aksClusterName` - AKS cluster name
  - `resourceGroupName` - Resource group name
  - `acrName` - Azure Container Registry name
  - `postgresServer` - PostgreSQL server name
  - `redisName` - Redis cache name
  - `appInsightsName` - Application Insights name

---

## Staging Control Template

### staging-control.yml

Start or stop the staging AKS cluster for cost optimization.

**Example Usage - Manual Trigger:**

```yaml
# staging-control-pipeline.yml
trigger: none  # Manual trigger only

parameters:
  - name: action
    displayName: 'Action'
    type: string
    default: 'stop'
    values:
      - start
      - stop

stages:
  - stage: StagingControl
    displayName: 'Staging Cluster Control'
    jobs:
      - job: ControlCluster
        displayName: 'Control Staging Cluster'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/staging-control.yml
            parameters:
              action: ${{ parameters.action }}
              azureSubscription: 'NexusGames-Azure-Connection'
              resourceGroup: 'nexusgames-staging-rg'
              clusterName: 'nexusgames-staging-aks'
              waitForCompletion: true
              verifyHealthAfterStart: true
```

**Example Usage - Scheduled Triggers:**

```yaml
# staging-control-scheduled.yml

# Stop cluster every evening at 20:00 UTC
schedules:
  - cron: "0 20 * * *"
    displayName: 'Stop Staging Cluster - Evening'
    branches:
      include:
        - main
    always: true

trigger: none
pr: none

stages:
  - stage: StopStaging
    displayName: 'Stop Staging Cluster'
    jobs:
      - job: StopCluster
        displayName: 'Stop Staging Cluster'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/staging-control.yml
            parameters:
              action: 'stop'
              azureSubscription: 'NexusGames-Azure-Connection'
              resourceGroup: 'nexusgames-staging-rg'
              clusterName: 'nexusgames-staging-aks'
              waitForCompletion: true
              verifyHealthAfterStart: false

---

# Start cluster every weekday morning at 08:00 UTC
schedules:
  - cron: "0 8 * * 1-5"
    displayName: 'Start Staging Cluster - Morning (Weekdays)'
    branches:
      include:
        - main
    always: true

trigger: none
pr: none

stages:
  - stage: StartStaging
    displayName: 'Start Staging Cluster'
    jobs:
      - job: StartCluster
        displayName: 'Start Staging Cluster'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/staging-control.yml
            parameters:
              action: 'start'
              azureSubscription: 'NexusGames-Azure-Connection'
              resourceGroup: 'nexusgames-staging-rg'
              clusterName: 'nexusgames-staging-aks'
              waitForCompletion: true
              verifyHealthAfterStart: true
```

**Parameters:**

- `action` (required): Action to perform (`start` or `stop`)
- `azureSubscription` (required): Azure service connection name
- `resourceGroup` (optional): Resource group name (default: `nexusgames-staging-rg`)
- `clusterName` (optional): AKS cluster name (default: `nexusgames-staging-aks`)
- `waitForCompletion` (optional): Wait for operation to complete (default: `true`)
- `verifyHealthAfterStart` (optional): Run health checks after start (default: `true`)

**Outputs:**

- Artifact: `staging-control-summary-{BuildId}` - Operation summary JSON
- Artifact: `workload-state-before-stop-{BuildId}` - Workload state before stopping (stop only)

---

## Complete Pipeline Example

Here's a complete example combining all templates:

```yaml
# infrastructure-pipeline.yml
trigger:
  branches:
    include:
      - main
      - dev
  paths:
    include:
      - infrastructure/terraform/**

pr:
  branches:
    include:
      - main
  paths:
    include:
      - infrastructure/terraform/**

variables:
  azureSubscription: 'NexusGames-Azure-Connection'
  backendResourceGroup: 'nexusgames-tfstate-rg'
  backendStorageAccount: 'nexusgamestfstate'
  backendContainer: 'tfstate'

stages:
  # Plan Staging
  - stage: PlanStaging
    displayName: 'Plan Staging Infrastructure'
    jobs:
      - job: Plan
        displayName: 'Generate Terraform Plan'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/terraform-plan.yml
            parameters:
              environment: 'staging'
              azureSubscription: $(azureSubscription)
              backendResourceGroup: $(backendResourceGroup)
              backendStorageAccount: $(backendStorageAccount)
              backendContainer: $(backendContainer)
              enableInfracost: true

  # Apply Staging
  - stage: ApplyStaging
    displayName: 'Apply Staging Infrastructure'
    dependsOn: PlanStaging
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/dev'))
    jobs:
      - job: Apply
        displayName: 'Apply Terraform Changes'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/terraform-apply.yml
            parameters:
              environment: 'staging'
              azureSubscription: $(azureSubscription)
              backendResourceGroup: $(backendResourceGroup)
              backendStorageAccount: $(backendStorageAccount)
              backendContainer: $(backendContainer)
              requireManualApproval: false

  # Plan Production
  - stage: PlanProduction
    displayName: 'Plan Production Infrastructure'
    dependsOn: []
    condition: eq(variables['Build.SourceBranch'], 'refs/heads/main')
    jobs:
      - job: Plan
        displayName: 'Generate Terraform Plan'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/terraform-plan.yml
            parameters:
              environment: 'production'
              azureSubscription: $(azureSubscription)
              backendResourceGroup: $(backendResourceGroup)
              backendStorageAccount: $(backendStorageAccount)
              backendContainer: $(backendContainer)
              enableInfracost: true

  # Apply Production (Manual Approval Required)
  - stage: ApplyProduction
    displayName: 'Apply Production Infrastructure'
    dependsOn: PlanProduction
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    jobs:
      - job: Apply
        displayName: 'Apply Terraform Changes'
        pool:
          vmImage: 'ubuntu-latest'
        steps:
          - template: templates/terraform-apply.yml
            parameters:
              environment: 'production'
              azureSubscription: $(azureSubscription)
              backendResourceGroup: $(backendResourceGroup)
              backendStorageAccount: $(backendStorageAccount)
              backendContainer: $(backendContainer)
              requireManualApproval: true  # Manual approval gate for production
```

---

## Best Practices

### Terraform Workflows

1. **Always Plan Before Apply**: Run `terraform-plan.yml` first, review the output, then run `terraform-apply.yml`
2. **Review Plan Artifacts**: Check the published plan summaries before approving applies
3. **Use Manual Approval for Production**: Keep `requireManualApproval: true` for production environments
4. **Enable Infracost**: Use cost estimation to catch unexpected cost increases
5. **Separate Pipelines**: Consider separate pipelines for plan (on PR) and apply (on merge)

### Staging Control

1. **Schedule Wisely**: Stop during non-business hours, start before business hours
2. **Monitor Costs**: Track cost savings from stopping staging clusters
3. **Verify Health**: Always use `verifyHealthAfterStart: true` to ensure cluster is ready
4. **Manual Override**: Create a manual pipeline for emergency start/stop operations
5. **Save State**: The template saves workload state before stopping for reference

### Security

1. **Service Connections**: Use Azure service connections with least privilege
2. **Secrets Management**: Store sensitive values in Azure Key Vault, reference in pipelines
3. **State Storage**: Ensure Terraform state storage has encryption and access controls
4. **Approval Gates**: Use manual validation for critical operations

---

## Troubleshooting

### Terraform Plan Issues

**Problem**: "Storage account not found"
- **Solution**: Run `infrastructure/terraform/setup-state-storage.sh` to create backend

**Problem**: "Backend configuration changed"
- **Solution**: Run `terraform init -reconfigure` or set `-upgrade` flag (already included)

### Terraform Apply Issues

**Problem**: "Plan file not found"
- **Solution**: Ensure terraform-plan stage completed successfully and published artifacts

**Problem**: "Drift detected after apply"
- **Solution**: Check for manual changes or concurrent modifications to infrastructure

### Staging Control Issues

**Problem**: "Cluster already stopped/running"
- **Solution**: This is expected behavior, the operation is idempotent

**Problem**: "Nodes not becoming ready"
- **Solution**: Check node pool configuration and Azure quotas, may need longer timeout

---

## Related Documentation

- [Terraform Setup Guide](../../terraform/TERRAFORM-SETUP.md)
- [Pipeline Summary](../PIPELINE-SUMMARY.md)
- [Deployment Checklist](../DEPLOYMENT-CHECKLIST.md)
- [Quick Start Guide](../QUICKSTART.md)
