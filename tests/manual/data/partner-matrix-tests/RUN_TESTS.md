# Partner Matrix - Test Execution Guide

**Prerequisites:** Database migrations must be executed first!

---

## Step 1: Initialize Database

```bash
# Get the partner-matrix pod name
kubectl get pods -n applications -l app=partner-matrix

# Run Prisma migrations
kubectl exec -n applications pod/<partner-matrix-pod-name> -- \
  npx prisma migrate deploy

# Verify schema created
kubectl exec -n applications pod/<partner-matrix-pod-name> -- \
  npx prisma db pull
```

**Expected Output:**
```
Migration applied successfully
✔ Introspected 14 models and wrote them to prisma/schema.prisma
```

---

## Step 2: Set Up Port Forward

```bash
# Terminal 1: Port forward to partner-matrix
kubectl port-forward svc/partner-matrix 8006:8006 -n applications

# Keep this terminal open during testing
```

---

## Step 3: Test Service Health

```bash
curl -s http://localhost:8006/health | jq
```

**Expected:**
```json
{
  "status": "ok",
  "service": "partner-matrix",
  "timestamp": "2025-12-17T..."
}
```

---

## Test 1: Affiliate Registration

```bash
cd test-data/partner-matrix-tests

# Register a master agent
curl -X POST http://localhost:8006/auth/register \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: mmmbet" \
  -d @register-affiliate.json | jq

# Expected: 201 Created
# Save the returned affiliate ID and code
```

**Sample Response:**
```json
{
  "id": "uuid-here",
  "code": "AFF-12345",
  "companyName": "Master Agent Network Ltd",
  "status": "PENDING",
  "kycStatus": "PENDING"
}
```

---

## Test 2: Affiliate Login

```bash
# Login
curl -X POST http://localhost:8006/auth/login \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: mmmbet" \
  -d @login-affiliate.json | jq

# Expected: 200 OK with accessToken
# Save the accessToken for subsequent requests
```

**Extract Token:**
```bash
TOKEN=$(curl -s -X POST http://localhost:8006/auth/login \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: mmmbet" \
  -d @login-affiliate.json | jq -r '.accessToken')

echo $TOKEN
```

---

## Test 3: Get Affiliate Profile

```bash
curl -X GET http://localhost:8006/auth/me \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" | jq
```

---

## Test 4: Create Sub-Affiliate (Hierarchy)

```bash
# Create an affiliate under the master agent
curl -X POST http://localhost:8006/affiliates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d '{
    "email": "sub.affiliate@test.com",
    "password": "SecurePass123!",
    "companyName": "Sub Affiliate Co",
    "contactPhone": "+1987654321",
    "type": "AFFILIATE",
    "parentId": "<master-agent-id>"
  }' | jq

# Save the sub-affiliate ID
```

---

## Test 5: View Downline

```bash
# Get the master agent's downline
curl -X GET "http://localhost:8006/affiliates/<master-agent-id>/downline?depth=3" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" | jq
```

---

## Test 6: Submit KYC Documents

```bash
curl -X POST http://localhost:8006/affiliates/<affiliate-id>/kyc/submit \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d '{
    "documentType": "PASSPORT",
    "documentNumber": "AB123456",
    "documentUrl": "https://example.com/passport.pdf",
    "proofOfAddress": "https://example.com/address.pdf"
  }' | jq
```

---

## Test 7: Create Commission Deals

### Revenue Share Deal (35%)

```bash
curl -X POST http://localhost:8006/commissions/deals \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d @create-deal-revshare.json | jq

# Save the deal ID
```

### CPA Deal ($100)

```bash
curl -X POST http://localhost:8006/commissions/deals \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d @create-deal-cpa.json | jq
```

### Hybrid Deal

```bash
curl -X POST http://localhost:8006/commissions/deals \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d @create-deal-hybrid.json | jq
```

### Turnover Deal

```bash
curl -X POST http://localhost:8006/commissions/deals \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d @create-deal-turnover.json | jq
```

---

## Test 8: Assign Deal to Affiliate

```bash
# The deal is created with affiliateId, but you can update it
curl -X PATCH http://localhost:8006/commissions/deals/<deal-id> \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d '{
    "isActive": true
  }' | jq
```

---

## Test 9: Calculate Commission

```bash
curl -X POST http://localhost:8006/commissions/calculate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" \
  -d '{
    "playerId": "player-uuid",
    "period": "2025-01",
    "activity": {
      "playerId": "player-uuid",
      "grossRevenue": 10000,
      "netRevenue": 8200,
      "deposits": 5000,
      "withdrawals": 2000,
      "bonusCosts": 1500,
      "productBreakdown": [
        {
          "product": "slots",
          "ggr": 5000,
          "ngr": 4100,
          "bets": 50000,
          "wins": 45900
        },
        {
          "product": "table",
          "ggr": 3000,
          "ngr": 2600,
          "bets": 30000,
          "wins": 27400
        }
      ],
      "isNewPlayer": true,
      "isHighRoller": false,
      "totalBets": 80000
    }
  }' | jq
```

---

## Test 10: Get Commission Summary

```bash
curl -X GET "http://localhost:8006/commissions/summary/<affiliate-id>/2025-01" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" | jq
```

---

## Test 11: List All Commissions

```bash
curl -X GET "http://localhost:8006/commissions?affiliateId=<affiliate-id>&status=PENDING" \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" | jq
```

---

## Test 12: Approve Commission

```bash
curl -X PATCH http://localhost:8006/commissions/<commission-id>/approve \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-ID: mmmbet" | jq
```

---

## Verification Checklist

After running all tests, verify:

- [ ] Affiliate registered successfully
- [ ] Login returns valid JWT token
- [ ] Profile endpoint returns affiliate data
- [ ] Sub-affiliate created with correct parentId
- [ ] Downline query shows hierarchy
- [ ] KYC submission accepted
- [ ] All 4 commission deal types created
- [ ] Commission calculation returns accurate amount
- [ ] Commission summary shows correct totals
- [ ] Commission approval updates status

---

## Expected Test Results

| Test | Endpoint | Expected Status | Expected Result |
|------|----------|----------------|-----------------|
| 1 | POST /auth/register | 201 | Affiliate created |
| 2 | POST /auth/login | 200 | Token returned |
| 3 | GET /auth/me | 200 | Profile data |
| 4 | POST /affiliates | 201 | Sub-affiliate created |
| 5 | GET /affiliates/:id/downline | 200 | Hierarchy tree |
| 6 | POST /affiliates/:id/kyc/submit | 200 | KYC submitted |
| 7a | POST /commissions/deals (RevShare) | 201 | Deal created |
| 7b | POST /commissions/deals (CPA) | 201 | Deal created |
| 7c | POST /commissions/deals (Hybrid) | 201 | Deal created |
| 7d | POST /commissions/deals (Turnover) | 201 | Deal created |
| 8 | PATCH /commissions/deals/:id | 200 | Deal activated |
| 9 | POST /commissions/calculate | 200 | Commission calculated |
| 10 | GET /commissions/summary/:id/:period | 200 | Summary returned |
| 11 | GET /commissions | 200 | List returned |
| 12 | PATCH /commissions/:id/approve | 200 | Commission approved |

---

## Commission Calculation Verification

### Revenue Share (35% rate)
**Input:** Net Revenue = $8,200
**Expected:** $8,200 × 0.35 = $2,870

### CPA ($100)
**Input:** New player, first deposit
**Expected:** $100 (one-time)

### Hybrid ($50 CPA + 25% RevShare)
**Input:** Net Revenue = $8,200, New Player
**Expected:** $50 + ($8,200 × 0.25) = $50 + $2,050 = $2,100

### Turnover (1.5%)
**Input:** Total Bets = $80,000
**Expected:** $80,000 × 0.015 = $1,200

---

## Troubleshooting

### Issue: "Table does not exist"
**Solution:** Run database migrations (Step 1)

### Issue: "Unauthorized"
**Solution:** Check that TOKEN variable is set correctly

### Issue: "Tenant context required"
**Solution:** Ensure X-Tenant-ID header is included in all requests

### Issue: Port-forward connection refused
**Solution:**
```bash
# Kill existing port-forward
ps aux | grep port-forward | grep 8006 | awk '{print $2}' | xargs kill

# Restart
kubectl port-forward svc/partner-matrix 8006:8006 -n applications
```

---

## Clean Up

```bash
# When testing is complete:
# 1. Stop port-forward (Ctrl+C)

# 2. Optional: Reset database (if needed)
kubectl exec -n applications pod/<partner-matrix-pod-name> -- \
  npx prisma migrate reset --force

# 3. Re-run migrations
kubectl exec -n applications pod/<partner-matrix-pod-name> -- \
  npx prisma migrate deploy
```

---

## Test Data Location

All test JSON files are in:
```
G:\nexdev\NexusGamesPlatform\test-data\partner-matrix-tests\
```

Files:
- `register-affiliate.json`
- `login-affiliate.json`
- `create-deal-revshare.json`
- `create-deal-cpa.json`
- `create-deal-hybrid.json`
- `create-deal-turnover.json`

---

## Documentation References

- **Full Test Report:** `PARTNER_MATRIX_TEST_REPORT.md`
- **Commission Calculations:** `COMMISSION_CALCULATIONS.md`
- **Test Summary:** `TEST_SUMMARY.md`
- **Prisma Schema:** `../../agents/partner-matrix/prisma/schema.prisma`
- **API Controller:** `../../agents/partner-matrix/src/modules/affiliate/affiliate.controller.ts`

---

**Good luck with testing!**
