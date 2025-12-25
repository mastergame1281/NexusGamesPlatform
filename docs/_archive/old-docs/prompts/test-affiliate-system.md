# Test Prompt: Affiliate System End-to-End Testing

## Objective
Verify the complete affiliate system functionality including registration, KYC, tracking, player attribution, commission calculation, and reporting in the staging environment.

## Prerequisites
- All services running in Kubernetes cluster (applications namespace)
- Port forwards active:
  - auth-service: 3000
  - gammatrix-core: 8001
  - partner-matrix: 8002
  - money-matrix: 3005
- Kafka running in messaging namespace
- Redis running for queue processing
- Valid admin credentials for management operations

## Test Flow

---

### Phase 1: Setup & Port Forwards

```bash
# 1.1 Start port forwards
kubectl port-forward svc/auth-service 3000:3000 -n applications &
kubectl port-forward svc/gammatrix-core 8001:8001 -n applications &
kubectl port-forward svc/partner-matrix 8002:8002 -n applications &
kubectl port-forward svc/money-matrix 3005:3005 -n applications &
sleep 3
echo "Port forwards ready"

# 1.2 Verify services are healthy
curl -s http://localhost:3000/health | python -m json.tool
curl -s http://localhost:8001/api/v1/health | python -m json.tool
curl -s http://localhost:8002/api/v1/health | python -m json.tool
curl -s http://localhost:3005/api/v1/health | python -m json.tool
```

---

### Phase 2: Affiliate Registration & Lifecycle

```bash
# 2.1 Register a new affiliate
AFFILIATE_EMAIL="affiliate_$(date +%s)@test.com"
curl -s -X POST "http://localhost:8002/api/v1/affiliates" \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Test Affiliate Company",
    "contactEmail": "'$AFFILIATE_EMAIL'",
    "contactPhone": "+1234567890",
    "website": "https://testaffiliate.com",
    "type": "AFFILIATE",
    "defaultCurrency": "USD",
    "timezone": "UTC",
    "language": "en",
    "password": "AffiliateTest123!@#"
  }' | python -m json.tool

# Save affiliate ID and code from response
AFFILIATE_ID="<affiliate-id-from-response>"
AFFILIATE_CODE="<affiliate-code-from-response>"

# 2.2 List all affiliates
curl -s -X GET "http://localhost:8002/api/v1/affiliates" \
  -H "Content-Type: application/json" | python -m json.tool

# 2.3 Get affiliate details
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 2.4 Filter affiliates by status
curl -s -X GET "http://localhost:8002/api/v1/affiliates?status=PENDING" \
  -H "Content-Type: application/json" | python -m json.tool

# 2.5 Filter affiliates by type
curl -s -X GET "http://localhost:8002/api/v1/affiliates?type=AFFILIATE" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 3: Affiliate Activation & Status Management

```bash
# 3.1 Activate the affiliate
curl -s -X POST "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/activate" \
  -H "Content-Type: application/json" | python -m json.tool

# 3.2 Verify activation
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 3.3 Test suspend functionality (optional - will affect tracking)
# curl -s -X POST "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/suspend" \
#   -H "Content-Type: application/json" \
#   -d '{"reason": "Testing suspension flow"}' | python -m json.tool

# 3.4 Regenerate API key
curl -s -X POST "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/regenerate-api-key" \
  -H "Content-Type: application/json" | python -m json.tool

# Save new API key
AFFILIATE_API_KEY="<api-key-from-response>"
```

---

### Phase 4: KYC Workflow Testing

```bash
# 4.1 Submit KYC documents
curl -s -X POST "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/kyc/submit" \
  -H "Content-Type: application/json" \
  -d '{
    "documents": [
      {
        "type": "ID_CARD",
        "url": "https://storage.example.com/docs/id_card.pdf",
        "status": "PENDING"
      },
      {
        "type": "PROOF_OF_ADDRESS",
        "url": "https://storage.example.com/docs/utility_bill.pdf",
        "status": "PENDING"
      }
    ],
    "personalInfo": {
      "fullName": "John Test Affiliate",
      "dateOfBirth": "1985-06-15",
      "nationality": "US",
      "address": "123 Test Street, Test City, TC 12345"
    },
    "companyInfo": {
      "registrationNumber": "REG123456",
      "taxId": "TAX789012",
      "incorporationDate": "2020-01-15",
      "registeredAddress": "456 Business Ave, Corp City, CC 67890"
    },
    "bankingInfo": {
      "bankName": "Test Bank",
      "accountNumber": "1234567890",
      "swiftCode": "TESTUS33",
      "iban": "US12TESTBANK1234567890"
    }
  }' | python -m json.tool

# 4.2 Check KYC status
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/kyc/status" \
  -H "Content-Type: application/json" | python -m json.tool

# 4.3 Approve KYC (admin action)
curl -s -X POST "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/kyc/approve" \
  -H "Content-Type: application/json" \
  -d '{
    "reviewerId": "admin-user-001",
    "notes": "All documents verified successfully"
  }' | python -m json.tool

# 4.4 Verify KYC approved status
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/kyc/status" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 5: Affiliate Hierarchy Testing

```bash
# 5.1 Create a sub-affiliate (Agent under the main affiliate)
SUB_AFFILIATE_EMAIL="subaffiliate_$(date +%s)@test.com"
curl -s -X POST "http://localhost:8002/api/v1/affiliates" \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Sub Affiliate Company",
    "contactEmail": "'$SUB_AFFILIATE_EMAIL'",
    "type": "AGENT",
    "parentId": "'$AFFILIATE_ID'",
    "defaultCurrency": "USD",
    "password": "SubAffTest123!@#"
  }' | python -m json.tool

SUB_AFFILIATE_ID="<sub-affiliate-id-from-response>"

# 5.2 Activate sub-affiliate
curl -s -X POST "http://localhost:8002/api/v1/affiliates/$SUB_AFFILIATE_ID/activate" \
  -H "Content-Type: application/json" | python -m json.tool

# 5.3 Get affiliate hierarchy
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/hierarchy" \
  -H "Content-Type: application/json" | python -m json.tool

# 5.4 Get upline chain (from sub-affiliate perspective)
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$SUB_AFFILIATE_ID/upline" \
  -H "Content-Type: application/json" | python -m json.tool

# 5.5 Get downline tree (from main affiliate perspective)
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/downline?depth=3" \
  -H "Content-Type: application/json" | python -m json.tool

# 5.6 Get network statistics
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/network-stats" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 6: Commission Deal Setup

```bash
# 6.1 Create a Revenue Share deal for the affiliate
curl -s -X POST "http://localhost:8002/api/v1/commissions/deals" \
  -H "Content-Type: application/json" \
  -d '{
    "affiliateId": "'$AFFILIATE_ID'",
    "type": "REVENUE_SHARE",
    "revSharePercentage": 30,
    "tiers": [
      { "from": 0, "to": 10000, "rate": 25 },
      { "from": 10000, "to": 50000, "rate": 30 },
      { "from": 50000, "to": null, "rate": 35 }
    ],
    "negativeCarryover": true,
    "highRollerExclusion": false,
    "status": "ACTIVE",
    "effectiveFrom": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"
  }' | python -m json.tool

# 6.2 Create a CPA deal for the sub-affiliate
curl -s -X POST "http://localhost:8002/api/v1/commissions/deals" \
  -H "Content-Type: application/json" \
  -d '{
    "affiliateId": "'$SUB_AFFILIATE_ID'",
    "type": "CPA",
    "cpaAmount": 50,
    "cpaTrigger": "FTD",
    "status": "ACTIVE",
    "effectiveFrom": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"
  }' | python -m json.tool

# 6.3 Create a Hybrid deal (alternative option)
# curl -s -X POST "http://localhost:8002/api/v1/commissions/deals" \
#   -H "Content-Type: application/json" \
#   -d '{
#     "affiliateId": "'$AFFILIATE_ID'",
#     "type": "HYBRID",
#     "cpaAmount": 25,
#     "revSharePercentage": 20,
#     "cpaTrigger": "FTD",
#     "status": "ACTIVE"
#   }' | python -m json.tool

# 6.4 Get all deals for affiliate
curl -s -X GET "http://localhost:8002/api/v1/commissions/deals/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 6.5 Get active deal
curl -s -X GET "http://localhost:8002/api/v1/commissions/deals/$AFFILIATE_ID/active" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 7: Click Tracking & Attribution

```bash
# 7.1 Track an affiliate click
CLICK_RESPONSE=$(curl -s -X POST "http://localhost:8002/api/v1/tracking/click" \
  -H "Content-Type: application/json" \
  -H "X-Forwarded-For: 203.0.113.50" \
  -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" \
  -d '{
    "affiliateId": "'$AFFILIATE_ID'",
    "campaignId": "summer-promo-2024",
    "referrer": "https://google.com",
    "landingPage": "https://nexusgames.com/promo",
    "utmParams": {
      "source": "google",
      "medium": "cpc",
      "campaign": "summer-promo",
      "term": "online casino",
      "content": "banner-300x250"
    }
  }')

echo "$CLICK_RESPONSE" | python -m json.tool
CLICK_ID=$(echo "$CLICK_RESPONSE" | python -c "import sys,json; print(json.load(sys.stdin).get('clickId',''))")
echo "Click ID: $CLICK_ID"

# 7.2 Get click details
curl -s -X GET "http://localhost:8002/api/v1/tracking/click/$CLICK_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 7.3 Track multiple clicks for statistics
for i in {1..5}; do
  curl -s -X POST "http://localhost:8002/api/v1/tracking/click" \
    -H "Content-Type: application/json" \
    -H "X-Forwarded-For: 203.0.113.$((50 + i))" \
    -d '{
      "affiliateId": "'$AFFILIATE_ID'",
      "campaignId": "summer-promo-2024",
      "landingPage": "https://nexusgames.com/promo"
    }' > /dev/null
  echo "Click $i tracked"
done

# 7.4 Get tracking statistics
curl -s -X GET "http://localhost:8002/api/v1/tracking/stats/$AFFILIATE_ID?period=month" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 8: Player Registration with Affiliate Attribution

```bash
# 8.1 Register a player through gammatrix-core (with affiliate tracking)
PLAYER_EMAIL="player_aff_$(date +%s)@test.com"
PLAYER_RESPONSE=$(curl -s -X POST "http://localhost:8001/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -H "X-Affiliate-Code: $AFFILIATE_CODE" \
  -H "X-Click-Id: $CLICK_ID" \
  -d '{
    "email": "'$PLAYER_EMAIL'",
    "password": "PlayerTest123!@#",
    "username": "player_aff_'$(date +%s)'",
    "currency": "USD",
    "country": "US"
  }')

echo "$PLAYER_RESPONSE" | python -m json.tool
PLAYER_ID=$(echo "$PLAYER_RESPONSE" | python -c "import sys,json; d=json.load(sys.stdin); print(d.get('player',{}).get('id',d.get('id','')))")
echo "Player ID: $PLAYER_ID"

# 8.2 Track the registration event in partner-matrix
curl -s -X POST "http://localhost:8002/api/v1/tracking/registration" \
  -H "Content-Type: application/json" \
  -H "X-Forwarded-For: 203.0.113.50" \
  -d '{
    "affiliateId": "'$AFFILIATE_ID'",
    "playerId": "'$PLAYER_ID'",
    "clickId": "'$CLICK_ID'",
    "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
  }' | python -m json.tool

# 8.3 Verify player attribution
curl -s -X GET "http://localhost:8002/api/v1/tracking/attribution/$PLAYER_ID" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 9: Player Deposit & Commission Trigger

```bash
# 9.1 Login as the player
PLAYER_TOKEN=$(curl -s -X POST "http://localhost:8001/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "'$PLAYER_EMAIL'",
    "password": "PlayerTest123!@#"
  }' | python -c "import sys,json; print(json.load(sys.stdin).get('accessToken',''))")

echo "Player Token: ${PLAYER_TOKEN:0:50}..."

# 9.2 Get player's wallet
WALLET_RESPONSE=$(curl -s -X GET "http://localhost:8001/api/v1/wallets/me" \
  -H "Authorization: Bearer $PLAYER_TOKEN")

echo "$WALLET_RESPONSE" | python -m json.tool
WALLET_ID=$(echo "$WALLET_RESPONSE" | python -c "import sys,json; w=json.load(sys.stdin); print(w[0]['id'] if isinstance(w,list) else w.get('id',''))")
echo "Wallet ID: $WALLET_ID"

# 9.3 Simulate deposit (internal credit for testing)
INTERNAL_API_KEY="nexusgames-internal-service-key-2024-secure"
curl -s -X POST "http://localhost:3005/api/v1/internal/wallets/$WALLET_ID/credit" \
  -H "X-Internal-Api-Key: $INTERNAL_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 500,
    "currency": "USD",
    "reference": "ftd-test-'$(date +%s)'",
    "description": "First time deposit for affiliate testing"
  }' | python -m json.tool

# 9.4 Track the deposit event in partner-matrix
curl -s -X POST "http://localhost:8002/api/v1/tracking/deposit" \
  -H "Content-Type: application/json" \
  -d '{
    "affiliateId": "'$AFFILIATE_ID'",
    "playerId": "'$PLAYER_ID'",
    "depositData": {
      "amount": 500,
      "currency": "USD",
      "isFirstDeposit": true
    }
  }' | python -m json.tool
```

---

### Phase 10: Player Activity & Betting

```bash
# 10.1 Place bets to generate player activity (via unified-betting)
for i in {1..5}; do
  curl -s -X POST "http://localhost:8001/api/v1/unified-betting/action" \
    -H "Authorization: Bearer $PLAYER_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{
      "action": "BET",
      "playerId": "'$PLAYER_ID'",
      "gameCode": "test-slot-001",
      "roundId": "aff-test-round-'$(date +%s)'-'$i'",
      "amount": 10,
      "currency": "USD"
    }' | python -m json.tool
  sleep 1
done

# 10.2 Simulate some wins
for i in {1..2}; do
  curl -s -X POST "http://localhost:8001/api/v1/unified-betting/action" \
    -H "Authorization: Bearer $PLAYER_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{
      "action": "WIN",
      "playerId": "'$PLAYER_ID'",
      "gameCode": "test-slot-001",
      "roundId": "aff-test-round-win-'$(date +%s)'-'$i'",
      "amount": 25,
      "currency": "USD"
    }' | python -m json.tool
  sleep 1
done
```

---

### Phase 11: Commission Calculation & Management

```bash
# 11.1 Trigger commission calculation for the affiliate
PERIOD=$(date +%Y-%m)
curl -s -X POST "http://localhost:8002/api/v1/commissions/calculate" \
  -H "Content-Type: application/json" \
  -d '{
    "affiliateId": "'$AFFILIATE_ID'",
    "period": "'$PERIOD'"
  }' | python -m json.tool

# 11.2 List all commissions for the affiliate
curl -s -X GET "http://localhost:8002/api/v1/commissions?affiliateId=$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 11.3 Get commission summary
curl -s -X GET "http://localhost:8002/api/v1/commissions/summary/$AFFILIATE_ID/$PERIOD" \
  -H "Content-Type: application/json" | python -m json.tool

# 11.4 Approve a commission (get commission ID from step 11.2)
COMMISSION_ID="<commission-id-from-response>"
curl -s -X PATCH "http://localhost:8002/api/v1/commissions/$COMMISSION_ID/approve" \
  -H "Content-Type: application/json" | python -m json.tool

# 11.5 Batch approve commissions
# curl -s -X POST "http://localhost:8002/api/v1/commissions/approve-batch" \
#   -H "Content-Type: application/json" \
#   -d '{
#     "commissionIds": ["commission-id-1", "commission-id-2"]
#   }' | python -m json.tool
```

---

### Phase 12: Affiliate Dashboard & Reporting

```bash
# 12.1 Get affiliate dashboard
curl -s -X GET "http://localhost:8002/api/v1/partners/dashboard/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 12.2 Get real-time statistics
curl -s -X GET "http://localhost:8002/api/v1/reports/realtime/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 12.3 Get commission trends (7 days)
curl -s -X GET "http://localhost:8002/api/v1/reports/commission-trend/$AFFILIATE_ID?days=7" \
  -H "Content-Type: application/json" | python -m json.tool

# 12.4 Get commission breakdown by status
curl -s -X GET "http://localhost:8002/api/v1/reports/commission-breakdown/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 12.5 Get recent conversions
curl -s -X GET "http://localhost:8002/api/v1/reports/recent-conversions/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 12.6 Get player report
curl -s -X GET "http://localhost:8002/api/v1/reports/players/$AFFILIATE_ID?startDate=$(date -d '30 days ago' +%Y-%m-%d)&endDate=$(date +%Y-%m-%d)" \
  -H "Content-Type: application/json" | python -m json.tool

# 12.7 Get performance metrics
curl -s -X GET "http://localhost:8002/api/v1/reports/performance/$AFFILIATE_ID/$PERIOD" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 13: Kafka Event Verification

```bash
# 13.1 List Kafka topics
kubectl exec -it kafka-0 -n messaging -- /usr/bin/kafka-topics --bootstrap-server localhost:9092 --list

# 13.2 Watch affiliate-related Kafka events
# Terminal 1: Commission events
kubectl exec -it kafka-0 -n messaging -- /usr/bin/kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic partner.commission.calculated \
  --from-beginning \
  --max-messages 5

# Terminal 2: Tracking events
kubectl exec -it kafka-0 -n messaging -- /usr/bin/kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic tracking.click \
  --from-beginning \
  --max-messages 5

# Terminal 3: KYC events
kubectl exec -it kafka-0 -n messaging -- /usr/bin/kafka-console-consumer \
  --bootstrap-server localhost:9092 \
  --topic kyc.approved \
  --from-beginning \
  --max-messages 5

# 13.3 Check partner-matrix consumer group
kubectl exec -it kafka-0 -n messaging -- /usr/bin/kafka-consumer-groups \
  --bootstrap-server localhost:9092 \
  --describe \
  --group partner-matrix-group
```

---

### Phase 14: Postback & Webhook Testing

```bash
# 14.1 Update affiliate with postback URL (mock endpoint)
curl -s -X PATCH "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "metadata": {
      "postbackUrl": "https://webhook.site/your-unique-id?event={event}&click_id={click_id}&player_id={player_id}&amount={amount}"
    }
  }' | python -m json.tool

# 14.2 Get postback logs
curl -s -X GET "http://localhost:8002/api/v1/tracking/postback-logs/$AFFILIATE_ID?limit=10" \
  -H "Content-Type: application/json" | python -m json.tool

# 14.3 Get postback statistics
curl -s -X GET "http://localhost:8002/api/v1/tracking/postback-stats/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

### Phase 15: Partners Controller (Alias Endpoints)

```bash
# 15.1 List partners (alias for affiliates)
curl -s -X GET "http://localhost:8002/api/v1/partners" \
  -H "Content-Type: application/json" | python -m json.tool

# 15.2 Get partner details
curl -s -X GET "http://localhost:8002/api/v1/partners/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool

# 15.3 Get partner dashboard
curl -s -X GET "http://localhost:8002/api/v1/partners/dashboard/$AFFILIATE_ID" \
  -H "Content-Type: application/json" | python -m json.tool
```

---

## Expected Results

### Affiliate Lifecycle
| Test | Expected Result |
|------|-----------------|
| Registration | Affiliate created with PENDING status, unique code generated |
| Activation | Status changes to ACTIVE, activatedAt timestamp set |
| API Key Regeneration | New 32-char API key generated |
| KYC Submit | kycStatus changes to SUBMITTED |
| KYC Approve | kycStatus changes to APPROVED |

### Hierarchy System
| Test | Expected Result |
|------|-----------------|
| Sub-affiliate Creation | Child linked to parent, tierLevel incremented |
| Upline Query | Returns chain of parent affiliates |
| Downline Query | Returns tree of child affiliates |
| Network Stats | Aggregated totals for downline |

### Tracking & Attribution
| Test | Expected Result |
|------|-----------------|
| Click Tracking | Click recorded with device fingerprint, geo data |
| Player Registration | Attribution created linking player to affiliate |
| Deposit Tracking | First deposit date recorded, CPA triggered |
| Stats Query | Click counts, conversion rates calculated |

### Commission System
| Test | Expected Result |
|------|-----------------|
| Deal Creation | Commission deal stored with correct type/rates |
| Commission Calculation | Commissions calculated based on player activity |
| Commission Approval | Status changes to APPROVED |
| Summary Report | Totals by status and type |

### Reporting
| Test | Expected Result |
|------|-----------------|
| Dashboard | Clicks, players, pending/paid commissions |
| Real-time Stats | Today's earnings, hourly breakdown |
| Player Report | Masked player data with activity metrics |
| Performance Metrics | Totals and averages |

### Kafka Events
| Topic | Event | Published By |
|-------|-------|--------------|
| tracking.click | Click recorded | partner-matrix |
| tracking.registration | Player registered | partner-matrix |
| kyc.submitted | KYC documents submitted | partner-matrix |
| kyc.approved | KYC approved | partner-matrix |
| partner.commission.calculated | Commission calculated | partner-matrix |
| partner.commission.approved | Commission approved | partner-matrix |

---

## Troubleshooting

### Affiliate Not Found
```bash
# Check database directly
kubectl exec -it $(kubectl get pod -l app=partner-matrix -n applications -o jsonpath='{.items[0].metadata.name}') \
  -n applications -- env | grep DATABASE

# Check partner-matrix logs
kubectl logs -l app=partner-matrix -n applications --tail=100
```

### Click Tracking Fails
```bash
# Verify affiliate is ACTIVE
curl -s -X GET "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID" | python -c "import sys,json; print(json.load(sys.stdin).get('status'))"

# Check Redis connection (for queues)
kubectl exec -it redis-0 -n gateway -- redis-cli ping
```

### Commission Not Calculated
```bash
# Check if deal exists and is active
curl -s -X GET "http://localhost:8002/api/v1/commissions/deals/$AFFILIATE_ID/active"

# Check player attribution exists
curl -s -X GET "http://localhost:8002/api/v1/tracking/attribution/$PLAYER_ID"

# Check player activity accumulated
kubectl logs -l app=partner-matrix -n applications --tail=100 | grep -i commission
```

### Kafka Events Not Publishing
```bash
# Check Kafka connection in partner-matrix
kubectl exec -it $(kubectl get pod -l app=partner-matrix -n applications -o jsonpath='{.items[0].metadata.name}') \
  -n applications -- env | grep KAFKA

# Check partner-matrix consumer group
kubectl exec -it kafka-0 -n messaging -- /usr/bin/kafka-consumer-groups \
  --bootstrap-server localhost:9092 \
  --describe \
  --group partner-matrix-group
```

---

## Success Criteria

- [ ] Affiliate registration creates unique code and API key
- [ ] Affiliate activation updates status correctly
- [ ] KYC workflow progresses through all states
- [ ] Sub-affiliate hierarchy is maintained correctly
- [ ] Click tracking records device fingerprint and geo data
- [ ] Player attribution links player to affiliate
- [ ] Commission deals are created and applied correctly
- [ ] Commission calculation produces accurate results
- [ ] Dashboard shows correct aggregated data
- [ ] Reports show masked player data for privacy
- [ ] Kafka events are published for key actions
- [ ] Consumer group has active members with no lag

---

## Test Data Cleanup

```bash
# Optional: Clean up test affiliates (use with caution)
# This should only be done in staging/test environments

# Terminate test affiliates
curl -s -X POST "http://localhost:8002/api/v1/affiliates/$AFFILIATE_ID/terminate" \
  -H "Content-Type: application/json" \
  -d '{"reason": "Test cleanup"}'

curl -s -X POST "http://localhost:8002/api/v1/affiliates/$SUB_AFFILIATE_ID/terminate" \
  -H "Content-Type: application/json" \
  -d '{"reason": "Test cleanup"}'
```
