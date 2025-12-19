'use client';

import React, { useState } from 'react';
import { H2HSubmitRequest, H2HSubmitResponse } from './types';

interface H2HSubmitFormProps {
  apiBaseUrl: string;
  authToken: string;
  agentNumber: string;
  merchantPaymentId: string;
  amount: number;
  currency: string;
  bankType: string;
  onSuccess: (response: H2HSubmitResponse) => void;
  onCancel: () => void;
}

export function H2HSubmitForm({
  apiBaseUrl,
  authToken,
  agentNumber,
  merchantPaymentId,
  amount,
  currency,
  bankType,
  onSuccess,
  onCancel,
}: H2HSubmitFormProps) {
  const [transactionId, setTransactionId] = useState('');
  const [customerNumber, setCustomerNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const copyAgentNumber = async () => {
    try {
      await navigator.clipboard.writeText(agentNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const request: H2HSubmitRequest = {
      merchantPaymentId,
      transactionId: transactionId.trim(),
      customerNumber: customerNumber.trim() || undefined,
    };

    try {
      const res = await fetch(`${apiBaseUrl}/payments/pay2local/h2h/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(request),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Failed to submit transaction');
      }

      onSuccess(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Instructions */}
      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <h3 className="font-semibold text-blue-900 mb-2">Complete Your Payment</h3>
        <ol className="text-sm text-blue-800 space-y-2 list-decimal list-inside">
          <li>Open your <strong>{bankType}</strong> app</li>
          <li>Send <strong>{amount} {currency}</strong> to the agent number below</li>
          <li>Copy the Transaction ID from your payment confirmation</li>
          <li>Enter the Transaction ID in this form to verify your payment</li>
        </ol>
      </div>

      {/* Agent Number Display */}
      <div className="p-4 bg-gray-100 rounded-lg">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Send money to this Agent Number
        </label>
        <div className="flex items-center space-x-3">
          <div className="flex-1 p-3 bg-white border border-gray-300 rounded-lg font-mono text-lg text-center">
            {agentNumber}
          </div>
          <button
            type="button"
            onClick={copyAgentNumber}
            className={`
              px-4 py-3 rounded-lg font-medium transition-colors
              ${copied
                ? 'bg-green-500 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}
            `}
          >
            {copied ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            )}
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Amount to send: <strong>{amount} {currency}</strong>
        </p>
      </div>

      {/* Transaction ID Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Transaction ID <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={transactionId}
            onChange={(e) => setTransactionId(e.target.value)}
            placeholder="Enter your transaction ID"
            required
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            This is the reference number from your {bankType} payment confirmation
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Your Phone Number (optional)
          </label>
          <input
            type="tel"
            value={customerNumber}
            onChange={(e) => setCustomerNumber(e.target.value)}
            placeholder="01XXXXXXXXX"
            pattern="01[3-9][0-9]{8}"
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <p className="text-xs text-gray-500 mt-1">
            The phone number you used to send the payment
          </p>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        )}

        <div className="flex space-x-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-3 px-4 rounded-lg font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !transactionId.trim()}
            className={`
              flex-1 py-3 px-4 rounded-lg font-medium text-white transition-colors
              ${loading || !transactionId.trim()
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
                Verifying...
              </span>
            ) : (
              'Verify Payment'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default H2HSubmitForm;
