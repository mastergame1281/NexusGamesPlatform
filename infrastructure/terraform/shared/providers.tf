# Azure Resource Manager Provider Configuration
# Manages Azure infrastructure resources
provider "azurerm" {
  features {
    # Key Vault configuration for secure secrets management
    key_vault {
      purge_soft_delete_on_destroy    = false  # Prevent accidental permanent deletion
      recover_soft_deleted_key_vaults = true   # Allow recovery of soft-deleted vaults
    }

    # Resource Group deletion protection
    resource_group {
      prevent_deletion_if_contains_resources = false
    }

    # Virtual Machine configuration
    virtual_machine {
      delete_os_disk_on_deletion     = true
      graceful_shutdown              = false
      skip_shutdown_and_force_delete = false
    }

    # Log Analytics workspace configuration
    log_analytics_workspace {
      permanently_delete_on_destroy = true
    }
  }

  subscription_id = var.subscription_id
  tenant_id       = var.tenant_id
}

# Azure Active Directory Provider Configuration
# Manages Azure AD resources (service principals, groups, etc.)
provider "azuread" {
  tenant_id = var.tenant_id
}

# Kubernetes Provider Configuration
# Manages Kubernetes resources (namespaces, config maps, secrets)
# Configured after AKS cluster is provisioned
provider "kubernetes" {
  host                   = try(data.azurerm_kubernetes_cluster.main[0].kube_config[0].host, "")
  client_certificate     = try(base64decode(data.azurerm_kubernetes_cluster.main[0].kube_config[0].client_certificate), "")
  client_key             = try(base64decode(data.azurerm_kubernetes_cluster.main[0].kube_config[0].client_key), "")
  cluster_ca_certificate = try(base64decode(data.azurerm_kubernetes_cluster.main[0].kube_config[0].cluster_ca_certificate), "")
}

# Helm Provider Configuration
# Manages Helm chart deployments to Kubernetes
provider "helm" {
  kubernetes {
    host                   = try(data.azurerm_kubernetes_cluster.main[0].kube_config[0].host, "")
    client_certificate     = try(base64decode(data.azurerm_kubernetes_cluster.main[0].kube_config[0].client_certificate), "")
    client_key             = try(base64decode(data.azurerm_kubernetes_cluster.main[0].kube_config[0].client_key), "")
    cluster_ca_certificate = try(base64decode(data.azurerm_kubernetes_cluster.main[0].kube_config[0].cluster_ca_certificate), "")
  }
}

# Random Provider Configuration
# Used for generating unique resource names and passwords
provider "random" {}
