# NexusGames Terraform Infrastructure

Production-ready Terraform configuration for NexusGames platform infrastructure on Azure.

## Overview

This directory contains shared Terraform configuration for managing NexusGames infrastructure across staging and production environments. It uses Azure Blob Storage for remote state management with state locking.

## Prerequisites

- Terraform >= 1.5.0
- Azure CLI >= 2.50.0
- Azure subscription with appropriate permissions
- Storage account for Terraform state (setup instructions below)

## Architecture

- **Provider**: Azure (azurerm ~> 3.100)
- **State Backend**: Azure Blob Storage with state locking
- **Environments**: staging, production
- **Regions**:
  - Staging: East US
  - Production: Southeast Asia

## Directory Structure

```
infrastructure/terraform/
├── versions.tf          # Terraform and provider version constraints
├── providers.tf         # Azure provider configuration with features
├── backend.tf          # Azure Blob Storage backend configuration
├── locals.tf           # Environment-specific naming and configuration
├── variables.tf        # Input variables with validation
├── outputs.tf          # Output values for resources
├── terraform.tfvars.example    # Example variable values
├── staging.tfvars      # Staging environment variables
└── production.tfvars   # Production environment variables
```

## Initial Setup

### 1. Create State Storage Account

Run this once to create the storage account for Terraform state:

```bash
# Set variables
RESOURCE_GROUP="nexusgames-terraform-rg"
STORAGE_ACCOUNT="nexusgamestfstate"
CONTAINER_NAME="tfstate"
LOCATION="eastus"

# Create resource group
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION

# Create storage account
az storage account create \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION \
  --sku Standard_LRS \
  --encryption-services blob \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false

# Create blob container
az storage container create \
  --name $CONTAINER_NAME \
  --account-name $STORAGE_ACCOUNT \
  --auth-mode login

# Optional: Enable versioning for state file recovery
az storage account blob-service-properties update \
  --account-name $STORAGE_ACCOUNT \
  --enable-versioning true

# Optional: Configure lifecycle management for old versions
az storage account management-policy create \
  --account-name $STORAGE_ACCOUNT \
  --policy @state-lifecycle-policy.json
```

### 2. Configure Azure Authentication

```bash
# Login to Azure
az login

# Set subscription
az account set --subscription "your-subscription-id"

# Verify current subscription
az account show
```

### 3. Create Backend Configuration Files

Create `backend-staging.hcl`:
```hcl
key = "staging.tfstate"
```

Create `backend-production.hcl`:
```hcl
key = "production.tfstate"
```

## Usage

### Initialize Terraform

For **staging** environment:
```bash
terraform init -backend-config=backend-staging.hcl
```

For **production** environment:
```bash
terraform init -backend-config=backend-production.hcl
```

### Plan Changes

For **staging**:
```bash
terraform plan -var-file=staging.tfvars -out=staging.tfplan
```

For **production**:
```bash
terraform plan -var-file=production.tfvars -out=production.tfplan
```

### Apply Changes

For **staging**:
```bash
terraform apply staging.tfplan
```

For **production**:
```bash
terraform apply production.tfplan
```

### View Outputs

```bash
terraform output
```

### View Specific Output

```bash
terraform output aks_cluster_name
terraform output -json deployment_summary | jq
```

## Environment Variables

### Required Variables

- `environment`: Environment name (staging | production)

### Optional Variables

All other variables have sensible defaults based on environment. See `variables.tf` for full list.

### Variable Precedence

1. Command-line flags: `-var "environment=staging"`
2. tfvars files: `terraform.tfvars`, `staging.tfvars`, `production.tfvars`
3. Environment variables: `TF_VAR_environment=staging`
4. Default values in `variables.tf`

## Naming Conventions

Resources follow Azure naming best practices:

```
Format: nexusgames-{environment}-{resource_type}-{region_code}

Examples:
- Resource Group: nexusgames-production-sea-rg
- AKS Cluster: nexusgames-production-sea-aks
- Key Vault: nexusgames-production-sea-kv
- Storage Account: nexusgamesproductionseasa (no hyphens, alphanumeric only)
```

## Common Tags

All resources receive these tags automatically:

```hcl
{
  project      = "nexusgames"
  environment  = "<staging|production>"
  managed_by   = "terraform"
  platform     = "azure"
  deployed_by  = "nexusgames-platform-team"
  cost_center  = "engineering"
  created_date = "YYYY-MM-DD"
}
```

## Resource Configuration by Environment

### Staging Environment

- **Location**: East US
- **AKS**: 3 nodes (2-10 autoscaling), Standard_D4s_v3
- **PostgreSQL**: GP_Standard_D4s_v3, 128 GB, 7-day backup
- **Redis**: Standard C1
- **High Availability**: Disabled
- **Geo-Redundancy**: Disabled

### Production Environment

- **Location**: Southeast Asia
- **AKS**: 5 nodes (3-20 autoscaling), Standard_D8s_v3
- **PostgreSQL**: GP_Standard_D8s_v3, 512 GB, 30-day backup
- **Redis**: Premium P2
- **High Availability**: Zone-redundant
- **Geo-Redundancy**: Enabled

## State Management

### View State

```bash
terraform state list
terraform state show azurerm_resource_group.main
```

### Remote State Access

```bash
# List state files
az storage blob list \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --output table

# Download state file (for inspection only)
az storage blob download \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --name staging.tfstate \
  --file staging.tfstate.backup \
  --auth-mode login
```

### State Locking

State locking is automatic using Azure Blob leases. If a lock persists after a crash:

```bash
# Force unlock (use with caution)
terraform force-unlock <lock-id>
```

## Disaster Recovery

### State File Backup

Enable versioning on the storage account (included in setup):

```bash
# List versions
az storage blob list \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --include v \
  --output table

# Restore previous version
az storage blob copy start \
  --account-name nexusgamestfstate \
  --destination-blob staging.tfstate \
  --destination-container tfstate \
  --source-container tfstate \
  --source-blob staging.tfstate \
  --source-version-id <version-id>
```

### State Recovery

If state is corrupted or lost:

1. Restore from storage account version
2. Import existing resources: `terraform import`
3. Verify with `terraform plan`

## Security Best Practices

### Sensitive Variables

Never commit sensitive values to version control:

```bash
# Use environment variables
export TF_VAR_postgres_admin_password="..."

# Or use Azure Key Vault references
data "azurerm_key_vault_secret" "db_password" {
  name         = "postgres-admin-password"
  key_vault_id = azurerm_key_vault.main.id
}
```

### State File Security

- State files contain sensitive data (passwords, keys)
- Azure Storage encryption is enabled by default
- Access is restricted via Azure RBAC
- Enable audit logging on storage account

### Access Control

```bash
# Grant Terraform service principal minimum required permissions
az role assignment create \
  --assignee <service-principal-id> \
  --role "Contributor" \
  --scope "/subscriptions/<subscription-id>/resourceGroups/nexusgames-terraform-rg"
```

## Troubleshooting

### Backend Initialization Errors

```bash
# Remove local state and re-initialize
rm -rf .terraform
rm .terraform.lock.hcl
terraform init -backend-config=backend-staging.hcl -reconfigure
```

### Provider Version Conflicts

```bash
# Update provider versions
terraform init -upgrade

# Lock provider versions
terraform providers lock
```

### State Lock Issues

```bash
# Check for existing locks
az storage blob lease show \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --blob-name staging.tfstate

# Break lease if necessary (use with caution)
az storage blob lease break \
  --account-name nexusgamestfstate \
  --container-name tfstate \
  --blob-name staging.tfstate
```

## GitOps Integration

### Terraform in CI/CD

Example Azure DevOps pipeline:

```yaml
trigger:
  branches:
    include:
      - main
  paths:
    include:
      - infrastructure/terraform/**

variables:
  - group: terraform-variables

stages:
  - stage: Plan
    jobs:
      - job: TerraformPlan
        steps:
          - task: TerraformInstaller@0
            inputs:
              terraformVersion: '1.5.0'

          - task: TerraformTaskV4@4
            inputs:
              command: 'init'
              backendServiceArm: 'azure-service-connection'
              backendAzureRmResourceGroupName: 'nexusgames-terraform-rg'
              backendAzureRmStorageAccountName: 'nexusgamestfstate'
              backendAzureRmContainerName: 'tfstate'
              backendAzureRmKey: 'staging.tfstate'

          - task: TerraformTaskV4@4
            inputs:
              command: 'plan'
              commandOptions: '-var-file=staging.tfvars -out=staging.tfplan'

  - stage: Apply
    dependsOn: Plan
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    jobs:
      - deployment: TerraformApply
        environment: 'staging'
        strategy:
          runOnce:
            deploy:
              steps:
                - task: TerraformTaskV4@4
                  inputs:
                    command: 'apply'
                    commandOptions: 'staging.tfplan'
```

## Cost Optimization

### Estimate Costs

```bash
# Use Azure Pricing Calculator
# https://azure.microsoft.com/en-us/pricing/calculator/

# Or use Infracost
infracost breakdown --path .
```

### Monitor Costs

- Budget alerts configured via `monthly_budget_amount` variable
- Cost anomaly detection enabled by default
- Review cost recommendations in Azure Advisor

## Maintenance

### Update Provider Versions

```bash
# Check for updates
terraform providers lock -platform=linux_amd64 -platform=darwin_amd64 -platform=windows_amd64

# Update to latest compatible versions
terraform init -upgrade
```

### Validate Configuration

```bash
# Format code
terraform fmt -recursive

# Validate syntax
terraform validate

# Check security issues (using tfsec)
tfsec .

# Check best practices (using checkov)
checkov -d .
```

## Support

For issues or questions:
- Platform Team: devops@nexusgames.io
- Documentation: https://docs.nexusgames.io/infrastructure
- Internal Wiki: https://wiki.nexusgames.io/terraform

## References

- [Terraform Azure Provider Docs](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs)
- [Azure Naming Conventions](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/naming-and-tagging)
- [Terraform Best Practices](https://www.terraform.io/docs/cloud/guides/recommended-practices/index.html)
- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
