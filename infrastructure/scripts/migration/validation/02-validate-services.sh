#!/bin/bash
# ==================================================
# Validate services connectivity on Linode
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
LINODE_KUBECONFIG="${LINODE_KUBECONFIG:-$HOME/.kube/nexusgames-linode-prod}"
NAMESPACE="${NAMESPACE:-applications}"
TIMEOUT="${TIMEOUT:-30}"

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Service Connectivity Validation${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""

# Check kubeconfig
if [ ! -f "$LINODE_KUBECONFIG" ]; then
    echo -e "${RED}Error: Kubeconfig not found: $LINODE_KUBECONFIG${NC}"
    echo "Run: terraform output -raw lke_kubeconfig | base64 -d > $LINODE_KUBECONFIG"
    exit 1
fi

export KUBECONFIG="$LINODE_KUBECONFIG"

# Test cluster connectivity
echo -e "${YELLOW}Testing cluster connectivity...${NC}"
if ! kubectl cluster-info > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to Linode LKE cluster${NC}"
    exit 1
fi
echo -e "${GREEN}Cluster connection successful${NC}"
echo ""

ERRORS=0
WARNINGS=0

# Services to validate
SERVICES=(
    "auth-service"
    "gammatrix-core"
    "bonus-engine"
    "money-matrix"
    "partner-matrix"
    "white-label-engine"
    "aggregator-integration"
    "compliance-engine"
    "notification-gateway"
    "game-catalog"
    "analytics-platform"
)

# 1. Check pod status
echo -e "${YELLOW}1. Checking pod status...${NC}"
echo ""

for SERVICE in "${SERVICES[@]}"; do
    POD_STATUS=$(kubectl get pods -n "$NAMESPACE" -l "app.kubernetes.io/name=$SERVICE" -o jsonpath='{.items[0].status.phase}' 2>/dev/null || echo "NotFound")
    READY=$(kubectl get pods -n "$NAMESPACE" -l "app.kubernetes.io/name=$SERVICE" -o jsonpath='{.items[0].status.containerStatuses[0].ready}' 2>/dev/null || echo "false")

    if [ "$POD_STATUS" == "Running" ] && [ "$READY" == "true" ]; then
        STATUS="${GREEN}✓ Running${NC}"
    elif [ "$POD_STATUS" == "Running" ]; then
        STATUS="${YELLOW}⚠ Running (not ready)${NC}"
        ((WARNINGS++))
    elif [ "$POD_STATUS" == "NotFound" ]; then
        STATUS="${RED}✗ Not deployed${NC}"
        ((ERRORS++))
    else
        STATUS="${RED}✗ $POD_STATUS${NC}"
        ((ERRORS++))
    fi

    printf "  %-25s [%b]\n" "$SERVICE" "$STATUS"
done

echo ""

# 2. Check service endpoints
echo -e "${YELLOW}2. Checking service endpoints...${NC}"
echo ""

for SERVICE in "${SERVICES[@]}"; do
    ENDPOINTS=$(kubectl get endpoints -n "$NAMESPACE" "${SERVICE}-nexusgames-service" -o jsonpath='{.subsets[0].addresses}' 2>/dev/null || echo "")

    if [ -n "$ENDPOINTS" ] && [ "$ENDPOINTS" != "null" ]; then
        STATUS="${GREEN}✓ Has endpoints${NC}"
    else
        STATUS="${RED}✗ No endpoints${NC}"
        ((ERRORS++))
    fi

    printf "  %-25s [%b]\n" "$SERVICE" "$STATUS"
done

echo ""

# 3. Check database connectivity from pods
echo -e "${YELLOW}3. Testing database connectivity from services...${NC}"
echo ""

# Get a running pod
TEST_POD=$(kubectl get pods -n "$NAMESPACE" -l "app.kubernetes.io/name=gammatrix-core" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

if [ -n "$TEST_POD" ]; then
    DB_TEST=$(kubectl exec -n "$NAMESPACE" "$TEST_POD" -- sh -c 'nc -zv $DATABASE_HOST 5432 2>&1' 2>/dev/null || echo "failed")

    if echo "$DB_TEST" | grep -q "succeeded\|open"; then
        echo -e "  Database connection: ${GREEN}✓ OK${NC}"
    else
        echo -e "  Database connection: ${RED}✗ Failed${NC}"
        ((ERRORS++))
    fi
else
    echo -e "  Database connection: ${YELLOW}⚠ No pod available for testing${NC}"
    ((WARNINGS++))
fi

# 4. Check Redis connectivity
echo -e "${YELLOW}4. Testing Redis connectivity...${NC}"
echo ""

REDIS_POD=$(kubectl get pods -n redis -l "app.kubernetes.io/name=redis" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

if [ -n "$REDIS_POD" ]; then
    REDIS_STATUS=$(kubectl get pods -n redis "$REDIS_POD" -o jsonpath='{.status.phase}' 2>/dev/null || echo "NotFound")

    if [ "$REDIS_STATUS" == "Running" ]; then
        echo -e "  Redis master: ${GREEN}✓ Running${NC}"
    else
        echo -e "  Redis master: ${RED}✗ $REDIS_STATUS${NC}"
        ((ERRORS++))
    fi
else
    echo -e "  Redis master: ${RED}✗ Not found${NC}"
    ((ERRORS++))
fi

# 5. Check Kong Gateway
echo -e "${YELLOW}5. Testing Kong Gateway...${NC}"
echo ""

KONG_LB=$(kubectl get svc -n "$NAMESPACE" kong-gateway-kong-proxy -o jsonpath='{.status.loadBalancer.ingress[0].ip}' 2>/dev/null || echo "")

if [ -n "$KONG_LB" ]; then
    echo -e "  External IP: ${GREEN}$KONG_LB${NC}"

    # Test health endpoint
    HEALTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://$KONG_LB:80/status" --connect-timeout 5 2>/dev/null || echo "000")

    if [ "$HEALTH_STATUS" == "200" ]; then
        echo -e "  Health check: ${GREEN}✓ OK (HTTP $HEALTH_STATUS)${NC}"
    else
        echo -e "  Health check: ${RED}✗ Failed (HTTP $HEALTH_STATUS)${NC}"
        ((ERRORS++))
    fi
else
    echo -e "  External IP: ${YELLOW}⚠ Not assigned yet${NC}"
    ((WARNINGS++))
fi

echo ""

# 6. Check cert-manager
echo -e "${YELLOW}6. Checking cert-manager...${NC}"
echo ""

CERT_MANAGER_STATUS=$(kubectl get pods -n cert-manager -l "app.kubernetes.io/name=cert-manager" -o jsonpath='{.items[0].status.phase}' 2>/dev/null || echo "NotFound")

if [ "$CERT_MANAGER_STATUS" == "Running" ]; then
    echo -e "  cert-manager: ${GREEN}✓ Running${NC}"
else
    echo -e "  cert-manager: ${RED}✗ $CERT_MANAGER_STATUS${NC}"
    ((ERRORS++))
fi

# Check ClusterIssuers
ISSUERS=$(kubectl get clusterissuers -o jsonpath='{.items[*].metadata.name}' 2>/dev/null || echo "")
if [ -n "$ISSUERS" ]; then
    echo -e "  ClusterIssuers: ${GREEN}$ISSUERS${NC}"
else
    echo -e "  ClusterIssuers: ${YELLOW}⚠ None found${NC}"
    ((WARNINGS++))
fi

echo ""

# Summary
echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Validation Summary${NC}"
echo -e "${BLUE}============================================${NC}"

if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}All service validations passed!${NC}"
elif [ $ERRORS -eq 0 ]; then
    echo -e "${YELLOW}Validation completed with $WARNINGS warning(s)${NC}"
else
    echo -e "${RED}Validation failed with $ERRORS error(s) and $WARNINGS warning(s)${NC}"
fi

echo ""

if [ $ERRORS -gt 0 ]; then
    echo -e "${RED}DO NOT proceed with cutover until errors are resolved!${NC}"
    exit 1
else
    echo -e "Services are ready. Proceed to ${BLUE}../cutover/01-pre-cutover-checks.sh${NC}"
fi
