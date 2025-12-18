#!/bin/bash
# Cleanup Kafka deployment
# Usage: ./cleanup-kafka.sh [--delete-pvcs] [--environment staging|production]

set -euo pipefail

NAMESPACE="kafka"
DELETE_PVCS=false
ENVIRONMENT="${ENVIRONMENT:-staging}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

echo_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

echo_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Parse arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --delete-pvcs)
            DELETE_PVCS=true
            shift
            ;;
        --environment)
            ENVIRONMENT="$2"
            shift 2
            ;;
        *)
            echo_error "Unknown option: $1"
            echo "Usage: $0 [--delete-pvcs] [--environment staging|production]"
            exit 1
            ;;
    esac
done

echo_warn "========================================="
echo_warn "Kafka Cleanup"
echo_warn "========================================="
echo_warn "Environment: ${ENVIRONMENT}"
echo_warn "Delete PVCs: ${DELETE_PVCS}"
echo ""

# Confirmation
read -p "Are you sure you want to delete Kafka resources? (yes/no): " -r
echo
if [[ ! $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
    echo_info "Cleanup cancelled"
    exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
KAFKA_OVERLAY="${REPO_ROOT}/infrastructure/k8s/overlays/${ENVIRONMENT}/kafka"

# Check if overlay exists
if [[ ! -d "$KAFKA_OVERLAY" ]]; then
    echo_error "Kafka overlay not found: $KAFKA_OVERLAY"
    exit 1
fi

# Delete Kafka cluster first (to allow graceful shutdown)
echo_info "Deleting Kafka cluster..."
kubectl delete kafka nexusgames-kafka -n $NAMESPACE --wait=true 2>/dev/null || echo_warn "Kafka cluster not found or already deleted"

# Wait for pods to terminate
echo_info "Waiting for Kafka pods to terminate..."
kubectl wait --for=delete pod -l strimzi.io/cluster=nexusgames-kafka -n $NAMESPACE --timeout=300s 2>/dev/null || true

# Delete all resources via Kustomize
echo_info "Deleting Kafka resources..."
kubectl delete -k "$KAFKA_OVERLAY" --wait=true 2>/dev/null || echo_warn "Some resources may not exist"

# Delete PVCs if requested
if [[ "$DELETE_PVCS" == "true" ]]; then
    echo_warn "Deleting Persistent Volume Claims (DATA WILL BE LOST)..."
    read -p "Are you ABSOLUTELY sure you want to delete all data? (yes/no): " -r
    echo
    if [[ $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
        kubectl delete pvc -n $NAMESPACE -l strimzi.io/cluster=nexusgames-kafka --wait=true 2>/dev/null || echo_warn "No PVCs found"
        echo_info "PVCs deleted"
    else
        echo_info "PVC deletion skipped"
    fi
else
    echo_info "PVCs retained (use --delete-pvcs to delete)"
    echo_info "Existing PVCs:"
    kubectl get pvc -n $NAMESPACE -l strimzi.io/cluster=nexusgames-kafka 2>/dev/null || echo "No PVCs found"
fi

# Delete namespace if empty
POD_COUNT=$(kubectl get pods -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
if [[ "$POD_COUNT" -eq 0 ]]; then
    echo_info "Namespace is empty, deleting namespace..."
    kubectl delete namespace $NAMESPACE --wait=true 2>/dev/null || echo_warn "Namespace not deleted (may contain other resources)"
else
    echo_warn "Namespace still contains $POD_COUNT pods, not deleting namespace"
fi

echo ""
echo_info "========================================="
echo_info "Cleanup Complete"
echo_info "========================================="
echo ""

if [[ "$DELETE_PVCS" == "false" ]]; then
    echo_warn "PVCs were retained. To completely remove all data:"
    echo "kubectl delete pvc -n $NAMESPACE -l strimzi.io/cluster=nexusgames-kafka"
fi

echo_info "To redeploy Kafka:"
echo "kubectl apply -k ${KAFKA_OVERLAY}"
echo ""
