#!/bin/bash
# NexusGamesPlatform AKS Deployment Verification Script
# Compatible with Git Bash / MINGW64

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Expected deployments (name:replicas format)
# Currently deployed services (min replicas for staging)
APPS_DEPLOYMENTS="gammatrix-core:1 money-matrix:1 partner-matrix:1 white-label-engine:1 aggregator-integration:1 game-catalog:1"
# Planned but not yet deployed
APPS_PLANNED="bonus-engine:2 analytics:1 compliance:1 datahub:2 odds-engine:1 content-service:1 free-rounds:1 lobby-service:1 provider-integration:1 session-service:1"
GATEWAY_DEPLOYMENTS="kong-gateway:2 kong-postgres:1"
MESSAGING_DEPLOYMENTS="kafka:1 zookeeper:1"

echo -e "${BLUE}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║     NexusGamesPlatform AKS Deployment Verification          ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Check kubectl access
echo -e "${BLUE}[1/6] Checking kubectl access...${NC}"
if ! kubectl cluster-info 2>/dev/null | head -1; then
    echo -e "${RED}❌ Cannot connect to cluster. Check your kubeconfig.${NC}"
    exit 1
fi

CONTEXT=$(kubectl config current-context 2>/dev/null)
echo -e "${GREEN}✓ Connected to: ${CONTEXT}${NC}"
echo ""

# Check namespaces exist
echo -e "${BLUE}[2/6] Checking namespaces...${NC}"
for ns in applications gateway messaging; do
    if kubectl get namespace "$ns" &>/dev/null; then
        echo -e "${GREEN}✓ Namespace '$ns' exists${NC}"
    else
        echo -e "${RED}❌ Namespace '$ns' NOT FOUND${NC}"
    fi
done
echo ""

# Function to check deployments
check_deployments() {
    local namespace=$1
    local deployments=$2
    local missing=0
    local mismatch=0
    local healthy=0

    echo -e "${BLUE}Namespace: ${namespace}${NC}"
    printf "%-30s %-10s %-10s %-12s %-8s\n" "DEPLOYMENT" "EXPECTED" "ACTUAL" "READY" "STATUS"
    printf "%-30s %-10s %-10s %-12s %-8s\n" "----------" "--------" "------" "-----" "------"

    for item in $deployments; do
        deploy="${item%%:*}"
        exp_replicas="${item##*:}"

        # Get actual deployment info
        info=$(kubectl get deployment "$deploy" -n "$namespace" -o jsonpath='{.spec.replicas},{.status.readyReplicas},{.status.availableReplicas}' 2>/dev/null) || info=""

        if [[ -z "$info" ]]; then
            printf "${RED}%-30s %-10s %-10s %-12s %-8s${NC}\n" "$deploy" "$exp_replicas" "-" "-" "MISSING"
            ((missing++))
        else
            IFS=',' read -r actual ready available <<< "$info"
            ready=${ready:-0}

            if [[ "$actual" == "$exp_replicas" && "$ready" == "$actual" ]]; then
                printf "${GREEN}%-30s %-10s %-10s %-12s %-8s${NC}\n" "$deploy" "$exp_replicas" "$actual" "$ready/$actual" "✓"
                ((healthy++))
            elif [[ "$ready" != "$actual" ]]; then
                printf "${YELLOW}%-30s %-10s %-10s %-12s %-8s${NC}\n" "$deploy" "$exp_replicas" "$actual" "$ready/$actual" "DEGRADED"
                ((mismatch++))
            else
                printf "${YELLOW}%-30s %-10s %-10s %-12s %-8s${NC}\n" "$deploy" "$exp_replicas" "$actual" "$ready/$actual" "MISMATCH"
                ((mismatch++))
            fi
        fi
    done

    echo ""
    echo -e "  Summary: ${GREEN}$healthy healthy${NC}, ${YELLOW}$mismatch issues${NC}, ${RED}$missing missing${NC}"
    echo ""
}

# Check all namespaces
echo -e "${BLUE}[3/6] Checking deployments...${NC}"
echo ""
check_deployments "applications" "$APPS_DEPLOYMENTS"
check_deployments "gateway" "$GATEWAY_DEPLOYMENTS"
check_deployments "messaging" "$MESSAGING_DEPLOYMENTS"

# Check for unhealthy pods
echo -e "${BLUE}[4/6] Checking pod health...${NC}"
UNHEALTHY_PODS=$(kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded --no-headers 2>/dev/null)
if [[ -n "$UNHEALTHY_PODS" ]]; then
    UNHEALTHY_COUNT=$(echo "$UNHEALTHY_PODS" | wc -l)
    echo -e "${YELLOW}⚠ Found $UNHEALTHY_COUNT unhealthy pods:${NC}"
    echo "$UNHEALTHY_PODS"
else
    echo -e "${GREEN}✓ All pods are running${NC}"
fi
echo ""

# Check pods with high restart counts
echo -e "${BLUE}[5/6] Checking pod restarts...${NC}"
HIGH_RESTARTS=$(kubectl get pods -A -o jsonpath='{range .items[*]}{.metadata.namespace}{"\t"}{.metadata.name}{"\t"}{range .status.containerStatuses[*]}{.restartCount}{" "}{end}{"\n"}{end}' 2>/dev/null | while read ns name restarts; do
    total=0
    for r in $restarts; do
        total=$((total + r))
    done
    if [[ $total -gt 3 ]]; then
        echo "$ns $name $total"
    fi
done)

if [[ -n "$HIGH_RESTARTS" ]]; then
    echo -e "${YELLOW}⚠ Pods with >3 restarts:${NC}"
    echo "$HIGH_RESTARTS"
else
    echo -e "${GREEN}✓ No pods with excessive restarts${NC}"
fi
echo ""

# Check services
echo -e "${BLUE}[6/6] Checking services...${NC}"
for ns in applications gateway messaging; do
    SVC_COUNT=$(kubectl get svc -n "$ns" --no-headers 2>/dev/null | wc -l)
    echo -e "${GREEN}✓ $ns: $SVC_COUNT services${NC}"
done
echo ""

# Image versions
echo -e "${BLUE}[Bonus] Current image versions (applications):${NC}"
kubectl get deployments -n applications -o custom-columns="NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image" 2>/dev/null
echo ""

echo -e "${BLUE}╔══════════════════════════════════════════════════════════════╝${NC}"
echo -e "${BLUE}║                    Verification Complete                     ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
