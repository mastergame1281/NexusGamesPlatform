#!/bin/bash
# Setup Azure Storage Account for Terraform Remote State
# This script creates the storage account and container for Terraform state management

set -e

# Color codes
BLUE='\033[0;34m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
RESOURCE_GROUP="nexusgames-terraform-rg"
STORAGE_ACCOUNT="nexusgamestfstate"
CONTAINER_NAME="tfstate"
LOCATION="eastus"

echo -e "${BLUE}=== NexusGames Terraform State Storage Setup ===${NC}"
echo ""

# Check if Azure CLI is installed
if ! command -v az &> /dev/null; then
    echo -e "${RED}Error: Azure CLI is not installed${NC}"
    echo "Please install from: https://docs.microsoft.com/en-us/cli/azure/install-azure-cli"
    exit 1
fi

# Check if logged in to Azure
echo -e "${BLUE}Checking Azure login status...${NC}"
if ! az account show &> /dev/null; then
    echo -e "${YELLOW}Not logged in to Azure. Please login:${NC}"
    az login
fi

# Display current subscription
SUBSCRIPTION=$(az account show --query name -o tsv)
SUBSCRIPTION_ID=$(az account show --query id -o tsv)
echo -e "${GREEN}Current subscription: ${SUBSCRIPTION} (${SUBSCRIPTION_ID})${NC}"
echo ""

# Confirm subscription
read -p "Is this the correct subscription? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}Please set the correct subscription:${NC}"
    az account list --output table
    read -p "Enter subscription ID: " NEW_SUBSCRIPTION_ID
    az account set --subscription "$NEW_SUBSCRIPTION_ID"
    echo -e "${GREEN}Subscription changed${NC}"
fi

# Check if resource group exists
echo -e "${BLUE}Checking if resource group exists...${NC}"
if az group show --name "$RESOURCE_GROUP" &> /dev/null; then
    echo -e "${YELLOW}Resource group '$RESOURCE_GROUP' already exists${NC}"
else
    echo -e "${BLUE}Creating resource group '$RESOURCE_GROUP' in '$LOCATION'...${NC}"
    az group create \
        --name "$RESOURCE_GROUP" \
        --location "$LOCATION" \
        --tags \
            project=nexusgames \
            managed_by=terraform \
            purpose=state-storage
    echo -e "${GREEN}Resource group created${NC}"
fi

# Check if storage account exists
echo -e "${BLUE}Checking if storage account exists...${NC}"
if az storage account show --name "$STORAGE_ACCOUNT" --resource-group "$RESOURCE_GROUP" &> /dev/null; then
    echo -e "${YELLOW}Storage account '$STORAGE_ACCOUNT' already exists${NC}"
else
    echo -e "${BLUE}Creating storage account '$STORAGE_ACCOUNT'...${NC}"
    az storage account create \
        --name "$STORAGE_ACCOUNT" \
        --resource-group "$RESOURCE_GROUP" \
        --location "$LOCATION" \
        --sku Standard_LRS \
        --encryption-services blob \
        --https-only true \
        --min-tls-version TLS1_2 \
        --allow-blob-public-access false \
        --tags \
            project=nexusgames \
            managed_by=terraform \
            purpose=state-storage
    echo -e "${GREEN}Storage account created${NC}"
fi

# Enable versioning for state file recovery
echo -e "${BLUE}Enabling blob versioning...${NC}"
az storage account blob-service-properties update \
    --account-name "$STORAGE_ACCOUNT" \
    --resource-group "$RESOURCE_GROUP" \
    --enable-versioning true
echo -e "${GREEN}Versioning enabled${NC}"

# Enable soft delete for blobs
echo -e "${BLUE}Enabling blob soft delete (30 days)...${NC}"
az storage account blob-service-properties update \
    --account-name "$STORAGE_ACCOUNT" \
    --resource-group "$RESOURCE_GROUP" \
    --enable-delete-retention true \
    --delete-retention-days 30
echo -e "${GREEN}Soft delete enabled${NC}"

# Enable soft delete for containers
echo -e "${BLUE}Enabling container soft delete (30 days)...${NC}"
az storage account blob-service-properties update \
    --account-name "$STORAGE_ACCOUNT" \
    --resource-group "$RESOURCE_GROUP" \
    --enable-container-delete-retention true \
    --container-delete-retention-days 30
echo -e "${GREEN}Container soft delete enabled${NC}"

# Check if container exists
echo -e "${BLUE}Checking if container exists...${NC}"
if az storage container show \
    --name "$CONTAINER_NAME" \
    --account-name "$STORAGE_ACCOUNT" \
    --auth-mode login &> /dev/null; then
    echo -e "${YELLOW}Container '$CONTAINER_NAME' already exists${NC}"
else
    echo -e "${BLUE}Creating blob container '$CONTAINER_NAME'...${NC}"
    az storage container create \
        --name "$CONTAINER_NAME" \
        --account-name "$STORAGE_ACCOUNT" \
        --auth-mode login
    echo -e "${GREEN}Container created${NC}"
fi

# Configure lifecycle management for old state versions
echo -e "${BLUE}Configuring lifecycle management...${NC}"
cat > lifecycle-policy.json <<EOF
{
  "rules": [
    {
      "enabled": true,
      "name": "DeleteOldStateVersions",
      "type": "Lifecycle",
      "definition": {
        "actions": {
          "version": {
            "delete": {
              "daysAfterCreationGreaterThan": 90
            }
          }
        },
        "filters": {
          "blobTypes": [
            "blockBlob"
          ],
          "prefixMatch": [
            "tfstate"
          ]
        }
      }
    }
  ]
}
EOF

az storage account management-policy create \
    --account-name "$STORAGE_ACCOUNT" \
    --resource-group "$RESOURCE_GROUP" \
    --policy @lifecycle-policy.json
rm lifecycle-policy.json
echo -e "${GREEN}Lifecycle management configured${NC}"

# Enable audit logging
echo -e "${BLUE}Enabling audit logging...${NC}"
az monitor diagnostic-settings create \
    --name "terraform-state-audit" \
    --resource "/subscriptions/${SUBSCRIPTION_ID}/resourceGroups/${RESOURCE_GROUP}/providers/Microsoft.Storage/storageAccounts/${STORAGE_ACCOUNT}" \
    --logs '[{"category": "StorageRead", "enabled": true}, {"category": "StorageWrite", "enabled": true}]' \
    --metrics '[{"category": "Transaction", "enabled": true}]' \
    --workspace "" \
    --storage-account "$STORAGE_ACCOUNT" || echo -e "${YELLOW}Diagnostic settings may require Log Analytics workspace${NC}"

# Get storage account key (for backend configuration)
ACCOUNT_KEY=$(az storage account keys list \
    --resource-group "$RESOURCE_GROUP" \
    --account-name "$STORAGE_ACCOUNT" \
    --query '[0].value' -o tsv)

# Print summary
echo ""
echo -e "${GREEN}=== Setup Complete ===${NC}"
echo ""
echo -e "${BLUE}Storage Account Details:${NC}"
echo "  Resource Group:  $RESOURCE_GROUP"
echo "  Storage Account: $STORAGE_ACCOUNT"
echo "  Container:       $CONTAINER_NAME"
echo "  Location:        $LOCATION"
echo ""
echo -e "${BLUE}Backend Configuration:${NC}"
echo "  resource_group_name  = \"$RESOURCE_GROUP\""
echo "  storage_account_name = \"$STORAGE_ACCOUNT\""
echo "  container_name       = \"$CONTAINER_NAME\""
echo "  key                  = \"staging.tfstate\" (or production.tfstate)"
echo ""
echo -e "${YELLOW}Storage Account Key (keep secure):${NC}"
echo "  $ACCOUNT_KEY"
echo ""
echo -e "${BLUE}Next Steps:${NC}"
echo "  1. Initialize Terraform:"
echo "     ${GREEN}terraform init -backend-config=backend-staging.hcl${NC}"
echo ""
echo "  2. Or using Makefile:"
echo "     ${GREEN}make init-staging${NC}"
echo ""
echo -e "${BLUE}Features Enabled:${NC}"
echo "  - Blob versioning (state file recovery)"
echo "  - Soft delete (30 days retention)"
echo "  - Lifecycle management (90 days for old versions)"
echo "  - HTTPS only with TLS 1.2+"
echo "  - Public access disabled"
echo "  - Encryption at rest"
echo ""
echo -e "${GREEN}Setup completed successfully!${NC}"
