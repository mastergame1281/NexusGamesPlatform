#!/bin/bash

# Partner Matrix Testing Script
# Testing: Affiliate Management & Commission Calculations

BASE_URL="http://localhost:8006"
TENANT_ID="mmmbet"
RESULTS_FILE="test-results-$(date +%Y%m%d-%H%M%S).txt"

echo "================================================" | tee -a $RESULTS_FILE
echo "Partner Matrix - Affiliate & Commission Tests" | tee -a $RESULTS_FILE
echo "Timestamp: $(date)" | tee -a $RESULTS_FILE
echo "================================================" | tee -a $RESULTS_FILE
echo "" | tee -a $RESULTS_FILE

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counter
PASS=0
FAIL=0

# Helper function to test API
test_api() {
    local test_name="$1"
    local method="$2"
    local endpoint="$3"
    local data="$4"
    local expected_status="$5"
    local auth_token="$6"

    echo "--------------------------------------------" | tee -a $RESULTS_FILE
    echo "TEST: $test_name" | tee -a $RESULTS_FILE
    echo "--------------------------------------------" | tee -a $RESULTS_FILE

    local headers="-H \"Content-Type: application/json\" -H \"X-Tenant-ID: $TENANT_ID\""
    if [ -n "$auth_token" ]; then
        headers="$headers -H \"Authorization: Bearer $auth_token\""
    fi

    if [ "$method" = "GET" ]; then
        response=$(curl -s -w "\n%{http_code}" -X GET "$BASE_URL$endpoint" \
            -H "Content-Type: application/json" \
            -H "X-Tenant-ID: $TENANT_ID" \
            -H "Authorization: Bearer $auth_token")
    elif [ "$method" = "POST" ]; then
        response=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL$endpoint" \
            -H "Content-Type: application/json" \
            -H "X-Tenant-ID: $TENANT_ID" \
            -H "Authorization: Bearer $auth_token" \
            -d "$data")
    elif [ "$method" = "PATCH" ]; then
        response=$(curl -s -w "\n%{http_code}" -X PATCH "$BASE_URL$endpoint" \
            -H "Content-Type: application/json" \
            -H "X-Tenant-ID: $TENANT_ID" \
            -H "Authorization: Bearer $auth_token" \
            -d "$data")
    fi

    http_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')

    echo "Request: $method $endpoint" | tee -a $RESULTS_FILE
    if [ -n "$data" ]; then
        echo "Data: $data" | tee -a $RESULTS_FILE
    fi
    echo "Response Code: $http_code" | tee -a $RESULTS_FILE
    echo "Response Body: $body" | tee -a $RESULTS_FILE

    if [ "$http_code" = "$expected_status" ] || [ "$expected_status" = "any" ]; then
        echo -e "${GREEN}✓ PASS${NC}" | tee -a $RESULTS_FILE
        PASS=$((PASS+1))
        echo "$body"  # Return body for further processing
    else
        echo -e "${RED}✗ FAIL - Expected: $expected_status, Got: $http_code${NC}" | tee -a $RESULTS_FILE
        FAIL=$((FAIL+1))
    fi

    echo "" | tee -a $RESULTS_FILE
}

echo "=== TEST 1: Affiliate Registration ===" | tee -a $RESULTS_FILE
REGISTER_DATA='{
  "email": "master.agent@test.com",
  "password": "SecurePass123!",
  "companyName": "Master Agent Network",
  "contactPhone": "+1234567890",
  "website": "https://masteragent.com"
}'

REGISTER_RESPONSE=$(test_api "1.1 Register Master Agent" "POST" "/auth/register" "$REGISTER_DATA" "201")
MASTER_AGENT_ID=$(echo "$REGISTER_RESPONSE" | grep -o '"id":"[^"]*' | cut -d'"' -f4)
echo "Master Agent ID: $MASTER_AGENT_ID" | tee -a $RESULTS_FILE

# Test 1.2: Login
echo "=== TEST 1.2: Affiliate Login ===" | tee -a $RESULTS_FILE
LOGIN_DATA='{"email":"master.agent@test.com","password":"SecurePass123!"}'
LOGIN_RESPONSE=$(test_api "1.2 Login Master Agent" "POST" "/auth/login" "$LOGIN_DATA" "200")
AUTH_TOKEN=$(echo "$LOGIN_RESPONSE" | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4 | head -1)
echo "Auth Token: ${AUTH_TOKEN:0:50}..." | tee -a $RESULTS_FILE

# Test 1.3: Get Profile
echo "=== TEST 1.3: Get Affiliate Profile ===" | tee -a $RESULTS_FILE
test_api "1.3 Get Profile" "GET" "/auth/me" "" "200" "$AUTH_TOKEN"

echo "" | tee -a $RESULTS_FILE
echo "================================================" | tee -a $RESULTS_FILE
echo "TEST SUMMARY" | tee -a $RESULTS_FILE
echo "================================================" | tee -a $RESULTS_FILE
echo -e "${GREEN}Passed: $PASS${NC}" | tee -a $RESULTS_FILE
echo -e "${RED}Failed: $FAIL${NC}" | tee -a $RESULTS_FILE
echo "Total: $((PASS+FAIL))" | tee -a $RESULTS_FILE
echo "Results saved to: $RESULTS_FILE" | tee -a $RESULTS_FILE

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}All tests passed!${NC}"
    exit 0
else
    echo -e "${RED}Some tests failed!${NC}"
    exit 1
fi
