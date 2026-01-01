#!/bin/bash
# ==============================================================================
# Stop Staging Environment Script
# ==============================================================================
# Stops AKS cluster AND PostgreSQL database to save costs when not in use
# Run this script at end of day or when not actively testing
# ==============================================================================

set -e

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
RESOURCE_GROUP="nexusgames-staging-rg"
AKS_CLUSTER_NAME="nexusgames-staging-aks"
POSTGRES_SERVER_NAME="nexusgames-staging-psql"

echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Stopping NexusGames Staging AKS Cluster${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""

# Check if Azure CLI is installed
if ! command -v az &> /dev/null; then
    echo -e "${RED}Error: Azure CLI is not installed${NC}"
    echo "Install from: https://docs.microsoft.com/en-us/cli/azure/install-azure-cli"
    exit 1
fi

# Check if user is logged in
echo -e "${YELLOW}Checking Azure CLI authentication...${NC}"
if ! az account show &> /dev/null; then
    echo -e "${RED}Error: Not logged in to Azure CLI${NC}"
    echo "Run: az login"
    exit 1
fi

# Get current subscription
SUBSCRIPTION_NAME=$(az account show --query name -o tsv)
echo -e "${GREEN}Using subscription: ${SUBSCRIPTION_NAME}${NC}"
echo ""

# Check if cluster exists
echo -e "${YELLOW}Checking if AKS cluster exists...${NC}"
if ! az aks show --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" &> /dev/null; then
    echo -e "${RED}Error: AKS cluster not found${NC}"
    echo "Resource Group: $RESOURCE_GROUP"
    echo "Cluster Name: $AKS_CLUSTER_NAME"
    exit 1
fi

# Get current cluster state
CLUSTER_STATE=$(az aks show --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" --query powerState.code -o tsv)
echo -e "Current cluster state: ${GREEN}${CLUSTER_STATE}${NC}"

# Check if already stopped
if [ "$CLUSTER_STATE" = "Stopped" ]; then
    echo -e "${GREEN}Cluster is already stopped. Nothing to do.${NC}"
    exit 0
fi

# Confirm action
echo ""
echo -e "${YELLOW}This will stop the AKS cluster:${NC}"
echo "  Resource Group: $RESOURCE_GROUP"
echo "  Cluster Name: $AKS_CLUSTER_NAME"
echo ""
echo -e "${YELLOW}Note: Node pools will be stopped. Control plane is always free on Free tier.${NC}"
echo ""

# Ask for confirmation if not in automated mode
if [ "${AUTO_CONFIRM}" != "true" ]; then
    read -p "Do you want to continue? (yes/no): " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        echo -e "${RED}Operation cancelled${NC}"
        exit 1
    fi
fi

# Stop the cluster
echo ""
echo -e "${YELLOW}Stopping AKS cluster...${NC}"
echo "This may take 5-10 minutes..."

START_TIME=$(date +%s)

if az aks stop --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" --no-wait; then
    echo -e "${GREEN}Stop command sent successfully${NC}"

    # Wait for cluster to stop
    echo -e "${YELLOW}Waiting for cluster to stop...${NC}"
    while true; do
        CURRENT_STATE=$(az aks show --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" --query powerState.code -o tsv)

        if [ "$CURRENT_STATE" = "Stopped" ]; then
            END_TIME=$(date +%s)
            DURATION=$((END_TIME - START_TIME))
            echo ""
            echo -e "${GREEN}========================================${NC}"
            echo -e "${GREEN}Cluster stopped successfully!${NC}"
            echo -e "${GREEN}========================================${NC}"
            echo ""
            echo "Duration: ${DURATION} seconds"
            echo ""
            echo -e "${YELLOW}Cost Savings:${NC}"
            echo "  - Node VMs are deallocated (no compute charges)"
            echo "  - Storage disks are retained (minimal storage charges)"
            echo "  - Control plane is free (Free tier)"
            echo ""
            echo -e "${YELLOW}To restart the cluster, run:${NC}"
            echo "  ./start-staging.sh"
            echo ""
            break
        fi

        echo -n "."
        sleep 10
    done
else
    echo -e "${RED}Failed to stop cluster${NC}"
    exit 1
fi

# ==============================================================================
# Stop PostgreSQL Flexible Server
# ==============================================================================
echo ""
echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Stopping PostgreSQL Flexible Server${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""

# Check PostgreSQL server state
echo -e "${YELLOW}Checking PostgreSQL server state...${NC}"
POSTGRES_STATE=$(az postgres flexible-server show --resource-group "$RESOURCE_GROUP" --name "$POSTGRES_SERVER_NAME" --query "state" -o tsv 2>/dev/null || echo "NotFound")

if [ "$POSTGRES_STATE" = "NotFound" ]; then
    echo -e "${YELLOW}PostgreSQL server not found. Skipping...${NC}"
elif [ "$POSTGRES_STATE" = "Stopped" ]; then
    echo -e "${GREEN}PostgreSQL server is already stopped.${NC}"
else
    echo -e "Current PostgreSQL state: ${GREEN}${POSTGRES_STATE}${NC}"
    echo -e "${YELLOW}Stopping PostgreSQL Flexible Server...${NC}"

    if az postgres flexible-server stop --resource-group "$RESOURCE_GROUP" --name "$POSTGRES_SERVER_NAME"; then
        echo -e "${GREEN}PostgreSQL server stopped successfully!${NC}"
    else
        echo -e "${RED}Failed to stop PostgreSQL server${NC}"
        echo -e "${YELLOW}You may need to stop it manually from Azure Portal${NC}"
    fi
fi

# Show cost savings estimate
echo ""
echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Estimated savings while stopped:${NC}"
echo -e "${YELLOW}========================================${NC}"
echo "  - AKS Node VMs (2x Standard_B2ats_v2): ~\$30-40/month"
echo "  - PostgreSQL Flexible Server: ~\$25-50/month (depends on SKU)"
echo "  - Total potential savings: ~\$55-90/month"
echo ""
echo "  - Stop overnight (12h/day): ~\$27-45/month savings"
echo "  - Stop weekends + nights: ~\$40-65/month savings"
echo ""
echo -e "${YELLOW}To restart the environment, run:${NC}"
echo "  ./start-staging.sh"
echo ""
echo -e "${GREEN}Done!${NC}"
