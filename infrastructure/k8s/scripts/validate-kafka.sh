#!/bin/bash
# Validate Kafka deployment and perform health checks
# Usage: ./validate-kafka.sh

set -euo pipefail

NAMESPACE="kafka"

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

echo_success() {
    echo -e "${GREEN}[PASS]${NC} $1"
}

echo_fail() {
    echo -e "${RED}[FAIL]${NC} $1"
}

PASS_COUNT=0
FAIL_COUNT=0

check_result() {
    if [ $? -eq 0 ]; then
        echo_success "$1"
        ((PASS_COUNT++))
        return 0
    else
        echo_fail "$1"
        ((FAIL_COUNT++))
        return 1
    fi
}

echo_info "========================================="
echo_info "Kafka Deployment Validation"
echo_info "========================================="
echo ""

# Check namespace exists
echo_info "Checking namespace..."
kubectl get namespace $NAMESPACE &>/dev/null
check_result "Namespace '$NAMESPACE' exists"

# Check Strimzi operator
echo_info "Checking Strimzi operator..."
OPERATOR_READY=$(kubectl get deployment strimzi-cluster-operator -n $NAMESPACE -o jsonpath='{.status.readyReplicas}' 2>/dev/null || echo "0")
if [[ "$OPERATOR_READY" -ge 1 ]]; then
    echo_success "Strimzi operator is ready ($OPERATOR_READY replica)"
    ((PASS_COUNT++))
else
    echo_fail "Strimzi operator is not ready"
    ((FAIL_COUNT++))
fi

# Check Kafka cluster
echo_info "Checking Kafka cluster..."
KAFKA_READY=$(kubectl get kafka nexusgames-kafka -n $NAMESPACE -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}' 2>/dev/null || echo "False")
if [[ "$KAFKA_READY" == "True" ]]; then
    echo_success "Kafka cluster is ready"
    ((PASS_COUNT++))
else
    echo_fail "Kafka cluster is not ready"
    ((FAIL_COUNT++))
fi

# Check broker pods
echo_info "Checking Kafka broker pods..."
EXPECTED_BROKERS=$(kubectl get kafka nexusgames-kafka -n $NAMESPACE -o jsonpath='{.spec.kafka.replicas}' 2>/dev/null || echo "0")
READY_BROKERS=$(kubectl get pods -n $NAMESPACE -l strimzi.io/kind=Kafka -o jsonpath='{range .items[*]}{.status.conditions[?(@.type=="Ready")].status}{"\n"}{end}' 2>/dev/null | grep -c "True" || echo "0")

if [[ "$READY_BROKERS" -eq "$EXPECTED_BROKERS" ]] && [[ "$EXPECTED_BROKERS" -gt 0 ]]; then
    echo_success "All $EXPECTED_BROKERS broker pods are ready"
    ((PASS_COUNT++))
else
    echo_fail "Broker pods not ready ($READY_BROKERS/$EXPECTED_BROKERS)"
    ((FAIL_COUNT++))
fi

# Check entity operator
echo_info "Checking entity operator..."
ENTITY_OP_READY=$(kubectl get pods -n $NAMESPACE -l strimzi.io/name=nexusgames-kafka-entity-operator -o jsonpath='{.items[0].status.conditions[?(@.type=="Ready")].status}' 2>/dev/null || echo "False")
if [[ "$ENTITY_OP_READY" == "True" ]]; then
    echo_success "Entity operator is ready"
    ((PASS_COUNT++))
else
    echo_fail "Entity operator is not ready"
    ((FAIL_COUNT++))
fi

# Check topics
echo_info "Checking Kafka topics..."
TOPIC_COUNT=$(kubectl get kafkatopics -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
if [[ "$TOPIC_COUNT" -ge 10 ]]; then
    echo_success "Found $TOPIC_COUNT topics"
    ((PASS_COUNT++))
else
    echo_fail "Expected at least 10 topics, found $TOPIC_COUNT"
    ((FAIL_COUNT++))
fi

# Check users
echo_info "Checking Kafka users..."
USER_COUNT=$(kubectl get kafkausers -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
if [[ "$USER_COUNT" -ge 9 ]]; then
    echo_success "Found $USER_COUNT users"
    ((PASS_COUNT++))
else
    echo_fail "Expected at least 9 users, found $USER_COUNT"
    ((FAIL_COUNT++))
fi

# Check bootstrap service
echo_info "Checking bootstrap service..."
kubectl get svc nexusgames-kafka-kafka-bootstrap -n $NAMESPACE &>/dev/null
check_result "Bootstrap service exists"

# Check network policies
echo_info "Checking network policies..."
NETPOL_COUNT=$(kubectl get networkpolicies -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
if [[ "$NETPOL_COUNT" -ge 4 ]]; then
    echo_success "Found $NETPOL_COUNT network policies"
    ((PASS_COUNT++))
else
    echo_fail "Expected at least 4 network policies, found $NETPOL_COUNT"
    ((FAIL_COUNT++))
fi

# Check PDB
echo_info "Checking pod disruption budgets..."
PDB_COUNT=$(kubectl get pdb -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
if [[ "$PDB_COUNT" -ge 1 ]]; then
    echo_success "Found $PDB_COUNT pod disruption budgets"
    ((PASS_COUNT++))
else
    echo_fail "No pod disruption budgets found"
    ((FAIL_COUNT++))
fi

# Check ServiceMonitor (if Prometheus Operator installed)
echo_info "Checking ServiceMonitor..."
if kubectl get crd servicemonitors.monitoring.coreos.com &>/dev/null; then
    SM_COUNT=$(kubectl get servicemonitor -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
    if [[ "$SM_COUNT" -ge 3 ]]; then
        echo_success "Found $SM_COUNT ServiceMonitors"
        ((PASS_COUNT++))
    else
        echo_fail "Expected at least 3 ServiceMonitors, found $SM_COUNT"
        ((FAIL_COUNT++))
    fi
else
    echo_warn "Prometheus Operator not installed, skipping ServiceMonitor check"
fi

# Test connectivity
echo_info "Testing Kafka connectivity..."
TEST_POD="kafka-test-$$"

# Create test pod
kubectl run $TEST_POD -n $NAMESPACE --image=busybox:latest --restart=Never --command -- sleep 3600 &>/dev/null

# Wait for pod to be ready
sleep 5

# Test DNS resolution
if kubectl exec -n $NAMESPACE $TEST_POD -- nslookup nexusgames-kafka-kafka-bootstrap &>/dev/null; then
    echo_success "DNS resolution successful"
    ((PASS_COUNT++))
else
    echo_fail "DNS resolution failed"
    ((FAIL_COUNT++))
fi

# Test port connectivity
if kubectl exec -n $NAMESPACE $TEST_POD -- nc -zv nexusgames-kafka-kafka-bootstrap 9092 &>/dev/null; then
    echo_success "Port 9092 connectivity successful"
    ((PASS_COUNT++))
else
    echo_fail "Port 9092 connectivity failed"
    ((FAIL_COUNT++))
fi

# Cleanup test pod
kubectl delete pod $TEST_POD -n $NAMESPACE &>/dev/null

# Check for common issues
echo ""
echo_info "Checking for common issues..."

# Check for pods in CrashLoopBackOff
CRASH_PODS=$(kubectl get pods -n $NAMESPACE --field-selector=status.phase!=Running,status.phase!=Succeeded 2>/dev/null | grep -v "Terminating" | tail -n +2 | wc -l)
if [[ "$CRASH_PODS" -eq 0 ]]; then
    echo_success "No pods in crash state"
    ((PASS_COUNT++))
else
    echo_fail "$CRASH_PODS pods in non-running state"
    kubectl get pods -n $NAMESPACE --field-selector=status.phase!=Running,status.phase!=Succeeded 2>/dev/null
    ((FAIL_COUNT++))
fi

# Check persistent volumes
echo_info "Checking persistent volumes..."
PVC_COUNT=$(kubectl get pvc -n $NAMESPACE --no-headers 2>/dev/null | wc -l)
PVC_BOUND=$(kubectl get pvc -n $NAMESPACE -o jsonpath='{range .items[*]}{.status.phase}{"\n"}{end}' 2>/dev/null | grep -c "Bound" || echo "0")

if [[ "$PVC_BOUND" -eq "$PVC_COUNT" ]] && [[ "$PVC_COUNT" -gt 0 ]]; then
    echo_success "All $PVC_COUNT PVCs are bound"
    ((PASS_COUNT++))
else
    echo_fail "PVC issues detected ($PVC_BOUND/$PVC_COUNT bound)"
    ((FAIL_COUNT++))
fi

# Summary
echo ""
echo_info "========================================="
echo_info "Validation Summary"
echo_info "========================================="
echo -e "${GREEN}Passed: $PASS_COUNT${NC}"
echo -e "${RED}Failed: $FAIL_COUNT${NC}"
echo ""

if [[ $FAIL_COUNT -eq 0 ]]; then
    echo_success "All validation checks passed!"
    echo ""
    echo_info "Kafka cluster is healthy and ready for use"
    exit 0
else
    echo_error "$FAIL_COUNT validation checks failed"
    echo ""
    echo_info "Run the following commands for troubleshooting:"
    echo "  kubectl get kafka nexusgames-kafka -n $NAMESPACE -o yaml"
    echo "  kubectl get pods -n $NAMESPACE"
    echo "  kubectl logs -n $NAMESPACE -l name=strimzi-cluster-operator"
    echo "  kubectl logs -n $NAMESPACE nexusgames-kafka-kafka-0 -c kafka"
    exit 1
fi
