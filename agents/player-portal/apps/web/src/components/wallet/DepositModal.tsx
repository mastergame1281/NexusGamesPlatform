'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useWalletStore } from '@/store/walletStore';

interface DepositModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const depositSchema = z.object({
  amount: z.number().min(10, 'Minimum deposit is $10').max(10000, 'Maximum deposit is $10,000'),
  paymentMethod: z.string().min(1, 'Please select a payment method'),
  bonusCode: z.string().optional(),
});

type DepositFormData = z.infer<typeof depositSchema>;

const paymentMethods = [
  { id: 'visa', name: 'Visa/Mastercard', icon: '💳', fee: '0%', processingTime: 'Instant' },
  { id: 'paypal', name: 'PayPal', icon: '🅿️', fee: '0%', processingTime: 'Instant' },
  { id: 'skrill', name: 'Skrill', icon: '💰', fee: '0%', processingTime: 'Instant' },
  { id: 'neteller', name: 'Neteller', icon: '💵', fee: '0%', processingTime: 'Instant' },
  { id: 'crypto', name: 'Cryptocurrency', icon: '₿', fee: '0%', processingTime: '10-30 min' },
  { id: 'bank', name: 'Bank Transfer', icon: '🏦', fee: '0%', processingTime: '1-3 days' },
];

const quickAmounts = [25, 50, 100, 250, 500, 1000];

export default function DepositModal({ isOpen, onClose }: DepositModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const updateBalance = useWalletStore((state) => state.updateBalance);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
  } = useForm<DepositFormData>({
    resolver: zodResolver(depositSchema),
  });

  const amount = watch('amount');

  const onSubmit = async (data: DepositFormData) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await api.deposit(data.amount, data.paymentMethod);

      // Update local balance
      updateBalance(data.amount);

      // Show success and close
      alert(`Deposit of $${data.amount} successful!`);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Deposit failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-primary-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-white/10">
        {/* Header */}
        <div className="sticky top-0 bg-primary-900 border-b border-white/10 p-6 flex justify-between items-center">
          <h2 className="text-2xl font-bold text-white">Deposit Funds</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-6">
          {/* Error Message */}
          {error && (
            <div className="p-4 bg-red-500/10 border border-red-500/50 rounded-lg">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          {/* Amount Input */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Deposit Amount
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white text-xl">
                $
              </span>
              <input
                {...register('amount', { valueAsNumber: true })}
                type="number"
                step="0.01"
                className="w-full pl-10 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white text-xl focus:outline-none focus:border-primary-500"
                placeholder="0.00"
              />
            </div>
            {errors.amount && (
              <p className="mt-1 text-sm text-red-400">{errors.amount.message}</p>
            )}
          </div>

          {/* Quick Amount Buttons */}
          <div>
            <p className="text-sm text-gray-400 mb-2">Quick amounts</p>
            <div className="grid grid-cols-3 gap-2">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setValue('amount', amt)}
                  className={`py-2 rounded-lg font-medium transition-colors ${
                    amount === amt
                      ? 'bg-primary-500 text-white'
                      : 'bg-white/5 text-gray-300 hover:bg-white/10'
                  }`}
                >
                  ${amt}
                </button>
              ))}
            </div>
          </div>

          {/* Payment Methods */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-3">
              Payment Method
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {paymentMethods.map((method) => (
                <label
                  key={method.id}
                  className={`flex items-center gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                    selectedMethod === method.id
                      ? 'border-primary-500 bg-primary-500/10'
                      : 'border-white/10 bg-white/5 hover:border-white/20'
                  }`}
                >
                  <input
                    {...register('paymentMethod')}
                    type="radio"
                    value={method.id}
                    onChange={(e) => setSelectedMethod(e.target.value)}
                    className="hidden"
                  />
                  <span className="text-3xl">{method.icon}</span>
                  <div className="flex-1">
                    <p className="text-white font-medium">{method.name}</p>
                    <div className="flex gap-2 text-xs text-gray-400 mt-1">
                      <span>{method.fee} fee</span>
                      <span>•</span>
                      <span>{method.processingTime}</span>
                    </div>
                  </div>
                  {selectedMethod === method.id && (
                    <span className="text-primary-500 text-xl">✓</span>
                  )}
                </label>
              ))}
            </div>
            {errors.paymentMethod && (
              <p className="mt-2 text-sm text-red-400">{errors.paymentMethod.message}</p>
            )}
          </div>

          {/* Bonus Code */}
          <div>
            <label htmlFor="bonusCode" className="block text-sm font-medium text-gray-300 mb-2">
              Bonus Code (Optional)
            </label>
            <input
              {...register('bonusCode')}
              type="text"
              id="bonusCode"
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white uppercase focus:outline-none focus:border-primary-500"
              placeholder="Enter bonus code"
            />
          </div>

          {/* Deposit Limits Info */}
          <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
            <div className="flex items-start gap-2">
              <span className="text-yellow-500 text-xl">ℹ️</span>
              <div className="text-sm text-yellow-200">
                <p className="font-medium mb-1">Your deposit limits:</p>
                <ul className="space-y-1 text-yellow-300/80">
                  <li>Daily: $500 / $1,000</li>
                  <li>Weekly: $2,000 / $5,000</li>
                  <li>Monthly: $8,000 / $20,000</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Submit Buttons */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !selectedMethod}
              className="flex-1 py-3 bg-green-600 hover:bg-green-700 disabled:bg-green-600/50 text-white font-semibold rounded-lg transition-colors"
            >
              {isLoading ? 'Processing...' : `Deposit ${amount ? `$${amount}` : ''}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
