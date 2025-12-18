#!/bin/bash
set -euo pipefail

# Redis Benchmark Script for NexusGames Platform
# Runs performance tests against Redis cluster

ENVIRONMENT="${1:-staging}"
NAMESPACE="data"
REQUESTS="${2:-10000}"
CLIENTS="${3:-50}"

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
    echo "Usage: $0 [staging|production] [requests] [clients]"
    exit 1
fi

log_info "Running Redis benchmark in $ENVIRONMENT environment"
log_info "Requests: $REQUESTS, Clients: $CLIENTS"

# Get pod name
if [[ "$ENVIRONMENT" == "production" ]]; then
    POD_PREFIX="prod-redis"
else
    POD_PREFIX="staging-redis"
fi

POD_NAME=$(kubectl get pods -n $NAMESPACE -l app=redis,environment="$ENVIRONMENT" -o jsonpath='{.items[0].metadata.name}')
if [[ -z "$POD_NAME" ]]; then
    log_error "No Redis pods found for environment: $ENVIRONMENT"
    exit 1
fi

log_info "Benchmarking pod: $POD_NAME"

# Prepare redis-benchmark command
if [[ "$ENVIRONMENT" == "production" ]]; then
    if ! kubectl get secret redis-secret -n $NAMESPACE &> /dev/null; then
        log_error "Redis secret not found"
        exit 1
    fi

    REDIS_PASSWORD=$(kubectl get secret redis-secret -n $NAMESPACE -o jsonpath='{.data.redis-password}' | base64 -d)
    BENCHMARK_CMD="redis-benchmark -h localhost -p 6379 -a $REDIS_PASSWORD -n $REQUESTS -c $CLIENTS -q"
else
    BENCHMARK_CMD="redis-benchmark -h localhost -p 6379 -n $REQUESTS -c $CLIENTS -q"
fi

# Warning for production
if [[ "$ENVIRONMENT" == "production" ]]; then
    log_warn "Benchmarking PRODUCTION Redis cluster!"
    log_warn "This may impact performance for active connections."
    read -p "Continue? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        log_info "Benchmark cancelled."
        exit 0
    fi
fi

# Run benchmark
log_info "Starting benchmark..."
echo "====================================="

kubectl exec -n $NAMESPACE "$POD_NAME" -- $BENCHMARK_CMD

echo "====================================="

# Get additional metrics
log_info "Fetching additional metrics..."

if [[ "$ENVIRONMENT" == "production" ]]; then
    AUTH_ARG="-a $REDIS_PASSWORD"
else
    AUTH_ARG=""
fi

# Memory usage
log_info "Memory usage:"
kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli $AUTH_ARG INFO memory | grep -E "used_memory_human|used_memory_peak_human|mem_fragmentation_ratio"

# Clients
log_info "Connected clients:"
kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli $AUTH_ARG INFO clients | grep connected_clients

# Stats
log_info "Stats:"
kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli $AUTH_ARG INFO stats | grep -E "total_commands_processed|instantaneous_ops_per_sec|total_connections_received"

# Keyspace
log_info "Keyspace:"
kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli $AUTH_ARG INFO keyspace

log_info "Benchmark complete!"
