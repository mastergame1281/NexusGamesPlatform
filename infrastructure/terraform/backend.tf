# Azure Blob Storage Backend Configuration
# Remote state storage with locking for collaborative infrastructure management
#
# SETUP INSTRUCTIONS:
# 1. Create storage account manually or using setup script:
#    az group create --name nexusgames-terraform-rg --location eastus
#    az storage account create --name nexusgamestfstate --resource-group nexusgames-terraform-rg --sku Standard_LRS --encryption-services blob
#    az storage container create --name tfstate --account-name nexusgamestfstate
#
# 2. Initialize backend for specific environment:
#    terraform init -backend-config="key=staging.tfstate"
#    terraform init -backend-config="key=production.tfstate"
#
# 3. Or use backend configuration files:
#    Create backend-staging.hcl and backend-production.hcl with:
#    key = "staging.tfstate" (or production.tfstate)
#
#    Then run: terraform init -backend-config=backend-staging.hcl

terraform {
  backend "azurerm" {
    # Storage account for Terraform state
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"

    # State file naming convention: {environment}.tfstate
    # Override via CLI: terraform init -backend-config="key=staging.tfstate"
    # Default key if not specified
    key = "terraform.tfstate"

    # Enable state locking using Azure Blob leases
    # Prevents concurrent modifications
    use_azuread_auth = false  # Set to true for Azure AD auth instead of access keys

    # Encryption at rest is enabled by default on Azure Storage
    # State file contains sensitive data and should be encrypted
  }
}
