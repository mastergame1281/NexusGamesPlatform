'use client';

import React, { useState, useEffect } from 'react';
import { BankSelector } from './BankSelector';
import { FeePreview } from './FeePreview';
import {
  Pay2LocalOptions,
  PaymentMethod,
  PaymentPreview,
  WithdrawalRequest,
  PaymentResponse,
  Pay2LocalServiceType,
} from './types';

interface WithdrawalFormProps {
  apiBaseUrl: string;
  authToken: string;
  currency?: string;
  onSuccess?: (response: PaymentResponse) => void;
  onError?: (error: string) => void;
}

export function WithdrawalForm({
  apiBaseUrl,
  authToken,
  currency = 'BDT',
  onSuccess,
  onError,
}: WithdrawalFormProps) {
  const [amount, setAmount] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [selectedBank, setSelectedBank] = useState<string | null>(null);
  const [options, setOptions] = useState<Pay2LocalOptions | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [preview, setPreview] = useState<PaymentPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Fetch Pay2Local options and payment methods
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [optionsRes, methodsRes] = await Promise.all([
          fetch(`${apiBaseUrl}/payments/pay2local/options`),
          fetch(`${apiBaseUrl}/payments/methods/withdrawal?currency=${currency}&country=BD`),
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
          `${apiBaseUrl}/payments/withdrawal/preview?amount=${amount}&currency=${currency}&paymentMethodId=${paymentMethod.id}`,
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

  // Validate Bangladesh phone number
  const isValidPhoneNumber = (phone: string) => {
    return /^01[3-9]\d{8}$/.test(phone);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!isValidPhoneNumber(phoneNumber)) {
      setError('Please enter a valid Bangladesh phone number (e.g., 01712345678)');
      setLoading(false);
      return;
    }

    const paymentMethod = paymentMethods.find(
      (m) => m.code.toLowerCase() === selectedBank?.toLowerCase()
    );

    if (!paymentMethod) {
      setError('Please select a payment method');
      setLoading(false);
      return;
    }

    const request: WithdrawalRequest = {
      amount: parseFloat(amount),
      currency,
      paymentMethodId: paymentMethod.id,
      withdrawalDetails: {
        bankType: selectedBank || undefined,
        serviceType: Pay2LocalServiceType.P2P_AGENT,
        custPhone: phoneNumber,
        phoneNumber: phoneNumber,
      },
    };

    try {
      const res = await fetch(`${apiBaseUrl}/payments/withdrawal`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(request),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Withdrawal failed');
      }

      setSuccess(true);
      onSuccess?.(data);
    } catch (err: any) {
      setError(err.message);
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Filter active banks
  const activeBanks = options?.bankTypes.filter((b) => b.active) || [];

  if (success) {
    return (
      <div className="text-center py-8">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-100 flex items-center justify-center">
          <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-gray-900">Withdrawal Submitted</h3>
        <p className="text-gray-600 mt-2">
          Your withdrawal of {amount} {currency} to {phoneNumber} is being processed.
        </p>
        <p className="text-sm text-gray-500 mt-2">
          You will receive the funds in your {selectedBank} account shortly.
        </p>
        <button
          onClick={() => {
            setSuccess(false);
            setAmount('');
            setPhoneNumber('');
            setSelectedBank(null);
          }}
          className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          Make Another Withdrawal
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

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Your {selectedBank || 'Wallet'} Phone Number <span className="text-red-500">*</span>
        </label>
        <input
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          placeholder="01XXXXXXXXX"
          pattern="01[3-9][0-9]{8}"
          required
          className={`
            w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500
            ${phoneNumber && !isValidPhoneNumber(phoneNumber)
              ? 'border-red-300 bg-red-50'
              : 'border-gray-300'}
          `}
        />
        {phoneNumber && !isValidPhoneNumber(phoneNumber) && (
          <p className="text-xs text-red-500 mt-1">
            Please enter a valid Bangladesh phone number (e.g., 01712345678)
          </p>
        )}
        <p className="text-xs text-gray-500 mt-1">
          The phone number linked to your {selectedBank || 'mobile wallet'} account
        </p>
      </div>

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
        disabled={
          loading ||
          !selectedBank ||
          !amount ||
          !phoneNumber ||
          !isValidPhoneNumber(phoneNumber) ||
          (preview && !preview.isValid)
        }
        className={`
          w-full py-3 px-4 rounded-lg font-medium text-white transition-colors
          ${loading ||
            !selectedBank ||
            !amount ||
            !phoneNumber ||
            !isValidPhoneNumber(phoneNumber) ||
            (preview && !preview.isValid)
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
          `Withdraw ${amount ? `${amount} ${currency}` : ''}`
        )}
      </button>
    </form>
  );
}

export default WithdrawalForm;
