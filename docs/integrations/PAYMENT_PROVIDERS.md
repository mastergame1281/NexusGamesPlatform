# Payment Provider Integrations

## Overview

NexusGamesPlatform's **Money Matrix** service handles payment processing through multiple payment gateway integrations. The system supports deposits, withdrawals, and various payment methods with built-in fraud detection, compliance, and reconciliation.

## Supported Payment Providers

### 1. Stripe (Card Processing)
### 2. PayPal (Wallet)
### 3. Crypto (Cryptocurrency)
### 4. Pay2Local (Bangladesh Mobile Wallets)

---

## Stripe Integration

### Provider Type
**Card Processor** - Credit/Debit cards

### Configuration

```bash
# Stripe Credentials
STRIPE_API_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Environment
STRIPE_ENVIRONMENT=test|live
```

### Supported Features
- Credit/Debit card payments
- 3D Secure (SCA compliance)
- Refunds
- Webhook notifications

### Authentication Method
**API Key Authentication** - Bearer token in Authorization header

### Key Methods

#### Process Payment
```typescript
async processPayment(
  transaction: Transaction,
  provider: PaymentProvider
): Promise<PaymentResult>
```

#### Verify Webhook
```typescript
async verifyWebhook(
  signature: string,
  payload: any
): Promise<boolean>
```

#### Process Refund
```typescript
async refund(
  externalId: string,
  amount: string
): Promise<RefundResult>
```

### Payment Flow

```
1. Player initiates deposit
   ↓
2. Platform creates transaction (pending)
   ↓
3. StripeProvider.processPayment() called
   ↓
4. Stripe API processes card
   ↓
5. Success: Transaction marked as completed
   Failure: Transaction marked as failed
   ↓
6. Webhook received (async confirmation)
   ↓
7. Transaction reconciled
```

### Error Codes
- `card_declined` - Card was declined
- `insufficient_funds` - Insufficient funds
- `expired_card` - Card has expired
- `invalid_cvc` - Invalid CVC code

### Supported Currencies
All major currencies (USD, EUR, GBP, etc.)

### Supported Countries
Global (check Stripe documentation for restrictions)

### Fee Structure
Configured per tenant:
- Deposit fee: % + fixed amount
- Withdrawal fee: % + fixed amount

---

## PayPal Integration

### Provider Type
**Wallet** - PayPal account payments

### Configuration

```bash
# PayPal Credentials
PAYPAL_CLIENT_ID=your_client_id
PAYPAL_CLIENT_SECRET=your_client_secret
PAYPAL_WEBHOOK_ID=your_webhook_id

# Environment
PAYPAL_ENVIRONMENT=sandbox|live
PAYPAL_BASE_URL=https://api-m.sandbox.paypal.com  # or live URL
```

### Supported Features
- PayPal wallet payments
- Express checkout
- Refunds
- Webhook notifications

### Authentication Method
**OAuth 2.0** - Client credentials flow

### Key Methods

#### Process Payment
```typescript
async processPayment(
  transaction: Transaction,
  provider: PaymentProvider
): Promise<PaymentResult>
```

#### Verify Webhook
```typescript
async verifyWebhook(
  signature: string,
  payload: any
): Promise<boolean>
```

### Payment Flow

```
1. Player initiates deposit via PayPal
   ↓
2. Platform creates transaction
   ↓
3. PayPalProvider.processPayment() called
   ↓
4. Player redirected to PayPal
   ↓
5. Player authorizes payment
   ↓
6. PayPal webhook confirms payment
   ↓
7. Transaction marked as completed
```

### Error Codes
- `PAYPAL_ERROR` - Generic PayPal transaction failed

### Supported Currencies
USD, EUR, GBP, and other major currencies

### Processing Time
Average: 1.5-4 seconds

---

## Crypto Integration

### Provider Type
**Cryptocurrency** - Bitcoin, Ethereum, USDT, etc.

### Configuration

```bash
# Crypto Gateway Credentials
CRYPTO_API_KEY=your_api_key
CRYPTO_API_SECRET=your_api_secret
CRYPTO_WEBHOOK_SECRET=your_webhook_secret

# Blockchain Network
CRYPTO_NETWORK=mainnet|testnet
```

### Supported Features
- Cryptocurrency deposits
- Multiple cryptocurrencies
- Blockchain transaction tracking
- Confirmation monitoring

### Authentication Method
**HMAC Signature** - X-Signature header

### Key Methods

#### Process Payment
```typescript
async processPayment(
  transaction: Transaction,
  provider: PaymentProvider
): Promise<PaymentResult>
```

#### Get Transaction Status
```typescript
async getTransactionStatus(
  txHash: string
): Promise<TransactionStatus>
```

### Payment Flow

```
1. Player initiates crypto deposit
   ↓
2. Platform generates deposit address
   ↓
3. Player sends crypto to address
   ↓
4. Blockchain transaction detected
   ↓
5. Wait for confirmations (6+)
   ↓
6. Transaction marked as completed
```

### Processing Time
- **Average**: 30-60 seconds (after blockchain confirmation)
- **Confirmations Required**: 6 (adjustable)

### Supported Cryptocurrencies
- Bitcoin (BTC)
- Ethereum (ETH)
- USDT (Tether)
- Other ERC-20 tokens

### Response Format
```typescript
{
  success: true,
  externalId: "crypto_uuid",
  metadata: {
    provider: "crypto",
    currency: "BTC",
    blockchainTxHash: "0x...",
    confirmations: 6,
    processingTime: 1234567890
  }
}
```

---

## Pay2Local Integration (Bangladesh)

### Provider Type
**Mobile Payment** - Bangladesh mobile wallets (bKash, Nagad, Rocket)

### Configuration

```bash
# Pay2Local Credentials
PAY2LOCAL_ACCESS_KEY=your_access_key
PAY2LOCAL_PUBLIC_KEY=your_public_key

# API Configuration
PAY2LOCAL_BASE_URL=https://api.pay2local.com/api/v1
PAY2LOCAL_REDIRECT_URL=https://your-platform.com/webhooks/pay2local
```

### Supported Banks/Wallets
- **bKash** - Most popular in Bangladesh
- **Nagad** - Government-backed
- **Rocket** - DBBL mobile banking
- **Upay** - UCB mobile wallet
- Other Bangladesh mobile money services

### Service Types

#### Deposits
1. **P2C_QR** - QR code payment
2. **P2C_AGENT** - Agent-based payment
3. **H2H** - Host-to-host integration

#### Withdrawals
1. **P2P_AGENT** - Agent-based withdrawal
2. **P2P_REDIRECT** - All-in-one redirect

### Authentication Method
**Custom Headers**
- `X-Authorization-Access`: Access key
- `X-Authorization-Public`: Public key

### Key Methods

#### Process Deposit
```typescript
async processDeposit(
  transaction: Transaction,
  provider: PaymentProvider
): Promise<Pay2LocalProviderResponse>
```

**Request:**
```typescript
{
  amount: 1000,
  redirect_url: "https://your-platform.com/webhooks/pay2local",
  merchant_payment_id: "TXN_12345",
  currency: "BDT",
  service_type: "P2C_QR",
  bank_type: "BKASH"
}
```

**Response:**
```typescript
{
  success: true,
  externalId: "pay2local_request_id",
  redirectUrl: "https://pay2local.com/checkout/...",
  agentNumber: "01712345678",  // For H2H deposits
  metadata: {
    provider: "pay2local",
    merchantPaymentId: "TXN_12345",
    requestId: "p2l_xyz",
    bankType: "BKASH",
    serviceType: "P2C_QR",
    requestedAmount: 1000,
    processingTime: 1234567890
  }
}
```

#### Process Withdrawal
```typescript
async processWithdrawal(
  transaction: Transaction,
  provider: PaymentProvider
): Promise<Pay2LocalProviderResponse>
```

**Request (Single Method):**
```typescript
{
  amount: "500",
  redirect_url: "https://your-platform.com/webhooks/pay2local",
  merchant_payment_id: "WD_12345",
  currency: "BDT",
  service_type: "P2P_AGENT",
  bank_type: "BKASH",
  cust_phone: "01712345678"  // Customer phone number
}
```

**Request (All-in-One):**
```typescript
{
  amount: "500",
  redirect_url: "https://your-platform.com/webhooks/pay2local",
  merchant_payment_id: "WD_12345",
  currency: "BDT",
  service_type: "P2P_AGENT"
  // No bank_type or cust_phone - customer selects method
}
```

#### Check Payment Status
```typescript
async checkPaymentStatus(
  requestId: string,
  currency: string = 'BDT'
): Promise<StatusResult>
```

#### Submit H2H Transaction
```typescript
async submitH2HTransaction(
  merchantPaymentId: string,
  transactionId: string,
  customerNumber?: string
): Promise<H2HResult>
```

### Payment Flow (Deposit)

```
1. Player selects bKash deposit
   ↓
2. Platform calls Pay2LocalProvider.processDeposit()
   ↓
3. Pay2Local API returns redirect URL + agent number
   ↓
4. Player redirected to Pay2Local checkout
   ↓
5. Player completes payment via bKash app
   ↓
6. Pay2Local sends webhook callback
   ↓
7. Platform updates transaction status
   ↓
8. Player balance credited
```

### Payment Flow (H2H Deposit)

```
1. Player selects H2H deposit
   ↓
2. Platform shows agent number to customer
   ↓
3. Customer sends money to agent via bKash
   ↓
4. Customer provides transaction ID
   ↓
5. Platform calls submitH2HTransaction()
   ↓
6. Pay2Local verifies transaction
   ↓
7. Webhook confirms success
   ↓
8. Player balance credited
```

### Webhook Handling

Pay2Local sends callbacks to `PAY2LOCAL_REDIRECT_URL` with status updates:

**Webhook Payload:**
```json
{
  "request_id": "p2l_xyz",
  "merchant_payment_id": "TXN_12345",
  "status": "Success",  // or "Failed", "Pending"
  "request_status": "Success",
  "bank_type": "BKASH",
  "amount": 1000,
  "currency": "BDT",
  "transaction_id": "customer_txn_id"
}
```

### Error Codes
- `BAD_REQUEST` (400) - Invalid request parameters
- `AUTH_FAILED` (401) - Invalid API credentials
- `VALIDATION_ERROR` (403) - Missing required field
- `TIMEOUT` - Request timed out
- `NETWORK_ERROR` - Network error occurred
- `DUPLICATE` - Duplicate transaction ID

### Circuit Breaker
Pay2Local integration includes circuit breaker pattern:
- **Failure Threshold**: 5 consecutive failures
- **Timeout**: 30 seconds
- **States**: CLOSED → OPEN → HALF_OPEN → CLOSED

```typescript
// Get circuit state
const state = pay2localProvider.getCircuitState();  // "CLOSED" | "OPEN" | "HALF_OPEN"

// Reset circuit
pay2localProvider.resetCircuit();
```

### Supported Currency
**BDT** (Bangladeshi Taka) only

### Processing Time
30 seconds timeout, instant upon successful payment

---

## Common Integration Patterns

### Provider Service Architecture

```
agents/money-matrix/src/modules/providers/
├── entities/
│   ├── provider.entity.ts          # Provider configuration
│   ├── payment-method.entity.ts    # Payment methods
│   └── tenant-provider.entity.ts   # Tenant-specific configs
├── integrations/
│   ├── stripe.provider.ts          # Stripe implementation
│   ├── paypal.provider.ts          # PayPal implementation
│   ├── crypto.provider.ts          # Crypto implementation
│   └── pay2local.provider.ts       # Pay2Local implementation
├── services/
│   ├── provider.service.ts         # Provider orchestration
│   ├── payment-method.service.ts   # Payment method logic
│   └── tenant-provider.service.ts  # Tenant configuration
└── providers.module.ts
```

### Provider Entity Structure

```typescript
@Entity('payment_providers')
export class PaymentProvider extends BaseEntity {
  code: string;                    // 'stripe', 'paypal', 'crypto', 'pay2local'
  name: string;                    // Display name
  type: ProviderType;              // Enum: card_processor, wallet, crypto, etc.
  status: ProviderStatus;          // active, inactive, maintenance, degraded

  config: {
    apiKey?: string;
    apiSecret?: string;
    webhookSecret?: string;
    endpoint?: string;
    [key: string]: any;
  };

  supportedCurrencies: string[];   // ['USD', 'EUR', 'BDT']
  supportedCountries: string[];    // ['US', 'GB', 'BD']
  supportedMethods: string[];      // ['credit_card', 'bkash', 'nagad']

  depositFeePercent: string;       // e.g., "2.50"
  depositFeeFixed: string;         // e.g., "0.30"
  withdrawalFeePercent: string;
  withdrawalFeeFixed: string;

  minDepositAmount: string;
  maxDepositAmount: string;
  minWithdrawalAmount: string;
  maxWithdrawalAmount: string;

  priority: number;                // Routing priority
  successRate: string;             // Historical success rate
  avgProcessingTime: number;       // Milliseconds

  dailyVolume: string;
  dailyLimit: string;
  monthlyVolume: string;
  monthlyLimit: string;
}
```

### Provider Interface

All payment providers implement this interface:

```typescript
interface PaymentProviderInterface {
  // Process payment (deposit or withdrawal)
  processPayment(
    transaction: Transaction,
    provider: PaymentProvider
  ): Promise<PaymentResult>;

  // Verify webhook signature
  verifyWebhook(
    signature: string,
    payload: any,
    headers?: Record<string, string>
  ): Promise<boolean>;

  // Process refund (optional)
  refund?(
    externalId: string,
    amount: string
  ): Promise<RefundResult>;

  // Get provider health status (optional)
  getProviderStatus?(): Promise<ProviderHealth>;
}
```

### Payment Result Format

```typescript
interface PaymentResult {
  success: boolean;
  externalId?: string;           // Provider's transaction ID
  redirectUrl?: string;          // For redirect-based flows
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}
```

---

## Webhook Handling

### Webhook Architecture

```
Payment Provider → Platform Webhook Endpoint → Verification → Processing → Database Update
```

### Webhook Controller

**Base Endpoint**: `/api/v1/webhooks/:provider`

#### Supported Providers
- `/api/v1/webhooks/stripe`
- `/api/v1/webhooks/paypal`
- `/api/v1/webhooks/crypto`
- `/api/v1/webhooks/pay2local`

### Webhook Flow

```typescript
@Post(':provider')
@Public()
@HttpCode(200)
async handleWebhook(
  @Param('provider') provider: string,
  @Body() payload: any,
  @Headers() headers: Record<string, string>
) {
  // 1. Create webhook log
  const webhookLog = await createLog(provider, payload, headers);

  // 2. Check for duplicates
  if (await isDuplicate(webhookLog)) {
    return { received: true, duplicate: true };
  }

  // 3. Verify signature
  const verification = verifySignature(provider, payload, signature);
  if (!verification.valid) {
    throw new UnauthorizedException('Invalid signature');
  }

  // 4. Process webhook
  const result = await processWebhook(provider, webhookLog);

  // 5. Return acknowledgment
  return {
    received: true,
    processed: result.success,
    transactionId: result.transactionId
  };
}
```

### Webhook Signature Verification

#### Stripe
```typescript
// Header: stripe-signature
// Method: Stripe SDK's constructEvent()
const event = stripe.webhooks.constructEvent(
  rawBody,
  signature,
  webhookSecret
);
```

#### PayPal
```typescript
// Headers: paypal-transmission-sig, paypal-transmission-id
// Method: PayPal SDK verification
const isValid = await paypal.notification.webhookEvent.verify(
  webhookId,
  event,
  headers
);
```

#### Crypto
```typescript
// Header: x-signature or x-webhook-signature
// Method: HMAC-SHA256
const expectedSignature = crypto
  .createHmac('sha256', webhookSecret)
  .update(rawBody)
  .digest('hex');
const isValid = expectedSignature === signature;
```

#### Pay2Local
```typescript
// No signature - verify required fields exist
const isValid = payload.merchant_payment_id &&
                payload.request_id &&
                payload.status;
```

### Webhook Event Types

#### Stripe
- `payment_intent.succeeded`
- `payment_intent.payment_failed`
- `charge.refunded`
- `charge.dispute.created`

#### PayPal
- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.DENIED`
- `PAYMENT.CAPTURE.REFUNDED`

#### Crypto
- `deposit.confirmed`
- `deposit.failed`
- `withdrawal.completed`

#### Pay2Local
- `deposit.success` (status: "Success")
- `deposit.failed` (status: "Failed")
- `deposit.pending` (status: "Pending")

### Webhook Logs

All webhooks are logged in the database:

```typescript
@Entity('webhook_logs')
export class WebhookLog {
  providerCode: string;        // 'stripe', 'paypal', etc.
  eventType: string;           // Event type from provider
  externalEventId: string;     // Provider's event ID
  payload: any;                // Full webhook payload
  signature: string;           // Webhook signature
  status: WebhookStatus;       // received, verified, processed, failed, duplicate
  verified: boolean;           // Signature verification result
  processingError?: string;    // Error message if failed
  transactionId?: string;      // Associated transaction
  ipAddress?: string;          // Webhook sender IP
  userAgent?: string;          // Webhook sender user agent
  receivedAt: Date;
  processedAt?: Date;
}
```

### Duplicate Detection

Webhooks are deduplicated using:
1. Provider code
2. External event ID

```typescript
const existing = await webhookLogRepo.findOne({
  where: {
    providerCode: webhookLog.providerCode,
    externalEventId: webhookLog.externalEventId
  }
});

if (existing) {
  return { received: true, duplicate: true };
}
```

---

## Payment Orchestration

### Smart Routing

The platform includes payment routing based on:
- Provider availability
- Success rates
- Processing fees
- Transaction amount
- Currency
- Country
- Player history

### Routing Rules

```typescript
@Entity('routing_rules')
export class RoutingRule {
  priority: number;              // Rule priority (higher = first)
  conditions: {
    currency?: string[];
    country?: string[];
    minAmount?: number;
    maxAmount?: number;
    paymentMethod?: string[];
  };
  providerPreferences: {
    providerId: string;
    weight: number;              // Routing weight
  }[];
  active: boolean;
}
```

### Provider Selection Algorithm

```typescript
async selectProvider(
  amount: string,
  currency: string,
  country: string,
  method: string
): Promise<PaymentProvider> {
  // 1. Get all active providers supporting criteria
  const candidates = await getMatchingProviders({
    currency,
    country,
    method,
    status: 'active'
  });

  // 2. Filter by limits
  const eligible = candidates.filter(p =>
    parseFloat(amount) >= parseFloat(p.minDepositAmount) &&
    parseFloat(amount) <= parseFloat(p.maxDepositAmount)
  );

  // 3. Apply routing rules
  const rules = await getApplicableRules({ currency, country, amount });

  // 4. Score providers
  const scored = eligible.map(p => ({
    provider: p,
    score: calculateScore(p, rules)
  }));

  // 5. Select highest scoring provider
  return scored.sort((a, b) => b.score - a.score)[0].provider;
}
```

### Health Monitoring

Providers are monitored for health:

```typescript
interface ProviderHealth {
  healthy: boolean;
  latency?: number;
  lastCheck: Date;
  errorMessage?: string;
}

// Check provider health
const health = await pay2localProvider.getProviderStatus();
if (!health.healthy) {
  // Route to backup provider
  // Or mark provider as degraded
}
```

---

## Transaction Lifecycle

```
1. PENDING - Transaction created
   ↓
2. PROCESSING - Sent to payment provider
   ↓
3. COMPLETED - Payment successful
   OR
4. FAILED - Payment failed
   OR
5. CANCELLED - Cancelled by user/system
```

### Transaction Entity

```typescript
@Entity('transactions')
export class Transaction {
  type: 'deposit' | 'withdrawal';
  status: TransactionStatus;
  amount: string;
  currency: string;
  paymentMethod: string;
  providerId: string;
  externalId?: string;           // Provider's transaction ID
  playerId: string;

  paymentDetails?: {
    bankType?: string;           // For Pay2Local
    serviceType?: string;        // For Pay2Local
    custPhone?: string;          // For withdrawals
    redirectUrl?: string;        // For redirect flows
    [key: string]: any;
  };

  fees: {
    providerFee: string;
    platformFee: string;
    totalFee: string;
  };

  metadata?: Record<string, any>;

  createdAt: Date;
  processedAt?: Date;
  completedAt?: Date;
}
```

---

## Compliance & Security

### KYC/AML Integration

Payment providers integrate with KYC/AML module:

```typescript
// Before processing large withdrawals
const kycStatus = await kycService.getPlayerKycStatus(playerId);
if (!kycStatus.verified && amount > threshold) {
  throw new Error('KYC verification required');
}
```

### PCI Compliance

- **Card data**: Never stored on platform
- **Tokenization**: Used for recurring payments
- **PCI DSS**: Stripe/PayPal handle compliance

### Fraud Detection

Transactions are screened for fraud:
- Velocity checks
- Amount limits
- Device fingerprinting
- IP geolocation
- AML transaction monitoring

---

## Reconciliation

### Automatic Reconciliation

- **Frequency**: Hourly
- **Process**: Compare provider transactions with database
- **Discrepancies**: Flagged for manual review

### Reconciliation Service

```typescript
async reconcileProvider(provider: string, date: Date) {
  // 1. Fetch transactions from provider
  const providerTxns = await fetchProviderTransactions(provider, date);

  // 2. Fetch local transactions
  const localTxns = await fetchLocalTransactions(provider, date);

  // 3. Match transactions
  const matched = matchTransactions(providerTxns, localTxns);

  // 4. Identify discrepancies
  const discrepancies = findDiscrepancies(matched);

  // 5. Create reconciliation records
  await createReconciliationRecords(discrepancies);
}
```

---

## Testing

### Test Configuration

```bash
# Stripe Test Mode
STRIPE_API_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...

# PayPal Sandbox
PAYPAL_ENVIRONMENT=sandbox
PAYPAL_CLIENT_ID=sandbox_client_id

# Pay2Local Staging
PAY2LOCAL_BASE_URL=https://staging.pay2local.com/api/v1
```

### Test Cards (Stripe)

- **Success**: `4242 4242 4242 4242`
- **Decline**: `4000 0000 0000 0002`
- **Insufficient funds**: `4000 0000 0000 9995`

### Webhook Testing

Use tools like ngrok or webhook.site:

```bash
# Expose local webhooks
ngrok http 3001

# Update webhook URL in provider dashboard
https://abc123.ngrok.io/api/v1/webhooks/stripe
```

---

## Monitoring & Logging

### Key Metrics
- Transaction success rate per provider
- Average processing time
- Provider availability/uptime
- Webhook delivery success rate
- Reconciliation discrepancies

### Logging

```bash
# Watch money-matrix logs
docker logs -f money-matrix

# Filter by provider
docker logs money-matrix | grep "Pay2LocalProvider"
docker logs money-matrix | grep "StripeProvider"

# Watch webhook processing
docker logs money-matrix | grep "WebhooksController"
```

### Alerts

Configure alerts for:
- Provider failures > threshold
- High webhook verification failures
- Reconciliation discrepancies
- Circuit breaker opening
- Unusual transaction patterns

---

## API Endpoints

### Provider Management

```http
# List providers
GET /api/v1/providers

# Get provider details
GET /api/v1/providers/:providerId

# Update provider configuration (admin)
PATCH /api/v1/providers/:providerId

# Get provider health
GET /api/v1/providers/:providerId/health
```

### Payment Methods

```http
# Get available payment methods
GET /api/v1/payment-methods?currency=USD&country=US

# Get payment method details
GET /api/v1/payment-methods/:methodId
```

### Transactions

```http
# Create deposit
POST /api/v1/transactions/deposit
{
  "amount": "100.00",
  "currency": "BDT",
  "paymentMethod": "bkash",
  "paymentDetails": {
    "bankType": "BKASH",
    "serviceType": "P2C_QR"
  }
}

# Create withdrawal
POST /api/v1/transactions/withdrawal
{
  "amount": "50.00",
  "currency": "BDT",
  "paymentMethod": "bkash",
  "paymentDetails": {
    "bankType": "BKASH",
    "custPhone": "01712345678"
  }
}

# Get transaction status
GET /api/v1/transactions/:transactionId

# List transactions
GET /api/v1/transactions?status=completed&type=deposit
```

---

## Support & Resources

- **Platform Codebase**: `agents/money-matrix/src/modules/providers`
- **Provider Documentation**: Contact respective provider for API docs
- **Testing**: Use sandbox/staging environments first
- **Contact**: Platform engineering team for integration support
