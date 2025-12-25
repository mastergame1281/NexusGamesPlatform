# =========================================================================
# Azure PostgreSQL Flexible Server Module - Version Constraints
# =========================================================================
# Description: Terraform and provider version requirements
# Module: infrastructure/terraform/modules/postgresql
# =========================================================================

terraform {
  # Minimum Terraform version required
  # Version 1.5.0+ required for:
  # - Enhanced validation rules
  # - Better error messages
  # - Improved state management
  required_version = ">= 1.5.0"

  # Required providers
  required_providers {
    # Azure Resource Manager provider
    # Version 3.80.0+ required for:
    # - PostgreSQL Flexible Server full feature support
    # - Storage tier configuration
    # - Enhanced diagnostic settings
    # - Authentication configuration
    azurerm = {
      source  = "hashicorp/azurerm"
      version = ">= 3.80.0"
    }
  }
}
