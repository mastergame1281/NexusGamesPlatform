#!/bin/bash
# Velero Setup Script for NexusGames Platform
# This script automates the Velero installation and configuration

set -e

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
VELERO_VERSION="v1.13.0"
RESOURCE_GROUP="${AZURE_RESOURCE_GROUP:-nexusgames-prod-rg}"
STORAGE_ACCOUNT="${AZURE_STORAGE_ACCOUNT:-nexusgamesbackups}"
DR_RESOURCE_GROUP="${AZURE_DR_RESOURCE_GROUP:-nexusgames-dr-rg}"
DR_STORAGE_ACCOUNT="${AZURE_DR_STORAGE_ACCOUNT:-nexusgamesbackupsdr}"
LOCATION="${AZURE_LOCATION:-eastus}"
DR_LOCATION="${AZURE_DR_LOCATION:-westus2}"
CONTAINER_NAME="velero-backups"

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Velero Setup for NexusGames Platform${NC}"
echo -e "${GREEN}========================================${NC}\n"

# Function to print section headers
print_section() {
    echo -e "\n${YELLOW}>>> $1${NC}\n"
}

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check prerequisites
print_section "Checking prerequisites..."

if ! command_exists kubectl; then
    echo -e "${RED}Error: kubectl is not installed${NC}"
    exit 1
fi

if ! command_exists az; then
    echo -e "${RED}Error: Azure CLI is not installed${NC}"
    exit 1
fi

if ! command_exists velero; then
    echo -e "${YELLOW}Warning: Velero CLI is not installed. Install it from https://velero.io/docs/v1.13/basic-install/${NC}"
    echo -e "${YELLOW}Continuing without CLI validation...${NC}"
fi

echo -e "${GREEN}✓ Prerequisites check passed${NC}"

# Check Azure login
print_section "Verifying Azure authentication..."

if ! az account show >/dev/null 2>&1; then
    echo -e "${RED}Error: Not logged in to Azure. Run 'az login' first${NC}"
    exit 1
fi

SUBSCRIPTION_ID=$(az account show --query id -o tsv)
TENANT_ID=$(az account show --query tenantId -o tsv)

echo -e "${GREEN}✓ Logged in to Azure${NC}"
echo "Subscription ID: $SUBSCRIPTION_ID"
echo "Tenant ID: $TENANT_ID"

# Create Azure resources
print_section "Creating Azure resources..."

# Create resource group
echo "Creating resource group: $RESOURCE_GROUP"
az group create \
    --name "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --tags environment=production component=backup \
    || echo "Resource group already exists"

# Create storage account
echo "Creating storage account: $STORAGE_ACCOUNT"
az storage account create \
    --name "$STORAGE_ACCOUNT" \
    --resource-group "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --sku Standard_GRS \
    --encryption-services blob \
    --https-only true \
    --min-tls-version TLS1_2 \
    --allow-blob-public-access false \
    --tags environment=production component=backup purpose=velero \
    || echo "Storage account already exists"

# Enable versioning and soft delete
echo "Enabling blob versioning and soft delete..."
az storage account blob-service-properties update \
    --account-name "$STORAGE_ACCOUNT" \
    --resource-group "$RESOURCE_GROUP" \
    --enable-versioning true \
    --enable-delete-retention true \
    --delete-retention-days 30 \
    || echo "Already configured"

# Create blob container
echo "Creating blob container: $CONTAINER_NAME"
az storage container create \
    --name "$CONTAINER_NAME" \
    --account-name "$STORAGE_ACCOUNT" \
    --auth-mode login \
    || echo "Container already exists"

# Create DR resources
print_section "Creating DR (Disaster Recovery) resources..."

echo "Creating DR resource group: $DR_RESOURCE_GROUP"
az group create \
    --name "$DR_RESOURCE_GROUP" \
    --location "$DR_LOCATION" \
    --tags environment=production component=backup purpose=disaster-recovery \
    || echo "DR resource group already exists"

echo "Creating DR storage account: $DR_STORAGE_ACCOUNT"
az storage account create \
    --name "$DR_STORAGE_ACCOUNT" \
    --resource-group "$DR_RESOURCE_GROUP" \
    --location "$DR_LOCATION" \
    --sku Standard_GRS \
    --encryption-services blob \
    --https-only true \
    --min-tls-version TLS1_2 \
    --allow-blob-public-access false \
    --tags environment=production component=backup purpose=disaster-recovery \
    || echo "DR storage account already exists"

az storage account blob-service-properties update \
    --account-name "$DR_STORAGE_ACCOUNT" \
    --resource-group "$DR_RESOURCE_GROUP" \
    --enable-versioning true \
    --enable-delete-retention true \
    --delete-retention-days 30 \
    || echo "Already configured"

az storage container create \
    --name "${CONTAINER_NAME}-dr" \
    --account-name "$DR_STORAGE_ACCOUNT" \
    --auth-mode login \
    || echo "DR container already exists"

# Create service principal
print_section "Creating service principal for Velero..."

SP_NAME="velero-sp-$(date +%s)"
echo "Creating service principal: $SP_NAME"

SP_OUTPUT=$(az ad sp create-for-rbac \
    --name "$SP_NAME" \
    --role Contributor \
    --scopes "/subscriptions/$SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP" "/subscriptions/$SUBSCRIPTION_ID/resourceGroups/$DR_RESOURCE_GROUP" \
    --query '{client_id:appId, client_secret:password, tenant_id:tenant}' \
    -o json)

CLIENT_ID=$(echo "$SP_OUTPUT" | jq -r '.client_id')
CLIENT_SECRET=$(echo "$SP_OUTPUT" | jq -r '.client_secret')
TENANT_ID=$(echo "$SP_OUTPUT" | jq -r '.tenant_id')

echo -e "${GREEN}✓ Service principal created${NC}"
echo "Client ID: $CLIENT_ID"

# Create credentials file
print_section "Creating Azure credentials file..."

CREDS_FILE="../azure-credentials.env"

cat > "$CREDS_FILE" <<EOF
# Azure Credentials for Velero
# Generated: $(date)
AZURE_SUBSCRIPTION_ID=$SUBSCRIPTION_ID
AZURE_TENANT_ID=$TENANT_ID
AZURE_CLIENT_ID=$CLIENT_ID
AZURE_CLIENT_SECRET=$CLIENT_SECRET
AZURE_RESOURCE_GROUP=$RESOURCE_GROUP
AZURE_CLOUD_NAME=AzurePublicCloud
EOF

echo -e "${GREEN}✓ Credentials file created: $CREDS_FILE${NC}"
echo -e "${YELLOW}⚠ Keep this file secure and do not commit to version control${NC}"

# Deploy Velero to Kubernetes
print_section "Deploying Velero to Kubernetes..."

echo "Checking Kubernetes cluster connectivity..."
if ! kubectl cluster-info >/dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Kubernetes cluster${NC}"
    exit 1
fi

echo "Current context: $(kubectl config current-context)"
echo ""
read -p "Deploy Velero to this cluster? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Deployment cancelled"
    exit 1
fi

# Create namespace
echo "Creating velero namespace..."
kubectl create namespace velero --dry-run=client -o yaml | kubectl apply -f -

# Create secret
echo "Creating Azure credentials secret..."
kubectl create secret generic azure-credentials \
    --namespace velero \
    --from-env-file="$CREDS_FILE" \
    --dry-run=client -o yaml | kubectl apply -f -

# Apply Velero configuration
echo "Applying Velero manifests..."
kubectl apply -k ../

# Wait for Velero to be ready
print_section "Waiting for Velero to be ready..."

echo "Waiting for Velero deployment..."
kubectl wait --for=condition=available --timeout=300s deployment/velero -n velero

echo "Waiting for node-agent daemonset..."
kubectl rollout status daemonset/node-agent -n velero --timeout=300s

echo -e "${GREEN}✓ Velero deployed successfully${NC}"

# Verify installation
print_section "Verifying Velero installation..."

echo "Velero pods:"
kubectl get pods -n velero

echo -e "\nBackup storage locations:"
kubectl get backupstoragelocation -n velero

echo -e "\nVolume snapshot locations:"
kubectl get volumesnapshotlocation -n velero

echo -e "\nBackup schedules:"
kubectl get schedule -n velero

# Run a test backup
print_section "Running test backup..."

read -p "Create a test backup? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    TEST_BACKUP_NAME="test-backup-$(date +%Y%m%d%H%M%S)"

    if command_exists velero; then
        velero backup create "$TEST_BACKUP_NAME" \
            --include-namespaces default \
            --storage-location azure-primary \
            --ttl 1h

        echo "Waiting for backup to complete..."
        velero backup wait "$TEST_BACKUP_NAME" --timeout 5m

        echo -e "\nBackup details:"
        velero backup describe "$TEST_BACKUP_NAME"

        echo -e "\n${GREEN}✓ Test backup completed successfully${NC}"
        echo -e "${YELLOW}Note: Test backup will be automatically deleted after 1 hour${NC}"
    else
        echo -e "${YELLOW}Velero CLI not installed, skipping test backup${NC}"
    fi
fi

# Summary
print_section "Setup Complete!"

cat <<EOF
${GREEN}========================================
  Velero Setup Summary
========================================${NC}

${GREEN}✓${NC} Azure resources created:
  - Resource Group: $RESOURCE_GROUP ($LOCATION)
  - Storage Account: $STORAGE_ACCOUNT
  - DR Resource Group: $DR_RESOURCE_GROUP ($DR_LOCATION)
  - DR Storage Account: $DR_STORAGE_ACCOUNT
  - Service Principal: $SP_NAME

${GREEN}✓${NC} Kubernetes resources deployed:
  - Namespace: velero
  - Deployment: velero
  - DaemonSet: node-agent
  - Schedules: daily, weekly, hourly-critical

${GREEN}✓${NC} Backup schedules:
  - Daily: 2 AM UTC (7-day retention)
  - Weekly: Sunday 1 AM UTC (30-day retention)
  - Hourly Critical: Every hour (24-hour retention)
  - Pre-Deploy: Manual trigger (48-hour retention)

${YELLOW}Next Steps:${NC}
1. Review backup schedules: kubectl get schedule -n velero
2. Monitor first scheduled backup
3. Test restore procedure: See README.md
4. Configure monitoring and alerts
5. Schedule DR drill

${YELLOW}Important Files:${NC}
- Credentials: $CREDS_FILE (keep secure!)
- Documentation: ../README.md
- DR Playbook: ../DISASTER-RECOVERY.md

${GREEN}For support, see documentation or contact platform-ops team${NC}
EOF

echo -e "\n${GREEN}Setup completed successfully!${NC}\n"
