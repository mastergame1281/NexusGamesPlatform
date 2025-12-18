#!/bin/bash
#
# KYC/AML Test Suite
# Tests all 11 test cases for Task 4.2
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
AUTH_SERVICE="http://auth-service.applications.svc.cluster.local:3000"
MONEY_MATRIX="http://money-matrix.applications.svc.cluster.local:3005"

# Test results
PASSED=0
FAILED=0
TOTAL=0

# Helper functions
log_test() {
    echo -e "\n${YELLOW}========================================${NC}"
    echo -e "${YELLOW}TEST $1: $2${NC}"
    echo -e "${YELLOW}========================================${NC}"
    TOTAL=$((TOTAL + 1))
}

log_pass() {
    echo -e "${GREEN}✓ PASS${NC}: $1"
    PASSED=$((PASSED + 1))
}

log_fail() {
    echo -e "${RED}✗ FAIL${NC}: $1"
    FAILED=$((FAILED + 1))
}

log_info() {
    echo -e "ℹ INFO: $1"
}

# Get authentication token
get_auth_token() {
    log_info "Attempting to register and login..."

    # Try to register a test user
    REGISTER_RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/auth/register" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "kyctest@example.com",
            "password": "Test123!@#",
            "firstName": "KYC",
            "lastName": "TestUser",
            "dateOfBirth": "1990-01-01",
            "country": "USA"
        }' 2>&1 || echo '{"error":"registration failed"}')

    log_info "Register response: $REGISTER_RESPONSE"

    # Login
    LOGIN_RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "kyctest@example.com",
            "password": "Test123!@#"
        }' 2>&1 || echo '{"error":"login failed"}')

    log_info "Login response: $LOGIN_RESPONSE"

    # Extract token (using grep/sed since jq might not be available)
    TOKEN=$(echo "$LOGIN_RESPONSE" | grep -o '"accessToken":"[^"]*"' | sed 's/"accessToken":"//;s/"$//' || echo "")

    if [ -z "$TOKEN" ]; then
        log_fail "Failed to obtain authentication token"
        return 1
    fi

    PLAYER_ID=$(echo "$LOGIN_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | sed 's/"id":"//;s/"$//' || echo "")

    log_info "Token obtained: ${TOKEN:0:20}..."
    log_info "Player ID: $PLAYER_ID"

    export AUTH_TOKEN="$TOKEN"
    export PLAYER_ID="$PLAYER_ID"
}

# ==========================================
# TEST 1: KYC Tier 1 (Basic) - Email Verification
# ==========================================
test_kyc_tier1() {
    log_test "1" "KYC Tier 1 (Basic): Email verification"

    # Initiate email verification
    RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/kyc/verify/initiate" \
        -H "Authorization: Bearer $AUTH_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "verificationType": "EMAIL",
            "callbackUrl": "http://example.com/callback",
            "successUrl": "http://example.com/success"
        }' 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"verificationType":"EMAIL"'; then
        log_pass "Email verification initiated successfully"

        # Extract verification ID
        VERIFICATION_ID=$(echo "$RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | sed 's/"id":"//;s/"$//')
        export EMAIL_VERIFICATION_ID="$VERIFICATION_ID"
        log_info "Verification ID: $VERIFICATION_ID"

        # Check if level is LEVEL_1
        if echo "$RESPONSE" | grep -q '"level":"LEVEL_1"'; then
            log_pass "Correct KYC level assigned (LEVEL_1)"
        else
            log_fail "Incorrect KYC level"
        fi
    else
        log_fail "Email verification initiation failed"
    fi
}

# ==========================================
# TEST 2: KYC Tier 2 (Intermediate) - Government ID
# ==========================================
test_kyc_tier2() {
    log_test "2" "KYC Tier 2 (Intermediate): Government ID verification"

    # Initiate identity verification
    RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/kyc/verify/initiate" \
        -H "Authorization: Bearer $AUTH_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "verificationType": "IDENTITY",
            "callbackUrl": "http://example.com/callback"
        }' 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"verificationType":"IDENTITY"'; then
        log_pass "Identity verification initiated successfully"

        VERIFICATION_ID=$(echo "$RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | sed 's/"id":"//;s/"$//')
        export IDENTITY_VERIFICATION_ID="$VERIFICATION_ID"

        # Check if level is LEVEL_2
        if echo "$RESPONSE" | grep -q '"level":"LEVEL_2"'; then
            log_pass "Correct KYC level assigned (LEVEL_2)"
        else
            log_fail "Incorrect KYC level"
        fi
    else
        log_fail "Identity verification initiation failed"
    fi
}

# ==========================================
# TEST 3: KYC Tier 3 (Advanced) - Enhanced Due Diligence
# ==========================================
test_kyc_tier3() {
    log_test "3" "KYC Tier 3 (Advanced): Enhanced Due Diligence"

    # Initiate EDD
    RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/kyc/verify/initiate" \
        -H "Authorization: Bearer $AUTH_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "verificationType": "ENHANCED_DUE_DILIGENCE",
            "callbackUrl": "http://example.com/callback"
        }' 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"verificationType":"ENHANCED_DUE_DILIGENCE"'; then
        log_pass "EDD verification initiated successfully"

        # Check if level is LEVEL_3
        if echo "$RESPONSE" | grep -q '"level":"LEVEL_3"'; then
            log_pass "Correct KYC level assigned (LEVEL_3)"
        else
            log_fail "Incorrect KYC level"
        fi
    else
        log_fail "EDD verification initiation failed"
    fi
}

# ==========================================
# TEST 4: Document Upload and Verification
# ==========================================
test_document_upload() {
    log_test "4" "Document upload and verification"

    if [ -z "$IDENTITY_VERIFICATION_ID" ]; then
        log_fail "No verification ID available for document upload"
        return
    fi

    # Submit a passport document
    RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/kyc/documents/submit" \
        -H "Authorization: Bearer $AUTH_TOKEN" \
        -H "Content-Type: application/json" \
        -d "{
            \"verificationId\": \"$IDENTITY_VERIFICATION_ID\",
            \"documentType\": \"PASSPORT\",
            \"fileName\": \"passport.jpg\",
            \"mimeType\": \"image/jpeg\",
            \"fileSize\": 102400,
            \"base64Data\": \"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==\"
        }" 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"documentType":"PASSPORT"'; then
        log_pass "Document submitted successfully"

        if echo "$RESPONSE" | grep -q '"status":"PENDING_VERIFICATION"'; then
            log_pass "Document status is PENDING_VERIFICATION"
        fi
    else
        log_fail "Document submission failed"
    fi
}

# ==========================================
# TEST 5: KYC Status Transitions
# ==========================================
test_status_transitions() {
    log_test "5" "KYC status transitions (PENDING → SUBMITTED → APPROVED/REJECTED)"

    # Get verification status
    RESPONSE=$(curl -s -X GET "$AUTH_SERVICE/kyc/verify/status" \
        -H "Authorization: Bearer $AUTH_TOKEN" 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"status"'; then
        log_pass "Retrieved verification status successfully"

        # Check for various statuses
        if echo "$RESPONSE" | grep -q '"status":"PENDING"\|"status":"SUBMITTED"\|"status":"IN_PROGRESS"'; then
            log_pass "Status shows correct workflow state"
        else
            log_info "Status: $(echo "$RESPONSE" | grep -o '"status":"[^"]*"')"
        fi
    else
        log_fail "Failed to retrieve verification status"
    fi
}

# ==========================================
# TEST 6: Get Current KYC Level
# ==========================================
test_current_level() {
    log_test "6" "Get current KYC level"

    RESPONSE=$(curl -s -X GET "$AUTH_SERVICE/kyc/level" \
        -H "Authorization: Bearer $AUTH_TOKEN" 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"currentLevel"'; then
        LEVEL=$(echo "$RESPONSE" | grep -o '"currentLevel":"[^"]*"' | sed 's/"currentLevel":"//;s/"$//')
        log_pass "Current KYC level retrieved: $LEVEL"
    else
        log_fail "Failed to get current KYC level"
    fi
}

# ==========================================
# TEST 7: PEP Screening
# ==========================================
test_pep_screening() {
    log_test "7" "PEP (Politically Exposed Person) Screening"

    RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/kyc/screening/pep" \
        -H "Authorization: Bearer $AUTH_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "firstName": "John",
            "lastName": "Doe",
            "dateOfBirth": "1970-01-01",
            "country": "USA"
        }' 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"isPep"'; then
        IS_PEP=$(echo "$RESPONSE" | grep -o '"isPep":[^,}]*' | sed 's/"isPep"://')
        log_pass "PEP screening completed (isPep: $IS_PEP)"
    else
        log_fail "PEP screening failed"
    fi
}

# ==========================================
# TEST 8: Sanctions Screening
# ==========================================
test_sanctions_screening() {
    log_test "8" "Sanctions List Screening"

    RESPONSE=$(curl -s -X POST "$AUTH_SERVICE/kyc/screening/sanctions" \
        -H "Authorization: Bearer $AUTH_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "firstName": "John",
            "lastName": "Doe",
            "dateOfBirth": "1970-01-01",
            "country": "USA"
        }' 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"isSanctioned"'; then
        IS_SANCTIONED=$(echo "$RESPONSE" | grep -o '"isSanctioned":[^,}]*' | sed 's/"isSanctioned"://')
        log_pass "Sanctions screening completed (isSanctioned: $IS_SANCTIONED)"
    else
        log_fail "Sanctions screening failed"
    fi
}

# ==========================================
# TEST 9: AML Risk Scoring
# ==========================================
test_aml_risk_scoring() {
    log_test "9" "AML Risk Scoring"

    if [ -z "$PLAYER_ID" ]; then
        log_fail "No player ID available for AML testing"
        return
    fi

    # Get player risk score
    RESPONSE=$(curl -s -X GET "$MONEY_MATRIX/aml/risk-score/$PLAYER_ID/default" 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"overallScore"\|"riskLevel"'; then
        RISK_SCORE=$(echo "$RESPONSE" | grep -o '"overallScore":[^,}]*' | sed 's/"overallScore"://')
        RISK_LEVEL=$(echo "$RESPONSE" | grep -o '"riskLevel":"[^"]*"' | sed 's/"riskLevel":"//;s/"$//')
        log_pass "AML risk score retrieved (Score: $RISK_SCORE, Level: $RISK_LEVEL)"
    else
        log_fail "Failed to get AML risk score"
    fi
}

# ==========================================
# TEST 10: AML Transaction Analysis
# ==========================================
test_aml_transaction_analysis() {
    log_test "10" "AML Transaction Analysis"

    # Analyze a large transaction
    RESPONSE=$(curl -s -X POST "$MONEY_MATRIX/aml/analyze" \
        -H "Content-Type: application/json" \
        -d "{
            \"transactionId\": \"txn-test-$(date +%s)\",
            \"playerId\": \"$PLAYER_ID\",
            \"tenantId\": \"default\",
            \"type\": \"deposit\",
            \"amount\": 15000,
            \"currency\": \"EUR\",
            \"paymentMethod\": \"credit_card\",
            \"ipAddress\": \"192.168.1.1\",
            \"countryCode\": \"USA\",
            \"timestamp\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"
        }" 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"riskLevel"'; then
        RISK_LEVEL=$(echo "$RESPONSE" | grep -o '"riskLevel":"[^"]*"' | sed 's/"riskLevel":"//;s/"$//')
        ACTION=$(echo "$RESPONSE" | grep -o '"action":"[^"]*"' | sed 's/"action":"//;s/"$//')
        log_pass "Transaction analyzed (Risk: $RISK_LEVEL, Action: $ACTION)"

        # Check for flags
        if echo "$RESPONSE" | grep -q '"flags"'; then
            log_info "Flags detected in transaction"
        fi
    else
        log_fail "Transaction analysis failed"
    fi
}

# ==========================================
# TEST 11: SAR Generation
# ==========================================
test_sar_generation() {
    log_test "11" "SAR (Suspicious Activity Report) Generation"

    if [ -z "$PLAYER_ID" ]; then
        log_fail "No player ID available for SAR testing"
        return
    fi

    RESPONSE=$(curl -s -X POST "$MONEY_MATRIX/aml/generate-sar" \
        -H "Content-Type: application/json" \
        -d "{
            \"playerId\": \"$PLAYER_ID\",
            \"tenantId\": \"default\",
            \"reason\": \"Multiple large transactions with suspicious patterns detected during automated testing\"
        }" 2>&1)

    log_info "Response: $RESPONSE"

    if echo "$RESPONSE" | grep -q '"reportId"\|"status"'; then
        REPORT_ID=$(echo "$RESPONSE" | grep -o '"reportId":"[^"]*"' | sed 's/"reportId":"//;s/"$//')
        log_pass "SAR generated successfully (Report ID: $REPORT_ID)"
    else
        log_fail "SAR generation failed"
    fi
}

# ==========================================
# Main Test Execution
# ==========================================
main() {
    echo -e "${YELLOW}╔════════════════════════════════════════════════════════╗${NC}"
    echo -e "${YELLOW}║  KYC/AML Compliance Testing Suite - Task 4.2         ║${NC}"
    echo -e "${YELLOW}╚════════════════════════════════════════════════════════╝${NC}"
    echo ""
    echo "Auth Service: $AUTH_SERVICE"
    echo "Money Matrix: $MONEY_MATRIX"
    echo ""

    # Get authentication token
    get_auth_token || {
        echo -e "${RED}Failed to authenticate. Cannot proceed with tests.${NC}"
        exit 1
    }

    # Run all tests
    test_kyc_tier1
    test_kyc_tier2
    test_kyc_tier3
    test_document_upload
    test_status_transitions
    test_current_level
    test_pep_screening
    test_sanctions_screening
    test_aml_risk_scoring
    test_aml_transaction_analysis
    test_sar_generation

    # Print summary
    echo ""
    echo -e "${YELLOW}╔════════════════════════════════════════════════════════╗${NC}"
    echo -e "${YELLOW}║  TEST SUMMARY                                          ║${NC}"
    echo -e "${YELLOW}╚════════════════════════════════════════════════════════╝${NC}"
    echo -e "Total Tests:  $TOTAL"
    echo -e "${GREEN}Passed:       $PASSED${NC}"
    echo -e "${RED}Failed:       $FAILED${NC}"
    echo ""

    if [ $FAILED -eq 0 ]; then
        echo -e "${GREEN}✓ ALL TESTS PASSED!${NC}"
        exit 0
    else
        echo -e "${RED}✗ SOME TESTS FAILED${NC}"
        exit 1
    fi
}

# Run main
main
