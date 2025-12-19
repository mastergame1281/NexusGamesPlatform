'use client';

import React from 'react';
import { BankOption, Pay2LocalBankType } from './types';

interface BankSelectorProps {
  banks: BankOption[];
  selectedBank: string | null;
  onSelect: (bankCode: string) => void;
  disabled?: boolean;
}

const bankIcons: Record<string, string> = {
  Bkash: '/icons/bkash.svg',
  Nagad: '/icons/nagad.svg',
  Upay: '/icons/upay.svg',
  Rocket: '/icons/rocket.svg',
};

const bankColors: Record<string, string> = {
  Bkash: 'bg-pink-500 hover:bg-pink-600',
  Nagad: 'bg-orange-500 hover:bg-orange-600',
  Upay: 'bg-blue-500 hover:bg-blue-600',
  Rocket: 'bg-purple-500 hover:bg-purple-600',
};

export function BankSelector({ banks, selectedBank, onSelect, disabled }: BankSelectorProps) {
  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium text-gray-700">
        Select Payment Method
      </label>
      <div className="grid grid-cols-2 gap-3">
        {banks.map((bank) => (
          <button
            key={bank.code}
            type="button"
            onClick={() => onSelect(bank.code)}
            disabled={disabled || !bank.active}
            className={`
              relative flex items-center justify-center p-4 rounded-lg border-2 transition-all
              ${selectedBank === bank.code
                ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200'
                : 'border-gray-200 bg-white hover:border-gray-300'}
              ${!bank.active ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              ${disabled ? 'pointer-events-none opacity-50' : ''}
            `}
          >
            <div className="flex flex-col items-center space-y-2">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold ${bankColors[bank.code] || 'bg-gray-500'}`}>
                {bank.name.charAt(0)}
              </div>
              <span className="text-sm font-medium text-gray-900">{bank.name}</span>
              {!bank.active && (
                <span className="text-xs text-gray-500">Coming Soon</span>
              )}
            </div>
            {selectedBank === bank.code && (
              <div className="absolute top-2 right-2">
                <svg className="w-5 h-5 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export default BankSelector;
