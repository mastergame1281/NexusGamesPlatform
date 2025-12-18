# NexusGames Terraform Infrastructure Setup

Complete guide for setting up and managing Terraform infrastructure for the NexusGames iGaming platform.

## Overview

This Terraform configuration manages Azure infrastructure for the NexusGames platform across multiple environments (dev, staging, prod) using GitOps principles and Infrastructure as Code best practices.

## Repository Structure

```
infrastructure/terraform/
├── shared/                      # Shared configurations across all environments
│   ├── providers.tf            # Provider configurations (Azure, K8s, Helm)
│   ├── versions.tf             # Terraform and provider version constraints
│   ├── data.tf                 # Data sources for existing resources
│   ├── variables.tf            # Shared variables with validation
│   ├── outputs.tf              # Common outputs
│   ├── tags.tf                 # Tagging strategy and standards
│   ├── locals.tf               # Naming conventions and computed values
│   └── README.md               # Shared configuration documentation
│
├── scripts/                     # Management and utility scripts
│   ├── init-backend.sh         # Bash: Initialize Azure Storage backend
│   ├── init-backend.ps1        # PowerShell: Initialize backend
│   ├── import-existing.sh      # Bash: Import existing Azure resources
│   ├── import-existing.ps1     # PowerShell: Import resources
│   └── README.md               # Scripts documentation
│
├── environments/                # Environment-specific configurations
│   ├── dev/                    # Development environment
│   ├── staging/                # Staging environment
│   └── prod/                   # Production environment
│
└── TERRAFORM-SETUP.md          # This file
```

## Features

### Infrastructure as Code

- **Declarative Configuration**: All infrastructure defined in version-controlled HCL
- **Environment Separation**: Isolated state and configurations per environment
- **Reusable Modules**: Shared configurations with environment-specific overrides
- **Version Control**: Full audit trail of infrastructure changes

### Azure Resources Managed

- **Compute**: Azure Kubernetes Service (AKS) with multiple node pools
- **Networking**: VNet, subnets, NSGs, Application Gateway
- **Storage**: Azure Container Registry, Storage Accounts, backups
- **Databases**: PostgreSQL Flexible Server, Redis Cache
- **Security**: Key Vault, Managed Identities, RBAC
- **Monitoring**: Log Analytics, Application Insights, alerts

### Compliance and Security

- **Tagging Standards**: Comprehensive tagging for compliance (PCI-DSS, GDPR)
- **Resource Validation**: Input validation to prevent misconfigurations
- **Encryption**: All data encrypted at rest and in transit
- **Network Isolation**: Private clusters and subnets in production
- **Access Control**: Least privilege RBAC and Key Vault policies

### GitOps Integration

- **Remote State**: Azure Storage backend with locking
- **State Versioning**: Blob versioning for state history
- **Soft Delete**: 7-day retention for disaster recovery
- **Automated Pipelines**: CI/CD integration ready

## Quick Start

### Prerequisites

1. **Install Required Tools**

   - [Azure CLI](https://aka.ms/installazurecliwindows) >= 2.50.0
   - [Terraform](https://www.terraform.io/downloads) >= 1.6.0
   - [kubectl](https://kubernetes.io/docs/tasks/tools/) >= 1.28.0
   - [Helm](https://helm.sh/docs/intro/install/) >= 3.11.0

2. **Azure Authentication**

   ```bash
   # Login to Azure
   az login

   # List subscriptions
   az account list -o table

   # Set active subscription
   az account set --subscription "your-subscription-id"

   # Verify
   az account show
   ```

3. **Configure Azure Credentials**

   ```bash
   # Get subscription and tenant IDs
   export ARM_SUBSCRIPTION_ID=$(az account show --query id -o tsv)
   export ARM_TENANT_ID=$(az account show --query tenantId -o tsv)
   ```

### Step 1: Initialize Terraform Backend

The backend stores Terraform state in Azure Storage with encryption and versioning.

**Option A: Using Bash (Linux/macOS)**

```bash
cd infrastructure/terraform/scripts
./init-backend.sh
```

**Option B: Using PowerShell (Windows)**

```powershell
cd infrastructure\terraform\scripts
.\init-backend.ps1
```

**Option C: Custom Configuration**

```bash
# Set custom values
export TF_STATE_RG="custom-tfstate-rg"
export TF_STATE_SA="customtfstate"
export TF_STATE_LOCATION="westus2"

./init-backend.sh
```

This creates:
- Resource Group: `nexusgames-tfstate-rg`
- Storage Account: `nexusgamestfstate`
- Blob Container: `tfstate`
- Enables versioning and soft delete

### Step 2: Configure Backend Access

**Bash:**

```bash
export ARM_ACCESS_KEY=$(az storage account keys list \
  --resource-group nexusgames-tfstate-rg \
  --account-name nexusgamestfstate \
  --query '[0].value' -o tsv)
```

**PowerShell:**

```powershell
$env:ARM_ACCESS_KEY = (az storage account keys list `
  --resource-group nexusgames-tfstate-rg `
  --account-name nexusgamestfstate `
  --query '[0].value' -o tsv)
```

### Step 3: Create Environment Configuration

Navigate to your environment directory (create if needed):

```bash
mkdir -p infrastructure/terraform/environments/dev
cd infrastructure/terraform/environments/dev
```

Create `backend.tf`:

```hcl
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-tfstate-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "dev/terraform.tfstate"
  }
}
```

Create `terraform.tfvars`:

```hcl
# Azure Configuration
subscription_id = "your-subscription-id"
tenant_id       = "your-tenant-id"
environment     = "dev"

# Location
primary_location   = "eastus"
secondary_location = "westus2"

# Tagging
owner_email  = "devops@nexusgames.com"
team_name    = "Platform Engineering"
billing_code = "NEXUS-DEV"

# Resource Group
resource_group_name = "nexusgames-dev-rg"

# Feature Flags (for initial deployment)
fetch_aks_credentials    = false
fetch_acr_info          = false
fetch_key_vault_info    = false
fetch_vnet_info         = false
fetch_log_analytics_info = false
```

### Step 4: Initialize Terraform

```bash
terraform init
```

This will:
- Download required providers
- Configure remote backend
- Initialize workspace

### Step 5: Plan and Apply

```bash
# Review planned changes
terraform plan -out=tfplan

# Review the output carefully
# Apply changes
terraform apply tfplan
```

## Environment Configuration

### Development (dev)

- **Purpose**: Developer testing and integration
- **Resources**:
  - AKS: Burstable VMs, 1-3 nodes
  - PostgreSQL: Basic tier, 32GB storage
  - Redis: Basic tier
- **Features**:
  - Public cluster endpoint
  - Reduced high availability
  - Lower costs
- **State**: `dev/terraform.tfstate`

### Staging (staging)

- **Purpose**: Pre-production testing and validation
- **Resources**:
  - AKS: General Purpose VMs, 3-15 nodes
  - PostgreSQL: General Purpose, 128GB, HA enabled
  - Redis: Standard tier with backup
- **Features**:
  - Private cluster
  - High availability
  - Production-like setup
- **State**: `staging/terraform.tfstate`

### Production (prod)

- **Purpose**: Live production workloads
- **Resources**:
  - AKS: Large VMs, 5-30 nodes, multi-zone
  - PostgreSQL: General Purpose, 512GB, HA, geo-redundant
  - Redis: Premium tier with clustering
- **Features**:
  - Private cluster
  - Full high availability
  - Multi-region disaster recovery
  - Enhanced monitoring and alerting
- **State**: `prod/terraform.tfstate`

## Shared Configurations

### Naming Conventions

All resources follow consistent naming:

```
nexusgames-{environment}-{resource-type}

Examples:
- nexusgames-dev-rg          (Resource Group)
- nexusgames-dev-aks         (AKS Cluster)
- nexusgames-dev-vnet        (Virtual Network)
- nexusgamesdevacr           (ACR - no hyphens allowed)
```

### Network Architecture

```
VNet: 10.0.0.0/16
├── AKS Subnet:         10.0.0.0/20   (4096 IPs)
├── PostgreSQL Subnet:  10.0.16.0/24  (256 IPs)
├── Redis Subnet:       10.0.17.0/24  (256 IPs)
├── AppGW Subnet:       10.0.18.0/24  (256 IPs)
└── Bastion Subnet:     10.0.19.0/27  (32 IPs)

Service CIDR: 10.1.0.0/16 (AKS internal)
DNS Service IP: 10.1.0.10
```

### Tagging Strategy

All resources tagged with:

```hcl
{
  Project      = "NexusGames"
  Platform     = "iGaming"
  ManagedBy    = "Terraform"
  Environment  = "dev|staging|prod"
  CostCenter   = "Platform-{environment}"
  Compliance   = "PCI-DSS,GDPR,ISO27001"
  Owner        = "devops@nexusgames.com"
  Team         = "Platform Engineering"
  BackupPolicy = "enabled|disabled"
}
```

## Working with Existing Resources

### Import Existing Infrastructure

If you have existing Azure resources to manage with Terraform:

**Single Resource Import:**

```bash
cd infrastructure/terraform/scripts

# Import resource group
./import-existing.sh resource-group nexusgames-dev-rg azurerm_resource_group.main

# Import AKS cluster
./import-existing.sh aks nexusgames-dev-aks azurerm_kubernetes_cluster.main nexusgames-dev-rg

# Import ACR
./import-existing.sh acr nexusgamesacr azurerm_container_registry.main nexusgames-dev-rg
```

**Batch Import:**

Create `import-list.csv`:

```csv
ResourceType,ResourceName,TerraformAddress,ResourceGroup
resource-group,nexusgames-dev-rg,azurerm_resource_group.main,
aks,nexusgames-dev-aks,azurerm_kubernetes_cluster.main,nexusgames-dev-rg
acr,nexusgamesacr,azurerm_container_registry.main,nexusgames-dev-rg
vnet,nexusgames-dev-vnet,azurerm_virtual_network.main,nexusgames-dev-rg
```

Run batch import:

```bash
# Bash
./import-existing.sh --batch import-list.csv

# PowerShell
.\import-existing.ps1 -BatchFile "import-list.csv"
```

## Common Operations

### Update Kubernetes Credentials

After AKS creation, enable credential fetching:

```hcl
# In terraform.tfvars
fetch_aks_credentials = true
aks_cluster_name      = "nexusgames-dev-aks"
```

```bash
terraform plan
terraform apply
```

### Scale Node Pools

Update node pool configuration in environment-specific overrides:

```hcl
# environments/dev/main.tf
locals {
  custom_node_pool = {
    system = {
      min_count = 3  # Increase minimum nodes
      max_count = 10
    }
  }
}
```

### Update Resource Tags

Modify additional tags:

```hcl
# terraform.tfvars
additional_tags = {
  CostCenter = "NewBillingCode"
  CustomTag  = "CustomValue"
}
```

### Manage State

```bash
# List all resources
terraform state list

# Show specific resource
terraform state show azurerm_kubernetes_cluster.main

# Remove resource from state
terraform state rm azurerm_kubernetes_cluster.main

# Move resource
terraform state mv azurerm_kubernetes_cluster.main azurerm_kubernetes_cluster.aks
```

## CI/CD Integration

### Azure DevOps Pipeline

```yaml
trigger:
  branches:
    include:
      - main
  paths:
    include:
      - infrastructure/terraform/**

variables:
  TF_VERSION: '1.6.0'
  ENVIRONMENT: 'dev'

stages:
  - stage: Validate
    jobs:
      - job: TerraformValidate
        steps:
          - task: TerraformInstaller@0
            inputs:
              terraformVersion: $(TF_VERSION)

          - task: AzureCLI@2
            inputs:
              azureSubscription: 'NexusGames-Dev'
              scriptType: 'bash'
              scriptLocation: 'inlineScript'
              inlineScript: |
                cd infrastructure/terraform/environments/$(ENVIRONMENT)
                terraform init
                terraform validate
                terraform fmt -check

  - stage: Plan
    dependsOn: Validate
    jobs:
      - job: TerraformPlan
        steps:
          - task: TerraformCLI@0
            inputs:
              command: 'plan'
              workingDirectory: 'infrastructure/terraform/environments/$(ENVIRONMENT)'
              environmentServiceName: 'NexusGames-Dev'
              publishPlanResults: 'tfplan'

  - stage: Apply
    dependsOn: Plan
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    jobs:
      - deployment: TerraformApply
        environment: 'nexusgames-dev'
        strategy:
          runOnce:
            deploy:
              steps:
                - task: TerraformCLI@0
                  inputs:
                    command: 'apply'
                    workingDirectory: 'infrastructure/terraform/environments/$(ENVIRONMENT)'
                    environmentServiceName: 'NexusGames-Dev'
```

### GitHub Actions

```yaml
name: Terraform

on:
  push:
    branches: [main]
    paths:
      - 'infrastructure/terraform/**'
  pull_request:
    branches: [main]
    paths:
      - 'infrastructure/terraform/**'

env:
  TF_VERSION: '1.6.0'
  ENVIRONMENT: 'dev'

jobs:
  terraform:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Terraform
        uses: hashicorp/setup-terraform@v2
        with:
          terraform_version: ${{ env.TF_VERSION }}

      - name: Azure Login
        uses: azure/login@v1
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Terraform Init
        working-directory: infrastructure/terraform/environments/${{ env.ENVIRONMENT }}
        run: terraform init

      - name: Terraform Format Check
        working-directory: infrastructure/terraform/environments/${{ env.ENVIRONMENT }}
        run: terraform fmt -check

      - name: Terraform Validate
        working-directory: infrastructure/terraform/environments/${{ env.ENVIRONMENT }}
        run: terraform validate

      - name: Terraform Plan
        working-directory: infrastructure/terraform/environments/${{ env.ENVIRONMENT }}
        run: terraform plan -out=tfplan

      - name: Terraform Apply
        if: github.ref == 'refs/heads/main' && github.event_name == 'push'
        working-directory: infrastructure/terraform/environments/${{ env.ENVIRONMENT }}
        run: terraform apply -auto-approve tfplan
```

## Troubleshooting

### Common Issues

**1. Backend initialization fails**

```bash
# Verify Azure login
az account show

# Recreate backend
cd infrastructure/terraform/scripts
./init-backend.sh
```

**2. Provider download fails**

```bash
# Clear Terraform cache
rm -rf .terraform
rm .terraform.lock.hcl

# Re-initialize
terraform init
```

**3. State lock timeout**

```bash
# View lock information
terraform force-unlock -help

# Force unlock (use carefully)
terraform force-unlock <lock-id>
```

**4. Import fails - resource not found**

```bash
# Verify resource exists
az aks show --name nexusgames-dev-aks --resource-group nexusgames-dev-rg

# Check resource ID format
az aks show --name nexusgames-dev-aks --resource-group nexusgames-dev-rg --query id
```

**5. Kubernetes provider fails on first run**

```hcl
# Set fetch_aks_credentials = false for first apply
# After AKS creation, set to true and re-apply
```

### Debug Mode

Enable detailed logging:

```bash
export TF_LOG=DEBUG
export TF_LOG_PATH=terraform.log
terraform plan
```

## Best Practices

1. **Always run plan before apply**
   ```bash
   terraform plan -out=tfplan
   terraform apply tfplan
   ```

2. **Use workspaces for multiple environments in same directory**
   ```bash
   terraform workspace new dev
   terraform workspace select dev
   ```

3. **Keep state files secure**
   - Never commit state files to version control
   - Use remote backend with encryption
   - Enable versioning and soft delete

4. **Version lock providers**
   - Use `~>` for minor version constraints
   - Test provider upgrades in dev first

5. **Validate configurations**
   ```bash
   terraform fmt -recursive
   terraform validate
   ```

6. **Use modules for reusable components**
   - Create modules for common patterns
   - Version modules separately

7. **Document resource dependencies**
   - Use explicit `depends_on` when needed
   - Comment complex dependencies

8. **Test in dev, deploy to prod**
   - Always test changes in dev environment
   - Use staging for production-like validation
   - Require approvals for prod deployments

## Security Best Practices

1. **Credentials Management**
   - Never commit credentials to version control
   - Use Azure Key Vault for secrets
   - Rotate credentials regularly

2. **Network Security**
   - Use private clusters in production
   - Implement network policies
   - Restrict management access

3. **Access Control**
   - Apply least privilege RBAC
   - Use Managed Identities
   - Enable Azure AD integration

4. **Compliance**
   - Tag all resources appropriately
   - Enable audit logging
   - Regular compliance scans

5. **Encryption**
   - Encrypt all data at rest
   - Use TLS 1.2+ for transit
   - Enable Key Vault for key management

## Additional Resources

- [Terraform Documentation](https://www.terraform.io/docs)
- [Azure Provider Documentation](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs)
- [AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)
- [Azure Naming Conventions](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/naming-and-tagging)
- [Terraform Best Practices](https://www.terraform-best-practices.com/)

## Support

For assistance:
- Platform Engineering Team: devops@nexusgames.com
- Internal Wiki: https://wiki.nexusgames.internal/terraform
- Slack: #platform-engineering
- GitHub Issues: [Repository Issues](https://github.com/nexusgames/platform/issues)
