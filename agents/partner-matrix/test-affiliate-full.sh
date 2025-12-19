#!/bin/bash
# Full Affiliate System Test - PartnerMatrix
# Usage: bash test-affiliate-full.sh

BASE_URL="http://localhost:3008"
set -e

echo "=========================================="
echo "FULL AFFILIATE SYSTEM TEST"
echo "=========================================="

# Phase 1: Registration & Auth
echo -e "\n[Phase 1] Registration & Auth"

echo "1. Register new affiliate..."
REGISTER_RESP=$(curl -s -X POST "$BASE_URL/affiliates" \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Test Affiliate Co",
    "contactEmail": "test-aff-'$(date +%s)'@test.com",
    "contactPhone": "+1234567890",
    "website": "https://test-affiliate.com",
    "type": "AFFILIATE",
    "defaultCurrency": "USD",
    "timezone": "UTC",
    "password": "TestPass123!"
  }')
echo "$REGISTER_RESP" | python -m json.tool 2>/dev/null || echo "$REGISTER_RESP"

AFFILIATE_ID=$(echo "$REGISTER_RESP" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
AFFILIATE_EMAIL=$(echo "$REGISTER_RESP" | grep -o '"contactEmail":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "Affiliate ID: $AFFILIATE_ID"

echo -e "\n1b. Activate affiliate..."
curl -s -X POST "$BASE_URL/affiliates/$AFFILIATE_ID/activate" | python -m json.tool 2>/dev/null

echo -e "\n2. Login as affiliate..."
LOGIN_RESP=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\": \"$AFFILIATE_EMAIL\", \"password\": \"TestPass123!\"}")
echo "$LOGIN_RESP" | python -m json.tool 2>/dev/null || echo "$LOGIN_RESP"

ACCESS_TOKEN=$(echo "$LOGIN_RESP" | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)
REFRESH_TOKEN=$(echo "$LOGIN_RESP" | grep -o '"refreshToken":"[^"]*"' | cut -d'"' -f4)
echo "Access Token: ${ACCESS_TOKEN:0:50}..."

echo -e "\n3. Get profile (UI endpoint)..."
curl -s -X GET "$BASE_URL/auth/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | python -m json.tool 2>/dev/null

# Phase 2: KYC Flow
echo -e "\n[Phase 2] KYC Flow"

echo "4. Submit KYC..."
curl -s -X POST "$BASE_URL/affiliates/$AFFILIATE_ID/kyc/submit" \
  -H "Content-Type: application/json" \
  -d '{
    "documentType": "PASSPORT",
    "documentNumber": "AB123456",
    "documentUrl": "https://docs.test/passport.pdf"
  }' | python -m json.tool 2>/dev/null

echo -e "\n5. Check KYC status..."
curl -s -X GET "$BASE_URL/affiliates/$AFFILIATE_ID/kyc/status" | python -m json.tool 2>/dev/null

echo -e "\n6. Approve KYC..."
curl -s -X POST "$BASE_URL/affiliates/$AFFILIATE_ID/kyc/approve" \
  -H "Content-Type: application/json" \
  -d '{"reviewerId": "admin-001", "notes": "Documents verified"}' | python -m json.tool 2>/dev/null

# Phase 3: Commission Deal
echo -e "\n[Phase 3] Commission Deal Setup"

echo "7. Create commission deal..."
DEAL_RESP=$(curl -s -X POST "$BASE_URL/commissions/deals" \
  -H "Content-Type: application/json" \
  -d "{
    \"affiliateId\": \"$AFFILIATE_ID\",
    \"dealType\": \"REVENUE_SHARE\",
    \"percentage\": 25,
    \"minimumPlayers\": 10
  }")
echo "$DEAL_RESP" | python -m json.tool 2>/dev/null || echo "$DEAL_RESP"

echo -e "\n8. Get active deal..."
curl -s -X GET "$BASE_URL/commissions/deals/$AFFILIATE_ID/active" | python -m json.tool 2>/dev/null

# Phase 4: Marketing & Tracking
echo -e "\n[Phase 4] Marketing & Tracking"

echo "9. Generate tracking link..."
LINK_RESP=$(curl -s -X POST "$BASE_URL/marketing/links/generate" \
  -H "Content-Type: application/json" \
  -d "{
    \"affiliateId\": \"$AFFILIATE_ID\",
    \"campaignName\": \"summer-promo\",
    \"targetUrl\": \"https://casino.com\"
  }")
echo "$LINK_RESP" | python -m json.tool 2>/dev/null || echo "$LINK_RESP"

echo -e "\n10. Get marketing materials..."
curl -s -X GET "$BASE_URL/marketing/materials/$AFFILIATE_ID" | python -m json.tool 2>/dev/null

echo -e "\n11. Track click..."
CLICK_RESP=$(curl -s -X POST "$BASE_URL/tracking/click" \
  -H "Content-Type: application/json" \
  -d "{
    \"affiliateId\": \"$AFFILIATE_ID\",
    \"campaignId\": \"summer-promo\",
    \"referrer\": \"https://google.com\",
    \"landingPage\": \"https://casino.com/promo\"
  }")
echo "$CLICK_RESP" | python -m json.tool 2>/dev/null || echo "$CLICK_RESP"
CLICK_ID=$(echo "$CLICK_RESP" | grep -o '"clickId":"[^"]*"' | cut -d'"' -f4)

echo -e "\n12. Track player registration..."
PLAYER_ID="player-$(date +%s)"
curl -s -X POST "$BASE_URL/tracking/registration" \
  -H "Content-Type: application/json" \
  -d "{
    \"affiliateId\": \"$AFFILIATE_ID\",
    \"playerId\": \"$PLAYER_ID\",
    \"clickId\": \"$CLICK_ID\",
    \"ip\": \"192.168.1.100\",
    \"userAgent\": \"Mozilla/5.0\"
  }" | python -m json.tool 2>/dev/null

echo -e "\n13. Track deposit..."
curl -s -X POST "$BASE_URL/tracking/deposit" \
  -H "Content-Type: application/json" \
  -d "{
    \"affiliateId\": \"$AFFILIATE_ID\",
    \"playerId\": \"$PLAYER_ID\",
    \"depositData\": {\"amount\": 100, \"currency\": \"USD\", \"isFirstDeposit\": true}
  }" | python -m json.tool 2>/dev/null

# Phase 5: Reporting (UI Endpoints)
echo -e "\n[Phase 5] Reporting (UI Endpoints)"

echo "14. Get dashboard..."
curl -s -X GET "$BASE_URL/reports/dashboard/$AFFILIATE_ID" | python -m json.tool 2>/dev/null

echo -e "\n15. Get player report..."
curl -s -X GET "$BASE_URL/reports/players/$AFFILIATE_ID?startDate=2024-01-01&endDate=2025-12-31" | python -m json.tool 2>/dev/null

echo -e "\n16. Get commission report..."
curl -s -X GET "$BASE_URL/reports/commissions/$AFFILIATE_ID/monthly" | python -m json.tool 2>/dev/null

echo -e "\n17. Get performance metrics..."
curl -s -X GET "$BASE_URL/reports/performance/$AFFILIATE_ID/monthly" | python -m json.tool 2>/dev/null

echo -e "\n17b. Get tracking stats..."
curl -s -X GET "$BASE_URL/tracking/stats/$AFFILIATE_ID?period=month" | python -m json.tool 2>/dev/null

# Phase 6: Commission & Payment
echo -e "\n[Phase 6] Commission & Payment"

echo "18. Calculate commission..."
curl -s -X POST "$BASE_URL/commissions/calculate" \
  -H "Content-Type: application/json" \
  -d "{
    \"playerId\": \"$PLAYER_ID\",
    \"activity\": {\"deposits\": 100, \"ngr\": 50},
    \"period\": \"2024-12\"
  }" | python -m json.tool 2>/dev/null

echo -e "\n19. Get commissions..."
COMM_RESP=$(curl -s -X GET "$BASE_URL/commissions?affiliateId=$AFFILIATE_ID&status=PENDING")
echo "$COMM_RESP" | python -m json.tool 2>/dev/null || echo "$COMM_RESP"
COMMISSION_ID=$(echo "$COMM_RESP" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

echo -e "\n20. Get commission summary..."
curl -s -X GET "$BASE_URL/commissions/summary/$AFFILIATE_ID/2024-12" | python -m json.tool 2>/dev/null

if [ -n "$COMMISSION_ID" ]; then
  echo -e "\n21. Approve commission..."
  curl -s -X PATCH "$BASE_URL/commissions/$COMMISSION_ID/approve" | python -m json.tool 2>/dev/null
fi

echo -e "\n22. Create payment..."
PAYMENT_RESP=$(curl -s -X POST "$BASE_URL/payments" \
  -H "Content-Type: application/json" \
  -d "{
    \"affiliateId\": \"$AFFILIATE_ID\",
    \"amount\": 12.50,
    \"currency\": \"USD\",
    \"method\": \"BANK_TRANSFER\"
  }")
echo "$PAYMENT_RESP" | python -m json.tool 2>/dev/null || echo "$PAYMENT_RESP"

echo -e "\n23. Get payment history..."
curl -s -X GET "$BASE_URL/payments/history/$AFFILIATE_ID" | python -m json.tool 2>/dev/null

# Phase 7: Hierarchy (UI Endpoints)
echo -e "\n[Phase 7] Hierarchy (UI Endpoints)"

echo "24. Get hierarchy..."
curl -s -X GET "$BASE_URL/affiliates/$AFFILIATE_ID/hierarchy" | python -m json.tool 2>/dev/null

echo -e "\n25. Get network stats..."
curl -s -X GET "$BASE_URL/affiliates/$AFFILIATE_ID/network-stats" | python -m json.tool 2>/dev/null

echo -e "\n26. Get downline..."
curl -s -X GET "$BASE_URL/affiliates/$AFFILIATE_ID/downline?depth=3" | python -m json.tool 2>/dev/null

# Phase 8: Account Management
echo -e "\n[Phase 8] Account Management"

echo "27. Refresh token..."
curl -s -X POST "$BASE_URL/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\": \"$REFRESH_TOKEN\"}" | python -m json.tool 2>/dev/null

echo -e "\n28. Change password..."
curl -s -X POST "$BASE_URL/auth/password/change" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword": "TestPass123!", "newPassword": "NewPass456!"}' | python -m json.tool 2>/dev/null

echo -e "\n29. Regenerate API key..."
curl -s -X POST "$BASE_URL/auth/api-key/regenerate" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | python -m json.tool 2>/dev/null

echo -e "\n=========================================="
echo "TEST COMPLETE"
echo "Affiliate ID: $AFFILIATE_ID"
echo "=========================================="
