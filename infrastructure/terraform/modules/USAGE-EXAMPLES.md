# Terraform Modules Usage Examples

This document provides complete examples of how to use the NexusGames Platform Terraform modules together.

## Complete Environment Setup

### Staging Environment

```hcl
# Configure Azure Provider
terraform {
  required_version = ">= 1.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }

  backend "azurerm" {
    resource_group_name  = "nexus-terraform-state"
    storage_account_name = "nexusterraformstate"
    container_name       = "tfstate"
    key                  = "staging.tfstate"
  }
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy = true
      recover_soft_deleted_key_vaults = true
    }
  }
}

# Resource Group
resource "azurerm_resource_group" "staging" {
  name     = "nexus-staging-rg"
  location = "eastus"

  tags = {
    Environment = "staging"
    ManagedBy   = "terraform"
    Project     = "NexusGames"
  }
}

# Networking
module "networking" {
  source = "./modules/networking"

  name_prefix         = "nexus-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location
  vnet_address_space  = ["10.1.0.0/16"]

  subnets = {
    aks = {
      address_prefix = "10.1.0.0/20"
      service_endpoints = [
        "Microsoft.Storage",
        "Microsoft.Sql",
        "Microsoft.KeyVault"
      ]
    }
    data = {
      address_prefix = "10.1.16.0/24"
      service_endpoints = [
        "Microsoft.Storage",
        "Microsoft.Sql"
      ]
    }
    private_endpoints = {
      address_prefix = "10.1.17.0/24"
      private_endpoint_network_policies_enabled = false
    }
  }

  enable_private_dns_zones = false  # Not needed for staging

  tags = azurerm_resource_group.staging.tags
}

# Container Registry
module "acr" {
  source = "./modules/acr"

  name_prefix         = "nexus-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location

  # Staging: Basic SKU with admin user for local development
  sku                     = "Basic"
  enable_admin            = true
  enable_private_endpoint = false

  tags = azurerm_resource_group.staging.tags
}

# Key Vault
module "key_vault" {
  source = "./modules/key-vault"

  name_prefix         = "nexus-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location

  # Staging: Public access with minimal retention
  enable_private_endpoint = false
  soft_delete_days        = 7
  enable_purge_protection = false

  tags = azurerm_resource_group.staging.tags
}

# Outputs
output "acr_login_server" {
  value = module.acr.acr_login_server
}

output "acr_admin_username" {
  value     = module.acr.acr_admin_username
  sensitive = true
}

output "key_vault_uri" {
  value = module.key_vault.vault_uri
}

output "vnet_id" {
  value = module.networking.vnet_id
}
```

### Production Environment

```hcl
# Configure Azure Provider
terraform {
  required_version = ">= 1.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }

  backend "azurerm" {
    resource_group_name  = "nexus-terraform-state"
    storage_account_name = "nexusterraformstate"
    container_name       = "tfstate"
    key                  = "production.tfstate"
  }
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy    = false
      recover_soft_deleted_key_vaults = true
    }
  }
}

# Resource Group
resource "azurerm_resource_group" "prod" {
  name     = "nexus-prod-rg"
  location = "eastus"

  tags = {
    Environment = "production"
    ManagedBy   = "terraform"
    Project     = "NexusGames"
    CostCenter  = "Engineering"
  }
}

# Networking
module "networking" {
  source = "./modules/networking"

  name_prefix         = "nexus-prod"
  resource_group_name = azurerm_resource_group.prod.name
  location            = azurerm_resource_group.prod.location
  vnet_address_space  = ["10.0.0.0/16"]

  subnets = {
    aks = {
      address_prefix = "10.0.0.0/20"
      service_endpoints = [
        "Microsoft.Storage",
        "Microsoft.Sql",
        "Microsoft.KeyVault",
        "Microsoft.ContainerRegistry"
      ]
    }
    data = {
      address_prefix = "10.0.16.0/24"
      service_endpoints = [
        "Microsoft.Storage",
        "Microsoft.Sql"
      ]
    }
    private_endpoints = {
      address_prefix = "10.0.17.0/24"
      private_endpoint_network_policies_enabled = false
    }
  }

  enable_private_dns_zones = true

  tags = azurerm_resource_group.prod.tags
}

# Container Registry with Private Endpoint
module "acr" {
  source = "./modules/acr"

  name_prefix         = "nexus-prod"
  resource_group_name = azurerm_resource_group.prod.name
  location            = azurerm_resource_group.prod.location

  # Production: Premium SKU with private endpoint
  sku                     = "Premium"
  enable_admin            = false
  enable_private_endpoint = true
  subnet_id               = module.networking.subnet_ids["private_endpoints"]
  private_dns_zone_id     = module.networking.private_dns_zone_ids["azurecr.io"]

  tags = azurerm_resource_group.prod.tags
}

# Key Vault with Private Endpoint
module "key_vault" {
  source = "./modules/key-vault"

  name_prefix         = "nexus-prod"
  resource_group_name = azurerm_resource_group.prod.name
  location            = azurerm_resource_group.prod.location

  # Production: Private endpoint with purge protection
  enable_private_endpoint = true
  subnet_id               = module.networking.subnet_ids["private_endpoints"]
  private_dns_zone_id     = module.networking.private_dns_zone_ids["vaultcore.azure.net"]
  soft_delete_days        = 90
  enable_purge_protection = true

  tags = azurerm_resource_group.prod.tags
}

# RBAC: Grant AKS access to ACR
resource "azurerm_role_assignment" "aks_acr_pull" {
  scope                = module.acr.acr_id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
}

# RBAC: Grant AKS access to Key Vault
resource "azurerm_role_assignment" "aks_kv_secrets_user" {
  scope                = module.key_vault.vault_id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
}

# Outputs
output "acr_login_server" {
  value = module.acr.acr_login_server
}

output "key_vault_uri" {
  value = module.key_vault.vault_uri
}

output "vnet_id" {
  value = module.networking.vnet_id
}

output "private_endpoint_ips" {
  value = {
    acr       = module.acr.private_endpoint_ip
    key_vault = module.key_vault.private_endpoint_ip
  }
}
```

## Module Integration Patterns

### 1. ACR + AKS Integration

```hcl
# Grant AKS cluster permission to pull images from ACR
resource "azurerm_role_assignment" "aks_acr_pull" {
  scope                = module.acr.acr_id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_kubernetes_cluster.main.kubelet_identity[0].object_id
}

# Use in Kubernetes deployment
resource "kubernetes_deployment" "app" {
  metadata {
    name = "api-gateway"
  }

  spec {
    template {
      spec {
        container {
          name  = "api-gateway"
          image = "${module.acr.acr_login_server}/api-gateway:v1.0.0"
        }
      }
    }
  }
}
```

### 2. Key Vault + Application Integration

```hcl
# Store database connection string in Key Vault
resource "azurerm_key_vault_secret" "db_connection" {
  name         = "database-connection-string"
  value        = "Server=${azurerm_postgresql_server.main.fqdn};..."
  key_vault_id = module.key_vault.vault_id

  depends_on = [
    azurerm_role_assignment.terraform_kv_admin
  ]
}

# Grant application identity access to secrets
resource "azurerm_role_assignment" "app_kv_secrets_user" {
  scope                = module.key_vault.vault_id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.app.principal_id
}

# Use Azure Key Vault CSI Driver in AKS
resource "kubernetes_secret_provider_class" "app_secrets" {
  metadata {
    name = "app-secrets"
  }

  spec {
    provider = "azure"

    parameters = {
      keyvaultName = module.key_vault.vault_name
      objects = jsonencode([
        {
          objectName = "database-connection-string"
          objectType = "secret"
        }
      ])
      tenantId = data.azurerm_client_config.current.tenant_id
    }
  }
}
```

### 3. Private Endpoints + DNS Integration

```hcl
# All private endpoints automatically get DNS entries
# Access services using standard hostnames:

# ACR: nexusprodacr.azurecr.io (resolves to private IP)
# Key Vault: nexus-prod-kv.vault.azure.net (resolves to private IP)

# DNS resolution happens automatically via Private DNS Zones
# No application code changes required
```

## Deployment Steps

### Initial Deployment

```bash
# 1. Initialize Terraform
terraform init

# 2. Validate configuration
terraform validate

# 3. Plan deployment
terraform plan -out=tfplan

# 4. Review plan carefully
terraform show tfplan

# 5. Apply changes
terraform apply tfplan

# 6. Verify outputs
terraform output
```

### Day 2 Operations

```bash
# Update specific module
terraform plan -target=module.acr
terraform apply -target=module.acr

# Destroy staging environment
terraform destroy -var-file=staging.tfvars

# Import existing resources
terraform import module.acr.azurerm_container_registry.main /subscriptions/.../resourceGroups/.../providers/Microsoft.ContainerRegistry/registries/nexusprodacr
```

## Environment Variables

Create `.tfvars` files for each environment:

**staging.tfvars:**
```hcl
environment         = "staging"
name_prefix         = "nexus-staging"
location            = "eastus"
acr_sku             = "Basic"
enable_private_endpoints = false
soft_delete_days    = 7
purge_protection    = false
```

**production.tfvars:**
```hcl
environment         = "production"
name_prefix         = "nexus-prod"
location            = "eastus"
acr_sku             = "Premium"
enable_private_endpoints = true
soft_delete_days    = 90
purge_protection    = true
```

## Troubleshooting

### ACR Authentication Issues

```bash
# Test ACR connectivity
az acr check-health --name nexus-prod-acr --vnet <vnet-id>

# Test from AKS node
kubectl run -it --rm debug --image=mcr.microsoft.com/azure-cli --restart=Never
az acr login --name nexusprodacr
```

### Key Vault Access Issues

```bash
# Check RBAC assignments
az role assignment list --scope <key-vault-id>

# Test secret access
az keyvault secret show --vault-name nexus-prod-kv --name test-secret
```

### Private Endpoint DNS Issues

```bash
# Verify DNS resolution
nslookup nexusprodacr.azurecr.io
nslookup nexus-prod-kv.vault.azure.net

# Should return private IP (10.0.17.x), not public IP
```

## Best Practices

1. **Use Remote State**: Store state in Azure Storage with state locking
2. **Separate Environments**: Use workspaces or separate state files
3. **Variable Files**: Use .tfvars for environment-specific values
4. **Secrets Management**: Never commit credentials to Git
5. **Module Versioning**: Pin module versions in production
6. **Plan Before Apply**: Always review plans before applying
7. **Backup State**: Enable versioning on state storage
8. **Cost Monitoring**: Tag all resources for cost tracking
