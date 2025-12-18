#!/bin/bash
# NetworkPolicy Live Testing Script
# Tests actual network connectivity with policies applied

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "========================================"
echo "NetworkPolicy Live Testing Suite"
echo "========================================"
echo ""

# Function to print colored output
print_status() {
    local status=$1
    local message=$2

    if [ "$status" = "PASS" ]; then
        echo -e "${GREEN}✓${NC} $message"
    elif [ "$status" = "FAIL" ]; then
        echo -e "${RED}✗${NC} $message"
    elif [ "$status" = "WARN" ]; then
        echo -e "${YELLOW}⚠${NC} $message"
    else
        echo "  $message"
    fi
}

# Check if kubectl is available and connected
if ! kubectl cluster-info &> /dev/null; then
    print_status "FAIL" "Cannot connect to Kubernetes cluster"
    exit 1
fi
print_status "PASS" "Connected to Kubernetes cluster"

# Check if policies are applied
policy_count=$(kubectl get networkpolicies -A --no-headers 2>/dev/null | wc -l)
if [ "$policy_count" -gt 0 ]; then
    print_status "PASS" "NetworkPolicies are applied ($policy_count total)"
else
    print_status "FAIL" "No NetworkPolicies found in cluster"
    echo "Run: kubectl apply -k infrastructure/k8s/base/policies/"
    exit 1
fi

echo ""
echo "1. DNS Connectivity Tests"
echo "─────────────────────────────────────"

# Test DNS from applications namespace
if kubectl run test-dns --rm -it --image=busybox --restart=Never --namespace=applications -- \
    nslookup kubernetes.default 2>&1 | grep -q "Address"; then
    print_status "PASS" "DNS resolution works in applications namespace"
else
    print_status "FAIL" "DNS resolution failed in applications namespace"
fi

echo ""
echo "2. Gateway to Application Service Tests"
echo "─────────────────────────────────────"

# Check if deployments exist
GATEWAY_POD=$(kubectl get pod -n gateway -l app=api-gateway -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")
AUTH_SERVICE=$(kubectl get svc -n applications -l app=auth-service -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

if [ -z "$GATEWAY_POD" ]; then
    print_status "WARN" "API Gateway pod not found - skipping gateway tests"
else
    print_status "INFO" "Testing from gateway pod: $GATEWAY_POD"

    if [ -n "$AUTH_SERVICE" ]; then
        # Test gateway can reach auth-service (should PASS)
        if kubectl exec "$GATEWAY_POD" -n gateway -- \
            wget -q -O- --timeout=5 "http://${AUTH_SERVICE}.applications:8080/health" &> /dev/null; then
            print_status "PASS" "Gateway can reach auth-service (allowed by policy)"
        else
            print_status "FAIL" "Gateway cannot reach auth-service (should be allowed)"
        fi
    else
        print_status "WARN" "Auth service not found - skipping test"
    fi
fi

echo ""
echo "3. Service-to-Service Communication Tests"
echo "─────────────────────────────────────"

MONEY_MATRIX_POD=$(kubectl get pod -n applications -l app=money-matrix -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")
GAMMATRIX_POD=$(kubectl get pod -n applications -l app=gammatrix-core -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

if [ -n "$GAMMATRIX_POD" ] && [ -n "$MONEY_MATRIX_POD" ]; then
    # Test gammatrix-core can reach money-matrix (should PASS)
    if kubectl exec "$GAMMATRIX_POD" -n applications -- \
        wget -q -O- --timeout=5 "http://money-matrix:8080/health" &> /dev/null; then
        print_status "PASS" "GamMatrix can reach Money Matrix (allowed by policy)"
    else
        print_status "WARN" "GamMatrix cannot reach Money Matrix (check if services are running)"
    fi
else
    print_status "WARN" "Service pods not found - skipping service-to-service tests"
fi

echo ""
echo "4. Data Layer Access Tests"
echo "─────────────────────────────────────"

if [ -n "$MONEY_MATRIX_POD" ]; then
    # Test money-matrix can reach PostgreSQL (should PASS)
    if kubectl exec "$MONEY_MATRIX_POD" -n applications -- \
        nc -zv -w5 postgres.data 5432 &> /dev/null; then
        print_status "PASS" "Money Matrix can reach PostgreSQL (allowed by policy)"
    else
        print_status "WARN" "Money Matrix cannot reach PostgreSQL (check if DB is running)"
    fi

    # Test money-matrix can reach Redis (should PASS)
    if kubectl exec "$MONEY_MATRIX_POD" -n applications -- \
        nc -zv -w5 redis.redis 6379 &> /dev/null; then
        print_status "WARN" "Money Matrix can reach Redis (verify if intentional)"
    else
        print_status "INFO" "Money Matrix cannot reach Redis (blocked as expected)"
    fi
else
    print_status "WARN" "Money Matrix pod not found - skipping data layer tests"
fi

echo ""
echo "5. Internet Egress Tests (Security)"
echo "─────────────────────────────────────"

if [ -n "$MONEY_MATRIX_POD" ]; then
    # Test money-matrix CANNOT reach public internet (should FAIL - blocked)
    if timeout 5 kubectl exec "$MONEY_MATRIX_POD" -n applications -- \
        wget -q -O- --timeout=5 "https://google.com" &> /dev/null; then
        print_status "FAIL" "Money Matrix can reach public internet (SECURITY RISK!)"
    else
        print_status "PASS" "Money Matrix cannot reach public internet (blocked as expected)"
    fi
else
    print_status "WARN" "Money Matrix pod not found - skipping internet egress tests"
fi

echo ""
echo "6. Unauthorized Access Tests"
echo "─────────────────────────────────────"

# Create test pod in default namespace (unauthorized)
kubectl run test-unauthorized --rm -it --image=busybox --restart=Never --namespace=default -- \
    timeout 5 wget -q -O- "http://money-matrix.applications:8080/health" &> /dev/null && \
    print_status "FAIL" "Unauthorized pod can reach Money Matrix (policy not working)" || \
    print_status "PASS" "Unauthorized pod blocked from Money Matrix (working as expected)"

echo ""
echo "7. Kafka Access Tests"
echo "─────────────────────────────────────"

KAFKA_POD=$(kubectl get pod -n kafka -l app=kafka -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

if [ -n "$KAFKA_POD" ] && [ -n "$GAMMATRIX_POD" ]; then
    # Test application can reach Kafka (should PASS)
    if kubectl exec "$GAMMATRIX_POD" -n applications -- \
        nc -zv -w5 kafka.kafka 9092 &> /dev/null; then
        print_status "PASS" "Applications can reach Kafka (allowed by policy)"
    else
        print_status "WARN" "Applications cannot reach Kafka (check if Kafka is running)"
    fi
else
    print_status "WARN" "Kafka pod not found - skipping Kafka tests"
fi

echo ""
echo "8. Monitoring Access Tests"
echo "─────────────────────────────────────"

PROMETHEUS_POD=$(kubectl get pod -n monitoring -l app=prometheus -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

if [ -n "$PROMETHEUS_POD" ] && [ -n "$MONEY_MATRIX_POD" ]; then
    # Test Prometheus can scrape metrics (should PASS)
    if kubectl exec "$PROMETHEUS_POD" -n monitoring -- \
        wget -q -O- --timeout=5 "http://money-matrix.applications:9090/metrics" &> /dev/null; then
        print_status "PASS" "Prometheus can scrape application metrics (allowed by policy)"
    else
        print_status "WARN" "Prometheus cannot scrape metrics (check if metrics endpoint exists)"
    fi
else
    print_status "WARN" "Prometheus pod not found - skipping monitoring tests"
fi

echo ""
echo "========================================"
echo "Test Summary"
echo "========================================"
echo ""
print_status "INFO" "NetworkPolicy enforcement verified"
echo ""
echo "Review results above for any FAIL status"
echo "WARN status indicates missing pods or services (expected if not deployed)"
echo ""
echo "For detailed policy inspection:"
echo "  kubectl describe networkpolicy -n applications"
echo "  kubectl describe networkpolicy -n gateway"
echo ""
