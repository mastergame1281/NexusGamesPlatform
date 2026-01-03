# Pay2Local H2H Mode Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable H2H (Host-to-Host) deposit flow for p2p_agent service type where customers pay to an agent number and submit their transaction ID for verification.

**Architecture:** Backend exposes new `/payments/h2h-submit` endpoint that validates transactions and calls Pay2Local's submit_deposit_transaction API. Frontend displays agent number for p2p_agent deposits and collects customer TRX ID for verification. Withdrawals use redirect flow with customer phone number.

**Tech Stack:** NestJS (backend), React/TypeScript (frontend), Pay2Local API, PostgreSQL

---

## Backend Implementation

### Task 1: Create H2H Submit DTO

**Files:**
- Create: `agents/money-matrix/src/modules/payments/dto/h2h-submit.dto.ts`

**Step 1: Create the DTO file with validation**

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

**Step 2: Commit**

```bash
git add agents/money-matrix/src/modules/payments/dto/h2h-submit.dto.ts
git commit -m "feat(money-matrix): add H2H submit DTOs with validation"
```

---

### Task 2: Add H2H Submit Method to Payment Service

**Files:**
- Modify: `agents/money-matrix/src/modules/payments/payment.service.ts`
- Test: `agents/money-matrix/src/modules/payments/payment.service.spec.ts`

**Step 1: Write the failing test**

Add to `payment.service.spec.ts`:

```typescript
describe('submitH2HTransaction', () => {
  it('should submit H2H transaction for p2p_agent service type', async () => {
    // Arrange
    const mockTransaction = {
      id: 'test-txn-id',
      playerId: 'player-123',
      status: 'PENDING',
      paymentDetails: { serviceType: 'p2p_agent', bankType: 'Bkash' },
      metadata: {},
    };

    jest.spyOn(transactionRepository, 'findOne').mockResolvedValue(mockTransaction);
    jest.spyOn(providerService, 'submitH2HTransaction').mockResolvedValue({
      success: true,
      status: 'Approved',
      data: {
        requested_amount: 800,
        merchant_payment_id: 'TXN_test-txn-id',
        service_type: 'p2p_agent',
        agent_number: '0182737123',
        transaction_id: 'TENP0878787',
        message: 'Payment Successful',
      },
    });
    jest.spyOn(transactionRepository, 'update').mockResolvedValue({} as any);

    // Act
    const result = await service.submitH2HTransaction(
      'test-txn-id',
      'TENP0878787',
      undefined,
      { sub: 'player-123' },
    );

    // Assert
    expect(result.success).toBe(true);
    expect(result.status).toBe('Approved');
  });

  it('should reject H2H for p2c_api service type', async () => {
    const mockTransaction = {
      id: 'test-txn-id',
      playerId: 'player-123',
      status: 'PENDING',
      paymentDetails: { serviceType: 'p2c_api' },
    };

    jest.spyOn(transactionRepository, 'findOne').mockResolvedValue(mockTransaction);

    await expect(
      service.submitH2HTransaction('test-txn-id', 'TENP0878787', undefined, { sub: 'player-123' }),
    ).rejects.toThrow('H2H mode only supported for p2p_agent service type');
  });

  it('should throw NotFoundException for non-existent transaction', async () => {
    jest.spyOn(transactionRepository, 'findOne').mockResolvedValue(null);

    await expect(
      service.submitH2HTransaction('non-existent', 'TENP0878787', undefined, { sub: 'player-123' }),
    ).rejects.toThrow('Transaction not found');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd agents/money-matrix && npm test -- --testPathPattern=payment.service.spec.ts --testNamePattern="submitH2HTransaction"`

Expected: FAIL with "submitH2HTransaction is not defined"

**Step 3: Write minimal implementation**

Add to `payment.service.ts`:

```typescript
import { H2HSubmitResponseDto } from './dto/h2h-submit.dto';

async submitH2HTransaction(
  transactionId: string,
  customerTransactionId: string,
  customerNumber: string | undefined,
  user: { sub: string },
): Promise<H2HSubmitResponseDto> {
  // 1. Find the transaction
  const transaction = await this.transactionRepository.findOne({
    where: { id: transactionId, playerId: user.sub },
  });

  if (!transaction) {
    throw new NotFoundException('Transaction not found');
  }

  // 2. Validate transaction state
  if (transaction.status !== TransactionStatus.PENDING) {
    throw new BadRequestException(
      `Transaction is ${transaction.status}, cannot submit H2H`,
    );
  }

  // 3. Validate service type supports H2H (only p2p_agent)
  const serviceType = transaction.paymentDetails?.serviceType;
  if (serviceType !== 'p2p_agent') {
    throw new BadRequestException(
      'H2H mode only supported for p2p_agent service type',
    );
  }

  // 4. Get provider and submit H2H
  const merchantPaymentId = `TXN_${transaction.id}`;
  const result = await this.providerService.submitH2HTransaction(
    transaction.tenantId,
    'pay2local',
    merchantPaymentId,
    customerTransactionId,
    customerNumber,
  );

  if (!result.success) {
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

**Step 4: Run test to verify it passes**

Run: `cd agents/money-matrix && npm test -- --testPathPattern=payment.service.spec.ts --testNamePattern="submitH2HTransaction"`

Expected: PASS

**Step 5: Commit**

```bash
git add agents/money-matrix/src/modules/payments/payment.service.ts
git add agents/money-matrix/src/modules/payments/payment.service.spec.ts
git commit -m "feat(money-matrix): add submitH2HTransaction to PaymentService"
```

---

### Task 3: Add H2H Submit Endpoint to Payment Controller

**Files:**
- Modify: `agents/money-matrix/src/modules/payments/payment.controller.ts`

**Step 1: Add the endpoint**

```typescript
import { H2HSubmitRequestDto, H2HSubmitResponseDto } from './dto/h2h-submit.dto';

@Post('h2h-submit')
@UseGuards(JwtAuthGuard)
@ApiOperation({
  summary: 'Submit H2H transaction for verification',
  description: 'Submit customer transaction ID (TRX ID) from their banking app to verify H2H deposit (p2p_agent only)',
})
@ApiResponse({ status: 200, description: 'Transaction verified', type: H2HSubmitResponseDto })
@ApiResponse({ status: 400, description: 'Invalid transaction ID or service type' })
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

**Step 2: Commit**

```bash
git add agents/money-matrix/src/modules/payments/payment.controller.ts
git commit -m "feat(money-matrix): add POST /payments/h2h-submit endpoint"
```

---

### Task 4: Add H2H Submit to Provider Service

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/provider.service.ts`

**Step 1: Add submitH2HTransaction method to ProviderService**

```typescript
async submitH2HTransaction(
  tenantId: string,
  providerCode: string,
  merchantPaymentId: string,
  transactionId: string,
  customerNumber?: string,
): Promise<{
  success: boolean;
  status?: string;
  data?: any;
  errorMessage?: string;
}> {
  const provider = await this.getProvider(tenantId, providerCode);

  if (providerCode === 'pay2local') {
    const pay2localProvider = provider as Pay2LocalProvider;
    return pay2localProvider.submitH2HTransaction(
      merchantPaymentId,
      transactionId,
      customerNumber,
    );
  }

  throw new BadRequestException(`H2H not supported for provider: ${providerCode}`);
}
```

**Step 2: Commit**

```bash
git add agents/money-matrix/src/modules/providers/provider.service.ts
git commit -m "feat(money-matrix): add submitH2HTransaction to ProviderService"
```

---

### Task 5: Update Deposit Response to Include Agent Number

**Files:**
- Modify: `agents/money-matrix/src/modules/payments/dto/payment.dto.ts`
- Modify: `agents/money-matrix/src/modules/payments/payment.service.ts`

**Step 1: Update DepositResponseDto**

In `payment.dto.ts`, add agentNumber field:

```typescript
export class DepositResponseDto {
  @ApiProperty()
  transactionId: string;

  @ApiProperty()
  status: string;

  @ApiPropertyOptional()
  redirectUrl?: string;

  @ApiPropertyOptional({ description: 'Agent number for H2H deposits (p2p_agent)' })
  agentNumber?: string;

  @ApiProperty()
  metadata: {
    serviceType: string;
    bankType: string;
    requestId: string;
    isH2H: boolean;
  };
}
```

**Step 2: Update initiateDeposit to return agentNumber**

In `payment.service.ts`, update the return statement in `initiateDeposit`:

```typescript
return {
  transactionId: transaction.id,
  status: transaction.status,
  redirectUrl: providerResult.redirectUrl,
  agentNumber: providerResult.agentNumber, // NEW: For H2H mode
  metadata: {
    serviceType: paymentDetails.serviceType,
    bankType: paymentDetails.bankType,
    requestId: providerResult.externalId,
    isH2H: paymentDetails.serviceType === 'p2p_agent',
  },
};
```

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/payments/dto/payment.dto.ts
git add agents/money-matrix/src/modules/payments/payment.service.ts
git commit -m "feat(money-matrix): include agentNumber in deposit response for H2H"
```

---

### Task 6: Add Kong Route for H2H Submit

**Files:**
- Modify: `infrastructure/kong/declarative/kong.yaml` (or equivalent Kong config)

**Step 1: Add route configuration**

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
        minute: 10
```

**Step 2: Commit**

```bash
git add infrastructure/kong/declarative/kong.yaml
git commit -m "feat(kong): add route for H2H submit endpoint"
```

---

### Task 7: Build and Test Backend

**Step 1: Build money-matrix**

Run: `cd agents/money-matrix && npm run build`

Expected: Build succeeds with no errors

**Step 2: Run all tests**

Run: `cd agents/money-matrix && npm test`

Expected: All tests pass

**Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix(money-matrix): resolve build/test issues"
```

---

## Frontend Implementation

### Task 8: Create Payment API Types

**Files:**
- Create: `frontend/src/types/payment.ts` (adjust path to actual frontend location)

**Step 1: Create type definitions**

```typescript
// Deposit Types
export interface DepositRequest {
  amount: number;
  currency: string;
  paymentMethodId: string;
  walletId: string;
  paymentDetails: {
    serviceType: 'p2p_agent' | 'p2c_api';
    bankType: 'Bkash' | 'Nagad' | 'Upay' | 'Rocket';
  };
  returnUrl?: string;
}

export interface DepositResponse {
  transactionId: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  redirectUrl: string | null;
  agentNumber: string | null;
  metadata: {
    serviceType: 'p2p_agent' | 'p2c_api';
    bankType: string;
    requestId: string;
    isH2H: boolean;
  };
}

// H2H Submit Types
export interface H2HSubmitRequest {
  transactionId: string;
  customerTransactionId: string;
  customerNumber?: string;
}

export interface H2HSubmitResponse {
  success: boolean;
  status: 'Approved' | 'Rejected' | 'Pending';
  message: string;
  data?: {
    requestedAmount: number;
    merchantPaymentId: string;
    serviceType: string;
    agentNumber: string;
    transactionId: string;
  };
}

// Withdrawal Types
export interface WithdrawalRequest {
  amount: number;
  currency: string;
  paymentMethodId: string;
  walletId: string;
  paymentDetails: {
    serviceType: 'p2p_agent' | 'p2c_api';
    bankType: 'Bkash' | 'Nagad' | 'Upay' | 'Rocket';
    custPhone: string;
  };
}

export interface WithdrawalResponse {
  transactionId: string;
  status: string;
  redirectUrl?: string;
}

export type BankType = 'Bkash' | 'Nagad' | 'Upay' | 'Rocket';
export type ServiceType = 'p2p_agent' | 'p2c_api';
```

**Step 2: Commit**

```bash
git add frontend/src/types/payment.ts
git commit -m "feat(frontend): add payment type definitions"
```

---

### Task 9: Create Payment API Service

**Files:**
- Create: `frontend/src/services/paymentApi.ts`

**Step 1: Create API service**

```typescript
import axios from 'axios';
import type {
  DepositRequest,
  DepositResponse,
  H2HSubmitRequest,
  H2HSubmitResponse,
  WithdrawalRequest,
  WithdrawalResponse,
} from '@/types/payment';

const API_BASE = '/money/api/v1';

export const paymentApi = {
  initiateDeposit: async (data: DepositRequest): Promise<DepositResponse> => {
    const response = await axios.post(`${API_BASE}/payments/deposit`, data);
    return response.data;
  },

  submitH2H: async (data: H2HSubmitRequest): Promise<H2HSubmitResponse> => {
    const response = await axios.post(`${API_BASE}/payments/h2h-submit`, data);
    return response.data;
  },

  initiateWithdrawal: async (data: WithdrawalRequest): Promise<WithdrawalResponse> => {
    const response = await axios.post(`${API_BASE}/payments/withdraw`, data);
    return response.data;
  },
};
```

**Step 2: Commit**

```bash
git add frontend/src/services/paymentApi.ts
git commit -m "feat(frontend): add payment API service"
```

---

### Task 10: Create H2H Deposit Flow Component

**Files:**
- Create: `frontend/src/components/deposit/H2HDepositFlow.tsx`

**Step 1: Create the component**

```tsx
import React, { useState } from 'react';
import { paymentApi } from '@/services/paymentApi';

interface H2HDepositFlowProps {
  transactionId: string;
  agentNumber: string;
  amount: number;
  bankType: string;
  onSuccess: () => void;
  onCancel: () => void;
}

type Step = 'instructions' | 'enter-txn-id' | 'verifying' | 'success' | 'error';

export const H2HDepositFlow: React.FC<H2HDepositFlowProps> = ({
  transactionId,
  agentNumber,
  amount,
  bankType,
  onSuccess,
  onCancel,
}) => {
  const [step, setStep] = useState<Step>('instructions');
  const [txnId, setTxnId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const copyAgentNumber = async () => {
    await navigator.clipboard.writeText(agentNumber);
    // TODO: Show toast notification
  };

  const handleSubmitTxnId = async () => {
    if (!txnId.trim()) {
      setError('Please enter your Transaction ID');
      return;
    }

    setStep('verifying');
    setError(null);

    try {
      const result = await paymentApi.submitH2H({
        transactionId,
        customerTransactionId: txnId.trim(),
      });

      if (result.success && result.status === 'Approved') {
        setStep('success');
      } else {
        setError(result.message || 'Verification failed');
        setStep('error');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to verify transaction');
      setStep('error');
    }
  };

  if (step === 'instructions') {
    return (
      <div className="h2h-deposit-instructions">
        <div className="agent-number-card">
          <h3>Send {amount} BDT to this number:</h3>
          <div className="agent-number">
            <span className="number">{agentNumber}</span>
            <button onClick={copyAgentNumber} type="button">Copy</button>
          </div>
          <p className="bank-type">Using: {bankType} App</p>
        </div>

        <div className="instructions-list">
          <h4>Instructions:</h4>
          <ol>
            <li>Open your {bankType} app</li>
            <li>Select "Send Money"</li>
            <li>Enter the agent number above</li>
            <li>Enter amount: {amount} BDT</li>
            <li>Complete the transaction</li>
            <li>Note your Transaction ID (TRX ID)</li>
          </ol>
        </div>

        <div className="actions">
          <button onClick={() => setStep('enter-txn-id')} className="primary" type="button">
            I've completed the payment
          </button>
          <button onClick={onCancel} className="secondary" type="button">
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (step === 'enter-txn-id' || step === 'error') {
    return (
      <div className="h2h-enter-txn-id">
        <h3>Enter your Transaction ID (TRX ID):</h3>
        <input
          type="text"
          value={txnId}
          onChange={(e) => setTxnId(e.target.value)}
          placeholder="e.g., TENP0878787"
          className="txn-id-input"
        />
        <p className="hint">Find this in your {bankType} app transaction history</p>
        {error && <div className="error-message">{error}</div>}
        <div className="actions">
          <button onClick={handleSubmitTxnId} className="primary" type="button">
            Verify Payment
          </button>
          <button onClick={() => setStep('instructions')} className="secondary" type="button">
            Back
          </button>
        </div>
      </div>
    );
  }

  if (step === 'verifying') {
    return (
      <div className="h2h-verifying">
        <div className="spinner" />
        <p>Verifying your payment...</p>
      </div>
    );
  }

  if (step === 'success') {
    return (
      <div className="h2h-success">
        <div className="success-icon">✅</div>
        <h3>Payment Verified!</h3>
        <p>Amount: {amount} BDT</p>
        <p>Transaction ID: {txnId}</p>
        <p>Status: Processing</p>
        <p className="note">Your wallet will be credited shortly.</p>
        <button onClick={onSuccess} className="primary" type="button">
          Back to Wallet
        </button>
      </div>
    );
  }

  return null;
};

export default H2HDepositFlow;
```

**Step 2: Commit**

```bash
git add frontend/src/components/deposit/H2HDepositFlow.tsx
git commit -m "feat(frontend): add H2H deposit flow component"
```

---

### Task 11: Create Withdrawal Component

**Files:**
- Create: `frontend/src/components/withdrawal/WithdrawalForm.tsx`

**Step 1: Create the component**

```tsx
import React, { useState } from 'react';
import { paymentApi } from '@/services/paymentApi';
import type { BankType, ServiceType } from '@/types/payment';

interface WithdrawalFormProps {
  walletId: string;
  paymentMethodId: string;
  availableBalance: number;
  onSuccess: () => void;
}

export const WithdrawalForm: React.FC<WithdrawalFormProps> = ({
  walletId,
  paymentMethodId,
  availableBalance,
  onSuccess,
}) => {
  const [formData, setFormData] = useState({
    amount: '',
    bankType: 'Bkash' as BankType,
    phoneNumber: '',
    serviceType: 'p2p_agent' as ServiceType,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<'success' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isValidPhone = (phone: string) => /^01[3-9]\d{8}$/.test(phone);

  const handleWithdrawal = async () => {
    if (!isValidPhone(formData.phoneNumber)) {
      setError('Please enter a valid Bangladesh phone number (01XXXXXXXXX)');
      return;
    }

    const amount = parseFloat(formData.amount);
    if (isNaN(amount) || amount <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    if (amount > availableBalance) {
      setError('Insufficient balance');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await paymentApi.initiateWithdrawal({
        amount,
        currency: 'BDT',
        paymentMethodId,
        walletId,
        paymentDetails: {
          serviceType: formData.serviceType,
          bankType: formData.bankType,
          custPhone: formData.phoneNumber,
        },
      });

      if (response.redirectUrl) {
        window.location.href = response.redirectUrl;
      } else {
        setResult('success');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Withdrawal failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (result === 'success') {
    return (
      <div className="withdrawal-success">
        <div className="success-icon">✅</div>
        <h3>Withdrawal Requested!</h3>
        <p>Amount: {formData.amount} BDT</p>
        <p>To: {formData.bankType} - {formData.phoneNumber}</p>
        <p>Status: Processing</p>
        <button onClick={onSuccess} className="primary" type="button">
          Back to Wallet
        </button>
      </div>
    );
  }

  const bankOptions: BankType[] = ['Bkash', 'Nagad', 'Upay', 'Rocket'];

  return (
    <div className="withdrawal-form">
      <h2>Withdraw</h2>

      <div className="bank-selector">
        <label>Withdraw to:</label>
        <div className="bank-options">
          {bankOptions.map((bank) => (
            <button
              key={bank}
              type="button"
              className={formData.bankType === bank ? 'selected' : ''}
              onClick={() => setFormData({ ...formData, bankType: bank })}
            >
              {bank}
            </button>
          ))}
        </div>
      </div>

      <div className="phone-input">
        <label>Your Phone Number:</label>
        <input
          type="tel"
          value={formData.phoneNumber}
          onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
          placeholder="01XXXXXXXXX"
          maxLength={11}
        />
        <p className="hint">Bangladesh number format: 01XXXXXXXXX</p>
      </div>

      <div className="amount-input">
        <label>Amount (BDT):</label>
        <input
          type="number"
          value={formData.amount}
          onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
          placeholder="Enter amount"
          min="100"
        />
        <p className="balance">Available Balance: {availableBalance.toLocaleString()} BDT</p>
      </div>

      {error && <div className="error-message">{error}</div>}

      <button
        onClick={handleWithdrawal}
        className="primary"
        type="button"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Processing...' : 'Request Withdrawal'}
      </button>
    </div>
  );
};

export default WithdrawalForm;
```

**Step 2: Commit**

```bash
git add frontend/src/components/withdrawal/WithdrawalForm.tsx
git commit -m "feat(frontend): add withdrawal form component"
```

---

### Task 12: Add CSS Styles

**Files:**
- Create: `frontend/src/styles/payment.css`

**Step 1: Create styles**

```css
/* H2H Deposit Flow */
.h2h-deposit-instructions,
.h2h-enter-txn-id,
.h2h-verifying,
.h2h-success {
  max-width: 400px;
  margin: 0 auto;
  padding: 20px;
}

.agent-number-card {
  background: linear-gradient(135deg, #e91e63, #9c27b0);
  color: white;
  padding: 24px;
  border-radius: 16px;
  text-align: center;
  margin-bottom: 24px;
}

.agent-number-card h3 {
  margin-bottom: 16px;
  font-size: 16px;
}

.agent-number {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.agent-number .number {
  font-size: 28px;
  font-weight: bold;
  letter-spacing: 2px;
}

.agent-number button {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
  padding: 8px 16px;
  border-radius: 8px;
  cursor: pointer;
}

.bank-type {
  margin-top: 12px;
  opacity: 0.9;
}

.instructions-list {
  background: #f5f5f5;
  padding: 16px;
  border-radius: 8px;
  margin-bottom: 24px;
}

.instructions-list ol {
  padding-left: 20px;
  margin: 12px 0 0 0;
}

.instructions-list li {
  margin-bottom: 8px;
}

/* Transaction ID Input */
.txn-id-input {
  width: 100%;
  padding: 16px;
  font-size: 18px;
  text-align: center;
  border: 2px solid #ddd;
  border-radius: 8px;
  margin: 16px 0;
  box-sizing: border-box;
}

.txn-id-input:focus {
  border-color: #e91e63;
  outline: none;
}

.hint {
  color: #666;
  font-size: 14px;
}

/* Success State */
.h2h-success,
.withdrawal-success {
  text-align: center;
  padding: 40px 20px;
}

.success-icon {
  font-size: 64px;
  margin-bottom: 16px;
}

/* Buttons */
.actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 24px;
}

button.primary {
  background: #e91e63;
  color: white;
  border: none;
  padding: 16px 24px;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

button.primary:disabled {
  background: #ccc;
  cursor: not-allowed;
}

button.secondary {
  background: transparent;
  color: #666;
  border: 1px solid #ddd;
  padding: 16px 24px;
  border-radius: 8px;
  font-size: 16px;
  cursor: pointer;
}

/* Error Message */
.error-message {
  background: #ffebee;
  color: #c62828;
  padding: 12px;
  border-radius: 8px;
  margin: 16px 0;
}

/* Withdrawal Form */
.withdrawal-form {
  max-width: 400px;
  margin: 0 auto;
  padding: 20px;
}

.bank-selector,
.phone-input,
.amount-input {
  margin-bottom: 20px;
}

.bank-selector label,
.phone-input label,
.amount-input label {
  display: block;
  margin-bottom: 8px;
  font-weight: 600;
}

.bank-options {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.bank-options button {
  padding: 12px 20px;
  border: 2px solid #ddd;
  border-radius: 8px;
  background: white;
  cursor: pointer;
}

.bank-options button.selected {
  border-color: #e91e63;
  background: #fce4ec;
}

.phone-input input,
.amount-input input {
  width: 100%;
  padding: 12px;
  border: 2px solid #ddd;
  border-radius: 8px;
  font-size: 16px;
  box-sizing: border-box;
}

.balance {
  color: #666;
  font-size: 14px;
  margin-top: 4px;
}

/* Spinner */
.spinner {
  width: 40px;
  height: 40px;
  border: 4px solid #f3f3f3;
  border-top: 4px solid #e91e63;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 20px auto;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
```

**Step 2: Commit**

```bash
git add frontend/src/styles/payment.css
git commit -m "feat(frontend): add payment component styles"
```

---

### Task 13: Build and Test Frontend

**Step 1: Build frontend**

Run: `cd frontend && npm run build`

Expected: Build succeeds with no errors

**Step 2: Run linter**

Run: `cd frontend && npm run lint`

Expected: No lint errors

**Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix(frontend): resolve build/lint issues"
```

---

## Final Steps

### Task 14: Create Final Commit and Tag

**Step 1: Verify all changes**

Run: `git status`

Expected: Working tree clean

**Step 2: Create summary commit if needed**

```bash
git log --oneline -10
```

**Step 3: Tag the release**

```bash
git tag -a v1.0.0-pay2local-h2h -m "Pay2Local H2H Mode Implementation"
```

---

## Testing Checklist

### Backend
- [ ] H2H submit with valid p2p_agent transaction
- [ ] H2H submit rejected for p2c_api
- [ ] H2H submit with duplicate TRX ID
- [ ] Deposit response includes agentNumber for p2p_agent
- [ ] Deposit response has null agentNumber for p2c_api

### Frontend
- [ ] p2p_agent deposit shows agent number
- [ ] Copy agent number works
- [ ] TRX ID input validation
- [ ] H2H verification success flow
- [ ] H2H verification error handling
- [ ] Withdrawal phone validation
- [ ] Withdrawal submission
