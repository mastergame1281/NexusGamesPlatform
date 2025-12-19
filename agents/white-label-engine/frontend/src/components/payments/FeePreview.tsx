'use client';

import React from 'react';

interface FeePreviewProps {
  amount: number;
  currency: string;
  fee: {
    percent: string;
    fixed: string;
    total: string;
  };
  netAmount: string;
  processingTime: string | null;
  isValid: boolean;
  validationError?: string;
}

export function FeePreview({
  amount,
  currency,
  fee,
  netAmount,
  processingTime,
  isValid,
  validationError,
}: FeePreviewProps) {
  if (validationError) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
        <p className="text-red-600 text-sm">{validationError}</p>
      </div>
    );
  }

  return (
    <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
      <h4 className="text-sm font-medium text-gray-700 mb-3">Payment Summary</h4>
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Amount</span>
          <span className="font-medium">{amount.toFixed(2)} {currency}</span>
        </div>

        {parseFloat(fee.total) > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">
              Fee
              {parseFloat(fee.percent) > 0 && ` (${fee.percent}%)`}
              {parseFloat(fee.fixed) > 0 && ` + ${fee.fixed} ${currency}`}
            </span>
            <span className="text-red-600">-{fee.total} {currency}</span>
          </div>
        )}

        <div className="border-t border-gray-200 pt-2 mt-2">
          <div className="flex justify-between text-sm font-semibold">
            <span className="text-gray-900">You will receive</span>
            <span className="text-green-600">{netAmount} {currency}</span>
          </div>
        </div>

        {processingTime && (
          <div className="flex items-center text-xs text-gray-500 mt-2">
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Processing time: {processingTime}
          </div>
        )}
      </div>
    </div>
  );
}

export default FeePreview;
