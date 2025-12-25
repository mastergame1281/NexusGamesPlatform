# Responsible Gaming Integration Guide

Quick reference for integrating with GamMatrix Core Responsible Gaming endpoints.

---

## Critical Integration: Limit Enforcement

### Money-Matrix MUST Call This Before Transactions

**Endpoint:** `POST /api/v1/responsible-gaming/limits/check`
**Authentication:** None required (Public endpoint)
**When to Call:** Before EVERY deposit, wager, or loss transaction

### Request Format

```typescript
interface CheckLimitRequest {
  limitType: LimitType;  // Type of limit to check
  amount: number;        // Transaction amount (must be >= 0)
  playerId: string;      // Player UUID
  tenantId: string;      // Tenant ID
}

enum LimitType {
  DEPOSIT_DAILY = 'DEPOSIT_DAILY',
  DEPOSIT_WEEKLY = 'DEPOSIT_WEEKLY',
  DEPOSIT_MONTHLY = 'DEPOSIT_MONTHLY',
  LOSS_DAILY = 'LOSS_DAILY',
  LOSS_WEEKLY = 'LOSS_WEEKLY',
  LOSS_MONTHLY = 'LOSS_MONTHLY',
  WAGER_PER_BET = 'WAGER_PER_BET',
  SESSION_DURATION = 'SESSION_DURATION'
}
```

### Response Format

```typescript
interface CheckLimitResponse {
  allowed: boolean;      // true = allow transaction, false = reject
  remaining: number;     // Amount remaining before limit hit
  limitAmount: number;   // Configured limit (0 = no limit set)
  usedAmount: number;    // Amount already used in period
  limitType: LimitType;  // Type of limit checked
  reason?: string;       // Reason if rejected
}
```

### Example: Check Deposit Limit

```bash
curl -X POST http://gammatrix-core:8001/api/v1/responsible-gaming/limits/check \
  -H "Content-Type: application/json" \
  -d '{
    "limitType": "DEPOSIT_DAILY",
    "amount": 50.00,
    "playerId": "550e8400-e29b-41d4-a716-446655440000",
    "tenantId": "tenant-001"
  }'
```

**Response (Allowed):**
```json
{
  "allowed": true,
  "remaining": 50.00,
  "limitAmount": 100.00,
  "usedAmount": 50.00,
  "limitType": "DEPOSIT_DAILY"
}
```

**Response (Rejected):**
```json
{
  "allowed": false,
  "remaining": 0,
  "limitAmount": 100.00,
  "usedAmount": 100.00,
  "limitType": "DEPOSIT_DAILY",
  "reason": "Daily deposit limit exceeded"
}
```

---

## Integration Code Examples

### TypeScript/Node.js

```typescript
import axios from 'axios';

interface LimitCheckResult {
  allowed: boolean;
  remaining: number;
  limitAmount: number;
  usedAmount: number;
  limitType: string;
  reason?: string;
}

async function checkLimit(
  limitType: string,
  amount: number,
  playerId: string,
  tenantId: string
): Promise<LimitCheckResult> {
  const response = await axios.post(
    'http://gammatrix-core:8001/api/v1/responsible-gaming/limits/check',
    {
      limitType,
      amount,
      playerId,
      tenantId
    }
  );

  return response.data;
}

// Usage: Check before deposit
async function processDeposit(playerId: string, tenantId: string, amount: number) {
  // 1. Check limit FIRST
  const limitCheck = await checkLimit('DEPOSIT_DAILY', amount, playerId, tenantId);

  // 2. Reject if not allowed
  if (!limitCheck.allowed) {
    throw new Error(`Deposit rejected: ${limitCheck.reason || 'Daily limit exceeded'}`);
  }

  // 3. If allowed, proceed with deposit
  return await executeDeposit(playerId, amount);
}

// Usage: Check before bet
async function placeBet(playerId: string, tenantId: string, betAmount: number) {
  // Check per-bet limit
  const limitCheck = await checkLimit('WAGER_PER_BET', betAmount, playerId, tenantId);

  if (!limitCheck.allowed) {
    throw new Error(`Bet rejected: exceeds per-bet limit of ${limitCheck.limitAmount}`);
  }

  return await executeBet(playerId, betAmount);
}

// Usage: Check before recording loss
async function recordLoss(playerId: string, tenantId: string, lossAmount: number) {
  // Check daily loss limit
  const limitCheck = await checkLimit('LOSS_DAILY', lossAmount, playerId, tenantId);

  if (!limitCheck.allowed) {
    // Player has hit loss limit - disable further gambling
    await disableGambling(playerId, 'Daily loss limit reached');
    throw new Error('Daily loss limit exceeded');
  }

  return await recordLossInternal(playerId, lossAmount);
}
```

### NestJS Service Integration

```typescript
import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class ResponsibleGamingService {
  private readonly gammatrixBaseUrl = process.env.GAMMATRIX_CORE_URL || 'http://gammatrix-core:8001';

  constructor(private readonly httpService: HttpService) {}

  async checkLimit(
    limitType: string,
    amount: number,
    playerId: string,
    tenantId: string
  ): Promise<boolean> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.post(
          `${this.gammatrixBaseUrl}/api/v1/responsible-gaming/limits/check`,
          {
            limitType,
            amount,
            playerId,
            tenantId
          }
        )
      );

      if (!data.allowed) {
        throw new HttpException(
          data.reason || 'Transaction exceeds responsible gaming limit',
          HttpStatus.FORBIDDEN
        );
      }

      return true;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      // Log error but don't block transaction if RG service is down
      console.error('Responsible gaming check failed:', error);

      // CRITICAL: Decide if you want to:
      // Option A: Fail-safe (allow transaction) - NOT RECOMMENDED
      // Option B: Fail-secure (block transaction) - RECOMMENDED
      throw new HttpException(
        'Unable to verify responsible gaming limits',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }
  }
}
```

---

## Integration Checklist

### Money-Matrix Service

- [ ] Call `/check` before processing deposits (DEPOSIT_DAILY, DEPOSIT_WEEKLY, DEPOSIT_MONTHLY)
- [ ] Call `/check` before processing wagers (WAGER_PER_BET)
- [ ] Call `/check` before recording losses (LOSS_DAILY, LOSS_WEEKLY, LOSS_MONTHLY)
- [ ] Handle `allowed: false` responses by rejecting transaction
- [ ] Log all limit checks for audit purposes
- [ ] Implement retry logic for transient failures
- [ ] Decide on fail-safe vs fail-secure behavior

### Game Launcher Service

- [ ] Check self-exclusion status before starting games
- [ ] Call `/self-exclusion/admin/players/{id}/status` endpoint
- [ ] Block game start if `isExcluded: true`
- [ ] Display appropriate message to excluded players

### Frontend Integration

- [ ] Display current limits to players (call `/responsible-gaming/limits/my-limits`)
- [ ] Allow players to set/modify limits
- [ ] Show remaining amounts before hitting limits
- [ ] Implement reality check modal
- [ ] Display self-exclusion options
- [ ] Show cooling-off period for limit increases

---

## Error Handling

### Common Error Responses

#### 400 Bad Request - Invalid Input
```json
{
  "message": ["playerId must be a UUID"],
  "error": "Bad Request",
  "statusCode": 400
}
```
**Action:** Fix request data format

#### 401 Unauthorized - Missing/Invalid JWT
```json
{
  "message": "Invalid or expired token",
  "error": "Unauthorized",
  "statusCode": 401
}
```
**Action:** Obtain valid JWT token (for authenticated endpoints only)

#### 403 Forbidden - Limit Exceeded
```json
{
  "allowed": false,
  "remaining": 0,
  "limitAmount": 100.00,
  "usedAmount": 100.00,
  "limitType": "DEPOSIT_DAILY",
  "reason": "Daily deposit limit exceeded"
}
```
**Action:** Reject transaction, display limit info to player

#### 404 Not Found - Player Not Found
```json
{
  "message": "Player not found",
  "error": "Not Found",
  "statusCode": 404
}
```
**Action:** Verify player exists in system

---

## Performance Considerations

### Response Time Targets
- `/check` endpoint: < 200ms (p95)
- Should handle: 100+ requests/second
- Cache limit data where possible

### Optimization Tips

1. **Batch Checks:** If checking multiple limits, consider sequential checks
2. **Caching:** Cache limit configurations (not usage amounts)
3. **Async Processing:** Don't block UI while checking limits
4. **Connection Pooling:** Reuse HTTP connections
5. **Timeout Handling:** Set reasonable timeouts (e.g., 5 seconds)

---

## Testing Integration

### Unit Tests

```typescript
describe('Responsible Gaming Integration', () => {
  it('should allow deposit within daily limit', async () => {
    const result = await checkLimit('DEPOSIT_DAILY', 50, playerId, tenantId);
    expect(result.allowed).toBe(true);
  });

  it('should reject deposit over daily limit', async () => {
    // Assume player has 100 daily limit and already used 80
    await expect(
      processDeposit(playerId, tenantId, 30)
    ).rejects.toThrow('Daily limit exceeded');
  });

  it('should handle service unavailability', async () => {
    // Mock service down
    await expect(
      checkLimit('DEPOSIT_DAILY', 50, playerId, tenantId)
    ).rejects.toThrow('Unable to verify responsible gaming limits');
  });
});
```

### Integration Tests

```typescript
describe('E2E Limit Enforcement', () => {
  it('should enforce daily deposit limit across multiple transactions', async () => {
    // Set limit to 100
    await setLimit('DEPOSIT_DAILY', 100);

    // Deposit 60 - should succeed
    await processDeposit(playerId, tenantId, 60);

    // Deposit 30 - should succeed (total: 90)
    await processDeposit(playerId, tenantId, 30);

    // Deposit 20 - should FAIL (total would be 110)
    await expect(
      processDeposit(playerId, tenantId, 20)
    ).rejects.toThrow('Daily limit exceeded');

    // Check remaining amount
    const check = await checkLimit('DEPOSIT_DAILY', 20, playerId, tenantId);
    expect(check.remaining).toBe(10);
  });
});
```

---

## Monitoring & Alerting

### Key Metrics to Track

1. **Limit Check Volume**
   - Requests per second
   - By limit type (deposit, loss, wager)

2. **Rejection Rate**
   - % of transactions rejected due to limits
   - Trend over time

3. **Response Times**
   - p50, p95, p99 latencies
   - Alert if > 500ms

4. **Error Rates**
   - 4xx errors (client errors)
   - 5xx errors (server errors)
   - Alert if > 1% error rate

5. **Self-Exclusions**
   - Count per day/week/month
   - By duration type
   - Reversal request volume

### Sample Prometheus Queries

```promql
# Limit check request rate
rate(http_requests_total{endpoint="/responsible-gaming/limits/check"}[5m])

# Limit rejection rate
rate(rg_limit_rejections_total[5m]) / rate(rg_limit_checks_total[5m])

# p95 response time
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{endpoint="/check"}[5m]))

# Self-exclusion count
increase(rg_self_exclusions_total[24h])
```

---

## Security Considerations

### Public Endpoint Security

The `/check` endpoint is public to allow service-to-service calls without JWT overhead.

**Risks:**
- Could be called by anyone
- Could be used to probe player limits

**Mitigations:**
1. ✓ Rate limiting (e.g., 100 req/sec per IP)
2. ✓ Internal API key for service-to-service calls (optional)
3. ✓ Network policies (restrict to internal services)
4. ✓ Audit logging (track all limit checks)

**Recommended Network Policy:**
```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: gammatrix-core-ingress
spec:
  podSelector:
    matchLabels:
      app: gammatrix-core
  ingress:
  - from:
    - podSelector:
        matchLabels:
          app: money-matrix
    - podSelector:
        matchLabels:
          app: game-launcher
    ports:
    - protocol: TCP
      port: 8001
```

---

## Support & Documentation

### API Documentation
Swagger UI: `http://gammatrix-core:8001/api/docs`

### Related Endpoints
- Player Limits: `/api/v1/responsible-gaming/limits/*`
- Self-Exclusion: `/api/v1/self-exclusion/*`
- Reality Checks: `/api/v1/responsible-gaming/reality-check/*`
- GAMSTOP: `/api/v1/gamstop/*`

### Contact
For integration support, see project documentation or contact the GamMatrix Core team.

---

**Document Version:** 1.0
**Last Updated:** 2025-12-18
**Next Review:** Upon any API changes
