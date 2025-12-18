# MONEY MATRIX

## Purpose

PCI DSS Level 1 compliant payment orchestration platform managing deposits, withdrawals, payment provider integrations, fraud detection, AML monitoring, KYC compliance, reconciliation, and dispute management for the NexusGames platform.

## Architecture

- **Framework**: NestJS
- **Port**: 3005
- **Database**: PostgreSQL (TypeORM with encryption)
- **Queue System**: Bull (Redis-based)
- **Event Streaming**: Kafka
- **Scheduling**: NestJS Schedule
- **Authentication**: JWT with centralized auth service
- **API Prefix**: `/api/v1`
- **Security**: Helmet, Rate Limiting

## Key Modules

### Transactions Module
- Transaction creation and lifecycle management
- Multi-currency support
- Transaction status tracking (pending, processing, completed, failed, cancelled)
- Transaction history and search
- Refund and reversal handling
- Idempotency enforcement
- Transaction auditing

### Providers Module
- Payment provider integration (Stripe, PayPal, Skrill, Neteller, etc.)
- Provider configuration management
- Multi-provider support per tenant
- Provider credentials encryption
- Tenant-provider mapping
- Provider status monitoring

### Payment Methods Module
- Credit/debit cards
- E-wallets (Skrill, Neteller, PayPal)
- Bank transfers
- Cryptocurrency
- Local payment methods (country-specific)
- Payment method limits and fees

### Routing Module
- Intelligent payment routing
- Provider selection based on rules (amount, country, currency, player tier)
- Load balancing across providers
- Fallback provider cascading
- Cost optimization
- Success rate optimization

### Payment Orchestration Module
- Multi-step payment flows
- State machine for payment processing
- Routing decision tracking
- Provider failover
- Retry logic with exponential backoff
- Transaction lifecycle orchestration

### Fraud Module
- Real-time fraud detection
- Velocity checks (frequency, amount)
- Device fingerprinting
- IP geolocation validation
- Blacklist/whitelist management
- Risk scoring
- Manual review queuing

### AML Module (Anti-Money Laundering)
- Player risk profiling
- Transaction monitoring
- Suspicious activity detection
- SAR (Suspicious Activity Report) generation
- Threshold alerting
- Compliance reporting
- Regulatory submission

### Compliance Module
- KYC verification workflow
- Document validation
- Enhanced due diligence (EDD)
- Regulatory compliance checks
- Source of funds verification
- Politically Exposed Person (PEP) screening

### Reconciliation Module
- Daily/monthly reconciliation
- Provider statement matching
- Discrepancy detection and resolution
- Automated reconciliation
- Batch processing
- Reconciliation reporting

### Withdrawal Approval Module
- Approval workflow (automatic/manual)
- Risk-based approval rules
- Multi-level approval hierarchy
- Approval history
- Rejection reasons tracking
- Automatic approval for trusted players

### Disputes Module
- Chargeback management
- Dispute evidence collection
- Timeline tracking
- Communication logs
- Resolution workflows
- Provider integration for disputes

### Provider Health Module
- Provider uptime monitoring
- Circuit breaker pattern
- Success rate tracking
- Latency monitoring
- Automatic failover
- Health alerts

### PCI Compliance Module
- Tokenization for card data
- Access logging
- Data encryption
- Audit trail
- Compliance reporting
- Security controls

### Player Limits Module
- Deposit limits (daily, weekly, monthly)
- Withdrawal limits
- Fraud profile management
- Limit enforcement
- Limit change requests

### Wallets Module
- Player wallet integration with GamMatrix
- Balance queries
- Transaction posting
- Balance locking for withdrawals

### Webhooks Module
- Provider webhook handling
- Webhook verification
- Event processing
- Retry logic
- Webhook logging

## Database Entities

### Core Entities
- **Transaction** (`transaction.entity.ts`): All payment transactions
- **Provider** (`provider.entity.ts`): Payment provider configurations
- **PaymentMethod** (`payment-method.entity.ts`): Available payment methods
- **TenantProvider** (`tenant-provider.entity.ts`): Tenant-specific provider configs

### Routing & Orchestration
- **RoutingRule** (`routing-rule.entity.ts`): Payment routing rules
- **RoutingDecision** (`routing-decision.entity.ts`): Routing decision history
- **OrchestrationState** (`orchestration-state.entity.ts`): Payment flow state

### Fraud & AML
- **FraudCheck** (`fraud-check.entity.ts`): Fraud check results
- **PlayerRiskProfile** (`player-risk-profile.entity.ts`): AML risk profiles
- **AmlAlert** (`aml-alert.entity.ts`): AML alerts
- **SarReport** (`sar-report.entity.ts`): Suspicious activity reports
- **PlayerFraudProfile** (`player-fraud-profile.entity.ts`): Fraud tracking

### Compliance
- **KycVerification** (`kyc-verification.entity.ts`): KYC status and documents

### Reconciliation
- **ReconciliationBatch** (`reconciliation-batch.entity.ts`): Recon batches
- **ReconciliationRecord** (`reconciliation-record.entity.ts`): Individual records
- **Discrepancy** (`discrepancy.entity.ts`): Detected discrepancies

### Disputes
- **Dispute** (`dispute.entity.ts`): Dispute cases
- **DisputeComment** (`dispute-comment.entity.ts`): Dispute notes
- **DisputeEvidence** (`dispute-evidence.entity.ts`): Supporting evidence
- **DisputeTimeline** (`dispute-timeline.entity.ts`): Event history

### Approval & Limits
- **WithdrawalApproval** (`withdrawal-approval.entity.ts`): Approval records
- **ApprovalRule** (`approval-rule.entity.ts`): Approval policies
- **PlayerLimit** (`player-limit.entity.ts`): Player-specific limits

### Monitoring
- **ProviderHealthMetrics** (`provider-health-metrics.entity.ts`): Health stats
- **HealthAlert** (`health-alert.entity.ts`): Provider alerts
- **CircuitBreakerState** (`circuit-breaker-state.entity.ts`): Circuit breaker status
- **PciAccessLog** (`pci-access-log.entity.ts`): PCI access logging
- **WebhookLog** (`webhook-log.entity.ts`): Webhook activity

## Environment Variables

### Core Configuration
```bash
# Server
PORT=3005
NODE_ENV=production

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=money_matrix_user
DB_PASSWORD=<secure_password>
DB_DATABASE=money_matrix
DB_SYNC=false
DB_SSL=true

# Encryption
ENCRYPTION_MASTER_KEY=<256_bit_key>
PCI_ENCRYPTION_KEY=<256_bit_key_for_card_data>

# Redis (Bull Queue)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<redis_password>

# Kafka
KAFKA_BROKER=kafka:9092
KAFKA_CLIENT_ID=money-matrix
KAFKA_GROUP_ID=money-matrix-consumer

# JWT
JWT_SECRET=<shared_jwt_secret>
JWT_EXPIRES_IN=24h

# Auth Service
AUTH_SERVICE_URL=http://auth-service:3000
INTERNAL_API_KEY=<internal_key>

# GamMatrix (Wallet)
GAMMATRIX_URL=http://gammatrix-core:3000

# Payment Providers
STRIPE_SECRET_KEY=<stripe_key>
STRIPE_WEBHOOK_SECRET=<webhook_secret>
PAYPAL_CLIENT_ID=<paypal_client_id>
PAYPAL_CLIENT_SECRET=<paypal_secret>
SKRILL_MERCHANT_ID=<skrill_merchant_id>
SKRILL_SECRET_WORD=<skrill_secret>

# Fraud Detection
MAXMIND_LICENSE_KEY=<maxmind_key>
SEON_API_KEY=<seon_key>

# AML
AML_THRESHOLD_DAILY=10000
AML_THRESHOLD_MONTHLY=50000
AML_HIGH_RISK_COUNTRIES=<comma_separated>

# Rate Limiting
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100

# Reconciliation
RECON_SCHEDULE=0 2 * * *
RECON_RETENTION_DAYS=90

# Approval
AUTO_APPROVE_THRESHOLD=500
MANUAL_REVIEW_THRESHOLD=5000
```

## Dependencies

### Internal Services
- **Auth Service**: Authentication and authorization
- **GamMatrix Core**: Player wallet operations
- **Data Hub**: Event streaming and analytics
- **Notification Gateway**: Payment notifications

### External Services
- **Payment Providers**: Stripe, PayPal, Skrill, Neteller, etc.
- **Fraud Detection**: MaxMind, SEON
- **AML Services**: ComplyAdvantage, Dow Jones
- **KYC Providers**: Jumio, Onfido
- **PostgreSQL**: Encrypted data storage
- **Redis**: Queue management
- **Kafka**: Event streaming

## API Endpoints

### Deposits
- `POST /api/v1/payments/deposit/initiate` - Initiate deposit
- `GET /api/v1/payments/deposit/:id` - Get deposit status
- `POST /api/v1/payments/deposit/:id/confirm` - Confirm deposit
- `POST /api/v1/payments/deposit/:id/cancel` - Cancel deposit

### Withdrawals
- `POST /api/v1/payments/withdraw/initiate` - Request withdrawal
- `GET /api/v1/payments/withdraw/:id` - Get withdrawal status
- `POST /api/v1/payments/withdraw/:id/approve` - Approve (admin)
- `POST /api/v1/payments/withdraw/:id/reject` - Reject (admin)
- `POST /api/v1/payments/withdraw/:id/cancel` - Cancel (player)

### Transactions
- `GET /api/v1/transactions/:id` - Get transaction
- `GET /api/v1/transactions/player/:playerId` - Player transactions
- `GET /api/v1/transactions/search` - Search transactions
- `POST /api/v1/transactions/:id/refund` - Refund transaction

### Payment Methods
- `GET /api/v1/payment-methods` - List available methods
- `GET /api/v1/payment-methods/:playerId/saved` - Player's saved methods
- `POST /api/v1/payment-methods/add` - Add payment method
- `DELETE /api/v1/payment-methods/:id` - Remove method

### Provider Management (Admin)
- `GET /api/v1/providers` - List providers
- `POST /api/v1/providers` - Add provider
- `PUT /api/v1/providers/:id` - Update provider
- `GET /api/v1/providers/:id/health` - Provider health

### Fraud & AML
- `GET /api/v1/fraud/checks/:transactionId` - Fraud check results
- `GET /api/v1/aml/alerts` - List AML alerts
- `POST /api/v1/aml/alerts/:id/resolve` - Resolve alert
- `GET /api/v1/aml/player/:playerId/risk-profile` - Risk profile

### Reconciliation
- `POST /api/v1/reconciliation/trigger` - Trigger manual recon
- `GET /api/v1/reconciliation/batches` - List recon batches
- `GET /api/v1/reconciliation/discrepancies` - List discrepancies

### Disputes
- `GET /api/v1/disputes` - List disputes
- `POST /api/v1/disputes/:id/respond` - Respond to dispute
- `POST /api/v1/disputes/:id/evidence` - Upload evidence
- `PUT /api/v1/disputes/:id/status` - Update status

### Webhooks
- `POST /api/v1/webhooks/stripe` - Stripe webhook
- `POST /api/v1/webhooks/paypal` - PayPal webhook
- `POST /api/v1/webhooks/:provider` - Generic webhook

## Event Consumers

Consumes from Kafka:
- `player.registered` - Initialize player limits
- `player.kyc.completed` - Update withdrawal limits
- `player.limit.changed` - Update payment limits

## Event Producers

Publishes to Kafka:
- `money.deposit.initiated` - Deposit started
- `money.deposit.completed` - Deposit successful
- `money.deposit.failed` - Deposit failed
- `money.withdrawal.requested` - Withdrawal requested
- `money.withdrawal.approved` - Withdrawal approved
- `money.withdrawal.rejected` - Withdrawal rejected
- `money.withdrawal.completed` - Withdrawal processed
- `money.fraud.detected` - Fraud alert
- `money.aml.alert` - AML alert
- `money.dispute.created` - Chargeback received

## Business Logic

### Payment Routing Logic
```
1. Get routing rules for tenant
2. Filter by transaction criteria (amount, currency, country)
3. Sort by priority
4. Check provider health
5. Select first healthy provider
6. Fallback to next if primary fails
7. Log routing decision
```

### Fraud Detection Flow
```
1. Transaction submitted
2. Device fingerprinting
3. IP geolocation check
4. Velocity checks (hourly, daily limits)
5. Player history analysis
6. Risk scoring (0-100)
7. Auto-approve (<30), Manual review (30-70), Auto-reject (>70)
```

### AML Monitoring
```
- Track cumulative transaction amounts
- Daily threshold: $10,000
- Monthly threshold: $50,000
- Alert when threshold exceeded
- SAR filing for suspicious patterns
- Enhanced due diligence for high-risk players
```

### Withdrawal Approval Rules
```
- Auto-approve: Amount < $500 AND KYC verified AND no fraud flags
- Manual review: Amount >= $500 OR incomplete KYC OR fraud flags
- Reject: Failed AML check OR self-excluded OR limits exceeded
```

## Security Features

### PCI DSS Compliance
- **Tokenization**: Card data never stored, only tokens
- **Encryption**: End-to-end encryption for sensitive data
- **Access Logging**: All PCI data access logged
- **Audit Trail**: Complete transaction history
- **Network Segmentation**: Isolated payment processing

### Data Protection
- **Field-Level Encryption**: Sensitive fields encrypted at rest
- **TLS 1.3**: All communications encrypted
- **Key Rotation**: Encryption keys rotated regularly
- **Access Control**: Role-based access to sensitive data

### Rate Limiting
- Per-endpoint rate limits
- Player-specific rate limits
- IP-based throttling
- DDoS protection

## Queue Jobs

### Deposit Processing Queue
- Payment provider API calls
- Wallet credit operations
- Notification triggers
- Retry logic

### Withdrawal Processing Queue
- Approval workflow
- Fraud checks
- Provider payout API calls
- Wallet debit operations

### Reconciliation Queue
- Daily provider statement fetching
- Transaction matching
- Discrepancy detection
- Report generation

### AML Queue
- Risk profile updates
- Transaction aggregation
- Alert generation
- SAR report creation

## Scheduled Jobs

### Daily Jobs
- **Reconciliation**: Provider statement matching (02:00 UTC)
- **AML Monitoring**: Aggregate transactions and check thresholds (03:00 UTC)
- **Limit Reset**: Reset daily limits (00:00 UTC)
- **Provider Health Check**: Check all providers (every hour)

### Weekly Jobs
- **Limit Reset**: Reset weekly limits (Monday 00:00 UTC)
- **Stale Transaction Cleanup**: Cancel old pending transactions

### Monthly Jobs
- **Limit Reset**: Reset monthly limits (1st of month)
- **Reconciliation Report**: Generate monthly report
- **AML Report**: Generate compliance report

## Monitoring & Metrics

### Key Metrics
- Transaction success/failure rates
- Average transaction processing time
- Provider uptime
- Fraud detection rate
- AML alert rate
- Withdrawal approval time
- Chargeback rate
- Reconciliation discrepancy rate

### Health Checks
- `GET /api/v1/health` - Service health
- Database connectivity
- Redis connectivity
- Kafka connectivity
- Payment provider availability

### Alerts
- Provider downtime
- High failure rate
- AML threshold breach
- Reconciliation discrepancies
- Circuit breaker open
- High fraud score transactions

## Common Operations

### Initiate Deposit
```bash
curl -X POST http://localhost:3005/api/v1/payments/deposit/initiate \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "amount": 100.00,
    "currency": "USD",
    "paymentMethod": "CARD",
    "providerId": "stripe"
  }'
```

### Request Withdrawal
```bash
curl -X POST http://localhost:3005/api/v1/payments/withdraw/initiate \
  -H "Authorization: Bearer <player_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "amount": 500.00,
    "currency": "USD",
    "paymentMethod": "BANK_TRANSFER",
    "bankAccount": "IBAN_HERE"
  }'
```

### Approve Withdrawal (Admin)
```bash
curl -X POST http://localhost:3005/api/v1/payments/withdraw/txn-123/approve \
  -H "Authorization: Bearer <admin_token>" \
  -H "X-Tenant-Id: tenant-uuid" \
  -d '{
    "notes": "KYC verified, looks good"
  }'
```

## Error Handling

Common errors:
- `400`: Invalid payment details
- `402`: Payment required (insufficient balance)
- `403`: Payment method not allowed
- `409`: Duplicate transaction
- `422`: Limits exceeded or fraud block
- `424`: Provider unavailable
- `500`: Internal payment processing error

## Deployment Notes

### PCI DSS Requirements
- Deploy in isolated network segment
- Enable database encryption at rest
- Use secrets management for provider credentials
- Enable audit logging
- Regular security scanning

### High Availability
- Deploy multiple instances with load balancer
- Redis cluster for queue reliability
- Database replication (master-slave)
- Provider failover configured

### Disaster Recovery
- Regular database backups
- Transaction log retention
- Replayable event stream via Kafka
- Provider reconciliation for recovery

## Compliance & Regulatory

### PCI DSS Level 1
- Annual audit required
- Quarterly vulnerability scans
- Penetration testing
- Security awareness training

### AML/CFT
- Customer due diligence (CDD)
- Enhanced due diligence (EDD)
- Transaction monitoring
- SAR filing
- Record keeping (5 years)

### GDPR
- Data encryption
- Access logs
- Right to deletion (with retention requirements)
- Data minimization

## Future Enhancements

- Open Banking (PSD2) integration
- Cryptocurrency payment support
- Buy Now Pay Later (BNPL) methods
- Real-time payment reconciliation
- AI-based fraud detection
- Automated SAR generation
- Biometric authentication for high-value transactions
- Dynamic payment routing optimization
