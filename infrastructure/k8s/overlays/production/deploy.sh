#!/bin/bash
set -euo pipefail

# Production Deployment Script for NexusGames Platform
# Implements safe deployment practices with pre-flight checks and rollback capability

NAMESPACE="nexusgames-production"
OVERLAY_PATH="infrastructure/k8s/overlays/production"
BACKUP_DIR="./backup-$(date +%Y%m%d-%H%M%S)"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Pre-flight checks
preflight_checks() {
    log_info "Running pre-flight checks..."

    # Check if kubectl is available
    if ! command -v kubectl &> /dev/null; then
        log_error "kubectl is not installed"
        exit 1
    fi

    # Check if kustomize is available
    if ! command -v kustomize &> /dev/null; then
        log_warn "kustomize not found, using kubectl kustomize"
    fi

    # Check cluster connectivity
    if ! kubectl cluster-info &> /dev/null; then
        log_error "Cannot connect to Kubernetes cluster"
        exit 1
    fi

    # Verify correct cluster context
    CURRENT_CONTEXT=$(kubectl config current-context)
    log_info "Current context: $CURRENT_CONTEXT"

    read -p "Is this the correct production cluster? (yes/no): " confirm
    if [ "$confirm" != "yes" ]; then
        log_error "Deployment cancelled"
        exit 1
    fi

    # Check if namespace exists
    if kubectl get namespace "$NAMESPACE" &> /dev/null; then
        log_warn "Namespace $NAMESPACE already exists"
    else
        log_info "Namespace $NAMESPACE will be created"
    fi

    # Verify External Secrets Operator is installed
    if ! kubectl get crd externalsecrets.external-secrets.io &> /dev/null; then
        log_error "External Secrets Operator not installed"
        exit 1
    fi

    # Check metrics server
    if ! kubectl top nodes &> /dev/null; then
        log_warn "Metrics server not available - HPA may not work"
    fi

    log_info "Pre-flight checks passed"
}

# Backup current deployment
backup_current_state() {
    log_info "Backing up current deployment state..."
    mkdir -p "$BACKUP_DIR"

    if kubectl get namespace "$NAMESPACE" &> /dev/null; then
        kubectl get all -n "$NAMESPACE" -o yaml > "$BACKUP_DIR/all-resources.yaml"
        kubectl get configmap -n "$NAMESPACE" -o yaml > "$BACKUP_DIR/configmaps.yaml"
        kubectl get secret -n "$NAMESPACE" -o yaml > "$BACKUP_DIR/secrets.yaml"
        kubectl get hpa -n "$NAMESPACE" -o yaml > "$BACKUP_DIR/hpa.yaml"
        kubectl get pdb -n "$NAMESPACE" -o yaml > "$BACKUP_DIR/pdb.yaml"
        kubectl get networkpolicy -n "$NAMESPACE" -o yaml > "$BACKUP_DIR/networkpolicies.yaml"

        log_info "Backup saved to $BACKUP_DIR"
    else
        log_info "No existing deployment to backup"
    fi
}

# Validate manifests
validate_manifests() {
    log_info "Validating manifests..."

    # Build with kustomize
    if ! kubectl kustomize "$OVERLAY_PATH" > /tmp/production-manifests.yaml; then
        log_error "Failed to build kustomize manifests"
        exit 1
    fi

    # Client-side validation
    if ! kubectl apply -f /tmp/production-manifests.yaml --dry-run=client &> /dev/null; then
        log_error "Client-side validation failed"
        exit 1
    fi

    # Server-side validation
    if ! kubectl apply -f /tmp/production-manifests.yaml --dry-run=server &> /dev/null; then
        log_error "Server-side validation failed"
        exit 1
    fi

    log_info "Manifest validation passed"
}

# Deploy to production
deploy() {
    log_info "Deploying to production..."

    # Apply with kustomize
    kubectl apply -k "$OVERLAY_PATH"

    log_info "Deployment initiated"
}

# Wait for rollout
wait_for_rollout() {
    log_info "Waiting for deployments to roll out..."

    # Get all deployments in namespace
    DEPLOYMENTS=$(kubectl get deployment -n "$NAMESPACE" -o jsonpath='{.items[*].metadata.name}')

    for deployment in $DEPLOYMENTS; do
        log_info "Waiting for $deployment..."
        if ! kubectl rollout status deployment/"$deployment" -n "$NAMESPACE" --timeout=10m; then
            log_error "Deployment $deployment failed to roll out"
            return 1
        fi
    done

    log_info "All deployments rolled out successfully"
    return 0
}

# Verify deployment
verify_deployment() {
    log_info "Verifying deployment..."

    # Check pod status
    PENDING_PODS=$(kubectl get pods -n "$NAMESPACE" --field-selector=status.phase!=Running,status.phase!=Succeeded -o json | jq '.items | length')
    if [ "$PENDING_PODS" -gt 0 ]; then
        log_warn "$PENDING_PODS pods are not running"
        kubectl get pods -n "$NAMESPACE" --field-selector=status.phase!=Running,status.phase!=Succeeded
    fi

    # Check HPA status
    log_info "HPA Status:"
    kubectl get hpa -n "$NAMESPACE"

    # Check PDB status
    log_info "PDB Status:"
    kubectl get pdb -n "$NAMESPACE"

    # Check External Secrets
    log_info "External Secrets Status:"
    kubectl get externalsecrets -n "$NAMESPACE"

    # Health check endpoints
    log_info "Checking health endpoints..."
    SERVICES=("gammatrix-core" "auth-service" "money-matrix")
    for service in "${SERVICES[@]}"; do
        POD=$(kubectl get pod -n "$NAMESPACE" -l app="$service" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
        if [ -n "$POD" ]; then
            if kubectl exec -n "$NAMESPACE" "$POD" -- curl -sf http://localhost:3000/health > /dev/null 2>&1; then
                log_info "$service health check: OK"
            else
                log_warn "$service health check: FAILED"
            fi
        fi
    done
}

# Rollback deployment
rollback() {
    log_error "Rolling back deployment..."

    if [ -d "$BACKUP_DIR" ]; then
        kubectl apply -f "$BACKUP_DIR/all-resources.yaml"
        log_info "Rollback completed"
    else
        log_error "No backup found for rollback"
        log_info "Attempting automatic rollback..."

        DEPLOYMENTS=$(kubectl get deployment -n "$NAMESPACE" -o jsonpath='{.items[*].metadata.name}')
        for deployment in $DEPLOYMENTS; do
            kubectl rollout undo deployment/"$deployment" -n "$NAMESPACE"
        done
    fi
}

# Smoke tests
smoke_tests() {
    log_info "Running smoke tests..."

    # Test 1: All pods are running
    TOTAL_PODS=$(kubectl get pods -n "$NAMESPACE" --no-headers | wc -l)
    RUNNING_PODS=$(kubectl get pods -n "$NAMESPACE" --field-selector=status.phase=Running --no-headers | wc -l)

    if [ "$TOTAL_PODS" -eq "$RUNNING_PODS" ]; then
        log_info "✓ All pods are running ($RUNNING_PODS/$TOTAL_PODS)"
    else
        log_error "✗ Not all pods are running ($RUNNING_PODS/$TOTAL_PODS)"
        return 1
    fi

    # Test 2: HPA is configured
    HPA_COUNT=$(kubectl get hpa -n "$NAMESPACE" --no-headers | wc -l)
    if [ "$HPA_COUNT" -gt 0 ]; then
        log_info "✓ HPA configured ($HPA_COUNT autoscalers)"
    else
        log_error "✗ No HPA configured"
        return 1
    fi

    # Test 3: Network policies exist
    NP_COUNT=$(kubectl get networkpolicy -n "$NAMESPACE" --no-headers | wc -l)
    if [ "$NP_COUNT" -gt 0 ]; then
        log_info "✓ Network policies configured ($NP_COUNT policies)"
    else
        log_error "✗ No network policies configured"
        return 1
    fi

    # Test 4: External Secrets are synced
    EXTERNAL_SECRETS=$(kubectl get externalsecrets -n "$NAMESPACE" -o json | jq -r '.items[] | select(.status.conditions[] | select(.type=="Ready" and .status=="True")) | .metadata.name')
    TOTAL_ES=$(kubectl get externalsecrets -n "$NAMESPACE" --no-headers | wc -l)
    SYNCED_ES=$(echo "$EXTERNAL_SECRETS" | wc -l)

    if [ "$TOTAL_ES" -eq "$SYNCED_ES" ]; then
        log_info "✓ All External Secrets synced ($SYNCED_ES/$TOTAL_ES)"
    else
        log_error "✗ Not all External Secrets synced ($SYNCED_ES/$TOTAL_ES)"
        return 1
    fi

    log_info "All smoke tests passed"
    return 0
}

# Main deployment flow
main() {
    log_info "Starting production deployment..."
    log_info "Target: $NAMESPACE"
    log_info "Overlay: $OVERLAY_PATH"
    echo ""

    # Confirmation
    read -p "Proceed with production deployment? (yes/no): " confirm
    if [ "$confirm" != "yes" ]; then
        log_error "Deployment cancelled by user"
        exit 1
    fi

    # Execute deployment steps
    preflight_checks
    backup_current_state
    validate_manifests
    deploy

    # Wait for rollout
    if ! wait_for_rollout; then
        log_error "Rollout failed"
        read -p "Rollback deployment? (yes/no): " rollback_confirm
        if [ "$rollback_confirm" == "yes" ]; then
            rollback
        fi
        exit 1
    fi

    # Verify and test
    verify_deployment

    if smoke_tests; then
        log_info "==================================="
        log_info "Production deployment successful!"
        log_info "==================================="
        log_info "Backup location: $BACKUP_DIR"
    else
        log_error "Smoke tests failed"
        read -p "Rollback deployment? (yes/no): " rollback_confirm
        if [ "$rollback_confirm" == "yes" ]; then
            rollback
        fi
        exit 1
    fi
}

# Run main function
main "$@"
