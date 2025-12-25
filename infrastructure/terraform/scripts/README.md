# Terraform Management Scripts

Utility scripts for managing Terraform infrastructure and Azure resources for the NexusGames platform.

## Overview

This directory contains helper scripts for common Terraform operations:

- Backend initialization
- Resource import
- State management
- Configuration validation

Scripts are provided in both Bash (Linux/macOS) and PowerShell (Windows) versions.

## Scripts

### init-backend.sh / init-backend.ps1

Initializes Azure Storage backend for Terraform state management.

**Features:**
- Creates resource group for Terraform state
- Creates storage account with encryption
- Configures blob container with versioning
- Enables soft delete for disaster recovery
- Sets up secure access policies

**Usage:**

```bash
# Bash
./init-backend.sh

# PowerShell
.\init-backend.ps1

# With custom parameters (PowerShell)
.\init-backend.ps1 -ResourceGroup "my-tfstate-rg" -Location "westus2"
```

**Environment Variables (Bash):**

```bash
export TF_STATE_RG="nexusgames-tfstate-rg"
export TF_STATE_SA="nexusgamestfstate"
export TF_STATE_CONTAINER="tfstate"
export TF_STATE_LOCATION="eastus"
```

**Output:**
- Creates Azure Storage backend resources
- Displays backend configuration for `backend.tf`
- Provides initialization commands

### import-existing.sh / import-existing.ps1

Imports existing Azure resources into Terraform state.

**Supported Resource Types:**
- resource-group
- aks (Azure Kubernetes Service)
- acr (Azure Container Registry)
- vnet (Virtual Network)
- subnet
- nsg (Network Security Group)
- key-vault
- storage-account
- log-analytics
- postgresql
- redis
- application-insights

**Usage:**

```bash
# Bash - Single resource import
./import-existing.sh <resource-type> <resource-name> <terraform-address> [resource-group]

# Examples
./import-existing.sh resource-group nexusgames-dev-rg azurerm_resource_group.main
./import-existing.sh aks nexusgames-dev-aks azurerm_kubernetes_cluster.main nexusgames-dev-rg
./import-existing.sh acr nexusgamesacr azurerm_container_registry.main nexusgames-dev-rg

# PowerShell - Single resource import
.\import-existing.ps1 -ResourceType "aks" -ResourceName "nexusgames-dev-aks" -TerraformAddress "azurerm_kubernetes_cluster.main" -ResourceGroup "nexusgames-dev-rg"
```

**Batch Import:**

Create a CSV file with resources to import:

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

## Prerequisites

### Required Tools

- **Azure CLI**: Azure command-line interface
  - Install: https://aka.ms/installazurecliwindows
  - Login: `az login`

- **Terraform**: Infrastructure as Code tool
  - Install: https://www.terraform.io/downloads
  - Version: >= 1.6.0

- **Bash** (Linux/macOS) or **PowerShell** (Windows)

### Azure Authentication

Ensure you're logged in to Azure:

```bash
# Login to Azure
az login

# Verify login
az account show

# Set subscription (if needed)
az account set --subscription "your-subscription-id"
```

## Common Workflows

### Initial Setup

1. **Initialize Terraform backend:**

```bash
# Bash
cd infrastructure/terraform/scripts
./init-backend.sh

# PowerShell
cd infrastructure\terraform\scripts
.\init-backend.ps1
```

2. **Configure backend in your environment:**

Add to `environments/<env>/backend.tf`:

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

3. **Initialize Terraform:**

```bash
cd ../environments/dev

# Set access key
export ARM_ACCESS_KEY=$(az storage account keys list \
  --resource-group nexusgames-tfstate-rg \
  --account-name nexusgamestfstate \
  --query '[0].value' -o tsv)

# Initialize
terraform init
```

### Importing Existing Infrastructure

1. **Identify existing resources:**

```bash
# List resource groups
az group list -o table

# List AKS clusters
az aks list -o table

# List ACRs
az acr list -o table
```

2. **Create Terraform configuration:**

Add resource definitions to your `.tf` files:

```hcl
resource "azurerm_resource_group" "main" {
  name     = "nexusgames-dev-rg"
  location = "eastus"
  tags     = local.common_tags
}

resource "azurerm_kubernetes_cluster" "main" {
  name                = "nexusgames-dev-aks"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  dns_prefix          = "nexusgames-dev"
  # ... other configuration
}
```

3. **Import resources:**

```bash
# Import resource group
./import-existing.sh resource-group nexusgames-dev-rg azurerm_resource_group.main

# Import AKS cluster
./import-existing.sh aks nexusgames-dev-aks azurerm_kubernetes_cluster.main nexusgames-dev-rg
```

4. **Verify import:**

```bash
cd ../environments/dev

# Show imported state
terraform state show azurerm_resource_group.main
terraform state show azurerm_kubernetes_cluster.main

# Plan to verify configuration matches
terraform plan
```

### Managing State

**List resources in state:**

```bash
terraform state list
```

**Show specific resource:**

```bash
terraform state show azurerm_kubernetes_cluster.main
```

**Remove resource from state:**

```bash
terraform state rm azurerm_kubernetes_cluster.main
```

**Move resource to different address:**

```bash
terraform state mv azurerm_kubernetes_cluster.main azurerm_kubernetes_cluster.aks
```

## Troubleshooting

### Backend Access Issues

If you get authentication errors:

```bash
# Verify Azure login
az account show

# Regenerate storage key
az storage account keys renew \
  --resource-group nexusgames-tfstate-rg \
  --account-name nexusgamestfstate \
  --key primary

# Update environment variable
export ARM_ACCESS_KEY=$(az storage account keys list \
  --resource-group nexusgames-tfstate-rg \
  --account-name nexusgamestfstate \
  --query '[0].value' -o tsv)
```

### Import Failures

If import fails:

1. **Verify resource exists:**

```bash
az aks show --name nexusgames-dev-aks --resource-group nexusgames-dev-rg
```

2. **Check Terraform configuration:**

Ensure the resource block exists in your `.tf` files.

3. **Verify Terraform address:**

The address should match the resource in your configuration:
- Format: `<resource_type>.<resource_name>`
- Example: `azurerm_kubernetes_cluster.main`

4. **Check resource group parameter:**

Most resources require the resource group name (except resource-group type).

### State Lock Issues

If state is locked:

```bash
# View lock info
terraform force-unlock -help

# Unlock (use carefully)
terraform force-unlock <lock-id>
```

### Script Execution Permissions (Linux/macOS)

If you get permission denied:

```bash
chmod +x init-backend.sh
chmod +x import-existing.sh
```

### PowerShell Execution Policy (Windows)

If scripts are blocked:

```powershell
# Check current policy
Get-ExecutionPolicy

# Set policy for current user
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser

# Or run with bypass
powershell -ExecutionPolicy Bypass -File .\init-backend.ps1
```

## Best Practices

1. **Always review before applying:**
   ```bash
   terraform plan
   # Review changes carefully
   terraform apply
   ```

2. **Use state locking:**
   - Azure Storage backend includes automatic state locking
   - Never disable state locking in production

3. **Back up state:**
   - Azure Storage versioning is enabled automatically
   - Consider additional backups for critical environments

4. **Import carefully:**
   - Ensure Terraform configuration matches existing resource
   - Test in dev environment first
   - Document imported resources

5. **Use batch imports for multiple resources:**
   - Create CSV file with all resources
   - Review and version control the CSV
   - Run batch import for consistency

6. **Keep scripts updated:**
   - Update resource types as Azure evolves
   - Test scripts after Azure CLI updates
   - Version control all changes

## Security Notes

- Storage account keys are sensitive - never commit to version control
- Use Azure AD authentication where possible
- Enable soft delete and versioning for state storage
- Restrict network access to storage account in production
- Use separate storage accounts per environment for isolation
- Enable Azure Storage logging and monitoring

## Additional Resources

- [Terraform AzureRM Backend](https://www.terraform.io/docs/language/settings/backends/azurerm.html)
- [Terraform Import Command](https://www.terraform.io/docs/cli/commands/import.html)
- [Azure CLI Reference](https://learn.microsoft.com/en-us/cli/azure/)
- [Terraform State Management](https://www.terraform.io/docs/language/state/index.html)

## Support

For issues or questions:
- Platform Engineering Team: devops@nexusgames.com
- Internal Wiki: [Terraform Guide](https://wiki.nexusgames.internal/terraform)
- Slack: #platform-engineering
