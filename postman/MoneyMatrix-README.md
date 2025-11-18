# MoneyMatrix Payment API - Postman Collection

Complete Postman collection for testing the MoneyMatrix Payment Platform API.

## Overview

MoneyMatrix is a PCI DSS Level 1 compliant payment processing platform that handles:
- Multi-provider transaction processing
- Fraud detection and prevention
- KYC/AML compliance
- Smart payment routing
- Reconciliation
- Real-time analytics

## Files

- `MoneyMatrix-API.postman_collection.json` - Complete API collection
- `MoneyMatrix.postman_environment.json` - Environment configuration for local testing

## Setup Instructions

### 1. Start Port Forwarding

Ensure money-matrix is running and port forwarding is active:

```bash
kubectl port-forward -n applications svc/money-matrix 8005:8005
```

### 2. Import into Postman

1. Open Postman
2. Click "Import" button
3. Select both files:
   - `MoneyMatrix-API.postman_collection.json`
   - `MoneyMatrix.postman_environment.json`
4. Click "Import"

### 3. Select Environment

1. In the top-right corner of Postman, select "MoneyMatrix Local" environment
2. Verify the environment variables are set correctly

## Environment Variables

| Variable | Default Value | Description |
|----------|---------------|-------------|
| `base_url` | `http://localhost:8005` | Base URL for API |
| `user_id` | `test-user-123` | Default user ID for testing |
| `transaction_id` | (empty) | Auto-populated after creating transaction |
| `api_version` | `v1` | API version |

## Collection Structure

### 1. Transactions

Main transaction processing endpoints:

- **Create Deposit Transaction** - Create a card/wallet deposit
- **Create Withdrawal Transaction** - Create a bank transfer withdrawal
- **Create Crypto Deposit** - Create a cryptocurrency deposit
- **Process Transaction** - Process a pending transaction
- **Get Transaction by ID** - Retrieve transaction details
- **Get User Transactions** - Get all transactions for a user
- **Get User Transaction Stats** - Get aggregated stats (totals, success rate, etc.)

### 2. Payment Providers

Provider management (endpoints may be added in future versions):
- List available payment providers
- View provider configurations
- Check provider status

### 3. Fraud Detection

Fraud checking endpoints (endpoints may be added in future versions):
- Get fraud check results
- View risk scores
- Review flagged transactions

### 4. Compliance (KYC)

KYC/AML endpoints (endpoints may be added in future versions):
- Get KYC status
- Submit verification documents
- View compliance checks

### 5. Test Data Setup

Helper requests to quickly set up test data:
- **Create Test User Transactions** - Creates a transaction and saves ID for later use

## Quick Start Testing

### Test Flow 1: Complete Deposit Flow

1. **Run "Create Test User Transactions"** from Test Data Setup
   - This will create a transaction and save the transaction_id
2. **Run "Get Transaction by ID"** to view the created transaction
3. **Run "Process Transaction"** to process the payment
4. **Run "Get User Transactions"** to see the transaction in user's history
5. **Run "Get User Transaction Stats"** to view aggregated statistics

### Test Flow 2: Multi-Currency Testing

1. **Create Deposit Transaction** (USD, card payment)
2. **Create Crypto Deposit** (BTC deposit)
3. **Get User Transactions** to see both
4. **Get User Transaction Stats** to see totals

### Test Flow 3: Different Payment Methods

Test each payment method:
- Card processor
- Bank transfer
- Cryptocurrency
- E-wallet

## Sample Requests

### Create a Deposit

```json
POST {{base_url}}/api/v1/transactions
{
  "userId": "test-user-123",
  "amount": 100.00,
  "currency": "USD",
  "type": "deposit",
  "paymentMethod": "card",
  "paymentDetails": {
    "cardNumber": "4111111111111111",
    "cardHolder": "John Doe",
    "expiryMonth": "12",
    "expiryYear": "2025",
    "cvv": "123"
  }
}
```

### Create a Withdrawal

```json
POST {{base_url}}/api/v1/transactions
{
  "userId": "test-user-123",
  "amount": 50.00,
  "currency": "USD",
  "type": "withdrawal",
  "paymentMethod": "bank_transfer",
  "paymentDetails": {
    "accountNumber": "1234567890",
    "routingNumber": "021000021",
    "accountHolder": "John Doe",
    "bankName": "Test Bank"
  }
}
```

## Response Examples

### Transaction Created

```json
{
  "id": "0327079f-27fe-41d6-9f40-33eba90d000c",
  "userId": "test-user-123",
  "type": "deposit",
  "status": "pending",
  "amount": "100.00000000",
  "currency": "USD",
  "fee": "3.20000000",
  "netAmount": "96.80000000",
  "paymentMethod": "card",
  "createdAt": "2025-11-17T15:13:53.587Z",
  "updatedAt": "2025-11-17T15:13:53.587Z"
}
```

### User Transaction Stats

```json
{
  "totalDeposits": "100.00",
  "totalWithdrawals": "0",
  "netBalance": "100.00",
  "transactionCount": 1,
  "successRate": 100
}
```

## Supported Payment Methods

| Method | Type | Currencies | Status |
|--------|------|------------|--------|
| Card Processor | deposit/withdrawal | USD, EUR, GBP | ✅ Active |
| Bank Transfer | deposit/withdrawal | USD, EUR, GBP | ✅ Active |
| Cryptocurrency | deposit/withdrawal | BTC, ETH, USDT | ✅ Active |
| E-Wallet | deposit/withdrawal | USD, EUR | ✅ Active |
| Mobile Payment | deposit | USD, EUR | ✅ Active |

## Transaction Types

- `deposit` - Add funds to user account
- `withdrawal` - Withdraw funds to external account
- `p2p_transfer` - Transfer between users
- `refund` - Refund a previous transaction
- `chargeback` - Process a chargeback

## Transaction Statuses

- `pending` - Transaction created, not yet processed
- `processing` - Payment being processed by provider
- `authorized` - Payment authorized, awaiting capture
- `captured` - Payment captured, awaiting settlement
- `success` - Transaction completed successfully
- `failed` - Transaction failed
- `cancelled` - Transaction cancelled by user/system
- `expired` - Transaction expired before completion
- `refunded` - Transaction refunded

## Fee Calculation

Fees are automatically calculated based on:
- Payment method
- Transaction amount
- Provider fees
- Currency conversion (if applicable)

Example fee structure:
- Card deposits: 3.2% + $0.30
- Bank transfers: 1.0% (min $1.00)
- Crypto: 0.5% network fee
- E-wallets: 2.5%

## Fraud Detection

All transactions automatically undergo fraud checks:
- Device fingerprinting
- IP geolocation
- Velocity checks
- Pattern analysis
- ML-based risk scoring

Transactions with high risk scores are flagged for manual review.

## Troubleshooting

### Port Forwarding Not Active

If you get connection errors:

```bash
# Check if port forwarding is running
netstat -ano | findstr :8005

# If not, start it:
kubectl port-forward -n applications svc/money-matrix 8005:8005
```

### Transaction Validation Errors

Common validation issues:
- Missing required fields (userId, amount, currency, type, paymentMethod)
- Invalid amount (must be positive)
- Unsupported currency
- Invalid payment details

### Database Not Connected

Check money-matrix pod logs:

```bash
kubectl logs -n applications -l app=money-matrix --tail=50
```

## API Documentation

For more detailed API documentation, refer to:
- Swagger UI: Coming soon
- OpenAPI spec: Coming soon

## Support

For issues or questions:
1. Check the logs: `kubectl logs -n applications -l app=money-matrix`
2. Verify pod status: `kubectl get pods -n applications -l app=money-matrix`
3. Check database connection: Verify postgres pod is running

## Production Considerations

**⚠️ Important**: This collection is for LOCAL DEVELOPMENT only.

For production:
1. Enable authentication/authorization
2. Use secure payment provider credentials
3. Enable PCI DSS compliance features
4. Implement rate limiting
5. Enable audit logging
6. Use encrypted communication (HTTPS)
7. Mask sensitive card data in responses
8. Implement proper error handling

## Next Steps

1. Test all transaction types
2. Test different payment methods
3. Test fraud detection scenarios
4. Test reconciliation flows
5. Add custom test scenarios for your use case

---

**MoneyMatrix Payment Platform**
PCI DSS Level 1 Compliant
Version: 1.0.0
