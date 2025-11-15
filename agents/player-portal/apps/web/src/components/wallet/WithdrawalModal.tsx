'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useWalletStore } from '@/store/walletStore';

interface WithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableBalance: number;
}

const withdrawalSchema = z.object({
  amount: z.number().min(20, 'Minimum withdrawal is $20'),
  paymentMethod: z.string().min(1, 'Please select a payment method'),
});

type WithdrawalFormData = z.infer<typeof withdrawalSchema>;

const withdrawalMethods = [
  { id: 'bank', name: 'Bank Transfer', icon: '🏦', processingTime: '1-3 business days', fee: '$0' },
  { id: 'paypal', name: 'PayPal', icon: '🅿️', processingTime: '24 hours', fee: '$0' },
  { id: 'skrill', name: 'Skrill', icon: '💰', processingTime: '24 hours', fee: '$0' },
  { id: 'crypto', name: 'Cryptocurrency', icon: '₿', processingTime: '1-2 hours', fee: '$0' },
];

export default function WithdrawalModal({ isOpen, onClose, availableBalance }: WithdrawalModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState({
    email: true,
    phone: true,
    identity: false,
    address: false,
  });
  const updateBalance = useWalletStore((state) => state.updateBalance);

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
  } = useForm<WithdrawalFormData>({
    resolver: zodResolver(withdrawalSchema),
  });

  const amount = watch('amount');
  const isVerified = verificationStatus.email && verificationStatus.phone && verificationStatus.identity;

  const onSubmit = async (data: WithdrawalFormData) => {
    if (!isVerified) {
      setError('Please complete account verification before withdrawing.');
      return;
    }

    if (data.amount > availableBalance) {
      setError('Insufficient balance for this withdrawal.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await api.withdraw(data.amount, data.paymentMethod);

      // Update local balance
      updateBalance(-data.amount);

      // Show success and close
      alert(`Withdrawal of $${data.amount} submitted successfully! Processing time: ${withdrawalMethods.find(m => m.id === data.paymentMethod)?.processingTime}`);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Withdrawal failed. Please try again.');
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
          <h2 className="text-2xl font-bold text-white">Withdraw Funds</h2>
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

          {/* Verification Status */}
          {!isVerified && (
            <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
              <div className="flex items-start gap-3">
                <span className="text-yellow-500 text-2xl">⚠️</span>
                <div>
                  <p className="text-yellow-200 font-medium mb-2">Verification Required</p>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span>{verificationStatus.email ? '✅' : '❌'}</span>
                      <span className="text-gray-300">Email verified</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span>{verificationStatus.phone ? '✅' : '❌'}</span>
                      <span className="text-gray-300">Phone verified</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span>{verificationStatus.identity ? '✅' : '❌'}</span>
                      <span className="text-gray-300">Identity verified</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span>{verificationStatus.address ? '✅' : '❌'}</span>
                      <span className="text-gray-300">Address verified</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mt-3 text-primary-400 hover:text-primary-300 text-sm font-medium"
                  >
                    Complete Verification →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Available Balance */}
          <div className="p-4 bg-white/5 rounded-lg">
            <p className="text-gray-400 text-sm mb-1">Available Balance</p>
            <p className="text-3xl font-bold text-white">${availableBalance.toFixed(2)}</p>
          </div>

          {/* Amount Input */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Withdrawal Amount
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white text-xl">
                $
              </span>
              <input
                {...register('amount', { valueAsNumber: true })}
                type="number"
                step="0.01"
                max={availableBalance}
                className="w-full pl-10 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white text-xl focus:outline-none focus:border-primary-500"
                placeholder="0.00"
              />
            </div>
            {errors.amount && (
              <p className="mt-1 text-sm text-red-400">{errors.amount.message}</p>
            )}
            <button
              type="button"
              onClick={() => {
                const event = new Event('input', { bubbles: true });
                const input = document.querySelector('input[type="number"]') as HTMLInputElement;
                if (input) {
                  input.value = availableBalance.toString();
                  input.dispatchEvent(event);
                }
              }}
              className="mt-2 text-sm text-primary-400 hover:text-primary-300"
            >
              Withdraw all (${availableBalance.toFixed(2)})
            </button>
          </div>

          {/* Withdrawal Methods */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-3">
              Withdrawal Method
            </label>
            <div className="space-y-2">
              {withdrawalMethods.map((method) => (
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

          {/* Important Notice */}
          <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
            <div className="flex items-start gap-2">
              <span className="text-blue-500 text-xl">ℹ️</span>
              <div className="text-sm text-blue-200">
                <p className="font-medium mb-1">Important:</p>
                <ul className="list-disc list-inside space-y-1 text-blue-300/80">
                  <li>Withdrawals can only be made to verified payment methods</li>
                  <li>Minimum withdrawal: $20</li>
                  <li>Processing times vary by method</li>
                  <li>Bonus balance cannot be withdrawn</li>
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
              disabled={isLoading || !selectedMethod || !isVerified}
              className="flex-1 py-3 bg-primary-500 hover:bg-primary-600 disabled:bg-primary-500/50 text-white font-semibold rounded-lg transition-colors"
            >
              {isLoading ? 'Processing...' : `Withdraw ${amount ? `$${amount}` : ''}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
