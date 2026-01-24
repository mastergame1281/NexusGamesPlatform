#!/bin/bash
# ==================================================
# Setup kubeconfig for LKE cluster
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}Setting up kubeconfig for NexusGames LKE cluster...${NC}"

# Check if terraform is available
if ! command -v terraform &> /dev/null; then
    echo -e "${RED}Error: terraform is not installed${NC}"
    exit 1
fi

# Check if kubectl is available
if ! command -v kubectl &> /dev/null; then
    echo -e "${RED}Error: kubectl is not installed${NC}"
    exit 1
fi

# Get kubeconfig from terraform output
echo -e "${YELLOW}Fetching kubeconfig from Terraform state...${NC}"

KUBECONFIG_B64=$(terraform output -raw lke_kubeconfig 2>/dev/null)

if [ -z "$KUBECONFIG_B64" ]; then
    echo -e "${RED}Error: Could not retrieve kubeconfig. Is the LKE cluster provisioned?${NC}"
    exit 1
fi

# Decode and save kubeconfig
KUBECONFIG_DIR="$HOME/.kube"
KUBECONFIG_FILE="$KUBECONFIG_DIR/nexusgames-linode-prod"

mkdir -p "$KUBECONFIG_DIR"

echo "$KUBECONFIG_B64" | base64 -d > "$KUBECONFIG_FILE"

chmod 600 "$KUBECONFIG_FILE"

echo -e "${GREEN}Kubeconfig saved to: $KUBECONFIG_FILE${NC}"

# Test connection
echo -e "${YELLOW}Testing connection to cluster...${NC}"

export KUBECONFIG="$KUBECONFIG_FILE"

if kubectl cluster-info &> /dev/null; then
    echo -e "${GREEN}Successfully connected to LKE cluster!${NC}"
    kubectl get nodes
else
    echo -e "${RED}Error: Could not connect to cluster${NC}"
    exit 1
fi

echo ""
echo -e "${GREEN}Setup complete!${NC}"
echo ""
echo "To use this kubeconfig:"
echo "  export KUBECONFIG=$KUBECONFIG_FILE"
echo ""
echo "Or merge with existing config:"
echo "  export KUBECONFIG=\$HOME/.kube/config:$KUBECONFIG_FILE"
echo "  kubectl config view --flatten > \$HOME/.kube/config.merged"
echo "  mv \$HOME/.kube/config.merged \$HOME/.kube/config"
