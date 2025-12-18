# infrastructure/terraform/layers/layer2-compute/data.tf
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

# Read Layer 1 outputs for data resources (for potential Log Analytics from monitoring)
data "terraform_remote_state" "data" {
  backend = "azurerm"

  config = {
    resource_group_name  = "nexusgames-terraform-rg"
    storage_account_name = "nexusgamestfstate"
    container_name       = "tfstate"
    key                  = "${var.environment}/layer1-data.tfstate"
  }
}
