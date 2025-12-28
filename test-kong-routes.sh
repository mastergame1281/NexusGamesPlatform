#!/bin/bash

# Comprehensive Kong Routes Test Script
# Tests all critical admin portal endpoints

echo "=========================================="
echo "Kong Routes Comprehensive Test"
echo "Environment: api.staging.nexusgames.xyz"
echo "Date: $(date)"
echo "=========================================="
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

test_endpoint() {
    local name="$1"
    local endpoint="$2"
    local expected_status="$3"

    echo "Testing: $name"
    echo "  GET $endpoint"

    response=$(curl -s -w "\n%{http_code}" "https://api.staging.nexusgames.xyz${endpoint}")
    status=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')

    if [ "$status" == "$expected_status" ]; then
        echo -e "  ${GREEN}✓ Status: $status (Expected: $expected_status)${NC}"
    else
        echo -e "  ${RED}✗ Status: $status (Expected: $expected_status)${NC}"
        echo "  Response: $body" | head -c 200
    fi
    echo ""
}

echo "=== 1. ANALYTICS ROUTES ==="
test_endpoint "Analytics Revenue" "/analytics/revenue?startDate=2025-01-01&endDate=2025-01-31" "200"
test_endpoint "Analytics Players" "/analytics/players?startDate=2025-01-01&endDate=2025-01-31" "200"
test_endpoint "Analytics Games" "/analytics/games?startDate=2025-01-01&endDate=2025-01-31" "200"
test_endpoint "Analytics Bonuses" "/analytics/bonuses?startDate=2025-01-01&endDate=2025-01-31" "200"

echo "=== 2. PAYMENT METHODS (FIXED) ==="
test_endpoint "Payment Methods List" "/money/api/v1/payments/methods" "200"
test_endpoint "Payment Methods Deposit" "/money/api/v1/payments/methods/deposit" "200"

echo "=== 3. PARTNER FRAUD ROUTES (FIXED) ==="
test_endpoint "Partner Admin Fraud Alerts" "/partner/admin/fraud/alerts" "401"

echo "=== 4. AGGREGATOR ROUTES ==="
test_endpoint "Aggregator Sync Products" "/aggregator/sync/products" "401"
test_endpoint "Aggregator Sync Status" "/aggregator/sync/status" "401"
test_endpoint "Aggregator Health" "/aggregator/health/aggregators" "401"
test_endpoint "Aggregator Catalog Summary" "/aggregator/catalog/summary" "401"

echo "=== 5. MONEY REPORTS (EXPECTED 404 - NOT IMPLEMENTED) ==="
test_endpoint "Money Reports" "/money/reports" "404"

echo "=== 6. OTHER CRITICAL ROUTES ==="
test_endpoint "Bonus Templates" "/bonus/templates" "401"
test_endpoint "Bonus Campaigns" "/bonus/campaigns" "401"
test_endpoint "Provider Health Dashboard" "/money/api/v1/provider-health/dashboard" "401"
test_endpoint "Approval Queue" "/money/api/v1/approval-queue" "401"

echo "=========================================="
echo "Test Complete"
echo "=========================================="
echo ""
echo "LEGEND:"
echo "  200 = Success (endpoint working, data returned)"
echo "  401 = Unauthorized (endpoint exists, needs authentication)"
echo "  404 = Not Found (route missing or backend not implemented)"
echo ""
