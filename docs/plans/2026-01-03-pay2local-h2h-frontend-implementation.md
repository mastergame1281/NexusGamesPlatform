# Pay2Local H2H Mode - Frontend Implementation Plan

## Overview

This document outlines the frontend changes required to support Pay2Local H2H (Host-to-Host) Mode for deposit transactions and the redirect flow for withdrawals.

## Service Type Support

| Service Type | Deposit Flow | Withdrawal Flow |
|--------------|--------------|-----------------|
| **p2p_agent** | H2H (Agent Number + TRX ID) | Redirect (Phone Number) |
| **p2c_api** | Redirect (Pay2Local Page) | Redirect (Phone Number) |

## User Flow Diagrams

### Deposit Flow - p2p_agent (H2H Mode)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     p2p_agent DEPOSIT (H2H MODE)                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  STEP 1: Select Payment Method                                          │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Choose Payment Method:                                          │   │
│  │  ┌──────────────┐  ┌──────────────┐                             │   │
│  │  │   [Bkash]    │  │   [Nagad]    │  [Upay]  [Rocket]          │   │
│  │  └──────────────┘  └──────────────┘                             │   │
│  │                                                                  │   │
│  │  Amount: [________] BDT                                         │   │
│  │                                                                  │   │
│  │  [Continue]                                                      │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ↓                                          │
│  STEP 2: Display Agent Number (H2H)                                     │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  ┌─────────────────────────────────────────┐                    │   │
│  │  │  💰 Send 800 BDT to this number:        │                    │   │
│  │  │                                          │                    │   │
│  │  │     📱 0182737123                        │  [Copy]           │   │
│  │  │                                          │                    │   │
│  │  │  Using: Bkash App                        │                    │   │
│  │  └─────────────────────────────────────────┘                    │   │
│  │                                                                  │   │
│  │  Instructions:                                                   │   │
│  │  1. Open your Bkash app                                         │   │
│  │  2. Select "Send Money"                                         │   │
│  │  3. Enter the agent number above                                │   │
│  │  4. Enter amount: 800 BDT                                       │   │
│  │  5. Complete the transaction                                    │   │
│  │  6. Note your Transaction ID (TRX ID)                           │   │
│  │                                                                  │   │
│  │  [I've completed the payment]                                   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ↓                                          │
│  STEP 3: Enter Transaction ID                                           │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Enter your Transaction ID (TRX ID):                            │   │
│  │                                                                  │   │
│  │  ┌────────────────────────────────────────┐                     │   │
│  │  │  TENP0878787                           │                     │   │
│  │  └────────────────────────────────────────┘                     │   │
│  │                                                                  │   │
│  │  ⓘ Find this in your Bkash app transaction history             │   │
│  │                                                                  │   │
│  │  [Verify Payment]                                               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ↓                                          │
│  STEP 4: Verification Result                                            │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  ✅ Payment Verified!                                           │   │
│  │                                                                  │   │
│  │  Amount: 800 BDT                                                │   │
│  │  Transaction ID: TENP0878787                                    │   │
│  │  Status: Processing                                             │   │
│  │                                                                  │   │
│  │  Your wallet will be credited shortly.                          │   │
│  │                                                                  │   │
│  │  [Back to Wallet]                                               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Deposit Flow - p2c_api (Redirect Mode)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     p2c_api DEPOSIT (REDIRECT MODE)                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  STEP 1: Select Payment Method & Amount                                 │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Choose Payment Method:                                          │   │
│  │  ┌──────────────┐  ┌──────────────┐                             │   │
│  │  │   [Bkash]    │  │   [Nagad]    │  [Upay]  [Rocket]          │   │
│  │  └──────────────┘  └──────────────┘                             │   │
│  │                                                                  │   │
│  │  Amount: [________] BDT                                         │   │
│  │                                                                  │   │
│  │  [Continue to Payment]                                          │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ↓                                          │
│  STEP 2: Redirect to Pay2Local                                          │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Redirecting to Pay2Local...                                    │   │
│  │                                                                  │   │
│  │  [Spinner]                                                       │   │
│  │                                                                  │   │
│  │  You will be redirected to complete your payment.               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ↓                                          │
│  [User completes payment on Pay2Local page]                             │
│                              ↓                                          │
│  STEP 3: Return from Pay2Local                                          │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  ✅ Payment Submitted!                                          │   │
│  │                                                                  │   │
│  │  Your payment is being processed.                               │   │
│  │  Status: Processing                                             │   │
│  │                                                                  │   │
│  │  [Back to Wallet]                                               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Withdrawal Flow (Both Service Types - Redirect)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     WITHDRAWAL (REDIRECT MODE)                          │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  STEP 1: Enter Withdrawal Details                                       │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  Withdraw to:                                                    │   │
│  │  ┌──────────────┐  ┌──────────────┐                             │   │
│  │  │   [Bkash]    │  │   [Nagad]    │  [Upay]  [Rocket]          │   │
│  │  └──────────────┘  └──────────────┘                             │   │
│  │                                                                  │   │
│  │  Your Phone Number:                                             │   │
│  │  ┌────────────────────────────────────────┐                     │   │
│  │  │  01712345678                           │                     │   │
│  │  └────────────────────────────────────────┘                     │   │
│  │  ⓘ Bangladesh number format: 01XXXXXXXXX                       │   │
│  │                                                                  │   │
│  │  Amount: [________] BDT                                         │   │
│  │                                                                  │   │
│  │  Available Balance: 5,000 BDT                                   │   │
│  │                                                                  │   │
│  │  [Request Withdrawal]                                           │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                              ↓                                          │
│  STEP 2: Confirmation                                                   │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  ✅ Withdrawal Requested!                                       │   │
│  │                                                                  │   │
│  │  Amount: 500 BDT                                                │   │
│  │  To: Bkash - 01712345678                                        │   │
│  │  Status: Processing                                             │   │
│  │                                                                  │   │
│  │  Funds will be sent to your mobile wallet.                      │   │
│  │                                                                  │   │
│  │  [Back to Wallet]                                               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

## Implementation Tasks

### Task 1: Update Deposit API Types

**File:** `src/types/payment.ts` (or similar)

```typescript
// Updated deposit response type
interface DepositResponse {
  transactionId: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  redirectUrl: string | null;
  agentNumber: string | null;  // NEW: For H2H mode
  metadata: {
    serviceType: 'p2p_agent' | 'p2c_api';
    bankType: 'Bkash' | 'Nagad' | 'Upay' | 'Rocket';
    requestId: string;
    isH2H: boolean;  // NEW: True for p2p_agent, false for p2c_api
  };
}

// H2H Submit request
interface H2HSubmitRequest {
  transactionId: string;
  customerTransactionId: string;  // TRX ID from banking app
  customerNumber?: string;        // Optional phone number
}

// H2H Submit response
interface H2HSubmitResponse {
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

// Withdrawal request
interface WithdrawalRequest {
  amount: number;
  currency: string;
  paymentMethodId: string;
  walletId: string;
  paymentDetails: {
    serviceType: 'p2p_agent' | 'p2c_api';
    bankType: 'Bkash' | 'Nagad' | 'Upay' | 'Rocket';
    custPhone: string;  // Required for withdrawal
  };
}
```

### Task 2: Create Payment API Service

**File:** `src/services/paymentApi.ts`

```typescript
import axios from 'axios';

const API_BASE = '/money/api/v1';

export const paymentApi = {
  // Initiate deposit
  initiateDeposit: async (data: DepositRequest): Promise<DepositResponse> => {
    const response = await axios.post(`${API_BASE}/payments/deposit`, data);
    return response.data;
  },

  // Submit H2H transaction (for p2p_agent)
  submitH2H: async (data: H2HSubmitRequest): Promise<H2HSubmitResponse> => {
    const response = await axios.post(`${API_BASE}/payments/h2h-submit`, data);
    return response.data;
  },

  // Initiate withdrawal
  initiateWithdrawal: async (data: WithdrawalRequest): Promise<WithdrawalResponse> => {
    const response = await axios.post(`${API_BASE}/payments/withdraw`, data);
    return response.data;
  },

  // Get transaction status
  getTransactionStatus: async (transactionId: string): Promise<TransactionStatus> => {
    const response = await axios.get(`${API_BASE}/transactions/${transactionId}`);
    return response.data;
  },
};
```

### Task 3: Create H2H Deposit Component

**File:** `src/components/deposit/H2HDepositFlow.tsx`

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

  const copyAgentNumber = () => {
    navigator.clipboard.writeText(agentNumber);
    // Show toast: "Agent number copied!"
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

  // Step 1: Show payment instructions
  if (step === 'instructions') {
    return (
      <div className="h2h-deposit-instructions">
        <div className="agent-number-card">
          <h3>Send {amount} BDT to this number:</h3>
          <div className="agent-number">
            <span className="number">{agentNumber}</span>
            <button onClick={copyAgentNumber}>Copy</button>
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
          <button onClick={() => setStep('enter-txn-id')} className="primary">
            I've completed the payment
          </button>
          <button onClick={onCancel} className="secondary">
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Step 2: Enter Transaction ID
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
          <button onClick={handleSubmitTxnId} className="primary">
            Verify Payment
          </button>
          <button onClick={() => setStep('instructions')} className="secondary">
            Back
          </button>
        </div>
      </div>
    );
  }

  // Step 3: Verifying
  if (step === 'verifying') {
    return (
      <div className="h2h-verifying">
        <div className="spinner" />
        <p>Verifying your payment...</p>
      </div>
    );
  }

  // Step 4: Success
  if (step === 'success') {
    return (
      <div className="h2h-success">
        <div className="success-icon">✅</div>
        <h3>Payment Verified!</h3>
        <p>Amount: {amount} BDT</p>
        <p>Transaction ID: {txnId}</p>
        <p>Status: Processing</p>
        <p className="note">Your wallet will be credited shortly.</p>
        <button onClick={onSuccess} className="primary">
          Back to Wallet
        </button>
      </div>
    );
  }

  return null;
};
```

### Task 4: Update Main Deposit Component

**File:** `src/components/deposit/DepositPage.tsx`

```tsx
import React, { useState } from 'react';
import { paymentApi } from '@/services/paymentApi';
import { H2HDepositFlow } from './H2HDepositFlow';

export const DepositPage: React.FC = () => {
  const [step, setStep] = useState<'form' | 'h2h' | 'redirect'>('form');
  const [depositResponse, setDepositResponse] = useState<DepositResponse | null>(null);
  const [formData, setFormData] = useState({
    amount: '',
    bankType: 'Bkash',
    serviceType: 'p2p_agent', // Default to H2H mode
  });

  const handleInitiateDeposit = async () => {
    try {
      const response = await paymentApi.initiateDeposit({
        amount: parseFloat(formData.amount),
        currency: 'BDT',
        paymentMethodId: 'pay2local-payment-method-id',
        walletId: 'user-wallet-id',
        paymentDetails: {
          serviceType: formData.serviceType,
          bankType: formData.bankType,
        },
      });

      setDepositResponse(response);

      // Check if H2H mode (p2p_agent returns agentNumber)
      if (response.metadata.isH2H && response.agentNumber) {
        setStep('h2h');
      } else {
        // Redirect mode (p2c_api)
        window.location.href = response.redirectUrl!;
      }
    } catch (error) {
      console.error('Deposit initiation failed:', error);
    }
  };

  // Deposit Form
  if (step === 'form') {
    return (
      <div className="deposit-form">
        <h2>Deposit</h2>

        <div className="service-type-selector">
          <label>Payment Mode:</label>
          <div className="radio-group">
            <label>
              <input
                type="radio"
                value="p2p_agent"
                checked={formData.serviceType === 'p2p_agent'}
                onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
              />
              Agent Transfer (Recommended)
            </label>
            <label>
              <input
                type="radio"
                value="p2c_api"
                checked={formData.serviceType === 'p2c_api'}
                onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
              />
              Online Payment
            </label>
          </div>
        </div>

        <div className="bank-selector">
          <label>Payment Method:</label>
          <div className="bank-options">
            {['Bkash', 'Nagad', 'Upay', 'Rocket'].map((bank) => (
              <button
                key={bank}
                className={formData.bankType === bank ? 'selected' : ''}
                onClick={() => setFormData({ ...formData, bankType: bank })}
              >
                {bank}
              </button>
            ))}
          </div>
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
        </div>

        <button onClick={handleInitiateDeposit} className="primary">
          {formData.serviceType === 'p2p_agent' ? 'Continue' : 'Continue to Payment'}
        </button>
      </div>
    );
  }

  // H2H Flow (p2p_agent)
  if (step === 'h2h' && depositResponse) {
    return (
      <H2HDepositFlow
        transactionId={depositResponse.transactionId}
        agentNumber={depositResponse.agentNumber!}
        amount={parseFloat(formData.amount)}
        bankType={formData.bankType}
        onSuccess={() => {
          // Navigate to wallet or transaction history
          window.location.href = '/wallet';
        }}
        onCancel={() => setStep('form')}
      />
    );
  }

  return null;
};
```

### Task 5: Create Withdrawal Component

**File:** `src/components/withdrawal/WithdrawalPage.tsx`

```tsx
import React, { useState } from 'react';
import { paymentApi } from '@/services/paymentApi';

export const WithdrawalPage: React.FC = () => {
  const [formData, setFormData] = useState({
    amount: '',
    bankType: 'Bkash',
    phoneNumber: '',
    serviceType: 'p2p_agent',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<'success' | 'error' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Validate Bangladesh phone number
  const isValidPhone = (phone: string) => {
    return /^01[3-9]\d{8}$/.test(phone);
  };

  const handleWithdrawal = async () => {
    // Validate phone
    if (!isValidPhone(formData.phoneNumber)) {
      setError('Please enter a valid Bangladesh phone number (01XXXXXXXXX)');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await paymentApi.initiateWithdrawal({
        amount: parseFloat(formData.amount),
        currency: 'BDT',
        paymentMethodId: 'pay2local-payment-method-id',
        walletId: 'user-wallet-id',
        paymentDetails: {
          serviceType: formData.serviceType,
          bankType: formData.bankType,
          custPhone: formData.phoneNumber,
        },
      });

      // Withdrawal uses redirect flow
      if (response.redirectUrl) {
        window.location.href = response.redirectUrl;
      } else {
        setResult('success');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Withdrawal failed');
      setResult('error');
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
        <p className="note">Funds will be sent to your mobile wallet.</p>
        <button onClick={() => window.location.href = '/wallet'} className="primary">
          Back to Wallet
        </button>
      </div>
    );
  }

  return (
    <div className="withdrawal-form">
      <h2>Withdraw</h2>

      <div className="bank-selector">
        <label>Withdraw to:</label>
        <div className="bank-options">
          {['Bkash', 'Nagad', 'Upay', 'Rocket'].map((bank) => (
            <button
              key={bank}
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
        <p className="balance">Available Balance: 5,000 BDT</p>
      </div>

      {error && <div className="error-message">{error}</div>}

      <button
        onClick={handleWithdrawal}
        className="primary"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Processing...' : 'Request Withdrawal'}
      </button>
    </div>
  );
};
```

### Task 6: Add CSS Styles

**File:** `src/styles/payment.css`

```css
/* H2H Deposit Flow */
.h2h-deposit-instructions {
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
.h2h-enter-txn-id {
  max-width: 400px;
  margin: 0 auto;
  padding: 20px;
  text-align: center;
}

.txn-id-input {
  width: 100%;
  padding: 16px;
  font-size: 18px;
  text-align: center;
  border: 2px solid #ddd;
  border-radius: 8px;
  margin: 16px 0;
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
.h2h-success {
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

/* Phone Input Validation */
.phone-input input:invalid {
  border-color: #f44336;
}
```

## API Endpoints Summary

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/money/api/v1/payments/deposit` | POST | Initiate deposit (returns agentNumber for p2p_agent) |
| `/money/api/v1/payments/h2h-submit` | POST | Submit TRX ID for H2H verification (p2p_agent only) |
| `/money/api/v1/payments/withdraw` | POST | Initiate withdrawal (requires custPhone) |
| `/money/api/v1/transactions/:id` | GET | Get transaction status |

## Testing Checklist

### Deposit - p2p_agent (H2H)
- [ ] Select p2p_agent service type
- [ ] Select bank type (Bkash/Nagad/Upay/Rocket)
- [ ] Enter valid amount
- [ ] Agent number displayed correctly
- [ ] Copy agent number works
- [ ] TRX ID input validation
- [ ] H2H submit success flow
- [ ] H2H submit error handling (invalid TRX ID)
- [ ] H2H submit error handling (duplicate TRX ID)

### Deposit - p2c_api (Redirect)
- [ ] Select p2c_api service type
- [ ] Redirect to Pay2Local page
- [ ] Return callback handling

### Withdrawal
- [ ] Select bank type
- [ ] Phone number validation (01XXXXXXXXX format)
- [ ] Amount validation
- [ ] Withdrawal request submission
- [ ] Success/error handling

## Error Handling

| Error | User Message |
|-------|--------------|
| Invalid TRX ID | "Invalid Transaction ID. Please check and try again." |
| Duplicate TRX ID | "This Transaction ID has already been used." |
| Network Error | "Connection failed. Please try again." |
| Invalid Phone | "Please enter a valid Bangladesh phone number." |
| Insufficient Balance | "Insufficient balance for this withdrawal." |

## Mobile Responsiveness

- All components should be mobile-first
- Agent number card should be easily readable on mobile
- Input fields should have appropriate mobile keyboard types
- Buttons should be touch-friendly (min 48px height)
