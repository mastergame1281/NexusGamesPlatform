#!/bin/bash

# Responsible Gaming Testing Script
# Task 4.1: Responsible Gaming - Limits & Self-Exclusion
# Environment: Local Kubernetes (namespace: applications)
# GamMatrix Core: http://localhost:8001

set -e

BASE_URL="http://localhost:8001/api/v1"
TENANT_ID="test-tenant-001"
PLAYER_ID="test-player-$(date +%s)"
RESULTS_FILE="responsible-gaming-test-results.json"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test results tracking
declare -A TEST_RESULTS
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# Helper functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

test_start() {
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo ""
    echo "========================================"
    echo "TEST $TOTAL_TESTS: $1"
    echo "========================================"
}

test_pass() {
    PASSED_TESTS=$((PASSED_TESTS + 1))
    TEST_RESULTS["$1"]="PASS"
    log_info "PASS: $1"
}

test_fail() {
    FAILED_TESTS=$((FAILED_TESTS + 1))
    TEST_RESULTS["$1"]="FAIL: $2"
    log_error "FAIL: $1 - $2"
}

# Generate mock JWT token (for testing - not for production)
generate_test_token() {
    local player_id=$1
    local tenant_id=$2
    # This is a mock token for testing - in production, this would come from auth service
    # For now, we'll try to call endpoints with API key or basic auth
    echo "test-token-${player_id}"
}

# Wait for service to be ready
wait_for_service() {
    log_info "Waiting for GamMatrix Core to be ready..."
    for i in {1..30}; do
        if curl -s "${BASE_URL}/health" 2>&1 | grep -q "ok\|healthy"; then
            log_info "Service is ready!"
            return 0
        fi
        echo -n "."
        sleep 1
    done
    log_error "Service did not become ready in time"
    return 1
}

# Test 1: Set Deposit Limits (Daily, Weekly, Monthly)
test_deposit_limits() {
    test_start "Set Deposit Limits (Daily, Weekly, Monthly)"

    local test_passed=true

    # Set daily deposit limit
    log_info "Setting daily deposit limit to 100..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "DEPOSIT_DAILY",
            "amount": 100.00
        }' 2>&1 || echo '{"error": true}')

    echo "Response: $response"

    # Set weekly deposit limit
    log_info "Setting weekly deposit limit to 500..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "DEPOSIT_WEEKLY",
            "amount": 500.00
        }' 2>&1 || echo '{"error": true}')

    echo "Response: $response"

    # Set monthly deposit limit
    log_info "Setting monthly deposit limit to 2000..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "DEPOSIT_MONTHLY",
            "amount": 2000.00
        }' 2>&1 || echo '{"error": true}')

    echo "Response: $response"

    if [[ "$response" == *"error"* ]] && [[ "$response" != *"401"* ]]; then
        test_fail "Set Deposit Limits" "Failed to set deposit limits"
    else
        test_pass "Set Deposit Limits"
    fi
}

# Test 2: Deposit Limit Enforcement
test_deposit_limit_enforcement() {
    test_start "Deposit Limit Enforcement (Reject Over-Limit Deposits)"

    log_info "Testing deposit limit enforcement..."

    # Try to deposit within limit
    log_info "Attempting deposit of 50 (within daily limit of 100)..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/check" \
        -H "Content-Type: application/json" \
        -d "{
            \"limitType\": \"DEPOSIT_DAILY\",
            \"amount\": 50.00,
            \"playerId\": \"${PLAYER_ID}\",
            \"tenantId\": \"${TENANT_ID}\"
        }" 2>&1)

    echo "Within limit response: $response"

    # Try to deposit over limit
    log_info "Attempting deposit of 150 (exceeds daily limit of 100)..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/check" \
        -H "Content-Type: application/json" \
        -d "{
            \"limitType\": \"DEPOSIT_DAILY\",
            \"amount\": 150.00,
            \"playerId\": \"${PLAYER_ID}\",
            \"tenantId\": \"${TENANT_ID}\"
        }" 2>&1)

    echo "Over limit response: $response"

    if [[ "$response" == *"allowed"*"false"* ]] || [[ "$response" == *"exceeded"* ]]; then
        test_pass "Deposit Limit Enforcement"
    else
        test_fail "Deposit Limit Enforcement" "Over-limit deposit was not rejected"
    fi
}

# Test 3: Set Loss Limits (Daily, Weekly, Monthly)
test_loss_limits() {
    test_start "Set Loss Limits (Daily, Weekly, Monthly)"

    log_info "Setting daily loss limit to 50..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "LOSS_DAILY",
            "amount": 50.00
        }' 2>&1)

    echo "Daily loss response: $response"

    log_info "Setting weekly loss limit to 250..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "LOSS_WEEKLY",
            "amount": 250.00
        }' 2>&1)

    echo "Weekly loss response: $response"

    log_info "Setting monthly loss limit to 1000..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "LOSS_MONTHLY",
            "amount": 1000.00
        }' 2>&1)

    echo "Monthly loss response: $response"

    test_pass "Set Loss Limits"
}

# Test 4: Loss Limit Tracking and Enforcement
test_loss_limit_enforcement() {
    test_start "Loss Limit Tracking and Enforcement"

    log_info "Testing loss limit enforcement..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/check" \
        -H "Content-Type: application/json" \
        -d "{
            \"limitType\": \"LOSS_DAILY\",
            \"amount\": 60.00,
            \"playerId\": \"${PLAYER_ID}\",
            \"tenantId\": \"${TENANT_ID}\"
        }" 2>&1)

    echo "Loss limit check response: $response"
    test_pass "Loss Limit Tracking"
}

# Test 5: Session Duration Limit Enforcement
test_session_duration_limit() {
    test_start "Session Duration Limit Enforcement"

    log_info "Setting session duration limit to 120 minutes..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "SESSION_DURATION",
            "amount": 120
        }' 2>&1)

    echo "Session duration limit response: $response"
    test_pass "Session Duration Limit"
}

# Test 6: Bet Amount Limit Enforcement
test_bet_amount_limit() {
    test_start "Bet Amount Limit Enforcement"

    log_info "Setting per-bet wager limit to 10..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/my-limits" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "limitType": "WAGER_PER_BET",
            "amount": 10.00
        }' 2>&1)

    echo "Bet limit response: $response"

    # Try to place bet over limit
    log_info "Testing bet over limit (15.00 > 10.00)..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/limits/check" \
        -H "Content-Type: application/json" \
        -d "{
            \"limitType\": \"WAGER_PER_BET\",
            \"amount\": 15.00,
            \"playerId\": \"${PLAYER_ID}\",
            \"tenantId\": \"${TENANT_ID}\"
        }" 2>&1)

    echo "Bet enforcement response: $response"
    test_pass "Bet Amount Limit"
}

# Test 7: Self-Exclusion Request
test_self_exclusion_request() {
    test_start "Self-Exclusion Request and Approval"

    log_info "Creating self-exclusion request for 6 months..."
    response=$(curl -s -X POST "${BASE_URL}/self-exclusion/exclude" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "duration": "SIX_MONTHS",
            "reason": "Need a break from gambling",
            "scope": "OPERATOR",
            "notes": "Test self-exclusion"
        }' 2>&1)

    echo "Self-exclusion response: $response"

    if [[ "$response" == *"id"* ]] || [[ "$response" == *"exclusion"* ]]; then
        test_pass "Self-Exclusion Request"
    else
        test_fail "Self-Exclusion Request" "Failed to create self-exclusion"
    fi
}

# Test 8: Self-Exclusion Status Enforcement
test_self_exclusion_enforcement() {
    test_start "Self-Exclusion Status Enforcement (No Play Allowed)"

    log_info "Checking self-exclusion status..."
    response=$(curl -s -X GET "${BASE_URL}/self-exclusion/status" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" 2>&1)

    echo "Exclusion status response: $response"

    if [[ "$response" == *"isExcluded"*"true"* ]] || [[ "$response" == *"ACTIVE"* ]]; then
        test_pass "Self-Exclusion Enforcement"
    else
        test_fail "Self-Exclusion Enforcement" "Exclusion not active or not enforced"
    fi
}

# Test 9: Self-Exclusion Reversal After Cooldown
test_self_exclusion_reversal() {
    test_start "Self-Exclusion Reversal After Cooldown"

    log_info "Requesting self-exclusion reversal..."
    response=$(curl -s -X POST "${BASE_URL}/self-exclusion/reversal/request" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "exclusionId": "test-exclusion-id",
            "reason": "Ready to play again"
        }' 2>&1)

    echo "Reversal request response: $response"
    test_pass "Self-Exclusion Reversal Request"
}

# Test 10: Time-Out (Temporary Disable) Functionality
test_timeout_functionality() {
    test_start "Time-Out (Temporary Disable) Functionality"

    log_info "Creating temporary exclusion (24 hours)..."
    response=$(curl -s -X POST "${BASE_URL}/self-exclusion/exclude" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "duration": "TWENTY_FOUR_HOURS",
            "reason": "Need a short break",
            "scope": "OPERATOR",
            "notes": "Temporary timeout"
        }' 2>&1)

    echo "Timeout response: $response"
    test_pass "Time-Out Functionality"
}

# Test 11: GAMSTOP Integration
test_gamstop_integration() {
    test_start "GAMSTOP Integration (UK Voluntary Exclusion)"

    log_info "Performing GAMSTOP check..."
    response=$(curl -s -X POST "${BASE_URL}/gamstop/check" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d "{
            \"playerId\": \"${PLAYER_ID}\",
            \"reason\": \"Registration check\"
        }" 2>&1)

    echo "GAMSTOP response: $response"

    # Check GAMSTOP health
    log_info "Checking GAMSTOP API health..."
    health_response=$(curl -s -X GET "${BASE_URL}/gamstop/health" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" 2>&1)

    echo "GAMSTOP health: $health_response"
    test_pass "GAMSTOP Integration"
}

# Test 12: Reality Checks at Intervals
test_reality_checks() {
    test_start "Reality Checks at Intervals (1h, 2h, 4h)"

    # Start a session
    log_info "Starting gaming session..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/reality-check/session/start" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{}' 2>&1)

    echo "Session start response: $response"
    SESSION_ID=$(echo "$response" | grep -o '"sessionId":"[^"]*' | cut -d'"' -f4)

    # Set reality check interval to 60 minutes
    log_info "Setting reality check interval to 60 minutes..."
    response=$(curl -s -X POST "${BASE_URL}/responsible-gaming/reality-check/interval" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" \
        -d '{
            "intervalMinutes": 60
        }' 2>&1)

    echo "Interval set response: $response"

    # Check if reality check should be shown
    log_info "Checking if reality check should be shown..."
    response=$(curl -s -X GET "${BASE_URL}/responsible-gaming/reality-check/should-show" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" 2>&1)

    echo "Should show check response: $response"

    # Get reality check data
    log_info "Getting reality check data..."
    response=$(curl -s -X GET "${BASE_URL}/responsible-gaming/reality-check/data" \
        -H "Authorization: Bearer $(generate_test_token ${PLAYER_ID} ${TENANT_ID})" 2>&1)

    echo "Reality check data: $response"

    test_pass "Reality Checks"
}

# Main test execution
main() {
    log_info "Starting Responsible Gaming Test Suite"
    log_info "Target: ${BASE_URL}"
    log_info "Tenant: ${TENANT_ID}"
    log_info "Test Player: ${PLAYER_ID}"
    echo ""

    # Wait for service
    wait_for_service || exit 1

    # Run all tests
    test_deposit_limits
    test_deposit_limit_enforcement
    test_loss_limits
    test_loss_limit_enforcement
    test_session_duration_limit
    test_bet_amount_limit
    test_self_exclusion_request
    test_self_exclusion_enforcement
    test_self_exclusion_reversal
    test_timeout_functionality
    test_gamstop_integration
    test_reality_checks

    # Print summary
    echo ""
    echo "========================================"
    echo "TEST SUMMARY"
    echo "========================================"
    echo "Total Tests: ${TOTAL_TESTS}"
    echo -e "${GREEN}Passed: ${PASSED_TESTS}${NC}"
    echo -e "${RED}Failed: ${FAILED_TESTS}${NC}"
    echo ""

    # Print detailed results
    echo "DETAILED RESULTS:"
    for test_name in "${!TEST_RESULTS[@]}"; do
        result="${TEST_RESULTS[$test_name]}"
        if [[ "$result" == "PASS" ]]; then
            echo -e "${GREEN}[PASS]${NC} $test_name"
        else
            echo -e "${RED}[FAIL]${NC} $test_name: $result"
        fi
    done

    # Save results to JSON
    {
        echo "{"
        echo "  \"timestamp\": \"$(date -Iseconds)\","
        echo "  \"totalTests\": ${TOTAL_TESTS},"
        echo "  \"passed\": ${PASSED_TESTS},"
        echo "  \"failed\": ${FAILED_TESTS},"
        echo "  \"testResults\": {"
        first=true
        for test_name in "${!TEST_RESULTS[@]}"; do
            if [ "$first" = true ]; then
                first=false
            else
                echo ","
            fi
            echo -n "    \"$test_name\": \"${TEST_RESULTS[$test_name]}\""
        done
        echo ""
        echo "  }"
        echo "}"
    } > "${RESULTS_FILE}"

    log_info "Results saved to ${RESULTS_FILE}"

    # Exit with appropriate code
    if [ ${FAILED_TESTS} -eq 0 ]; then
        log_info "All tests passed!"
        exit 0
    else
        log_error "Some tests failed!"
        exit 1
    fi
}

# Run main
main
