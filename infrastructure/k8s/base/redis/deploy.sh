#!/bin/bash
set -euo pipefail

# Redis Deployment Script for NexusGames Platform
# Supports staging and production environments

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENVIRONMENT="${1:-staging}"
NAMESPACE="data"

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

# Validate environment parameter
if [[ ! "$ENVIRONMENT" =~ ^(staging|production)$ ]]; then
    log_error "Invalid environment: $ENVIRONMENT"
    echo "Usage: $0 [staging|production]"
    exit 1
fi

log_info "Deploying Redis to $ENVIRONMENT environment"

# Check prerequisites
log_info "Checking prerequisites..."

if ! command -v kubectl &> /dev/null; then
    log_error "kubectl not found. Please install kubectl."
    exit 1
fi

if ! command -v kustomize &> /dev/null; then
    log_warn "kustomize not found. Using kubectl apply -k (built-in kustomize)"
fi

# Check cluster connectivity
if ! kubectl cluster-info &> /dev/null; then
    log_error "Cannot connect to Kubernetes cluster. Check your kubeconfig."
    exit 1
fi

# Display cluster context
CURRENT_CONTEXT=$(kubectl config current-context)
log_info "Current cluster context: $CURRENT_CONTEXT"
read -p "Deploy to this cluster? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    log_info "Deployment cancelled."
    exit 0
fi

# Create namespace if it doesn't exist
log_info "Creating namespace '$NAMESPACE' if not exists..."
kubectl create namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -

# Production-specific checks
if [[ "$ENVIRONMENT" == "production" ]]; then
    log_warn "Deploying to PRODUCTION environment!"

    # Check for Redis password secret
    if ! kubectl get secret redis-secret -n "$NAMESPACE" &> /dev/null; then
        log_error "Redis secret 'redis-secret' not found in namespace '$NAMESPACE'"
        log_info "Create the secret with: kubectl create secret generic redis-secret --from-literal=redis-password='your-secure-password' -n $NAMESPACE"

        read -p "Create secret with default password? (NOT RECOMMENDED FOR PRODUCTION) (y/N) " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            REDIS_PASSWORD=$(openssl rand -base64 32)
            kubectl create secret generic redis-secret \
                --from-literal=redis-password="$REDIS_PASSWORD" \
                -n "$NAMESPACE"
            log_info "Secret created with random password: $REDIS_PASSWORD"
            log_warn "SAVE THIS PASSWORD! It will not be shown again."
        else
            log_error "Cannot proceed without Redis secret. Exiting."
            exit 1
        fi
    else
        log_info "Redis secret found."
    fi

    # Check storage class
    if ! kubectl get storageclass managed-premium &> /dev/null; then
        log_error "Storage class 'managed-premium' not found."
        log_info "Available storage classes:"
        kubectl get storageclass
        exit 1
    fi
fi

# Validate manifests
log_info "Validating manifests..."
OVERLAY_DIR="$SCRIPT_DIR/../../overlays/$ENVIRONMENT/redis"

if [[ ! -d "$OVERLAY_DIR" ]]; then
    log_error "Overlay directory not found: $OVERLAY_DIR"
    exit 1
fi

# Dry-run to validate
log_info "Running dry-run validation..."
if ! kubectl apply -k "$OVERLAY_DIR" --dry-run=server; then
    log_error "Manifest validation failed. Please fix errors above."
    exit 1
fi

log_info "Validation successful!"

# Deploy Redis
log_info "Deploying Redis cluster..."
kubectl apply -k "$OVERLAY_DIR"

# Wait for StatefulSet rollout
log_info "Waiting for Redis StatefulSet to be ready..."
STATEFULSET_NAME="${ENVIRONMENT}-redis"
if [[ "$ENVIRONMENT" == "staging" ]]; then
    STATEFULSET_NAME="staging-redis"
elif [[ "$ENVIRONMENT" == "production" ]]; then
    STATEFULSET_NAME="prod-redis"
fi

kubectl wait --for=condition=ready pod -l app=redis,environment="$ENVIRONMENT" -n "$NAMESPACE" --timeout=300s || {
    log_error "Redis pods failed to become ready within 5 minutes"
    log_info "Checking pod status..."
    kubectl get pods -n "$NAMESPACE" -l app=redis
    log_info "Recent events:"
    kubectl get events -n "$NAMESPACE" --sort-by='.lastTimestamp' | tail -20
    exit 1
}

# Verify deployment
log_info "Verifying deployment..."

# Check pods
log_info "Redis pods:"
kubectl get pods -n "$NAMESPACE" -l app=redis,environment="$ENVIRONMENT"

# Check services
log_info "Redis services:"
kubectl get svc -n "$NAMESPACE" -l app=redis

# Check PVCs
log_info "Persistent Volume Claims:"
kubectl get pvc -n "$NAMESPACE" -l app=redis

# Test Redis connectivity
log_info "Testing Redis connectivity..."
POD_NAME=$(kubectl get pods -n "$NAMESPACE" -l app=redis,environment="$ENVIRONMENT" -o jsonpath='{.items[0].metadata.name}')

if [[ "$ENVIRONMENT" == "production" ]]; then
    REDIS_PASSWORD=$(kubectl get secret redis-secret -n "$NAMESPACE" -o jsonpath='{.data.redis-password}' | base64 -d)
    if kubectl exec -n "$NAMESPACE" "$POD_NAME" -- redis-cli -a "$REDIS_PASSWORD" ping | grep -q PONG; then
        log_info "Redis is responding to PING"
    else
        log_error "Redis is not responding"
        exit 1
    fi

    # Check replication
    log_info "Checking Redis replication status..."
    kubectl exec -n "$NAMESPACE" "$POD_NAME" -- redis-cli -a "$REDIS_PASSWORD" INFO replication
else
    if kubectl exec -n "$NAMESPACE" "$POD_NAME" -- redis-cli ping | grep -q PONG; then
        log_info "Redis is responding to PING"
    else
        log_error "Redis is not responding"
        exit 1
    fi
fi

# Display connection information
log_info "====================================="
log_info "Redis Deployment Complete!"
log_info "====================================="
log_info "Environment: $ENVIRONMENT"
log_info "Namespace: $NAMESPACE"

if [[ "$ENVIRONMENT" == "production" ]]; then
    log_info "Service: prod-redis-client.$NAMESPACE.svc.cluster.local:6379"
    log_info "Headless: prod-redis-headless.$NAMESPACE.svc.cluster.local:6379"
    log_info "Authentication: Required (use redis-secret)"
else
    log_info "Service: staging-redis-client.$NAMESPACE.svc.cluster.local:6379"
    log_info "Headless: staging-redis-headless.$NAMESPACE.svc.cluster.local:6379"
    log_info "Authentication: Not required"
fi

log_info "====================================="
log_info "Monitoring:"
log_info "  - Prometheus metrics: port 9121"
log_info "  - View logs: kubectl logs -n $NAMESPACE -l app=redis -c redis"
log_info "  - Port forward: kubectl port-forward -n $NAMESPACE $POD_NAME 6379:6379"
log_info "====================================="

exit 0
