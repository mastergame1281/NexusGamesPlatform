# infrastructure/terraform/layers/layer2-compute/backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
  }
}
