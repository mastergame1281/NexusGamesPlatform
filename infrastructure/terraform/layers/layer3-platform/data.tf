# infrastructure/terraform/layers/layer3-platform/data.tf
# Read Layer 0 outputs for foundation resources
data "terraform_remote_state" "foundation" {
  backend = "azurerm"

  config = {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "${var.environment}/layer0-foundation.tfstate"
  }
}

# Read Layer 2 outputs for compute resources
data "terraform_remote_state" "compute" {
  backend = "azurerm"

  config = {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "${var.environment}/layer2-compute.tfstate"
  }
}

# Current subscription
data "azurerm_subscription" "current" {}
