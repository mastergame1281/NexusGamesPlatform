#!/bin/bash
set -euo pipefail

# Redis Validation Script for NexusGames Platform
# Validates Redis cluster health and configuration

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

log_success() {
    echo -e "${GREEN}[✓]${NC} $1"
}

log_fail() {
    echo -e "${RED}[✗]${NC} $1"
}

# Validate environment parameter
if [[ ! "$ENVIRONMENT" =~ ^(staging|production)$ ]]; then
    log_error "Invalid environment: $ENVIRONMENT"
    echo "Usage: $0 [staging|production]"
    exit 1
fi

log_info "Validating Redis deployment in $ENVIRONMENT environment"

# Initialize counters
CHECKS_PASSED=0
CHECKS_FAILED=0

run_check() {
    local description="$1"
    local command="$2"

    if eval "$command" &> /dev/null; then
        log_success "$description"
        ((CHECKS_PASSED++))
        return 0
    else
        log_fail "$description"
        ((CHECKS_FAILED++))
        return 1
    fi
}

# Get pod prefix based on environment
if [[ "$ENVIRONMENT" == "production" ]]; then
    POD_PREFIX="prod-redis"
    EXPECTED_REPLICAS=3
else
    POD_PREFIX="staging-redis"
    EXPECTED_REPLICAS=1
fi

# Check 1: Namespace exists
log_info "Check 1: Namespace existence"
run_check "Namespace '$NAMESPACE' exists" "kubectl get namespace $NAMESPACE"

# Check 2: StatefulSet exists
log_info "Check 2: StatefulSet"
run_check "StatefulSet '$POD_PREFIX' exists" "kubectl get statefulset $POD_PREFIX -n $NAMESPACE"

# Check 3: Correct number of replicas
log_info "Check 3: Replica count"
ACTUAL_REPLICAS=$(kubectl get statefulset $POD_PREFIX -n $NAMESPACE -o jsonpath='{.status.readyReplicas}' 2>/dev/null || echo "0")
if [[ "$ACTUAL_REPLICAS" == "$EXPECTED_REPLICAS" ]]; then
    log_success "Replica count matches expected ($EXPECTED_REPLICAS/$EXPECTED_REPLICAS)"
    ((CHECKS_PASSED++))
else
    log_fail "Replica count mismatch (expected: $EXPECTED_REPLICAS, actual: $ACTUAL_REPLICAS)"
    ((CHECKS_FAILED++))
fi

# Check 4: All pods are ready
log_info "Check 4: Pod readiness"
PODS=$(kubectl get pods -n $NAMESPACE -l app=redis,environment="$ENVIRONMENT" -o jsonpath='{.items[*].metadata.name}')
for POD in $PODS; do
    POD_READY=$(kubectl get pod "$POD" -n $NAMESPACE -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}')
    if [[ "$POD_READY" == "True" ]]; then
        log_success "Pod $POD is ready"
        ((CHECKS_PASSED++))
    else
        log_fail "Pod $POD is not ready"
        ((CHECKS_FAILED++))
    fi
done

# Check 5: PVCs are bound
log_info "Check 5: Persistent Volume Claims"
PVCS=$(kubectl get pvc -n $NAMESPACE -l app=redis -o jsonpath='{.items[*].metadata.name}')
for PVC in $PVCS; do
    PVC_STATUS=$(kubectl get pvc "$PVC" -n $NAMESPACE -o jsonpath='{.status.phase}')
    if [[ "$PVC_STATUS" == "Bound" ]]; then
        log_success "PVC $PVC is bound"
        ((CHECKS_PASSED++))
    else
        log_fail "PVC $PVC is $PVC_STATUS"
        ((CHECKS_FAILED++))
    fi
done

# Check 6: Services exist
log_info "Check 6: Services"
run_check "Client service exists" "kubectl get svc ${POD_PREFIX}-client -n $NAMESPACE"
run_check "Headless service exists" "kubectl get svc ${POD_PREFIX}-headless -n $NAMESPACE"

# Check 7: Service endpoints
log_info "Check 7: Service endpoints"
CLIENT_ENDPOINTS=$(kubectl get endpoints ${POD_PREFIX}-client -n $NAMESPACE -o jsonpath='{.subsets[*].addresses[*].ip}' | wc -w)
if [[ "$CLIENT_ENDPOINTS" -ge 1 ]]; then
    log_success "Client service has $CLIENT_ENDPOINTS endpoint(s)"
    ((CHECKS_PASSED++))
else
    log_fail "Client service has no endpoints"
    ((CHECKS_FAILED++))
fi

# Check 8: Redis connectivity
log_info "Check 8: Redis connectivity"
POD_NAME=$(kubectl get pods -n $NAMESPACE -l app=redis,environment="$ENVIRONMENT" -o jsonpath='{.items[0].metadata.name}')

if [[ "$ENVIRONMENT" == "production" ]]; then
    if kubectl get secret redis-secret -n $NAMESPACE &> /dev/null; then
        REDIS_PASSWORD=$(kubectl get secret redis-secret -n $NAMESPACE -o jsonpath='{.data.redis-password}' | base64 -d)
        if kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli -a "$REDIS_PASSWORD" ping 2>/dev/null | grep -q PONG; then
            log_success "Redis responds to PING (authenticated)"
            ((CHECKS_PASSED++))
        else
            log_fail "Redis does not respond to PING"
            ((CHECKS_FAILED++))
        fi
    else
        log_fail "Redis secret not found"
        ((CHECKS_FAILED++))
    fi
else
    if kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli ping 2>/dev/null | grep -q PONG; then
        log_success "Redis responds to PING"
        ((CHECKS_PASSED++))
    else
        log_fail "Redis does not respond to PING"
        ((CHECKS_FAILED++))
    fi
fi

# Check 9: Prometheus metrics
log_info "Check 9: Prometheus metrics"
if kubectl exec -n $NAMESPACE "$POD_NAME" -c redis-exporter -- wget -qO- http://localhost:9121/metrics 2>/dev/null | grep -q redis_up; then
    log_success "Prometheus metrics available"
    ((CHECKS_PASSED++))
else
    log_fail "Prometheus metrics not available"
    ((CHECKS_FAILED++))
fi

# Check 10: PodDisruptionBudget
log_info "Check 10: PodDisruptionBudget"
run_check "PodDisruptionBudget exists" "kubectl get pdb ${POD_PREFIX}-pdb -n $NAMESPACE"

# Check 11: NetworkPolicy
log_info "Check 11: NetworkPolicy"
run_check "NetworkPolicy exists" "kubectl get networkpolicy ${POD_PREFIX}-network-policy -n $NAMESPACE"

# Production-specific checks
if [[ "$ENVIRONMENT" == "production" ]]; then
    log_info "Production-specific checks:"

    # Check 12: Replication status
    log_info "Check 12: Replication status"
    REPLICATION_INFO=$(kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli -a "$REDIS_PASSWORD" INFO replication 2>/dev/null)
    CONNECTED_SLAVES=$(echo "$REPLICATION_INFO" | grep connected_slaves | cut -d: -f2 | tr -d '\r')

    if [[ "$CONNECTED_SLAVES" -ge 2 ]]; then
        log_success "Redis has $CONNECTED_SLAVES connected replicas"
        ((CHECKS_PASSED++))
    else
        log_warn "Redis has only $CONNECTED_SLAVES connected replicas (expected 2)"
        ((CHECKS_FAILED++))
    fi

    # Check 13: Persistence
    log_info "Check 13: Persistence configuration"
    AOF_ENABLED=$(kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli -a "$REDIS_PASSWORD" CONFIG GET appendonly 2>/dev/null | tail -1 | tr -d '\r')
    if [[ "$AOF_ENABLED" == "yes" ]]; then
        log_success "AOF persistence enabled"
        ((CHECKS_PASSED++))
    else
        log_fail "AOF persistence disabled"
        ((CHECKS_FAILED++))
    fi

    # Check 14: Memory configuration
    log_info "Check 14: Memory configuration"
    MAXMEMORY=$(kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli -a "$REDIS_PASSWORD" CONFIG GET maxmemory 2>/dev/null | tail -1 | tr -d '\r')
    if [[ "$MAXMEMORY" -gt 0 ]]; then
        MAXMEMORY_MB=$((MAXMEMORY / 1024 / 1024))
        log_success "Max memory configured: ${MAXMEMORY_MB}MB"
        ((CHECKS_PASSED++))
    else
        log_warn "Max memory not configured"
        ((CHECKS_FAILED++))
    fi

    # Check 15: Security - password required
    log_info "Check 15: Security - password protection"
    if kubectl exec -n $NAMESPACE "$POD_NAME" -- redis-cli ping 2>&1 | grep -q "NOAUTH"; then
        log_success "Password authentication required"
        ((CHECKS_PASSED++))
    else
        log_warn "Password authentication may not be enforced"
        ((CHECKS_FAILED++))
    fi
fi

# Summary
echo ""
log_info "====================================="
log_info "Validation Summary"
log_info "====================================="
log_info "Environment: $ENVIRONMENT"
log_info "Namespace: $NAMESPACE"
log_info "Checks passed: $CHECKS_PASSED"
log_info "Checks failed: $CHECKS_FAILED"

if [[ $CHECKS_FAILED -eq 0 ]]; then
    log_success "All checks passed!"
    log_info "====================================="
    exit 0
else
    log_error "Some checks failed!"
    log_info "====================================="
    log_info "Troubleshooting commands:"
    log_info "  kubectl get pods -n $NAMESPACE -l app=redis"
    log_info "  kubectl describe pod $POD_NAME -n $NAMESPACE"
    log_info "  kubectl logs $POD_NAME -n $NAMESPACE -c redis"
    log_info "  kubectl get events -n $NAMESPACE --sort-by='.lastTimestamp'"
    exit 1
fi
