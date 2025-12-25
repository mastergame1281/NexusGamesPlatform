# Terraform Shared Configuration

Shared Terraform configuration files used across all NexusGames platform environments (dev, staging, prod).

## Overview

This directory contains common Terraform configurations that are referenced by environment-specific deployments. The shared configurations ensure consistency across environments while allowing environment-specific customization.

## Directory Structure

```
shared/
├── providers.tf       # Provider configurations (AzureRM, Kubernetes, Helm)
├── versions.tf        # Terraform and provider version constraints
├── data.tf           # Data sources for existing Azure resources
├── variables.tf      # Shared variables with validation rules
├── outputs.tf        # Common outputs used across environments
├── tags.tf           # Resource tagging strategy and standards
├── locals.tf         # Computed values and naming conventions
└── README.md         # This file
```

## Configuration Files

### providers.tf

Configures the following providers:

- **azurerm**: Azure Resource Manager for infrastructure provisioning
- **azuread**: Azure Active Directory for identity management
- **kubernetes**: Kubernetes resource management post-AKS deployment
- **helm**: Helm chart deployments to Kubernetes
- **random**: Random value generation for unique resource names

All providers include appropriate feature flags and security configurations.

### versions.tf

Specifies Terraform and provider version requirements:

- Terraform >= 1.6.0
- AzureRM ~> 3.75.0
- AzureAD ~> 2.45.0
- Kubernetes ~> 2.23.0
- Helm ~> 2.11.0

Version constraints use `~>` for minor version compatibility.

### data.tf

Retrieves information about existing Azure resources:

- Azure subscription and client configuration
- AKS cluster details (conditional)
- Azure Container Registry
- Key Vault
- Virtual Network
- Log Analytics Workspace

All data sources support conditional fetching via feature flags.

### variables.tf

Defines shared variables with comprehensive validation:

- Azure configuration (subscription ID, tenant ID, locations)
- Environment classification (dev, staging, prod)
- Resource names and identifiers
- Tagging metadata
- Backup and DR configuration
- Network settings
- Storage configuration
- Monitoring settings

Each variable includes:
- Type constraints
- Default values where appropriate
- Validation rules
- Descriptions

### outputs.tf

Exports common values used by dependent configurations:

- Azure subscription and tenant information
- Resource identifiers (AKS, ACR, Key Vault)
- Network configuration details
- Monitoring workspace information
- Common tags

Sensitive outputs are marked appropriately.

### tags.tf

Implements consistent tagging strategy:

- **Common tags**: Applied to all resources
- **Service-specific tags**: For AKS, databases, networking, storage
- **Compliance tags**: PCI-DSS, GDPR, ISO27001
- **Cost allocation**: Cost center, billing codes
- **Operational metadata**: Owner, team, created date

Tags support:
- Cost tracking and allocation
- Resource organization
- Compliance auditing
- Lifecycle management

### locals.tf

Computed values and conventions:

- **Naming standards**: Consistent resource naming patterns
- **Network CIDRs**: IP address allocation for subnets
- **AKS configuration**: Kubernetes version, network plugin
- **Node pool sizing**: Environment-specific VM sizes and scaling
- **Database configurations**: SKUs and settings by environment
- **Feature flags**: Enable/disable features per environment
- **Alert thresholds**: Monitoring thresholds by environment

## Usage

### In Environment-Specific Configurations

Reference shared configurations from environment-specific deployments:

```hcl
# In environments/dev/main.tf
module "shared_config" {
  source = "../../shared"

  # Required variables
  subscription_id = var.subscription_id
  tenant_id       = var.tenant_id
  environment     = "dev"

  # Tagging
  owner_email     = "devops@nexusgames.com"
  team_name       = "Platform Engineering"

  # Resource names (if resources already exist)
  resource_group_name = "nexusgames-dev-rg"
  aks_cluster_name    = "nexusgames-dev-aks"

  # Feature flags
  fetch_aks_credentials = true
}

# Access shared values
resource "azurerm_resource_group" "example" {
  name     = local.resource_names.resource_group
  location = var.primary_location
  tags     = local.common_tags
}
```

### Accessing Shared Locals

Shared locals can be accessed in environment-specific configurations:

```hcl
# Use shared naming conventions
name = local.resource_names.aks_cluster

# Use environment-specific node pool configuration
vm_size   = local.current_node_pool_config.system.vm_size
min_count = local.current_node_pool_config.system.min_count

# Use shared network CIDRs
address_prefixes = [local.network_cidrs.aks_subnet]

# Use shared tags
tags = local.aks_tags
```

## Backend Configuration

Terraform state is stored in Azure Storage. Initialize the backend using:

### Bash

```bash
cd ../scripts
./init-backend.sh

# Set environment variable
export ARM_ACCESS_KEY=$(az storage account keys list \
  --resource-group nexusgames-tfstate-rg \
  --account-name nexusgamestfstate \
  --query '[0].value' -o tsv)
```

### PowerShell

```powershell
cd ..\scripts
.\init-backend.ps1

# Set environment variable
$env:ARM_ACCESS_KEY = (az storage account keys list `
  --resource-group nexusgames-tfstate-rg `
  --account-name nexusgamestfstate `
  --query '[0].value' -o tsv)
```

## Environment-Specific Customization

While shared configurations provide defaults, environments can override:

```hcl
# Override default location
variable "primary_location" {
  default = "westeurope"  # Override eastus default
}

# Add additional tags
variable "additional_tags" {
  default = {
    CostCenter = "Gaming-Division"
    Project    = "NexusGames-EU"
  }
}

# Override node pool configuration
locals {
  custom_node_pool_config = {
    system = {
      vm_size   = "Standard_D16s_v5"  # Larger than default
      min_count = 5
      max_count = 20
    }
  }
}
```

## Validation Rules

Shared configurations include validation to prevent misconfigurations:

- **Environment**: Must be dev, staging, or prod
- **Email addresses**: Must be valid format
- **Backup retention**: 7-35 days
- **Log retention**: 30-730 days
- **Storage replication**: Valid Azure replication types
- **Network tier**: Standard or Premium
- **Azure regions**: Valid region names

## Best Practices

1. **Don't modify shared configs directly**: Create environment-specific overrides
2. **Use consistent naming**: Follow conventions in `locals.tf`
3. **Apply appropriate tags**: Use service-specific tag sets
4. **Enable features progressively**: Use feature flags for gradual rollout
5. **Validate before applying**: Run `terraform validate` and `terraform plan`
6. **Review state changes**: Always review plan output before applying
7. **Use remote state**: Never store state locally for shared environments

## Security Considerations

- **Sensitive variables**: Marked as sensitive in variable definitions
- **Least privilege**: IAM roles follow principle of least privilege
- **Network isolation**: Private clusters and subnets in production
- **Encryption**: All data encrypted at rest and in transit
- **Access policies**: Restrictive Key Vault and storage access
- **Audit logging**: Comprehensive logging enabled for all resources

## Troubleshooting

### Provider Initialization Errors

If Kubernetes/Helm providers fail during initial run:

```hcl
# Set fetch_aks_credentials to false for first apply
variable "fetch_aks_credentials" {
  default = false
}

# After AKS is created, set to true and re-run
```

### State Lock Issues

If state is locked:

```bash
# Force unlock (use carefully)
terraform force-unlock <lock-id>
```

### Import Existing Resources

Use the import scripts in `../scripts/`:

```bash
# Import existing AKS cluster
../scripts/import-existing.sh aks nexusgames-dev-aks azurerm_kubernetes_cluster.main nexusgames-dev-rg
```

## Additional Resources

- [Terraform Azure Provider Documentation](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs)
- [Azure Naming Conventions](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/naming-and-tagging)
- [Terraform Best Practices](https://www.terraform-best-practices.com/)
- [AKS Best Practices](https://learn.microsoft.com/en-us/azure/aks/best-practices)

## Support

For issues or questions:
- Platform Engineering Team: devops@nexusgames.com
- Internal Wiki: [Terraform Standards](https://wiki.nexusgames.internal/terraform)
- Slack: #platform-engineering
