#!/bin/bash

# Terraform Backend Initialization Script
# Creates Azure Storage Account for remote state management
#
# Features:
# - Creates resource group for Terraform state
# - Creates storage account with encryption and security
# - Enables blob versioning for state history
# - Configures soft delete for disaster recovery
# - Sets up access policies and network rules

set -euo pipefail

# ============================================================================
# Configuration Variables
# ============================================================================

RESOURCE_GROUP="${TF_STATE_RG:-nexusgames-tfstate-rg}"
STORAGE_ACCOUNT="${TF_STATE_SA:-nexusgamestfstate}"
CONTAINER_NAME="${TF_STATE_CONTAINER:-tfstate}"
LOCATION="${TF_STATE_LOCATION:-eastus}"
TAGS="${TF_STATE_TAGS:-Project=NexusGames ManagedBy=Terraform Purpose=StateManagement}"

# ============================================================================
# Color Output
# ============================================================================

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# ============================================================================
# Validation Functions
# ============================================================================

check_azure_cli() {
    if ! command -v az &> /dev/null; then
        log_error "Azure CLI is not installed. Please install it first."
        exit 1
    fi
    log_success "Azure CLI found"
}

check_logged_in() {
    if ! az account show &> /dev/null; then
        log_error "Not logged in to Azure. Please run 'az login' first."
        exit 1
    fi
    log_success "Logged in to Azure"
}

validate_storage_account_name() {
    if [[ ! "$STORAGE_ACCOUNT" =~ ^[a-z0-9]{3,24}$ ]]; then
        log_error "Storage account name must be 3-24 characters, lowercase letters and numbers only"
        exit 1
    fi
}

# ============================================================================
# Main Functions
# ============================================================================

create_resource_group() {
    log_info "Creating resource group: $RESOURCE_GROUP"

    if az group show --name "$RESOURCE_GROUP" &> /dev/null; then
        log_warning "Resource group already exists, skipping creation"
    else
        az group create \
            --name "$RESOURCE_GROUP" \
            --location "$LOCATION" \
            --tags $TAGS
        log_success "Resource group created: $RESOURCE_GROUP"
    fi
}

create_storage_account() {
    log_info "Creating storage account: $STORAGE_ACCOUNT"

    if az storage account show --name "$STORAGE_ACCOUNT" --resource-group "$RESOURCE_GROUP" &> /dev/null; then
        log_warning "Storage account already exists, skipping creation"
    else
        az storage account create \
            --name "$STORAGE_ACCOUNT" \
            --resource-group "$RESOURCE_GROUP" \
            --location "$LOCATION" \
            --sku Standard_LRS \
            --kind StorageV2 \
            --encryption-services blob \
            --min-tls-version TLS1_2 \
            --allow-blob-public-access false \
            --https-only true \
            --tags $TAGS
        log_success "Storage account created: $STORAGE_ACCOUNT"
    fi
}

configure_storage_security() {
    log_info "Configuring storage account security settings"

    # Enable blob soft delete (7 days retention)
    az storage account blob-service-properties update \
        --account-name "$STORAGE_ACCOUNT" \
        --enable-delete-retention true \
        --delete-retention-days 7 \
        --enable-versioning true

    log_success "Soft delete and versioning enabled"
}

create_container() {
    log_info "Creating blob container: $CONTAINER_NAME"

    # Get storage account key
    ACCOUNT_KEY=$(az storage account keys list \
        --resource-group "$RESOURCE_GROUP" \
        --account-name "$STORAGE_ACCOUNT" \
        --query '[0].value' -o tsv)

    if az storage container show \
        --name "$CONTAINER_NAME" \
        --account-name "$STORAGE_ACCOUNT" \
        --account-key "$ACCOUNT_KEY" &> /dev/null; then
        log_warning "Container already exists, skipping creation"
    else
        az storage container create \
            --name "$CONTAINER_NAME" \
            --account-name "$STORAGE_ACCOUNT" \
            --account-key "$ACCOUNT_KEY" \
            --public-access off
        log_success "Container created: $CONTAINER_NAME"
    fi
}

configure_access_policies() {
    log_info "Configuring access policies"

    # Enable Azure AD authentication
    az storage account update \
        --name "$STORAGE_ACCOUNT" \
        --resource-group "$RESOURCE_GROUP" \
        --allow-shared-key-access false \
        --default-action Deny

    log_success "Access policies configured"
}

display_backend_config() {
    log_info "Backend configuration for terraform backend.tf:"

    cat << EOF

${GREEN}╔════════════════════════════════════════════════════════════╗
║        Terraform Backend Configuration                     ║
╚════════════════════════════════════════════════════════════╝${NC}

Add this to your backend.tf file:

${YELLOW}terraform {
  backend "azurerm" {
    resource_group_name  = "$RESOURCE_GROUP"
    storage_account_name = "$STORAGE_ACCOUNT"
    container_name       = "$CONTAINER_NAME"
    key                  = "environment/terraform.tfstate"
  }
}${NC}

To initialize Terraform with this backend:

${BLUE}terraform init -backend-config="access_key=\$(az storage account keys list \
  --resource-group $RESOURCE_GROUP \
  --account-name $STORAGE_ACCOUNT \
  --query '[0].value' -o tsv)"${NC}

Or set environment variable:

${BLUE}export ARM_ACCESS_KEY=\$(az storage account keys list \
  --resource-group $RESOURCE_GROUP \
  --account-name $STORAGE_ACCOUNT \
  --query '[0].value' -o tsv)${NC}

EOF
}

display_summary() {
    log_info "Deployment Summary"

    cat << EOF

${GREEN}╔════════════════════════════════════════════════════════════╗
║              Deployment Summary                            ║
╚════════════════════════════════════════════════════════════╝${NC}

Resource Group:    $RESOURCE_GROUP
Storage Account:   $STORAGE_ACCOUNT
Container:         $CONTAINER_NAME
Location:          $LOCATION

${GREEN}✓${NC} Terraform state backend is ready to use!

EOF
}

# ============================================================================
# Main Execution
# ============================================================================

main() {
    log_info "Starting Terraform backend initialization"

    # Validation
    check_azure_cli
    check_logged_in
    validate_storage_account_name

    # Creation
    create_resource_group
    create_storage_account
    configure_storage_security
    create_container

    # Configuration
    display_backend_config
    display_summary

    log_success "Backend initialization complete!"
}

# Run main function
main "$@"
