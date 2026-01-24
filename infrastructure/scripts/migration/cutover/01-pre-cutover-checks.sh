#!/bin/bash
# ==================================================
# Pre-cutover checklist validation
# ==================================================

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Pre-Cutover Checklist${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""

CHECKS_PASSED=0
CHECKS_FAILED=0

check() {
    local description="$1"
    local result="$2"

    if [ "$result" == "pass" ]; then
        echo -e "  ${GREEN}✓${NC} $description"
        ((CHECKS_PASSED++))
    elif [ "$result" == "warn" ]; then
        echo -e "  ${YELLOW}⚠${NC} $description"
    else
        echo -e "  ${RED}✗${NC} $description"
        ((CHECKS_FAILED++))
    fi
}

# Configuration checks
echo -e "${YELLOW}Configuration Checks:${NC}"

if [ -n "$LINODE_KUBECONFIG" ] && [ -f "$LINODE_KUBECONFIG" ]; then
    check "Linode kubeconfig exists" "pass"
else
    check "Linode kubeconfig exists" "fail"
fi

if [ -n "$CLOUDFLARE_API_TOKEN" ]; then
    check "Cloudflare API token set" "pass"
else
    check "Cloudflare API token set" "fail"
fi

if [ -n "$AZURE_DB_HOST" ] && [ -n "$LINODE_DB_HOST" ]; then
    check "Database hosts configured" "pass"
else
    check "Database hosts configured" "fail"
fi

echo ""

# Infrastructure checks
echo -e "${YELLOW}Infrastructure Checks:${NC}"

# LKE cluster
if kubectl --kubeconfig="${LINODE_KUBECONFIG:-$HOME/.kube/nexusgames-linode-prod}" cluster-info > /dev/null 2>&1; then
    check "LKE cluster accessible" "pass"
else
    check "LKE cluster accessible" "fail"
fi

# Node count
NODE_COUNT=$(kubectl --kubeconfig="${LINODE_KUBECONFIG:-$HOME/.kube/nexusgames-linode-prod}" get nodes --no-headers 2>/dev/null | wc -l || echo "0")
if [ "$NODE_COUNT" -ge 3 ]; then
    check "LKE nodes ready ($NODE_COUNT nodes)" "pass"
else
    check "LKE nodes ready ($NODE_COUNT nodes)" "fail"
fi

# Kong LoadBalancer
KONG_IP=$(kubectl --kubeconfig="${LINODE_KUBECONFIG:-$HOME/.kube/nexusgames-linode-prod}" get svc -n applications kong-gateway-kong-proxy -o jsonpath='{.status.loadBalancer.ingress[0].ip}' 2>/dev/null || echo "")
if [ -n "$KONG_IP" ]; then
    check "Kong LoadBalancer IP assigned ($KONG_IP)" "pass"
else
    check "Kong LoadBalancer IP assigned" "fail"
fi

echo ""

# Service checks
echo -e "${YELLOW}Service Checks:${NC}"

SERVICES=("auth-service" "gammatrix-core" "bonus-engine" "money-matrix" "partner-matrix")
for svc in "${SERVICES[@]}"; do
    POD_READY=$(kubectl --kubeconfig="${LINODE_KUBECONFIG:-$HOME/.kube/nexusgames-linode-prod}" get pods -n applications -l "app.kubernetes.io/name=$svc" -o jsonpath='{.items[0].status.containerStatuses[0].ready}' 2>/dev/null || echo "false")
    if [ "$POD_READY" == "true" ]; then
        check "$svc running and ready" "pass"
    else
        check "$svc running and ready" "fail"
    fi
done

echo ""

# Database checks
echo -e "${YELLOW}Database Checks:${NC}"

# Linode DB connectivity
if PGPASSWORD="${LINODE_DB_PASSWORD:-}" pg_isready -h "${LINODE_DB_HOST:-localhost}" -p 5432 > /dev/null 2>&1; then
    check "Linode PostgreSQL accessible" "pass"
else
    check "Linode PostgreSQL accessible" "fail"
fi

# Azure DB connectivity (should still be up)
if PGPASSWORD="${AZURE_DB_PASSWORD:-}" pg_isready -h "${AZURE_DB_HOST:-localhost}" -p 5432 > /dev/null 2>&1; then
    check "Azure PostgreSQL accessible (for rollback)" "pass"
else
    check "Azure PostgreSQL accessible (for rollback)" "warn"
fi

echo ""

# Cloudflare checks
echo -e "${YELLOW}Cloudflare Checks:${NC}"

if [ -n "$CLOUDFLARE_API_TOKEN" ]; then
    CF_RESULT=$(curl -s -X GET "https://api.cloudflare.com/client/v4/user/tokens/verify" \
        -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
        -H "Content-Type: application/json" 2>/dev/null | grep -o '"success":true' || echo "")

    if [ -n "$CF_RESULT" ]; then
        check "Cloudflare API token valid" "pass"
    else
        check "Cloudflare API token valid" "fail"
    fi
else
    check "Cloudflare API token valid" "fail"
fi

echo ""

# Summary
echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  Pre-Cutover Summary${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""
echo -e "  Passed: ${GREEN}$CHECKS_PASSED${NC}"
echo -e "  Failed: ${RED}$CHECKS_FAILED${NC}"
echo ""

if [ $CHECKS_FAILED -eq 0 ]; then
    echo -e "${GREEN}All pre-cutover checks passed!${NC}"
    echo ""
    echo -e "Ready to proceed with cutover. Run ${BLUE}02-execute-cutover.sh${NC}"
    echo ""
    echo -e "${YELLOW}IMPORTANT: Ensure maintenance window has been announced!${NC}"
else
    echo -e "${RED}Pre-cutover checks failed. DO NOT proceed with cutover.${NC}"
    echo ""
    echo "Resolve the failed checks before attempting cutover."
    exit 1
fi
