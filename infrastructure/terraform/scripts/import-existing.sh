#!/bin/bash

# Import Existing Azure Resources into Terraform State
# This script helps import pre-existing Azure resources into Terraform management
#
# Usage:
#   ./import-existing.sh <resource-type> <resource-name> <terraform-address>
#
# Examples:
#   ./import-existing.sh resource-group nexusgames-dev-rg azurerm_resource_group.main
#   ./import-existing.sh aks nexusgames-dev-aks azurerm_kubernetes_cluster.main

set -euo pipefail

# ============================================================================
# Color Output
# ============================================================================

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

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
# Helper Functions
# ============================================================================

show_usage() {
    cat << EOF
${GREEN}Terraform Import Helper${NC}

Import existing Azure resources into Terraform state.

${YELLOW}Usage:${NC}
    $0 <resource-type> <resource-name> <terraform-address> [resource-group]

${YELLOW}Resource Types:${NC}
    resource-group              Azure Resource Group
    aks                         Azure Kubernetes Service cluster
    acr                         Azure Container Registry
    vnet                        Virtual Network
    subnet                      Subnet
    nsg                         Network Security Group
    key-vault                   Azure Key Vault
    storage-account             Storage Account
    log-analytics               Log Analytics Workspace
    postgresql                  PostgreSQL Flexible Server
    redis                       Redis Cache
    application-insights        Application Insights

${YELLOW}Examples:${NC}
    # Import resource group
    $0 resource-group nexusgames-dev-rg azurerm_resource_group.main

    # Import AKS cluster
    $0 aks nexusgames-dev-aks azurerm_kubernetes_cluster.main nexusgames-dev-rg

    # Import ACR
    $0 acr nexusgamesacr azurerm_container_registry.main nexusgames-dev-rg

    # Import Virtual Network
    $0 vnet nexusgames-dev-vnet azurerm_virtual_network.main nexusgames-dev-rg

${YELLOW}Prerequisites:${NC}
    - Azure CLI installed and logged in
    - Terraform initialized in current directory
    - Resource configuration must exist in .tf files

EOF
}

check_prerequisites() {
    # Check Azure CLI
    if ! command -v az &> /dev/null; then
        log_error "Azure CLI not found. Please install it first."
        exit 1
    fi

    # Check Terraform
    if ! command -v terraform &> /dev/null; then
        log_error "Terraform not found. Please install it first."
        exit 1
    fi

    # Check if logged in to Azure
    if ! az account show &> /dev/null; then
        log_error "Not logged in to Azure. Run 'az login' first."
        exit 1
    fi

    # Check if Terraform is initialized
    if [ ! -d ".terraform" ]; then
        log_error "Terraform not initialized. Run 'terraform init' first."
        exit 1
    fi

    log_success "Prerequisites check passed"
}

get_resource_id() {
    local resource_type=$1
    local resource_name=$2
    local resource_group=$3
    local resource_id=""

    case $resource_type in
        resource-group)
            resource_id=$(az group show --name "$resource_name" --query id -o tsv 2>/dev/null || echo "")
            ;;

        aks)
            resource_id=$(az aks show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        acr)
            resource_id=$(az acr show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        vnet)
            resource_id=$(az network vnet show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        subnet)
            # Requires additional parameter: vnet-name
            log_error "Subnet import requires vnet-name. Use: $0 subnet <subnet-name> <tf-address> <rg-name> <vnet-name>"
            exit 1
            ;;

        nsg)
            resource_id=$(az network nsg show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        key-vault)
            resource_id=$(az keyvault show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        storage-account)
            resource_id=$(az storage account show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        log-analytics)
            resource_id=$(az monitor log-analytics workspace show --workspace-name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        postgresql)
            resource_id=$(az postgres flexible-server show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        redis)
            resource_id=$(az redis show --name "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        application-insights)
            resource_id=$(az monitor app-insights component show --app "$resource_name" --resource-group "$resource_group" --query id -o tsv 2>/dev/null || echo "")
            ;;

        *)
            log_error "Unknown resource type: $resource_type"
            show_usage
            exit 1
            ;;
    esac

    echo "$resource_id"
}

import_resource() {
    local resource_type=$1
    local resource_name=$2
    local tf_address=$3
    local resource_group=${4:-""}

    log_info "Starting import for $resource_type: $resource_name"

    # Get resource ID from Azure
    log_info "Retrieving resource ID from Azure..."
    resource_id=$(get_resource_id "$resource_type" "$resource_name" "$resource_group")

    if [ -z "$resource_id" ]; then
        log_error "Resource not found in Azure: $resource_name"
        exit 1
    fi

    log_success "Found resource: $resource_id"

    # Check if already in state
    if terraform state show "$tf_address" &> /dev/null; then
        log_warning "Resource already exists in Terraform state: $tf_address"
        read -p "Do you want to remove and re-import? (y/N): " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            terraform state rm "$tf_address"
            log_info "Removed existing state entry"
        else
            log_info "Skipping import"
            exit 0
        fi
    fi

    # Perform import
    log_info "Importing resource into Terraform state..."
    if terraform import "$tf_address" "$resource_id"; then
        log_success "Successfully imported $resource_name as $tf_address"

        # Show the imported resource
        log_info "Resource state:"
        terraform state show "$tf_address"
    else
        log_error "Failed to import resource"
        exit 1
    fi
}

import_batch() {
    log_info "Starting batch import from file: $1"

    if [ ! -f "$1" ]; then
        log_error "Import file not found: $1"
        exit 1
    fi

    local count=0
    local success=0
    local failed=0

    while IFS='|' read -r resource_type resource_name tf_address resource_group; do
        # Skip comments and empty lines
        [[ "$resource_type" =~ ^#.*$ ]] && continue
        [[ -z "$resource_type" ]] && continue

        count=$((count + 1))
        log_info "[$count] Importing $resource_type: $resource_name"

        if import_resource "$resource_type" "$resource_name" "$tf_address" "$resource_group"; then
            success=$((success + 1))
        else
            failed=$((failed + 1))
            log_warning "Failed to import $resource_name, continuing..."
        fi

        echo ""
    done < "$1"

    log_info "Batch import complete:"
    log_success "$success resources imported successfully"
    if [ $failed -gt 0 ]; then
        log_warning "$failed resources failed to import"
    fi
}

# ============================================================================
# Main Execution
# ============================================================================

main() {
    if [ $# -eq 0 ]; then
        show_usage
        exit 0
    fi

    # Check for batch import
    if [ "$1" == "--batch" ] && [ $# -eq 2 ]; then
        check_prerequisites
        import_batch "$2"
        exit 0
    fi

    # Validate arguments
    if [ $# -lt 3 ]; then
        log_error "Insufficient arguments"
        show_usage
        exit 1
    fi

    check_prerequisites
    import_resource "$1" "$2" "$3" "${4:-}"
}

main "$@"
