# infrastructure/terraform/layers/layer3-platform/backend.tf
terraform {
  backend "azurerm" {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    # Key is set via -backend-config="key=ENV/layer3-platform.tfstate"
  }
}
