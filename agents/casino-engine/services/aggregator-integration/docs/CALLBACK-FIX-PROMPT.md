# GSC+ Seamless Wallet Callback Fix - Implementation Prompt

## Context

You are fixing the GSC+ Seamless Wallet callback integration for the NexusGamesPlatform casino-engine service. The callbacks are received from GSC (Game Services Cloud) aggregator when players play games.

**Branch**: `fix/callback`
**Service Location**: `agents/casino-engine/services/aggregator-integration`
**API Version**: GSC+ API v2.0.5

## Environment Access

- **Azure AKS Cluster**: Available via `kubectl` (credentials already configured)
- **Database**: PostgreSQL accessible from cluster
- **Callback URL**: `https://callback.staging.nexusgames.xyz/v1/api/seamless/*`

## GSC Callback Endpoints (Section 2 - Single Wallet)

GSC makes POST requests to our callback URL for wallet operations:

### 2.1 Balance (`/v1/api/seamless/balance`)
```json
// Request
{
  "batch_requests": [
    { "member_account": "user1", "product_code": 1002 }
  ],
  "operator_code": "XXXX",
  "currency": "CNY",
  "sign": "md5(operator_code + request_time + 'getbalance' + secret_key)",
  "request_time": "1694617425"
}

// Response - ONLY { data: [...] }, NO root code/message
{
  "data": [
    {
      "member_account": "user1",
      "product_code": 1002,
      "balance": 12345,
      "code": 0,
      "message": ""
    }
  ]
}
```

### 2.2 Withdraw (`/v1/api/seamless/withdraw`)
For bets, tips, deductions.
```json
// Request
{
  "batch_requests": [
    {
      "member_account": "user1",
      "product_code": 1002,
      "game_type": "POKER",
      "transactions": [
        {
          "id": "23746",
          "action": "bet",
          "wager_code": "tZDwLV3ayzBeP4Nvwxhcti",
          "wager_status": "BET",
          "round_id": "95978",
          "channel_code": "gscp",
          "amount": 10,
          "bet_amount": 10,
          "valid_bet_amount": 10,
          "prize_amount": 0,
          "tip_amount": 0,
          "settled_at": 0,
          "game_code": "moreturkeyv10000",
          "wager_type": "NORMAL"
        }
      ]
    }
  ],
  "operator_code": "XXXX",
  "currency": "CNY",
  "sign": "md5(operator_code + request_time + 'withdraw' + secret_key)",
  "request_time": "1694617425"
}

// Response
{
  "data": [
    {
      "member_account": "user1",
      "product_code": 1002,
      "before_balance": 12345,
      "balance": 12340,
      "code": 0,
      "message": ""
    }
  ]
}
```

### 2.3 Deposit (`/v1/api/seamless/deposit`)
For wins, bonuses, jackpots.
```json
// Same structure as withdraw, but action types: settled, jackpot, bonus, promo, leaderboard, rollback, cancel, adjustment
```

### 2.4 Push Bet Data (`/v1/api/seamless/pushbetdata`)
Synchronizes bet data (no balance change).
```json
// Request
{
  "operator_code": "XXXX",
  "wagers": [
    {
      "member_account": "s0350",
      "bet_amount": "10",
      "valid_bet_amount": "10",
      "prize_amount": "10",
      "tip_amount": "0",
      "wager_type": "NORMAL",
      "wager_code": "tZDwLV3ayzBeP4Nvwxhcti",
      "wager_status": "SETTLED",
      "round_id": "95978",
      "channel_code": "gscp",
      "game_type": "POKER",
      "settled_at": 1697439181000,
      "created_at": 1697435181000,
      "payload": {},
      "product_code": "1001",
      "game_code": "1001",
      "currency": "CNY"
    }
  ],
  "sign": "md5(operator_code + request_time + 'pushbetdata' + secret_key)",
  "request_time": "1694617425"
}

// Response
{ "code": 0, "message": "" }
```

## Signature Verification

**Callback Signature Format** (incoming from GSC):
```
sign = MD5(operator_code + request_time + action + secret_key)
```

Actions: `getbalance`, `withdraw`, `deposit`, `pushbetdata`

## Error Codes (Seamless Wallet Code)

| Code | Description |
|------|-------------|
| 0 | Success |
| 999 | Internal Server Error |
| 1000 | API member does not exist |
| 1001 | API member balance is insufficient |
| 1002 | API proxy key error |
| 1003 | Duplicate API transactions |
| 1004 | API signature is invalid |
| 1005 | API not getting game list |
| 1006 | API bet does not exist |
| 2000 | API product is under maintenance |

## Current Implementation Files

```
src/callback/
├── seamless-wallet.controller.ts   # HTTP endpoints
├── seamless-wallet.service.ts      # Business logic
├── player-mapping.service.ts       # member_account <-> playerId mapping
├── callback-auth.guard.ts          # Signature verification
└── dto/callback.dto.ts             # Request/Response DTOs
```

## Critical Issues to Fix

### 1. Response Format Mismatch
- **Balance endpoint**: GSC expects ONLY `{ data: [...] }` - NO root `code`/`message`
- **Withdraw/Deposit**: Include `product_code` in response items

### 2. Wallet Integration
Currently fetches balance via HTTP to gammatrix-core with JWT from session.
- Session may not exist when GSC calls balance (race condition)
- Need direct database access or service-to-service auth

### 3. Transaction Idempotency
- Must check if `id` (transaction ID) already exists
- Return duplicate transaction error (code: 1003) if exists
- Never process same transaction twice

### 4. Currency Conversion
GSC uses scaled currencies (IDR2 = IDR * 1000):
```typescript
const GSC_CURRENCY_RATIOS = {
  'IDR2': 1000,
  'VND2': 1000,
  'KRW2': 1000,
  'MMK2': 1000
};
```

### 5. Player Mapping
- `member_account` from GSC must map to internal `playerId`
- Created during game launch, stored in Redis/DB
- If mapping not found, return error code 1000

### 6. Timestamp Validation (Currently Disabled)
- `request_time` should be within 5 minutes
- Currently disabled for debugging - needs re-enabling with proper handling

## Implementation Tasks

### Phase 1: Fix Response Formats
1. Balance endpoint - remove root code/message, return only `{ data: [...] }`
2. Add `product_code` to withdraw/deposit response items
3. Ensure all response DTOs match GSC specification

### Phase 2: Fix Wallet Operations
1. Implement direct wallet balance query (bypass HTTP/JWT)
2. Add proper debit/credit operations with atomicity
3. Implement before_balance/after_balance tracking

### Phase 3: Transaction Handling
1. Check transaction ID existence before processing
2. Return code 1003 for duplicates
3. Implement idempotent transaction processing
4. Store all transactions for audit

### Phase 4: Error Handling
1. Map internal errors to GSC error codes
2. Handle player not found (1000)
3. Handle insufficient balance (1001)
4. Handle signature errors (1004)

### Phase 5: Testing & Validation
1. Test with GSC signature verification tool: https://testcase.gscplusmd.com/
2. Validate all 4 callback endpoints
3. Test idempotency (same request twice)
4. Test error scenarios

## Debugging Commands

```bash
# Check pod logs
kubectl logs -n applications deployment/casino-engine -f

# Port-forward for local testing
kubectl port-forward -n applications svc/casino-engine 3002:3002

# Check database
kubectl exec -it -n data postgres-0 -- psql -U postgres

# Test callback locally
curl -X POST http://localhost:3002/v1/api/seamless/balance \
  -H "Content-Type: application/json" \
  -d '{"batch_requests":[{"member_account":"test","product_code":1002}],"operator_code":"XXXX","currency":"USD","sign":"xxx","request_time":"1234567890"}'
```

## Key Files to Modify

1. `src/callback/seamless-wallet.controller.ts` - Fix response formats
2. `src/callback/seamless-wallet.service.ts` - Fix wallet operations
3. `src/callback/dto/callback.dto.ts` - Update DTOs if needed
4. `src/callback/callback-auth.guard.ts` - Re-enable timestamp validation

## Constraints

- DO NOT build or push images without explicit permission
- DO NOT modify infrastructure/k8s manifests
- Test locally first, then deploy only when instructed
- All changes must maintain backward compatibility

## Success Criteria

1. Balance callback returns correct format `{ data: [...] }`
2. Withdraw/Deposit process transactions atomically
3. Duplicate transactions return code 1003
4. All error codes match GSC specification
5. Signature verification works with GSC tool
6. Logs show successful callback processing
