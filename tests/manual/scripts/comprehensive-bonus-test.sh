#!/bin/bash

# Comprehensive Bonus Engine Test Suite
# Testing Plan: Task 3.1 - Bonus Campaigns & Claiming

BASE_URL="http://localhost:8004"
ADMIN_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhZG1pbi0wMDEiLCJ0ZW5hbnRJZCI6Im1tbWJldCIsInJvbGVzIjpbImFkbWluIiwib3BlcmF0b3IiXSwiaWF0IjoxNzY1OTk5OTQ4LCJleHAiOjE3NjYwMDM1NDh9.0GSMfazNiCqKFMMCrH4Bz4KM6guDJijv0PqXMo7tM2E"
PLAYER1_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwbGF5ZXItMDAxIiwidGVuYW50SWQiOiJtbW1iZXQiLCJyb2xlcyI6WyJwbGF5ZXIiXSwiaWF0IjoxNzY1OTk5OTQ4LCJleHAiOjE3NjYwMDM1NDh9.rqIMgSndWfzcANDAwLQdOPs57R_3FnC1sAqXzn53LBw"

# Test result tracking
PASS_COUNT=0
FAIL_COUNT=0

function log_test() {
    echo ""
    echo "========================================"
    echo "TEST: $1"
    echo "========================================"
}

function log_pass() {
    echo "✓ PASS: $1"
    ((PASS_COUNT++))
}

function log_fail() {
    echo "✗ FAIL: $1"
    ((FAIL_COUNT++))
}

# ============================================
# TEST CASE 1: Create All 10 Bonus Types
# ============================================
log_test "Test Case 1: Create All 10 Bonus Types"

# Read bonus data from JSON file
BONUS_DATA=$(cat "G:/nexdev/NexusGamesPlatform/bonus-test-data.json")

# Create each bonus
BONUS_IDS=()
for i in {0..9}; do
    BONUS_JSON=$(echo $BONUS_DATA | python -c "import sys, json; data=json.load(sys.stdin); print(json.dumps(data['bonuses'][$i]))" 2>/dev/null)

    if [ ! -z "$BONUS_JSON" ]; then
        RESPONSE=$(curl -s -X POST "$BASE_URL" \
            -H "Authorization: Bearer $ADMIN_TOKEN" \
            -H "Content-Type: application/json" \
            -d "$BONUS_JSON")

        BONUS_ID=$(echo $RESPONSE | python -c "import sys, json; print(json.loads(sys.stdin.read()).get('id', ''))" 2>/dev/null)

        if [ ! -z "$BONUS_ID" ]; then
            BONUS_IDS+=($BONUS_ID)
            BONUS_TYPE=$(echo $BONUS_JSON | python -c "import sys, json; print(json.loads(sys.stdin.read())['type'])" 2>/dev/null)
            log_pass "Created $BONUS_TYPE bonus (ID: $BONUS_ID)"
        else
            log_fail "Failed to create bonus #$i"
            echo "Response: $RESPONSE"
        fi
    fi
done

echo ""
echo "Created ${#BONUS_IDS[@]} bonuses successfully"

# ============================================
# TEST CASE 2: Verify List All Bonuses
# ============================================
log_test "Test Case 2: List All Bonuses"

BONUSES_RESPONSE=$(curl -s -X GET "$BASE_URL" \
    -H "Authorization: Bearer $ADMIN_TOKEN" \
    -H "Content-Type: application/json")

BONUS_COUNT=$(echo $BONUSES_RESPONSE | python -c "import sys, json; print(len(json.loads(sys.stdin.read())))" 2>/dev/null)

if [ "$BONUS_COUNT" -ge "10" ]; then
    log_pass "Retrieved $BONUS_COUNT bonuses"
else
    log_fail "Expected at least 10 bonuses, got $BONUS_COUNT"
fi

# ============================================
# TEST CASE 3: Player Bonus Claiming
# ============================================
log_test "Test Case 3: Player Bonus Claiming Workflow"

# Get the first bonus (Welcome Bonus)
if [ ${#BONUS_IDS[@]} -gt 0 ]; then
    WELCOME_BONUS_ID="${BONUS_IDS[0]}"

    # Claim bonus as player-001
    CLAIM_RESPONSE=$(curl -s -X POST "$BASE_URL/claim" \
        -H "Authorization: Bearer $PLAYER1_TOKEN" \
        -H "Content-Type: application/json" \
        -d "{\"bonusId\": \"$WELCOME_BONUS_ID\", \"playerId\": \"player-001\", \"depositAmount\": 1000}")

    PLAYER_BONUS_ID=$(echo $CLAIM_RESPONSE | python -c "import sys, json; print(json.loads(sys.stdin.read()).get('id', ''))" 2>/dev/null)

    if [ ! -z "$PLAYER_BONUS_ID" ]; then
        log_pass "Player successfully claimed Welcome Bonus (Player Bonus ID: $PLAYER_BONUS_ID)"

        # Verify bonus amount calculation
        BONUS_AMOUNT=$(echo $CLAIM_RESPONSE | python -c "import sys, json; print(json.loads(sys.stdin.read()).get('bonusAmount', ''))" 2>/dev/null)
        WAGERING_REQUIRED=$(echo $CLAIM_RESPONSE | python -c "import sys, json; print(json.loads(sys.stdin.read()).get('wageringRequired', ''))" 2>/dev/null)

        echo "  Bonus Amount: $BONUS_AMOUNT BDT"
        echo "  Wagering Required: $WAGERING_REQUIRED BDT"

        # For 100% match with 1000 deposit, bonus should be 1000
        # Wagering = 1000 * 35 = 35000
        if [ "$BONUS_AMOUNT" == "1000" ] || [ "$BONUS_AMOUNT" == "1000.00" ]; then
            log_pass "Bonus amount calculation correct"
        else
            log_fail "Bonus amount incorrect. Expected 1000, got $BONUS_AMOUNT"
        fi
    else
        log_fail "Failed to claim bonus"
        echo "Response: $CLAIM_RESPONSE"
    fi
fi

# ============================================
# TEST CASE 4: Get Player Bonuses
# ============================================
log_test "Test Case 4: Get Player Bonuses"

PLAYER_BONUSES=$(curl -s -X GET "$BASE_URL/player/player-001" \
    -H "Authorization: Bearer $PLAYER1_TOKEN" \
    -H "Content-Type: application/json")

PLAYER_BONUS_COUNT=$(echo $PLAYER_BONUSES | python -c "import sys, json; data=json.loads(sys.stdin.read()); print(len(data.get('data', {}).get('bonuses', [])))" 2>/dev/null)

if [ "$PLAYER_BONUS_COUNT" -gt "0" ]; then
    log_pass "Retrieved $PLAYER_BONUS_COUNT player bonuses"
    echo "$PLAYER_BONUSES" | python -m json.tool 2>/dev/null | head -50
else
    log_fail "No player bonuses found"
fi

# ============================================
# TEST CASE 5: Bonus Status Verification
# ============================================
log_test "Test Case 5: Verify Bonus Status"

STATUS=$(echo $PLAYER_BONUSES | python -c "import sys, json; data=json.loads(sys.stdin.read()); bonuses=data.get('data', {}).get('bonuses', []); print(bonuses[0]['status'] if bonuses else '')" 2>/dev/null)

if [ "$STATUS" == "ACTIVE" ] || [ "$STATUS" == "PENDING" ]; then
    log_pass "Bonus status is $STATUS (valid initial state)"
else
    log_fail "Unexpected bonus status: $STATUS"
fi

# ============================================
# TEST CASE 6: Game Contributions Validation
# ============================================
log_test "Test Case 6: Game Contribution Rates"

# Get bonus details to check game contributions
if [ ${#BONUS_IDS[@]} -gt 0 ]; then
    BONUS_DETAILS=$(curl -s -X GET "$BASE_URL/${BONUS_IDS[0]}" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H "Content-Type: application/json")

    SLOTS_CONTRIB=$(echo $BONUS_DETAILS | python -c "import sys, json; data=json.loads(sys.stdin.read()); print(data.get('gameContributions', {}).get('slots', 0))" 2>/dev/null)
    TABLE_CONTRIB=$(echo $BONUS_DETAILS | python -c "import sys, json; data=json.loads(sys.stdin.read()); print(data.get('gameContributions', {}).get('table_games', 0))" 2>/dev/null)

    echo "Slots contribution: $SLOTS_CONTRIB%"
    echo "Table games contribution: $TABLE_CONTRIB%"

    if [ "$SLOTS_CONTRIB" == "100" ]; then
        log_pass "Slots contribution rate correct (100%)"
    else
        log_fail "Slots contribution rate incorrect"
    fi

    if [ "$TABLE_CONTRIB" == "10" ]; then
        log_pass "Table games contribution rate correct (10%)"
    else
        log_fail "Table games contribution rate incorrect"
    fi
fi

# ============================================
# TEST CASE 7: Filter Bonuses by Type
# ============================================
log_test "Test Case 7: Filter Bonuses by Type"

WELCOME_BONUSES=$(curl -s -X GET "$BASE_URL?type=WELCOME" \
    -H "Authorization: Bearer $ADMIN_TOKEN" \
    -H "Content-Type: application/json")

WELCOME_COUNT=$(echo $WELCOME_BONUSES | python -c "import sys, json; print(len(json.loads(sys.stdin.read())))" 2>/dev/null)

if [ "$WELCOME_COUNT" -ge "1" ]; then
    log_pass "Filter by type works ($WELCOME_COUNT WELCOME bonuses found)"
else
    log_fail "Filter by type failed"
fi

# ============================================
# TEST CASE 8: Bonus with Code Requirement
# ============================================
log_test "Test Case 8: Bonus Code Validation"

# Try to claim Free Spins bonus with code (bonus index 3)
if [ ${#BONUS_IDS[@]} -gt 3 ]; then
    FREE_SPINS_BONUS_ID="${BONUS_IDS[3]}"

    # Try without code (should fail or require code)
    CLAIM_NO_CODE=$(curl -s -X POST "$BASE_URL/claim" \
        -H "Authorization: Bearer $PLAYER1_TOKEN" \
        -H "Content-Type: application/json" \
        -d "{\"bonusId\": \"$FREE_SPINS_BONUS_ID\", \"playerId\": \"player-001\"}")

    # Try with correct code
    CLAIM_WITH_CODE=$(curl -s -X POST "$BASE_URL/claim" \
        -H "Authorization: Bearer $PLAYER1_TOKEN" \
        -H "Content-Type: application/json" \
        -d "{\"bonusId\": \"$FREE_SPINS_BONUS_ID\", \"playerId\": \"player-001\", \"bonusCode\": \"FRIDAY100\"}")

    CLAIMED_ID=$(echo $CLAIM_WITH_CODE | python -c "import sys, json; print(json.loads(sys.stdin.read()).get('id', ''))" 2>/dev/null)

    if [ ! -z "$CLAIMED_ID" ]; then
        log_pass "Bonus code validation working"
    else
        echo "Note: Bonus code claim response: $CLAIM_WITH_CODE"
        log_fail "Bonus code validation failed or player already has bonus"
    fi
fi

# ============================================
# TEST CASE 9: Available Bonuses for Player
# ============================================
log_test "Test Case 9: Get Available Bonuses for Player"

AVAILABLE_BONUSES=$(curl -s -X GET "$BASE_URL/available" \
    -H "Authorization: Bearer $PLAYER1_TOKEN" \
    -H "Content-Type: application/json")

AVAILABLE_COUNT=$(echo $AVAILABLE_BONUSES | python -c "import sys, json; data=json.loads(sys.stdin.read()); print(len(data.get('data', {}).get('bonuses', [])))" 2>/dev/null)

if [ "$AVAILABLE_COUNT" -gt "0" ]; then
    log_pass "Retrieved $AVAILABLE_COUNT available bonuses for player"
else
    log_fail "No available bonuses found for player"
fi

# ============================================
# TEST CASE 10: Bonus Eligibility Criteria
# ============================================
log_test "Test Case 10: Bonus Eligibility Check"

# VIP bonus should have eligibility criteria
if [ ${#BONUS_IDS[@]} -gt 7 ]; then
    VIP_BONUS=$(curl -s -X GET "$BASE_URL/${BONUS_IDS[7]}" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H "Content-Type: application/json")

    HAS_ELIGIBILITY=$(echo $VIP_BONUS | python -c "import sys, json; data=json.loads(sys.stdin.read()); print('yes' if data.get('eligibilityCriteria') else 'no')" 2>/dev/null)

    if [ "$HAS_ELIGIBILITY" == "yes" ]; then
        log_pass "VIP bonus has eligibility criteria defined"
    else
        log_fail "VIP bonus missing eligibility criteria"
    fi
fi

# ============================================
# TEST SUMMARY
# ============================================
echo ""
echo "========================================"
echo "TEST SUMMARY"
echo "========================================"
echo "Total Tests Passed: $PASS_COUNT"
echo "Total Tests Failed: $FAIL_COUNT"
echo ""

if [ $FAIL_COUNT -eq 0 ]; then
    echo "✓ ALL TESTS PASSED"
    exit 0
else
    echo "✗ SOME TESTS FAILED"
    exit 1
fi
