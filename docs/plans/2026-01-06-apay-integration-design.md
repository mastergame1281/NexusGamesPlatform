# A-Pay Payment Provider Integration Design

**Date:** 2026-01-06
**Status:** Approved
**Branch:** feature/A-pay

## Summary

Integrate A-Pay as a new payment provider supporting 60+ payment systems across 15+ countries (Bangladesh, India, Pakistan, Kenya, Nepal, Brazil, Mexico, etc.). Uses Payment Page (redirect) approach where users complete payments on A-Pay's hosted page.

## Key Decisions

| Decision | Choice |
|----------|--------|
| Regions | All supported (60+ payment systems) |
| Integration type | Payment Page (redirect) |
| Provider strategy | Multi-provider (alongside Pay2Local) |
| Tenant model | Per-tenant opt-in (own credentials) |
| Webhook routing | Project-based (A-Pay project_id → tenantId) |
| Transaction types | Both deposits and withdrawals |

## Architecture

### Provider Pattern

```
PaymentProviderFactory
├── pay2local → Pay2LocalProvider
├── apay → APayProvider (new)
└── [future providers...]
```

### Components

| Component | Purpose |
|-----------|---------|
| `APayProvider` | HTTP client for A-Pay API calls |
| `apay.dto.ts` | Request/response type definitions |
| `APayWebhookHandler` | Process payment callbacks |
| `APayProjectMapping` | Map A-Pay project_id → tenantId |
| Migration | Seed A-Pay as available provider |

## API Integration

### A-Pay API Details

- **Base URL:** `https://api.a-pay.one`
- **Auth:** `apikey` header + `project_id` query parameter
- **Version:** 0.0.5

### Deposit Flow (Payment Page Redirect)

```
Player initiates deposit
       ↓
POST /Remotes/create-payment-page
  Query: ?project_id={tenant's project_id}
  Headers: apikey: {tenant's apikey}
  Body: {
    currency: "USD" | "BDT" | "INR" | etc,
    amount: 100,
    return_url: "https://yoursite.com/payment/complete",
    custom_user_id: "{playerId}",
    custom_transaction_id: "DEP_{transactionId}",
    webhook_id: "{configured webhook}"
  }
       ↓
Response: { order_id, payment_page_url }
       ↓
Redirect player to payment_page_url
       ↓
Player selects method, completes payment on A-Pay
       ↓
A-Pay sends webhook → update transaction
Player redirected to return_url
```

### Withdrawal Flow

```
Player requests withdrawal
       ↓
POST /Remotes/create-withdrawal
  Query: ?project_id={tenant's project_id}
  Body: {
    amount: 50,
    currency: "BDT",
    payment_system: "bkash",
    custom_user_id: "{playerId}",
    custom_transaction_id: "WD_{transactionId}",
    data: { account_number: "01712345678" }
  }
       ↓
Response: { order_id, status: "Pending" }
       ↓
A-Pay processes withdrawal
       ↓
Webhook confirms Success/Failed
```

### Status Polling (Fallback)

```
GET /Remotes/deposit-info?project_id={id}&order_id={order_id}
```

## Data Model

### Provider Entity (Migration)

```typescript
{
  code: 'apay',
  name: 'A-Pay',
  type: 'PAYMENT_GATEWAY',
  supportedCurrencies: ['USD','BDT','INR','PKR','KES','NPR','BRL',...],
  supportedCountries: ['BD','IN','PK','KE','NP','BR','MX',...],
  supportsDeposit: true,
  supportsWithdrawal: true,
  isActive: true,
  config: {
    baseUrl: 'https://api.a-pay.one',
    timeoutMs: 30000,
    webhookPath: '/webhooks/apay'
  }
}
```

### TenantPaymentProvider Credentials

```typescript
{
  tenantId: 'tenant-123',
  providerId: '{apay-provider-id}',
  status: 'ACTIVE',
  credentials: {
    apiKey: 'encrypted_api_key',
    projectId: 'encrypted_project_id',
    webhookSecret: 'encrypted_webhook_secret'
  },
  config: {
    returnUrl: 'https://tenant-site.com/payment/complete',
    defaultCurrency: 'BDT'
  }
}
```

### APayProjectMapping Entity (New)

```typescript
{
  projectId: 'apay-project-abc123',  // A-Pay's project_id
  tenantId: 'tenant-123',            // Our tenant ID
  createdAt: timestamp
}
```

## Webhook Handling

### Endpoint

```
POST /webhooks/apay
```

### Expected Payload

```typescript
{
  order_id: "apay-order-123",
  custom_transaction_id: "DEP_txn-uuid-here",
  custom_user_id: "player-uuid",
  project_id: "tenant-project-id",
  amount: 100,
  currency: "BDT",
  payment_system: "bkash",
  status: "Success" | "Pending" | "Failed",
  message: "Payment completed",
  timestamp: "2024-01-15T10:30:00Z"
}
```

### Processing Flow

1. Extract `project_id` from payload
2. Lookup `tenantId` from `APayProjectMapping`
3. Verify signature (if provided)
4. Parse `custom_transaction_id` (DEP_ or WD_ prefix)
5. Route to status handler (Success/Failed/Pending)
6. Log webhook, return 200

## File Structure

### New Files

```
agents/money-matrix/src/
├── modules/providers/
│   ├── integrations/
│   │   └── apay.provider.ts
│   ├── dto/
│   │   └── apay.dto.ts
│   └── entities/
│       └── apay-project-mapping.entity.ts
├── modules/webhooks/
│   └── services/handlers/
│       └── apay-webhook.handler.ts
└── migrations/
    └── {timestamp}-AddAPayProvider.ts
```

### Files to Modify

```
├── modules/providers/
│   ├── services/payment-provider.factory.ts  # Add 'apay' case
│   └── providers.module.ts
├── modules/webhooks/
│   ├── webhooks.controller.ts       # Add /webhooks/apay
│   ├── webhooks.module.ts
│   └── services/webhook-processor.service.ts
└── common/guards/webhook-ip.guard.ts  # Add A-Pay IPs
```

## Error Handling

### Circuit Breaker

```typescript
circuitName: 'apay'
failureThreshold: 5
timeout: 30000ms
```

### Error Mapping

| A-Pay Response | Internal Code | Action |
|----------------|---------------|--------|
| 200 + success | SUCCESS | Continue |
| 400 | BAD_REQUEST | Reject, log |
| 401 | AUTH_FAILED | Mark inactive, alert |
| 404 | NOT_FOUND | Transaction not found |
| 500+ | PROVIDER_ERROR | Retry with backoff |

### Edge Cases

1. **Duplicate webhooks** - Check if already completed
2. **Amount mismatch** - Log, handle per business rules
3. **Unknown project** - Log, return 200, don't process
4. **Currency mismatch** - Validate against transaction
5. **Stale transactions** - Poll after 30 min without webhook

## Status Scheduler

```typescript
@Cron('*/5 * * * *')
async checkPendingAPayTransactions() {
  // Find PENDING transactions > 5 min old
  // Call GET /Remotes/deposit-info
  // Update status if changed
}
```

## References

- A-Pay API Docs: https://docs.a-pay.one/
- A-Pay OpenAPI: https://api.a-pay.one/openapi.json
- Existing Pay2Local integration: `agents/money-matrix/src/modules/providers/integrations/pay2local.provider.ts`
