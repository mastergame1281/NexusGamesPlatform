# infrastructure/terraform/layers/layer0-foundation/backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    # Key is set dynamically: {environment}/layer0-foundation.tfstate
  }
}
