# infrastructure/terraform/layers/layer1-data/backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
  }
}
