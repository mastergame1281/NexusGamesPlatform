# Production Environment - State Backend Configuration
# This configuration stores the Terraform state in Azure Storage
# State file contains sensitive information and must be encrypted at rest

terraform {
  backend "azurerm" {
    # Production state is isolated in dedicated resource group
    resource_group_name  = "nexusgames-tfstate-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "production.tfstate"

    # Security: State locking prevents concurrent modifications
    # Encryption: Storage account must have encryption enabled
    # Access: Use Azure AD authentication (RBAC) instead of access keys
    use_azuread_auth     = true
  }
}
