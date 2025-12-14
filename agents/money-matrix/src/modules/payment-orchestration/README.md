# Payment Orchestration Module

## Overview

The Payment Orchestration module provides intelligent payment routing, automatic failover, and comprehensive monitoring for the NexusGames money-matrix service. It ensures high availability and optimal provider selection for all payment transactions.

## Features

### 1. Smart Provider Routing
- **Multi-factor scoring**: Evaluates providers based on success rate, response time, fees, and priority
- **Dynamic rule engine**: Supports complex routing rules based on amount, currency, country, time, and more
- **Health-aware routing**: Automatically excludes degraded or unhealthy providers
- **Circuit breaker integration**: Prevents cascading failures by routing around failing providers

### 2. Automatic Failover
- **Retry logic**: Configurable exponential backoff for transient errors
- **Provider fallback chain**: Automatically tries alternative providers when primary fails
- **Smart error classification**: Distinguishes between retryable and non-retryable errors
- **State machine**: Tracks orchestration progress with full recovery capabilities

### 3. Provider Health Monitoring
- **Real-time metrics**: Tracks success rate, response time, and error patterns
- **Circuit breaker**: Automatically opens/closes based on provider health
- **Trend analysis**: Identifies degrading providers before total failure
- **Alerting**: Notifies operations team of provider issues

### 4. Compliance & Audit
- **GLI-19 compliant**: Full audit trail of all routing decisions
- **PCI DSS considerations**: No sensitive card data stored or logged
- **Immutable audit logs**: All decisions logged to Kafka for compliance reporting
- **Traceability**: Complete transaction flow tracking from initiation to completion

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Payment Orchestration                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────┐      ┌──────────────────┐                │
│  │  Routing Engine  │─────▶│  Provider Health │                │
│  │  - Rule matching │      │  - Metrics       │                │
│  │  - Scoring       │      │  - Circuit break │                │
│  └──────────────────┘      └──────────────────┘                │
│           │                                                      │
│           ▼                                                      │
│  ┌──────────────────┐      ┌──────────────────┐                │
│  │ Failover Service │─────▶│  Audit Logger    │                │
│  │  - Retry logic   │      │  - GLI-19        │                │
│  │  - Fallback      │      │  - Kafka events  │                │
│  └──────────────────┘      └──────────────────┘                │
│           │                                                      │
│           ▼                                                      │
│  ┌──────────────────────────────────────────┐                  │
│  │         Provider Integration              │                  │
│  │  Stripe │ PayPal │ Crypto │ Pay2Local     │                  │
│  └──────────────────────────────────────────┘                  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Database Schema

### Routing Decision
Stores audit trail of provider selection decisions:
- `transaction_id`: Associated transaction
- `selected_provider`: Chosen provider
- `selection_score`: Computed score
- `providers_evaluated`: All providers considered
- `fallback_providers`: Backup provider chain
- `routing_rules_applied`: Rules that influenced decision
- `decision_reasons`: Why this provider was selected

### Routing Rule
Configurable rules for provider selection:
- `condition_type`: When rule applies (amount, currency, country, etc.)
- `condition_config`: Rule parameters
- `action`: What to do (prefer, exclude, adjust priority)
- `action_config`: Action parameters
- `priority`: Rule precedence

### Orchestration State
Transaction state machine for recovery:
- `status`: Current orchestration status
- `current_provider`: Active provider
- `attempt_count`: Number of retry attempts
- `providers_tried`: Failed providers
- `fallback_chain`: Remaining providers to try
- `state_history`: Complete state transition log

## API Endpoints

### Initiate Deposit
```http
POST /orchestration/deposit
```

**Request:**
```json
{
  "playerId": "player-uuid",
  "tenantId": "tenant-uuid",
  "amount": 100.00,
  "currency": "USD",
  "method": "card",
  "methodDetails": {
    "cardToken": "tok_xxxxx"
  },
  "returnUrl": "https://example.com/return",
  "ipAddress": "192.168.1.1",
  "userAgent": "Mozilla/5.0..."
}
```

**Response:**
```json
{
  "transactionId": "tx-uuid",
  "status": "completed",
  "amount": 100.00,
  "currency": "USD",
  "provider": "stripe",
  "redirectUrl": "https://stripe.com/3ds",
  "routingDecision": {
    "selectedProvider": "stripe",
    "providerId": "provider-uuid",
    "reason": ["HIGHEST_SUCCESS_RATE"],
    "score": 98.5,
    "alternativeProviders": ["paypal", "pay2local"],
    "decisionTime": "2024-01-15T10:30:00Z",
    "routingRulesApplied": ["high_value_to_primary"]
  }
}
```

### Initiate Withdrawal
```http
POST /orchestration/withdrawal
```

**Request:**
```json
{
  "playerId": "player-uuid",
  "tenantId": "tenant-uuid",
  "amount": 50.00,
  "currency": "USD",
  "method": "card",
  "destination": {
    "type": "card",
    "cardToken": "tok_xxxxx",
    "cardLast4": "4242"
  },
  "ipAddress": "192.168.1.1"
}
```

### Select Provider (Preview)
```http
POST /orchestration/select-provider
```

Test provider selection without executing transaction.

### Get Provider Health
```http
GET /orchestration/provider-health/:providerId
```

Returns real-time provider health metrics.

### Routing Rules Management

#### Create Rule
```http
POST /routing-rules
```

#### Get Rules
```http
GET /routing-rules?tenantId=tenant-uuid
```

#### Update Rule
```http
PUT /routing-rules/:ruleId
```

#### Toggle Rule
```http
POST /routing-rules/:ruleId/toggle
```

## Routing Rules

### Rule Types

#### Amount Range
```json
{
  "conditionType": "amount_range",
  "conditionConfig": {
    "minAmount": 1000,
    "maxAmount": 10000
  },
  "action": "prefer_provider",
  "actionConfig": {
    "preferredProvider": "stripe"
  }
}
```

#### Currency
```json
{
  "conditionType": "currency",
  "conditionConfig": {
    "currencies": ["EUR", "GBP"]
  },
  "action": "prefer_provider",
  "actionConfig": {
    "preferredProvider": "pay2local"
  }
}
```

#### Time of Day
```json
{
  "conditionType": "time_of_day",
  "conditionConfig": {
    "timeStart": "09:00",
    "timeEnd": "17:00"
  },
  "action": "set_priority",
  "actionConfig": {
    "priorityBoost": 20
  }
}
```

#### Provider Health
```json
{
  "conditionType": "provider_health",
  "conditionConfig": {
    "minSuccessRate": 95
  },
  "action": "exclude_provider",
  "actionConfig": {
    "excludedProviders": ["unstable-provider"]
  }
}
```

## Failover Configuration

### Retry Config
```typescript
{
  maxRetries: 3,
  retryDelayMs: 1000,
  backoffMultiplier: 2,
  retryableErrors: [
    'TIMEOUT',
    'NETWORK_ERROR',
    'RATE_LIMIT',
    'PROVIDER_UNAVAILABLE',
    '5XX_ERROR'
  ]
}
```

### Circuit Breaker Config
```typescript
{
  failureThreshold: 5,      // Open after 5 failures
  successThreshold: 3,      // Close after 3 successes
  timeout: 30000,           // Try half-open after 30s
  halfOpenMaxRequests: 3    // Max requests in half-open state
}
```

## Monitoring & Alerting

### Key Metrics
- **Provider Success Rate**: Percentage of successful transactions per provider
- **Average Response Time**: Provider response latency (p50, p95, p99)
- **Failover Rate**: Percentage of transactions requiring failover
- **Circuit Breaker State**: Open/Half-Open/Closed per provider
- **Routing Decision Time**: Time to select optimal provider

### Kafka Events
- `payments.deposit` - Successful deposit
- `payments.deposit_failed` - Failed deposit
- `payments.retry` - Retry attempt
- `payments.failover` - Provider failover
- `payments.failed` - All providers exhausted
- `payments.manual_intervention_required` - Stuck transaction
- `audit.payment` - Audit trail events

### Health Checks
```http
GET /orchestration/provider-health/:providerId
```

Returns:
```json
{
  "provider": "stripe",
  "status": "healthy",
  "successRate24h": 98.5,
  "avgResponseTime": 1250,
  "lastSuccessfulTransaction": "2024-01-15T10:29:00Z"
}
```

## Integration Example

```typescript
import { PaymentOrchestratorService } from '@modules/payment-orchestration';

@Injectable()
export class PaymentService {
  constructor(
    private readonly orchestrator: PaymentOrchestratorService,
  ) {}

  async processDeposit(playerId: string, amount: number) {
    const result = await this.orchestrator.initiateDeposit({
      playerId,
      tenantId: 'my-tenant',
      amount,
      currency: 'USD',
      method: 'card',
      returnUrl: 'https://myapp.com/return',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0...',
    });

    console.log(`Deposit routed to ${result.provider}`);
    console.log(`Routing decision score: ${result.routingDecision.score}`);

    return result;
  }
}
```

## Testing

Run unit tests:
```bash
npm test -- payment-orchestration
```

Run integration tests:
```bash
npm run test:e2e -- payment-orchestration
```

## Maintenance

### Recovery of Stuck Transactions
The system automatically recovers stuck transactions every hour. Manual recovery can be triggered:

```typescript
await failoverService.recoverStuckTransactions();
```

### Viewing Audit Logs
```typescript
await auditLogger.queryAuditLogs({
  tenantId: 'tenant-uuid',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-31'),
  event: PaymentAuditEvent.PROVIDER_FAILOVER,
});
```

## Compliance

### GLI-19 §2.10 Requirements
- ✅ All payment routing decisions logged with timestamp
- ✅ Player identification (playerId) recorded
- ✅ Transaction amounts and currencies logged
- ✅ IP addresses captured for geo-compliance
- ✅ Immutable audit trail via Kafka
- ✅ Provider selection rationale documented

### PCI DSS Considerations
- ✅ No raw card data stored or processed
- ✅ Only tokenized references used
- ✅ Audit logs exclude sensitive data
- ✅ Encrypted credentials in provider config

## Performance

### Benchmarks
- **Provider Selection**: < 50ms
- **Failover Detection**: < 100ms
- **Retry Backoff**: Exponential (1s, 2s, 4s)
- **Circuit Breaker**: Real-time state changes

### Scalability
- Stateless routing engine (horizontally scalable)
- Cached circuit breaker states (Redis-backed)
- Buffered metrics (flushed every 60s)
- Kafka for async event processing

## Troubleshooting

### All Providers Failing
1. Check circuit breaker states: `GET /orchestration/provider-health/:id`
2. Review recent routing decisions: `GET /routing-rules/decisions/recent`
3. Check provider credentials and API status
4. Review audit logs for error patterns

### Stuck Transactions
1. Query orchestration state by transaction ID
2. Review state history for last known status
3. Trigger manual recovery if needed
4. Check for provider webhook failures

### Poor Routing Decisions
1. Review active routing rules
2. Check provider health metrics
3. Adjust rule priorities or weights
4. Verify provider configurations (currencies, countries, limits)

## Support

For issues or questions, contact the money-matrix team or review the audit logs via Kafka topic `audit.payment`.
