# Pay2Local H2H Mode - Backend Implementation Plan

## Overview

This document outlines the backend changes required to support Pay2Local H2H (Host-to-Host) Mode for deposit transactions. The H2H mode allows customers to pay directly to agent wallet numbers and submit their transaction ID for verification.

## Current State

The backend already has most H2H functionality implemented in `pay2local.provider.ts`:
- `processDeposit()` - Returns `agent_number` for H2H service types
- `submitH2HTransaction()` - Submits customer TRX ID for verification
- `checkPaymentStatus()` - Checks payment status

**What's Missing:** A public API endpoint to expose H2H Submit to the frontend.

## Service Type Support (Frontend Uses These Two)

| Service Type | Deposit H2H | Deposit Redirect | Withdrawal |
|--------------|-------------|------------------|------------|
| **p2p_agent** | ✅ Supported | ✅ Supported | ✅ Redirect only |
| **p2c_api** | ❌ Not Supported | ✅ Supported | ✅ Redirect only |

**Flow Summary:**
- **p2p_agent Deposit**: Use H2H flow (display agent number, collect TRX ID)
- **p2c_api Deposit**: Use Redirect flow (redirect to Pay2Local page)
- **All Withdrawals**: Use Redirect flow (collect customer phone, redirect)

## Implementation Tasks

### Task 1: Create H2H Submit DTO

**File:** `agents/money-matrix/src/modules/payments/dto/h2h-submit.dto.ts`

```typescript
import { IsString, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class H2HSubmitRequestDto {
  @ApiProperty({
    description: 'Internal transaction ID from deposit initiation',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsUUID()
  @IsNotEmpty()
  transactionId: string;

  @ApiProperty({
    description: 'Customer transaction ID from their banking app (TRX ID)',
    example: 'TENP0878787',
  })
  @IsString()
  @IsNotEmpty()
  customerTransactionId: string;

  @ApiPropertyOptional({
    description: 'Customer phone number (optional)',
    example: '01712345678',
  })
  @IsString()
  @IsOptional()
  customerNumber?: string;
}

export class H2HSubmitResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 'Approved' })
  status: string;

  @ApiProperty({ example: 'Payment verified successfully' })
  message: string;

  @ApiPropertyOptional()
  data?: {
    requestedAmount: number;
    merchantPaymentId: string;
    serviceType: string;
    agentNumber: string;
    transactionId: string;
  };
}
```

### Task 2: Add H2H Submit Endpoint to Payment Controller

**File:** `agents/money-matrix/src/modules/payments/payment.controller.ts`

Add the following endpoint:

```typescript
@Post('h2h-submit')
@UseGuards(JwtAuthGuard)
@ApiOperation({
  summary: 'Submit H2H transaction for verification',
  description: 'Submit customer transaction ID (TRX ID) from their banking app to verify H2H deposit (p2p_agent only)'
})
@ApiResponse({ status: 200, description: 'Transaction verified', type: H2HSubmitResponseDto })
@ApiResponse({ status: 400, description: 'Invalid transaction ID or already processed' })
@ApiResponse({ status: 404, description: 'Transaction not found' })
async submitH2HTransaction(
  @Body() dto: H2HSubmitRequestDto,
  @Request() req,
): Promise<H2HSubmitResponseDto> {
  return this.paymentService.submitH2HTransaction(
    dto.transactionId,
    dto.customerTransactionId,
    dto.customerNumber,
    req.user,
  );
}
```

### Task 3: Add H2H Submit Method to Payment Service

**File:** `agents/money-matrix/src/modules/payments/payment.service.ts`

```typescript
async submitH2HTransaction(
  transactionId: string,
  customerTransactionId: string,
  customerNumber: string | undefined,
  user: any,
): Promise<H2HSubmitResponseDto> {
  // 1. Find the transaction
  const transaction = await this.transactionRepository.findOne({
    where: { id: transactionId, playerId: user.sub },
    relations: ['paymentMethod'],
  });

  if (!transaction) {
    throw new NotFoundException('Transaction not found');
  }

  // 2. Validate transaction state
  if (transaction.status !== TransactionStatus.PENDING) {
    throw new BadRequestException(
      `Transaction is ${transaction.status}, cannot submit H2H`
    );
  }

  // 3. Validate service type supports H2H (only p2p_agent)
  const serviceType = transaction.paymentDetails?.serviceType;
  if (serviceType !== 'p2p_agent') {
    throw new BadRequestException(
      'H2H mode only supported for p2p_agent service type'
    );
  }

  // 4. Get provider and submit H2H
  const provider = await this.getProviderForTransaction(transaction);
  const merchantPaymentId = `TXN_${transaction.id}`;

  const result = await provider.submitH2HTransaction(
    merchantPaymentId,
    customerTransactionId,
    customerNumber,
  );

  if (!result.success) {
    // Update transaction with error
    await this.transactionRepository.update(transaction.id, {
      metadata: {
        ...transaction.metadata,
        h2hSubmitError: result.errorMessage,
        h2hSubmitAttempt: new Date().toISOString(),
      },
    });

    throw new BadRequestException(result.errorMessage);
  }

  // 5. Update transaction with H2H submit data
  await this.transactionRepository.update(transaction.id, {
    status: result.status === 'Approved'
      ? TransactionStatus.PROCESSING
      : TransactionStatus.PENDING,
    metadata: {
      ...transaction.metadata,
      h2hCustomerTxnId: customerTransactionId,
      h2hSubmitStatus: result.status,
      h2hSubmitTime: new Date().toISOString(),
    },
  });

  return {
    success: true,
    status: result.status,
    message: result.data?.message || 'Transaction submitted for verification',
    data: result.data ? {
      requestedAmount: result.data.requested_amount,
      merchantPaymentId: result.data.merchant_payment_id,
      serviceType: result.data.service_type,
      agentNumber: result.data.agent_number,
      transactionId: result.data.transaction_id,
    } : undefined,
  };
}
```

### Task 4: Update Deposit Response to Include Agent Number

**File:** `agents/money-matrix/src/modules/payments/payment.service.ts`

Ensure `initiateDeposit` returns `agentNumber` in the response:

```typescript
// In initiateDeposit method, after provider.processDeposit()
return {
  transactionId: transaction.id,
  status: transaction.status,
  redirectUrl: providerResult.redirectUrl,
  agentNumber: providerResult.agentNumber, // Add this for H2H (p2p_agent)
  metadata: {
    serviceType: paymentDetails.serviceType,
    bankType: paymentDetails.bankType,
    requestId: providerResult.externalId,
    isH2H: paymentDetails.serviceType === 'p2p_agent', // Only p2p_agent uses H2H
  },
};
```

### Task 5: Add Kong Route for H2H Submit

**File:** `infrastructure/kong/routes/money-matrix.yaml`

```yaml
- name: money-h2h-submit
  paths:
    - /money/api/v1/payments/h2h-submit
  methods:
    - POST
  service: money-matrix-service
  plugins:
    - name: jwt
    - name: rate-limiting
      config:
        minute: 10  # Limit H2H submit attempts
```

## API Documentation

### POST /money/api/v1/payments/h2h-submit

**Description:** Submit customer transaction ID for H2H deposit verification (p2p_agent only)

**Headers:**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "transactionId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "customerTransactionId": "TENP0878787",
  "customerNumber": "01712345678"
}
```

**Success Response (200):**
```json
{
  "success": true,
  "status": "Approved",
  "message": "Payment verified successfully",
  "data": {
    "requestedAmount": 800,
    "merchantPaymentId": "TXN_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "serviceType": "p2p_agent",
    "agentNumber": "0182737123",
    "transactionId": "TENP0878787"
  }
}
```

**Error Responses:**

| Status | Code | Description |
|--------|------|-------------|
| 400 | INVALID_SERVICE_TYPE | H2H only supported for p2p_agent |
| 400 | DUPLICATE_TXN | Transaction ID already submitted |
| 400 | INVALID_TXN_ID | Invalid customer transaction ID |
| 401 | UNAUTHORIZED | Invalid or missing JWT token |
| 404 | NOT_FOUND | Transaction not found |

## Deposit Response (Updated)

### POST /money/api/v1/payments/deposit

**For p2p_agent (H2H Mode):**
```json
{
  "transactionId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "PENDING",
  "redirectUrl": "https://pay2bd.com/deposit/...",
  "agentNumber": "0182737123",
  "metadata": {
    "serviceType": "p2p_agent",
    "bankType": "Bkash",
    "requestId": "236a4d5f-884a-4934-90af-04306146c328",
    "isH2H": true
  }
}
```

**For p2c_api (Redirect Mode):**
```json
{
  "transactionId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "PENDING",
  "redirectUrl": "https://pay2bd.com/deposit/...",
  "agentNumber": null,
  "metadata": {
    "serviceType": "p2c_api",
    "bankType": "Bkash",
    "requestId": "236a4d5f-884a-4934-90af-04306146c328",
    "isH2H": false
  }
}
```

## Testing Checklist

- [ ] Unit tests for H2H Submit DTO validation
- [ ] Unit tests for PaymentService.submitH2HTransaction()
- [ ] Integration test: H2H submit with valid TRX ID (p2p_agent)
- [ ] Integration test: H2H submit for p2c_api (should fail with 400)
- [ ] Integration test: H2H submit with duplicate TRX ID (should fail)
- [ ] Integration test: Deposit response includes agentNumber for p2p_agent
- [ ] Integration test: Deposit response has null agentNumber for p2c_api
- [ ] E2E test: Full H2H deposit flow with p2p_agent

## Deployment Notes

1. Deploy backend changes first
2. Update Kong routes
3. Monitor logs for H2H submit errors
4. Coordinate with frontend deployment

## Rollback Plan

If issues occur:
1. Remove Kong route for H2H submit
2. Frontend falls back to redirect flow for all service types
3. Existing deposits continue to work via callbacks
