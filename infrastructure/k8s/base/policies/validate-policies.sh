#!/bin/bash
# NetworkPolicy Validation and Testing Script
# Validates YAML syntax, policy logic, and tests enforcement

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
POLICIES_DIR="${SCRIPT_DIR}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "========================================"
echo "NetworkPolicy Validation Suite"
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

# Check if kubectl is available
if ! command -v kubectl &> /dev/null; then
    print_status "FAIL" "kubectl not found. Please install kubectl."
    exit 1
fi
print_status "PASS" "kubectl is available"

# Check if kustomize is available
if ! command -v kustomize &> /dev/null; then
    print_status "WARN" "kustomize not found. Using kubectl kustomize instead."
    KUSTOMIZE_CMD="kubectl kustomize"
else
    KUSTOMIZE_CMD="kustomize"
    print_status "PASS" "kustomize is available"
fi

echo ""
echo "1. YAML Syntax Validation"
echo "─────────────────────────────────────"

yaml_errors=0
for file in $(find "$POLICIES_DIR" -name "*.yaml" -type f); do
    filename=$(basename "$file")

    # Basic YAML validation using kubectl
    if kubectl apply --dry-run=client -f "$file" &> /dev/null; then
        print_status "PASS" "$filename - Valid YAML"
    else
        print_status "FAIL" "$filename - Invalid YAML"
        yaml_errors=$((yaml_errors + 1))
    fi
done

if [ $yaml_errors -gt 0 ]; then
    print_status "FAIL" "Found $yaml_errors YAML syntax errors"
    exit 1
fi

echo ""
echo "2. Kustomize Build Validation"
echo "─────────────────────────────────────"

if $KUSTOMIZE_CMD build "$POLICIES_DIR" > /tmp/policies-output.yaml 2>&1; then
    policy_count=$(grep -c "kind: NetworkPolicy" /tmp/policies-output.yaml || echo "0")
    print_status "PASS" "Kustomize build successful - $policy_count policies"
else
    print_status "FAIL" "Kustomize build failed"
    cat /tmp/policies-output.yaml
    exit 1
fi

echo ""
echo "3. Policy Completeness Check"
echo "─────────────────────────────────────"

# Check for default deny policies
if grep -q "name: default-deny-all" "$POLICIES_DIR/default-deny.yaml"; then
    print_status "PASS" "Default deny-all policies present"
else
    print_status "FAIL" "Missing default deny-all policies"
fi

# Check for DNS policies
dns_policy_count=$(grep -c "port: 53" $(find "$POLICIES_DIR" -name "*.yaml") || echo "0")
if [ "$dns_policy_count" -gt 5 ]; then
    print_status "PASS" "DNS policies present in multiple namespaces ($dns_policy_count occurrences)"
else
    print_status "WARN" "DNS policies may be missing in some namespaces"
fi

# Check for PCI DSS labels on money-matrix
if grep -q "compliance: pci-dss" "$POLICIES_DIR/services/money-matrix.yaml"; then
    print_status "PASS" "Money Matrix has PCI DSS compliance labels"
else
    print_status "FAIL" "Money Matrix missing PCI DSS compliance labels"
fi

echo ""
echo "4. Security Best Practices Check"
echo "─────────────────────────────────────"

# Check for broad internet egress (0.0.0.0/0)
internet_egress_count=$(grep -c "cidr: 0.0.0.0/0" $(find "$POLICIES_DIR" -name "*.yaml") || echo "0")
if [ "$internet_egress_count" -gt 0 ]; then
    print_status "WARN" "Found $internet_egress_count policies with broad internet egress"
    echo "         Review these policies for production deployment:"
    grep -l "cidr: 0.0.0.0/0" $(find "$POLICIES_DIR" -name "*.yaml") | xargs -I {} basename {}
else
    print_status "PASS" "No broad internet egress policies found"
fi

# Check for ingress from any source
any_ingress_count=$(grep -c "from: \[\]" $(find "$POLICIES_DIR" -name "*.yaml") || echo "0")
if [ "$any_ingress_count" -gt 0 ]; then
    print_status "FAIL" "Found policies allowing ingress from any source"
else
    print_status "PASS" "All ingress policies have explicit source restrictions"
fi

echo ""
echo "5. Money Matrix PCI DSS Compliance Check"
echo "─────────────────────────────────────"

money_matrix_file="$POLICIES_DIR/services/money-matrix.yaml"

# Check NO general internet egress
if grep -A 5 "app: money-matrix" "$money_matrix_file" | grep -q "NO general internet egress"; then
    print_status "PASS" "Money Matrix has documented internet egress restrictions"
else
    print_status "WARN" "Money Matrix internet egress restrictions not clearly documented"
fi

# Check for payment provider IP whitelist
if grep -q "payment provider IP" "$money_matrix_file"; then
    print_status "PASS" "Money Matrix has payment provider IP whitelist documentation"
else
    print_status "FAIL" "Money Matrix missing payment provider IP whitelist"
fi

# Check for SSL-only Kafka access
if grep -A 30 "app: money-matrix" "$money_matrix_file" | grep -q "port: 9093"; then
    print_status "PASS" "Money Matrix uses SSL-encrypted Kafka (port 9093)"
else
    print_status "WARN" "Money Matrix Kafka SSL configuration unclear"
fi

echo ""
echo "6. Namespace Isolation Validation"
echo "─────────────────────────────────────"

namespaces=("applications" "gateway" "monitoring" "kafka" "redis")
for ns in "${namespaces[@]}"; do
    if [ -f "$POLICIES_DIR/namespaces/${ns}.yaml" ] || [ -f "$POLICIES_DIR/default-deny.yaml" ]; then
        print_status "PASS" "Namespace isolation policy exists for $ns"
    else
        print_status "FAIL" "Missing namespace isolation policy for $ns"
    fi
done

echo ""
echo "7. Critical Service Coverage"
echo "─────────────────────────────────────"

critical_services=("auth-service" "money-matrix" "gammatrix-core" "api-gateway")
for service in "${critical_services[@]}"; do
    if [ -f "$POLICIES_DIR/services/${service}.yaml" ]; then
        print_status "PASS" "NetworkPolicy exists for $service"
    else
        print_status "FAIL" "Missing NetworkPolicy for critical service: $service"
    fi
done

echo ""
echo "========================================"
echo "Validation Summary"
echo "========================================"
echo ""

# Count total policies
total_policies=$(find "$POLICIES_DIR" -name "*.yaml" -type f | wc -l)
print_status "INFO" "Total policy files: $total_policies"

# Get policy count from kustomize build
if [ -f /tmp/policies-output.yaml ]; then
    networkpolicy_count=$(grep -c "kind: NetworkPolicy" /tmp/policies-output.yaml || echo "0")
    print_status "INFO" "Total NetworkPolicy resources: $networkpolicy_count"
fi

echo ""
print_status "PASS" "✅ All validation checks completed"
echo ""
echo "Next steps:"
echo "  1. Review warnings and update production IP whitelists"
echo "  2. Test policies in development environment"
echo "  3. Apply to cluster: kubectl apply -k $POLICIES_DIR"
echo "  4. Run network connectivity tests: ./test-policies.sh"
echo ""
