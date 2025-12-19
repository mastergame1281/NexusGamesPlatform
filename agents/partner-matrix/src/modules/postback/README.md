# Affiliate Postback Support

## Overview

The Postback module provides real-time server-to-server (S2S) notifications to affiliate networks when conversion events occur. This allows affiliates to track player registrations, deposits, and other conversion events in real-time for accurate commission tracking and campaign optimization.

## Features

- **Event-Driven Postbacks**: Automatic notifications for key conversion events
- **Multiple Event Types**: Registration, FTD, Deposit, Qualifying Deposit, Withdrawal, Custom Conversions
- **Security**: HMAC signature validation and Bearer token authentication
- **Retry Mechanism**: Exponential backoff retry logic for failed requests
- **Configurable**: Per-affiliate URL templates with macro support
- **Async Processing**: Queue-based processing with Bull/Redis
- **Audit Trail**: Complete postback history and logging
- **Testing Support**: Test endpoint to validate configurations
- **Multi-Tenant**: Full tenant isolation

## Architecture

```
┌──────────────────┐
│  Conversion      │
│  Events          │
│  (Registration,  │
│   Deposit, etc)  │
└────────┬─────────┘
         │
         ▼
┌──────────────────────────┐
│ ConversionEventListener  │
│ - Listens to events      │
│ - Transforms payloads    │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────┐
│ PostbackSenderService    │
│ - Validates config       │
│ - Queues postback        │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────┐
│ Bull Queue (Redis)       │
│ - Async processing       │
│ - Retry scheduling       │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────┐
│ PostbackProcessor        │
│ - Builds URL             │
│ - Adds security headers  │
│ - Sends HTTP request     │
│ - Logs result            │
└──────────────────────────┘
```

## Supported Events

| Event | Description | Trigger |
|-------|-------------|---------|
| `REGISTRATION` | Player completes registration | `tracking.registration` event |
| `FIRST_DEPOSIT` | Player makes first deposit (FTD) | First `tracking.deposit` with new player |
| `DEPOSIT` | Player makes any deposit | `tracking.deposit` event |
| `QUALIFYING_DEPOSIT` | Deposit meets minimum threshold | Deposit >= configured amount |
| `WITHDRAWAL` | Player requests withdrawal | `player.withdrawal` event |
| `CONVERSION` | Custom conversion event | `tracking.conversion` event |

## Configuration

### Postback Configuration Object

Stored in affiliate's `metadata.postbackConfig`:

```typescript
{
  "url": "https://partner.com/postback?event={event}&player={player_id}&amount={amount}",
  "method": "GET",
  "enabled": true,
  "events": ["registration", "first_deposit", "deposit"],
  "parameters": {
    "custom_param": "{affiliate_code}"
  },
  "headers": {
    "X-Custom-Header": "value"
  },
  "securityConfig": {
    "type": "signature",
    "secret": "your-secret-key"
  },
  "retryConfig": {
    "maxAttempts": 3,
    "backoffMultiplier": 2,
    "initialDelay": 60000,
    "maxDelay": 3600000
  }
}
```

### Macro Support

The following macros are supported in URL templates:

| Macro | Description | Example Value |
|-------|-------------|---------------|
| `{event}` | Event type | `registration`, `deposit` |
| `{affiliate_id}` | Affiliate UUID | `uuid-123` |
| `{affiliate_code}` | Affiliate code | `AFF123` |
| `{player_id}` | Player UUID | `player-uuid-456` |
| `{click_id}` | Click tracking ID | `click-abc123` |
| `{amount}` | Transaction amount | `100.00` |
| `{currency}` | Currency code | `USD`, `EUR` |
| `{transaction_id}` | Transaction ID | `txn-789` |
| `{timestamp}` | ISO timestamp | `2025-12-14T10:30:00Z` |
| `{unix_timestamp}` | Unix timestamp | `1734178200` |

### Security Options

#### HMAC Signature

```typescript
{
  "securityConfig": {
    "type": "signature",
    "secret": "your-shared-secret"
  }
}
```

Adds `X-Postback-Signature` header with HMAC-SHA256 signature of payload.

#### Bearer Token

```typescript
{
  "securityConfig": {
    "type": "token",
    "token": "your-bearer-token"
  }
}
```

Adds `Authorization: Bearer {token}` header.

#### None

```typescript
{
  "securityConfig": {
    "type": "none"
  }
}
```

No additional security headers.

### Retry Configuration

```typescript
{
  "retryConfig": {
    "maxAttempts": 3,        // Max 3 retries (4 total attempts)
    "backoffMultiplier": 2,  // Exponential backoff
    "initialDelay": 60000,   // 1 minute initial delay
    "maxDelay": 3600000      // 1 hour max delay
  }
}
```

**Retry Schedule Example:**
- Attempt 1: Immediate
- Attempt 2: After 1 minute
- Attempt 3: After 2 minutes
- Attempt 4: After 4 minutes

## API Endpoints

### Affiliate Endpoints

#### Get Postback Configuration
```http
GET /affiliates/:affiliateId/postback/config
Authorization: Bearer {token}
```

#### Update Postback Configuration
```http
PUT /affiliates/:affiliateId/postback/config
Authorization: Bearer {token}
Content-Type: application/json

{
  "url": "https://partner.com/postback",
  "method": "GET",
  "enabled": true,
  "events": ["registration", "first_deposit"],
  "parameters": {},
  "securityConfig": {
    "type": "signature",
    "secret": "secret-key"
  }
}
```

#### Test Postback
```http
POST /affiliates/:affiliateId/postback/test
Authorization: Bearer {token}
Content-Type: application/json

{
  "event": "registration",
  "testData": {
    "playerId": "test-player-123",
    "amount": 100
  }
}
```

Response:
```json
{
  "success": true,
  "statusCode": 200,
  "response": "OK"
}
```

#### Get Postback Logs
```http
GET /affiliates/:affiliateId/postback/logs?event=deposit&status=SUCCESS&limit=50
Authorization: Bearer {token}
```

Query Parameters:
- `event`: Filter by event type
- `status`: Filter by status (`SUCCESS`, `FAILED`, `PENDING`)
- `startDate`: ISO date string
- `endDate`: ISO date string
- `limit`: Max records (default: 100, max: 1000)
- `offset`: Pagination offset

#### Get Postback Statistics
```http
GET /affiliates/:affiliateId/postback/stats
Authorization: Bearer {token}
```

Response:
```json
{
  "total": 1000,
  "success": 950,
  "failed": 45,
  "pending": 5,
  "successRate": 95.0,
  "eventBreakdown": {
    "registration": 300,
    "first_deposit": 200,
    "deposit": 500
  },
  "lastSuccessfulPostback": "2025-12-14T10:30:00Z",
  "lastFailedPostback": "2025-12-13T15:20:00Z"
}
```

### Admin Endpoints

#### Get Postback Overview
```http
GET /admin/postback/overview
Authorization: Bearer {admin-token}
```

#### Get All Postback Logs
```http
GET /admin/postback/logs?status=FAILED&limit=100
Authorization: Bearer {admin-token}
```

#### Get Failed Postbacks
```http
GET /admin/postback/failed?limit=50
Authorization: Bearer {admin-token}
```

#### Update Affiliate Postback Config (Admin)
```http
PUT /admin/postback/affiliates/:affiliateId/config
Authorization: Bearer {admin-token}
```

#### Disable Postback (Admin)
```http
DELETE /admin/postback/affiliates/:affiliateId/config
Authorization: Bearer {admin-token}
```

## Event Integration

### Triggering Postbacks from Code

The postback system listens to internal events. To trigger postbacks:

#### Player Registration
```typescript
this.eventEmitter.emit('tracking.registration', {
  tenantId: 'tenant-123',
  affiliateId: 'affiliate-123',
  playerId: 'player-123',
  clickId: 'click-123',
});
```

#### Player Deposit
```typescript
this.eventEmitter.emit('tracking.deposit', {
  tenantId: 'tenant-123',
  playerId: 'player-123',
  amount: 100,
  currency: 'USD',
  transactionId: 'txn-123',
  isFirstDeposit: true,
  qualifyingAmount: 50, // Optional: for qualifying deposit check
  attribution: {
    affiliateId: 'affiliate-123',
    clickId: 'click-123',
  },
});
```

#### Player Withdrawal
```typescript
this.eventEmitter.emit('player.withdrawal', {
  tenantId: 'tenant-123',
  playerId: 'player-123',
  amount: 200,
  currency: 'USD',
  transactionId: 'txn-456',
  attribution: {
    affiliateId: 'affiliate-123',
    clickId: 'click-123',
  },
});
```

### Kafka Integration

The listener also supports Kafka events:

```typescript
// Kafka deposit event
this.eventEmitter.emit('kafka.player.deposit', {
  tenantId: 'tenant-123',
  playerId: 'player-123',
  affiliateId: 'affiliate-123',
  amount: 100,
  currency: 'USD',
  transactionId: 'txn-123',
  isFirstDeposit: true,
});

// Kafka registration event
this.eventEmitter.emit('kafka.player.registered', {
  tenantId: 'tenant-123',
  playerId: 'player-123',
  affiliateId: 'affiliate-123',
  clickId: 'click-123',
});
```

## Database Schema

The postback system uses the existing `PostbackLog` table:

```prisma
model PostbackLog {
  id           String   @id @default(uuid())
  tenantId     String   @map("tenant_id")
  affiliateId  String   @map("affiliate_id")
  event        String
  url          String
  status       String   // SUCCESS, FAILED, PENDING
  statusCode   Int?     @map("status_code")
  response     String?
  errorMessage String?  @map("error_message")
  attempts     Int      @default(1)
  createdAt    DateTime @default(now()) @map("created_at")

  @@index([tenantId])
  @@index([affiliateId, event])
  @@index([status, createdAt])
  @@map("postback_logs")
}
```

## Usage Examples

### Setup Postback for New Affiliate

```typescript
// 1. Create affiliate
const affiliate = await affiliateService.create(tenantId, {
  companyName: 'Partner Network',
  contactEmail: 'partner@example.com',
  // ... other fields
});

// 2. Configure postback
await prisma.affiliate.update({
  where: { id: affiliate.id },
  data: {
    metadata: {
      postbackConfig: {
        url: 'https://partner.com/postback?aff={affiliate_code}&player={player_id}&event={event}&amount={amount}',
        method: 'GET',
        enabled: true,
        events: [
          PostbackEvent.REGISTRATION,
          PostbackEvent.FIRST_DEPOSIT,
          PostbackEvent.DEPOSIT,
        ],
        parameters: {},
        securityConfig: {
          type: 'signature',
          secret: 'shared-secret-key',
        },
        retryConfig: {
          maxAttempts: 3,
          backoffMultiplier: 2,
          initialDelay: 60000,
          maxDelay: 3600000,
        },
      },
    },
  },
});
```

### Test Postback Configuration

```typescript
const result = await postbackSender.testPostback(
  tenantId,
  affiliateId,
  PostbackEvent.REGISTRATION,
  {
    playerId: 'test-player-123',
    clickId: 'test-click-123',
  }
);

console.log('Test result:', result);
// { success: true, statusCode: 200, response: 'OK' }
```

### Monitor Failed Postbacks

```typescript
const failedLogs = await postbackSender.getPostbackLogs(
  tenantId,
  affiliateId,
  {
    status: 'FAILED',
    startDate: new Date('2025-12-01'),
    limit: 50,
  }
);

for (const log of failedLogs) {
  console.log(`Failed postback: ${log.event}, Error: ${log.errorMessage}`);
}
```

## Best Practices

### 1. Security
- **Always use HMAC signatures** for production postbacks
- Store secrets securely (use environment variables or secrets manager)
- Use HTTPS URLs only
- Implement IP whitelisting on affiliate side

### 2. Error Handling
- Monitor failed postback logs regularly
- Set up alerts for high failure rates
- Validate postback URLs before enabling
- Use test endpoint before going live

### 3. Performance
- Postbacks are async (queue-based) - don't block transactions
- Configure appropriate retry limits to avoid overwhelming affiliate systems
- Monitor queue depth and processing times

### 4. Testing
- Always test postback config before enabling
- Use test data that won't affect live statistics
- Verify macro replacement works correctly
- Check affiliate endpoint can handle traffic

### 5. Compliance
- Ensure affiliate agreements cover data sharing
- Log all postbacks for audit trail
- Respect affiliate's rate limits
- Include opt-out mechanism if required

## Monitoring & Troubleshooting

### Health Checks

Monitor these metrics:
- Success rate per affiliate
- Average response time
- Queue depth
- Failed postback count
- Retry attempts

### Common Issues

#### Postbacks Not Sending
1. Check `enabled: true` in config
2. Verify event is in `events` array
3. Check affiliate status is ACTIVE
4. Verify queue is running

#### High Failure Rate
1. Check affiliate endpoint is reachable
2. Verify URL template is correct
3. Check security headers match affiliate expectations
4. Review error messages in logs

#### Retry Issues
1. Verify retry config is set correctly
2. Check queue is processing retry jobs
3. Monitor for exponential backoff delays
4. Review max attempts setting

### Debugging

Enable debug logging:
```typescript
// In service
this.logger.debug(`Processing postback for affiliate ${affiliateId}`);
```

Check queue:
```bash
# Redis CLI
LLEN bull:postback:wait
LLEN bull:postback:active
LLEN bull:postback:failed
```

## Migration from Old Postback System

If migrating from the old `tracking/postback.service.ts`:

1. **Update imports** in event emitters to use new service
2. **Migrate configs** from `metadata.postbackUrl` to `metadata.postbackConfig`
3. **Update event names** to match new enum values
4. **Test thoroughly** with existing affiliates

### Migration Script Example

```typescript
async migratePostbackConfigs() {
  const affiliates = await prisma.affiliate.findMany({
    where: {
      metadata: {
        path: ['postbackUrl'],
        not: null,
      },
    },
  });

  for (const affiliate of affiliates) {
    const metadata = affiliate.metadata as any;
    const oldUrl = metadata.postbackUrl;

    await prisma.affiliate.update({
      where: { id: affiliate.id },
      data: {
        metadata: {
          ...metadata,
          postbackConfig: {
            url: oldUrl,
            method: 'GET',
            enabled: true,
            events: [
              PostbackEvent.REGISTRATION,
              PostbackEvent.FIRST_DEPOSIT,
              PostbackEvent.DEPOSIT,
            ],
            parameters: {},
          },
        },
      },
    });
  }
}
```

## Support

For issues or questions:
1. Check postback logs for error details
2. Verify configuration matches affiliate requirements
3. Test with postback test endpoint
4. Review this documentation
5. Contact platform team

## License

Internal NexusGames Platform - Proprietary
