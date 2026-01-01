#!/bin/bash
# ==============================================================================
# Start Staging Environment Script
# ==============================================================================
# Starts PostgreSQL database AND AKS cluster after they have been stopped
# Run this script at start of day or when resuming testing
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
echo -e "${YELLOW}Starting NexusGames Staging Environment${NC}"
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

# ==============================================================================
# Start PostgreSQL Flexible Server First (services depend on it)
# ==============================================================================
echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Starting PostgreSQL Flexible Server${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""

POSTGRES_STATE=$(az postgres flexible-server show --resource-group "$RESOURCE_GROUP" --name "$POSTGRES_SERVER_NAME" --query "state" -o tsv 2>/dev/null || echo "NotFound")

if [ "$POSTGRES_STATE" = "NotFound" ]; then
    echo -e "${YELLOW}PostgreSQL server not found. Skipping...${NC}"
elif [ "$POSTGRES_STATE" = "Ready" ]; then
    echo -e "${GREEN}PostgreSQL server is already running.${NC}"
else
    echo -e "Current PostgreSQL state: ${YELLOW}${POSTGRES_STATE}${NC}"
    echo -e "${YELLOW}Starting PostgreSQL Flexible Server...${NC}"
    echo "This may take 2-5 minutes..."

    if az postgres flexible-server start --resource-group "$RESOURCE_GROUP" --name "$POSTGRES_SERVER_NAME"; then
        echo -e "${GREEN}PostgreSQL server started successfully!${NC}"
    else
        echo -e "${RED}Failed to start PostgreSQL server${NC}"
        echo -e "${YELLOW}Continuing with AKS startup...${NC}"
    fi
fi

echo ""
echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Starting AKS Cluster${NC}"
echo -e "${YELLOW}========================================${NC}"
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

# Check if already running
if [ "$CLUSTER_STATE" = "Running" ]; then
    echo -e "${GREEN}Cluster is already running. Nothing to do.${NC}"
    echo ""
    echo -e "${YELLOW}Quick commands:${NC}"
    echo "  Get credentials: az aks get-credentials --resource-group $RESOURCE_GROUP --name $AKS_CLUSTER_NAME"
    echo "  Check nodes: kubectl get nodes"
    echo "  Check pods: kubectl get pods --all-namespaces"
    exit 0
fi

# Confirm action
echo ""
echo -e "${YELLOW}This will start the AKS cluster:${NC}"
echo "  Resource Group: $RESOURCE_GROUP"
echo "  Cluster Name: $AKS_CLUSTER_NAME"
echo ""

# Ask for confirmation if not in automated mode
if [ "${AUTO_CONFIRM}" != "true" ]; then
    read -p "Do you want to continue? (yes/no): " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        echo -e "${RED}Operation cancelled${NC}"
        exit 1
    fi
fi

# Start the cluster
echo ""
echo -e "${YELLOW}Starting AKS cluster...${NC}"
echo "This may take 5-10 minutes..."

START_TIME=$(date +%s)

if az aks start --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" --no-wait; then
    echo -e "${GREEN}Start command sent successfully${NC}"

    # Wait for cluster to start
    echo -e "${YELLOW}Waiting for cluster to start...${NC}"
    while true; do
        CURRENT_STATE=$(az aks show --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" --query powerState.code -o tsv)

        if [ "$CURRENT_STATE" = "Running" ]; then
            END_TIME=$(date +%s)
            DURATION=$((END_TIME - START_TIME))
            echo ""
            echo -e "${GREEN}========================================${NC}"
            echo -e "${GREEN}Cluster started successfully!${NC}"
            echo -e "${GREEN}========================================${NC}"
            echo ""
            echo "Duration: ${DURATION} seconds"
            break
        fi

        echo -n "."
        sleep 10
    done
else
    echo -e "${RED}Failed to start cluster${NC}"
    exit 1
fi

# Wait for nodes to be ready
echo ""
echo -e "${YELLOW}Waiting for nodes to be ready...${NC}"

# Get credentials first
az aks get-credentials --resource-group "$RESOURCE_GROUP" --name "$AKS_CLUSTER_NAME" --overwrite-existing &> /dev/null

# Check if kubectl is available
if command -v kubectl &> /dev/null; then
    WAIT_COUNT=0
    MAX_WAIT=60

    while [ $WAIT_COUNT -lt $MAX_WAIT ]; do
        READY_NODES=$(kubectl get nodes --no-headers 2>/dev/null | grep " Ready " | wc -l || echo "0")
        TOTAL_NODES=$(kubectl get nodes --no-headers 2>/dev/null | wc -l || echo "0")

        if [ "$READY_NODES" -gt 0 ] && [ "$READY_NODES" -eq "$TOTAL_NODES" ]; then
            echo -e "${GREEN}All nodes are ready! ($READY_NODES/$TOTAL_NODES)${NC}"
            break
        fi

        echo -n "."
        sleep 5
        WAIT_COUNT=$((WAIT_COUNT + 1))
    done

    if [ $WAIT_COUNT -ge $MAX_WAIT ]; then
        echo -e "${YELLOW}Warning: Timeout waiting for nodes. Check manually.${NC}"
    fi

    # Show cluster status
    echo ""
    echo -e "${YELLOW}Cluster status:${NC}"
    kubectl get nodes
    echo ""

    # Show system pods status
    echo -e "${YELLOW}System pods status:${NC}"
    kubectl get pods -n kube-system
    echo ""
else
    echo -e "${YELLOW}kubectl not found. Install kubectl to check node status.${NC}"
fi

# Show next steps
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Cluster is ready for use!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo ""
echo "1. Get cluster credentials (if not already configured):"
echo "   ${GREEN}az aks get-credentials --resource-group $RESOURCE_GROUP --name $AKS_CLUSTER_NAME${NC}"
echo ""
echo "2. Verify cluster access:"
echo "   ${GREEN}kubectl get nodes${NC}"
echo "   ${GREEN}kubectl get pods --all-namespaces${NC}"
echo ""
echo "3. Deploy applications:"
echo "   ${GREEN}kubectl apply -f your-manifests/${NC}"
echo ""
echo "4. Stop cluster when done to save costs:"
echo "   ${GREEN}./stop-staging.sh${NC}"
echo ""
echo -e "${YELLOW}Cost reminder:${NC}"
echo "  Remember to stop the cluster when not in use to minimize costs!"
echo ""
echo -e "${GREEN}Done!${NC}"
