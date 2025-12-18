# ==============================================================================
# Terraform Backend Configuration - Staging Environment
# ==============================================================================
# Remote state storage in Azure Storage Account for team collaboration
# State file: staging.tfstate
# ==============================================================================

terraform {
  backend "azurerm" {
    # Storage account for Terraform state (create manually before first run)
    resource_group_name  = "nexusgames-tfstate-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "staging.tfstate"

    # Enable state locking to prevent concurrent modifications
    use_azuread_auth = false  # Set to true when using Azure AD auth instead of access key
  }
}

# ==============================================================================
# Backend Setup Instructions
# ==============================================================================
# Before running terraform init, create the backend storage:
#
# az group create --name nexusgames-tfstate-rg --location eastus
# az storage account create \
#   --name nexusgamestfstate \
#   --resource-group nexusgames-tfstate-rg \
#   --location eastus \
#   --sku Standard_LRS \
#   --encryption-services blob \
#   --https-only true \
#   --min-tls-version TLS1_2
# az storage container create \
#   --name tfstate \
#   --account-name nexusgamestfstate
# ==============================================================================
