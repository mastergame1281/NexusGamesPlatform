# Azure Provider Configuration
# Configures the AzureRM provider with features and default tags

provider "azurerm" {
  features {
    # Key Vault features
    key_vault {
      # Prevent accidental deletion of key vaults
      purge_soft_delete_on_destroy    = false
      recover_soft_deleted_key_vaults = true
    }

    # Resource Group features
    resource_group {
      # Prevent deletion of RG with resources
      prevent_deletion_if_contains_resources = true
    }

    # Virtual Machine features
    virtual_machine {
      # Delete disks on VM deletion
      delete_os_disk_on_deletion     = true
      graceful_shutdown              = false
      skip_shutdown_and_force_delete = false
    }

    # Kubernetes features
    managed_disk {
      # Expand disks without downtime
      expand_without_downtime = true
    }
  }

  # Skip provider registration for faster apply
  skip_provider_registration = false

  # Default tags applied to all resources
  # Individual resources can override or extend these
  default_tags {
    tags = local.common_tags
  }
}

# Azure Active Directory Provider
# Used for managing identities, service principals, and RBAC
provider "azuread" {
  # Uses same authentication as azurerm provider
}
