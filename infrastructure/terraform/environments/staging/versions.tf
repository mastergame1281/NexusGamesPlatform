# ==============================================================================
# Terraform and Provider Version Constraints - Staging Environment
# ==============================================================================
# Ensures consistent behavior across team members and CI/CD pipelines
# ==============================================================================

terraform {
  required_version = ">= 1.6.0"

  required_providers {
    # Azure Resource Manager provider for infrastructure resources
    azurerm = {
      source  = "hashicorp/azurerm"
      version = ">= 3.75.0"
    }

    # Azure Active Directory provider for identity and RBAC
    azuread = {
      source  = "hashicorp/azuread"
      version = ">= 2.45.0"
    }

    # Random provider for generating unique identifiers
    random = {
      source  = "hashicorp/random"
      version = ">= 3.5.0"
    }

    # Kubernetes provider for AKS configuration
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = ">= 2.23.0"
    }

    # Time provider for time-based resources
    time = {
      source  = "hashicorp/time"
      version = ">= 0.9.0"
    }
  }
}

# ==============================================================================
# Provider Configuration
# ==============================================================================

provider "azurerm" {
  features {
    # Key Vault configuration
    key_vault {
      purge_soft_delete_on_destroy    = true  # Allow destruction in staging
      recover_soft_deleted_key_vaults = true
    }

    # Resource Group configuration
    resource_group {
      prevent_deletion_if_contains_resources = false  # Allow cleanup in staging
    }

    # Virtual Machine configuration
    virtual_machine {
      delete_os_disk_on_deletion     = true
      graceful_shutdown_enabled      = false  # Quick shutdown for cost savings
      skip_shutdown_and_force_delete = false
    }
  }

  subscription_id = var.subscription_id
  tenant_id       = var.tenant_id
}

provider "azuread" {
  tenant_id = var.tenant_id
}

provider "kubernetes" {
  host                   = module.aks.kube_config.host
  client_certificate     = base64decode(module.aks.kube_config.client_certificate)
  client_key             = base64decode(module.aks.kube_config.client_key)
  cluster_ca_certificate = base64decode(module.aks.kube_config.cluster_ca_certificate)
}
