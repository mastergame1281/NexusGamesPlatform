#!/bin/bash

# Login to get token
LOGIN_RESPONSE=$(curl -s -X POST "https://api.staging.nexusgames.xyz/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"goldplaytest17359@test.com","password":"Test123456!","tenantId":"39ff4432-4000-4ea5-9d5e-8bc6076b40ff"}')

echo "Login response: $LOGIN_RESPONSE"

TOKEN=$(echo "$LOGIN_RESPONSE" | python -c "import sys,json;d=json.load(sys.stdin);print(d.get('accessToken','ERROR'))" 2>/dev/null)
echo "Token: ${TOKEN:0:50}..."

# Make deposit request
echo ""
echo "=== Deposit Request ==="
curl -s -X POST "https://api.staging.nexusgames.xyz/money/api/v1/payments/deposit" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 800,
    "currency": "BDT",
    "paymentMethodId": "bbfe3243-edc5-4ef0-a711-78feb0482476",
    "walletId": "1caa79d7-6748-43c7-a494-f4c8ffa39c09",
    "paymentDetails": {
      "serviceType": "p2c_qr"
    },
    "returnUrl": "https://goldplay.nexusgames.xyz/payment/callback"
  }' | python -m json.tool 2>/dev/null || echo "Raw response printed above"
