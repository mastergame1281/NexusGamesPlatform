# Terraform Version and Provider Requirements
# Ensures consistent provider versions across all environments

terraform {
  required_version = ">= 1.6.0"

  required_providers {
    # Azure Resource Manager provider
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.75.0"
    }

    # Azure Active Directory provider
    azuread = {
      source  = "hashicorp/azuread"
      version = "~> 2.45.0"
    }

    # Random provider for generating unique values
    random = {
      source  = "hashicorp/random"
      version = "~> 3.5.0"
    }

    # Kubernetes provider for K8s resource management
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.23.0"
    }

    # Helm provider for chart deployments
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.11.0"
    }

    # TLS provider for certificate generation
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0.0"
    }

    # Time provider for resource delays and time-based operations
    time = {
      source  = "hashicorp/time"
      version = "~> 0.9.0"
    }
  }

  # Backend configuration for remote state storage
  # This should be configured in each environment's backend.tf
  # Example:
  # backend "azurerm" {
  #   resource_group_name  = "nexusgames-tfstate-rg"
  #   storage_account_name = "nexusgamestfstate"
  #   container_name       = "tfstate"
  #   key                  = "environment/terraform.tfstate"
  # }
}
