'use client';

import React, { useState, useEffect } from 'react';
import { BankSelector } from './BankSelector';
import { ServiceTypeSelector } from './ServiceTypeSelector';
import { FeePreview } from './FeePreview';
import { H2HSubmitForm } from './H2HSubmitForm';
import {
  Pay2LocalOptions,
  PaymentMethod,
  PaymentPreview,
  DepositRequest,
  PaymentResponse,
  Pay2LocalServiceType,
} from './types';

interface DepositFormProps {
  apiBaseUrl: string;
  authToken: string;
  currency?: string;
  onSuccess?: (response: PaymentResponse) => void;
  onError?: (error: string) => void;
}

type FlowStep = 'form' | 'processing' | 'h2h' | 'redirect' | 'complete';

export function DepositForm({
  apiBaseUrl,
  authToken,
  currency = 'BDT',
  onSuccess,
  onError,
}: DepositFormProps) {
  const [step, setStep] = useState<FlowStep>('form');
  const [amount, setAmount] = useState<string>('');
  const [selectedBank, setSelectedBank] = useState<string | null>(null);
  const [selectedServiceType, setSelectedServiceType] = useState<string>(Pay2LocalServiceType.P2C_QR);
  const [options, setOptions] = useState<Pay2LocalOptions | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [preview, setPreview] = useState<PaymentPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentResponse, setPaymentResponse] = useState<PaymentResponse | null>(null);

  // Fetch Pay2Local options and payment methods
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [optionsRes, methodsRes] = await Promise.all([
          fetch(`${apiBaseUrl}/payments/pay2local/options`),
          fetch(`${apiBaseUrl}/payments/methods/deposit?currency=${currency}&country=BD`),
        ]);

        if (optionsRes.ok) {
          const optionsData = await optionsRes.json();
          setOptions(optionsData);
        }

        if (methodsRes.ok) {
          const methodsData = await methodsRes.json();
          setPaymentMethods(methodsData);
        }
      } catch (err) {
        console.error('Failed to fetch payment options:', err);
      }
    };

    fetchData();
  }, [apiBaseUrl, currency]);

  // Fetch fee preview when amount or bank changes
  useEffect(() => {
    const fetchPreview = async () => {
      if (!amount || !selectedBank || parseFloat(amount) <= 0) {
        setPreview(null);
        return;
      }

      const paymentMethod = paymentMethods.find(
        (m) => m.code.toLowerCase() === selectedBank.toLowerCase()
      );

      if (!paymentMethod) return;

      try {
        const res = await fetch(
          `${apiBaseUrl}/payments/deposit/preview?amount=${amount}&currency=${currency}&paymentMethodId=${paymentMethod.id}`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        );

        if (res.ok) {
          const previewData = await res.json();
          setPreview(previewData);
        }
      } catch (err) {
        console.error('Failed to fetch preview:', err);
      }
    };

    const debounce = setTimeout(fetchPreview, 500);
    return () => clearTimeout(debounce);
  }, [amount, selectedBank, paymentMethods, apiBaseUrl, currency, authToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const paymentMethod = paymentMethods.find(
      (m) => m.code.toLowerCase() === selectedBank?.toLowerCase()
    );

    if (!paymentMethod) {
      setError('Please select a payment method');
      setLoading(false);
      return;
    }

    const request: DepositRequest = {
      amount: parseFloat(amount),
      currency,
      paymentMethodId: paymentMethod.id,
      paymentDetails: {
        bankType: selectedBank || undefined,
        serviceType: selectedServiceType,
      },
      returnUrl: window.location.href,
    };

    try {
      const res = await fetch(`${apiBaseUrl}/payments/deposit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(request),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Deposit failed');
      }

      setPaymentResponse(data);

      // Handle different flows based on service type
      if (selectedServiceType === Pay2LocalServiceType.P2P_AGENT && data.actionData?.agentNumber) {
        // H2H flow - show agent number and transaction ID form
        setStep('h2h');
      } else if (data.redirectUrl) {
        // Redirect flow - redirect to Pay2Local page
        setStep('redirect');
        window.location.href = data.redirectUrl;
      } else {
        // Direct success
        setStep('complete');
        onSuccess?.(data);
      }
    } catch (err: any) {
      setError(err.message);
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleH2HSuccess = (response: any) => {
    setStep('complete');
    onSuccess?.(response);
  };

  // Get supported service types for selected bank
  const supportedServiceTypes = options?.serviceTypes.filter(
    (st) => !selectedBank || st.supportedBanks.includes(selectedBank)
  ) || [];

  // Filter active banks
  const activeBanks = options?.bankTypes.filter((b) => b.active) || [];

  if (step === 'h2h' && paymentResponse) {
    return (
      <H2HSubmitForm
        apiBaseUrl={apiBaseUrl}
        authToken={authToken}
        agentNumber={paymentResponse.actionData?.agentNumber || ''}
        merchantPaymentId={paymentResponse.actionData?.merchantPaymentId || `TXN_${paymentResponse.transactionId}`}
        amount={parseFloat(amount)}
        currency={currency}
        bankType={selectedBank || ''}
        onSuccess={handleH2HSuccess}
        onCancel={() => setStep('form')}
      />
    );
  }

  if (step === 'complete') {
    return (
      <div className="text-center py-8">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-100 flex items-center justify-center">
          <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-gray-900">Deposit Submitted</h3>
        <p className="text-gray-600 mt-2">
          Your deposit of {amount} {currency} is being processed.
        </p>
        <button
          onClick={() => {
            setStep('form');
            setAmount('');
            setSelectedBank(null);
            setPaymentResponse(null);
          }}
          className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          Make Another Deposit
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Amount ({currency})
        </label>
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Enter amount"
          min="10"
          step="0.01"
          required
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
        {preview?.limits && (
          <p className="text-xs text-gray-500 mt-1">
            Min: {preview.limits.min} {currency} | Max: {preview.limits.max || 'No limit'} {currency}
          </p>
        )}
      </div>

      {options && (
        <BankSelector
          banks={activeBanks}
          selectedBank={selectedBank}
          onSelect={setSelectedBank}
          disabled={loading}
        />
      )}

      {selectedBank && supportedServiceTypes.length > 0 && (
        <ServiceTypeSelector
          serviceTypes={supportedServiceTypes}
          selectedServiceType={selectedServiceType}
          onSelect={setSelectedServiceType}
          disabled={loading}
        />
      )}

      {preview && (
        <FeePreview
          amount={parseFloat(amount)}
          currency={currency}
          fee={preview.fee}
          netAmount={preview.netAmount}
          processingTime={preview.processingTime}
          isValid={preview.isValid}
          validationError={preview.validationError}
        />
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-600 text-sm">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !selectedBank || !amount || (preview && !preview.isValid)}
        className={`
          w-full py-3 px-4 rounded-lg font-medium text-white transition-colors
          ${loading || !selectedBank || !amount || (preview && !preview.isValid)
            ? 'bg-gray-400 cursor-not-allowed'
            : 'bg-blue-500 hover:bg-blue-600'}
        `}
      >
        {loading ? (
          <span className="flex items-center justify-center">
            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            Processing...
          </span>
        ) : (
          `Deposit ${amount ? `${amount} ${currency}` : ''}`
        )}
      </button>
    </form>
  );
}

export default DepositForm;
