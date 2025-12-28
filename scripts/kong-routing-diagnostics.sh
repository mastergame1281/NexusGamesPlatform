#!/bin/bash

##############################################################################
# Kong Routing Diagnostics Script
# Purpose: Diagnose Kong 404 routing issues
# Usage: ./scripts/kong-routing-diagnostics.sh [namespace] [environment]
##############################################################################

set -e

# Configuration
NAMESPACE="${1:-applications}"
ENVIRONMENT="${2:-staging}"
KONG_POD_LABEL="app=kong-gateway"
BONUS_ENGINE_LABEL="app=bonus-engine-nexusgames-service"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

##############################################################################
# Helper Functions
##############################################################################

print_header() {
    echo -e "${BLUE}=== $1 ===${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}! $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

##############################################################################
# Check Prerequisites
##############################################################################

check_prerequisites() {
    print_header "Checking Prerequisites"

    # Check kubectl
    if ! command -v kubectl &> /dev/null; then
        print_error "kubectl not found. Please install kubectl."
        exit 1
    fi
    print_success "kubectl found"

    # Check jq
    if ! command -v jq &> /dev/null; then
        print_warning "jq not found. Some diagnostics will be limited."
    else
        print_success "jq found"
    fi

    # Check namespace exists
    if ! kubectl get ns "$NAMESPACE" &> /dev/null; then
        print_error "Namespace '$NAMESPACE' not found"
        exit 1
    fi
    print_success "Namespace '$NAMESPACE' exists"
}

##############################################################################
# 1. Check Kong Pods
##############################################################################

check_kong_pods() {
    print_header "Kong Pod Status"

    KONG_PODS=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" --no-headers 2>/dev/null | awk '{print $1}' | wc -l)

    if [ "$KONG_PODS" -eq 0 ]; then
        print_error "No Kong pods found with label '$KONG_POD_LABEL'"
        return 1
    fi

    print_success "Found $KONG_PODS Kong pod(s)"

    # Check if all pods are running
    RUNNING=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" --no-headers 2>/dev/null | grep -c "Running" || true)

    if [ "$RUNNING" -ne "$KONG_PODS" ]; then
        print_error "Not all Kong pods are running ($RUNNING/$KONG_PODS)"
        kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL"
        return 1
    fi

    print_success "All Kong pods are running"

    # List Kong pods
    kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" --no-headers | awk '{print "  - " $1 " (" $3 ")"}'
}

##############################################################################
# 2. Check Bonus Engine Pods
##############################################################################

check_bonus_engine() {
    print_header "Bonus Engine Service Status"

    BONUS_PODS=$(kubectl get pods -n "$NAMESPACE" -l "$BONUS_ENGINE_LABEL" --no-headers 2>/dev/null | awk '{print $1}' | wc -l)

    if [ "$BONUS_PODS" -eq 0 ]; then
        print_error "No bonus-engine pods found with label '$BONUS_ENGINE_LABEL'"
        return 1
    fi

    print_success "Found $BONUS_PODS bonus-engine pod(s)"

    RUNNING=$(kubectl get pods -n "$NAMESPACE" -l "$BONUS_ENGINE_LABEL" --no-headers 2>/dev/null | grep -c "Running" || true)

    if [ "$RUNNING" -ne "$BONUS_PODS" ]; then
        print_error "Not all bonus-engine pods are running ($RUNNING/$BONUS_PODS)"
        kubectl get pods -n "$NAMESPACE" -l "$BONUS_ENGINE_LABEL"
        return 1
    fi

    print_success "All bonus-engine pods are running"
    kubectl get pods -n "$NAMESPACE" -l "$BONUS_ENGINE_LABEL" --no-headers | awk '{print "  - " $1 " (" $3 ")"}'
}

##############################################################################
# 3. Check Kong Routes via Admin API
##############################################################################

check_kong_routes() {
    print_header "Kong Routes Configuration"

    # Get first Kong pod
    KONG_POD=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)

    if [ -z "$KONG_POD" ]; then
        print_error "No Kong pod available for diagnostics"
        return 1
    fi

    print_info "Querying Kong Admin API from pod: $KONG_POD"

    # Check if Kong admin API is responding
    if ! kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- curl -s http://localhost:8001/status &>/dev/null; then
        print_error "Kong Admin API not responding"
        return 1
    fi

    print_success "Kong Admin API is responding"

    # Get routes related to bonus
    print_info "Bonus-related routes:"
    kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s http://localhost:8001/routes 2>/dev/null | \
        jq -r '.data[] | select(.name | contains("bonus")) | "\(.name): \(.paths | join(", "))"' || print_error "Failed to get routes"

    # Specifically check player-loyalty route
    print_info "Checking player-loyalty route specifically:"
    LOYALTY_ROUTE=$(kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s http://localhost:8001/routes/player-loyalty 2>/dev/null || echo "NOT_FOUND")

    if echo "$LOYALTY_ROUTE" | grep -q "NOT_FOUND" || echo "$LOYALTY_ROUTE" | grep -q "404"; then
        print_error "player-loyalty route not found!"
        return 1
    fi

    print_success "player-loyalty route exists"

    if command -v jq &> /dev/null; then
        echo "$LOYALTY_ROUTE" | jq '.name, .paths, .service.name' | sed 's/^/    /'
    fi

    # Check route ordering
    print_info "Route declaration order (bonus-related):"
    kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s http://localhost:8001/routes 2>/dev/null | \
        jq -r '.data[] | select(.name | contains("bonus") or .name | contains("loyalty") or .name | contains("gamification")) | .name' || print_error "Failed to get route order"
}

##############################################################################
# 4. Check Service Connectivity
##############################################################################

check_service_connectivity() {
    print_header "Service Connectivity"

    KONG_POD=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)

    if [ -z "$KONG_POD" ]; then
        print_error "No Kong pod available"
        return 1
    fi

    # Test bonus-engine service DNS resolution
    print_info "Testing bonus-engine service DNS resolution:"
    if kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        nslookup bonus-engine-nexusgames-service.applications.svc.cluster.local &>/dev/null; then
        print_success "DNS resolution successful"
    else
        print_error "DNS resolution failed for bonus-engine service"
        return 1
    fi

    # Test connectivity to bonus-engine service
    print_info "Testing connectivity to bonus-engine service:"
    if kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s -o /dev/null -w "%{http_code}" http://bonus-engine-nexusgames-service.applications.svc.cluster.local:3000/health; then
        print_success "Connectivity test successful"
    else
        print_error "Connectivity test failed"
    fi
}

##############################################################################
# 5. Test Routing Behavior
##############################################################################

test_routing_behavior() {
    print_header "Testing Routing Behavior"

    KONG_POD=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)

    if [ -z "$KONG_POD" ]; then
        print_error "No Kong pod available for testing"
        return 1
    fi

    print_info "Testing request routing from Kong pod:"

    # Test 1: /bonus/loyalty/tiers
    print_info "Test 1: GET /bonus/loyalty/tiers"
    RESPONSE=$(kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s -w "\n%{http_code}" http://localhost:8000/bonus/loyalty/tiers 2>&1 || echo "ERROR")

    HTTP_CODE=$(echo "$RESPONSE" | tail -1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_success "Status: $HTTP_CODE (Expected)"
    else
        print_error "Status: $HTTP_CODE (Expected 200)"
    fi

    # Test 2: /bonus (should match admin-bonus-api)
    print_info "Test 2: GET /bonus"
    RESPONSE=$(kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s -w "\n%{http_code}" http://localhost:8000/bonus 2>&1 || echo "ERROR")

    HTTP_CODE=$(echo "$RESPONSE" | tail -1)

    if [ "$HTTP_CODE" != "404" ]; then
        print_success "Status: $HTTP_CODE (Route matched)"
    else
        print_warning "Status: $HTTP_CODE (No matching route)"
    fi

    # Test 3: /bonus/templates
    print_info "Test 3: GET /bonus/templates"
    RESPONSE=$(kubectl exec -n "$NAMESPACE" "$KONG_POD" -c kong -- \
        curl -s -w "\n%{http_code}" http://localhost:8000/bonus/templates 2>&1 || echo "ERROR")

    HTTP_CODE=$(echo "$RESPONSE" | tail -1)

    if [ "$HTTP_CODE" != "404" ]; then
        print_success "Status: $HTTP_CODE (Route matched)"
    else
        print_warning "Status: $HTTP_CODE (No matching route)"
    fi
}

##############################################################################
# 6. Check Kong Logs
##############################################################################

check_kong_logs() {
    print_header "Kong Logs (Recent Errors)"

    KONG_POD=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)

    if [ -z "$KONG_POD" ]; then
        print_error "No Kong pod available"
        return 1
    fi

    print_info "Last 20 log lines from $KONG_POD:"
    kubectl logs -n "$NAMESPACE" "$KONG_POD" -c kong --tail=20 2>/dev/null | grep -iE "error|warning|route|bonus|loyalty" || print_info "No matching log entries found"
}

##############################################################################
# 7. Compare Kong Replicas
##############################################################################

compare_kong_replicas() {
    print_header "Kong Replica Configuration Comparison"

    KONG_PODS=$(kubectl get pods -n "$NAMESPACE" -l "$KONG_POD_LABEL" -o jsonpath='{.items[*].metadata.name}' 2>/dev/null)

    if [ -z "$KONG_PODS" ]; then
        print_error "No Kong pods found"
        return 1
    fi

    POD_ARRAY=($KONG_PODS)

    if [ "${#POD_ARRAY[@]}" -lt 2 ]; then
        print_warning "Less than 2 Kong pods available for comparison"
        return 0
    fi

    print_info "Comparing first 2 Kong replicas..."

    POD1="${POD_ARRAY[0]}"
    POD2="${POD_ARRAY[1]}"

    # Get routes hash from both pods
    HASH1=$(kubectl exec -n "$NAMESPACE" "$POD1" -c kong -- \
        curl -s http://localhost:8001/routes 2>/dev/null | md5sum | awk '{print $1}')

    HASH2=$(kubectl exec -n "$NAMESPACE" "$POD2" -c kong -- \
        curl -s http://localhost:8001/routes 2>/dev/null | md5sum | awk '{print $1}')

    print_info "Pod 1 ($POD1) routes hash: $HASH1"
    print_info "Pod 2 ($POD2) routes hash: $HASH2"

    if [ "$HASH1" = "$HASH2" ]; then
        print_success "Both Kong replicas have identical route configurations"
    else
        print_error "Kong replicas have DIFFERENT route configurations!"
        print_error "This could cause intermittent routing failures"
    fi
}

##############################################################################
# 8. Generate Summary Report
##############################################################################

generate_summary() {
    print_header "Diagnostic Summary"

    echo "Environment: $ENVIRONMENT"
    echo "Namespace: $NAMESPACE"
    echo "Timestamp: $(date)"
    echo ""
    echo "Checks performed:"
    echo "  ✓ Prerequisites"
    echo "  ✓ Kong pod status"
    echo "  ✓ Bonus engine status"
    echo "  ✓ Kong routes configuration"
    echo "  ✓ Service connectivity"
    echo "  ✓ Routing behavior"
    echo "  ✓ Kong logs"
    echo "  ✓ Replica comparison"
    echo ""
    echo "Next steps:"
    echo "  1. Review findings above"
    echo "  2. Check routing configuration in values.yaml"
    echo "  3. If issues found, apply fixes from kong-routing-fix-implementation.md"
    echo "  4. Redeploy Kong with helm upgrade"
    echo "  5. Rerun this diagnostic to verify fixes"
}

##############################################################################
# Main Execution
##############################################################################

main() {
    echo ""
    print_header "Kong Routing Diagnostics Tool"
    echo ""

    check_prerequisites
    echo ""

    check_kong_pods
    echo ""

    check_bonus_engine
    echo ""

    check_kong_routes
    echo ""

    check_service_connectivity
    echo ""

    test_routing_behavior
    echo ""

    check_kong_logs
    echo ""

    compare_kong_replicas
    echo ""

    generate_summary
    echo ""
}

# Run main
main
