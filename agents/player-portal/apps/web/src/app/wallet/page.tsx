'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import DepositModal from '@/components/wallet/DepositModal';
import WithdrawalModal from '@/components/wallet/WithdrawalModal';

const transactions = [
  { id: '1', type: 'deposit', amount: 100, status: 'completed', date: '2025-11-15T10:30:00Z' },
  { id: '2', type: 'bet', amount: -25, status: 'completed', date: '2025-11-15T11:00:00Z' },
  { id: '3', type: 'win', amount: 75, status: 'completed', date: '2025-11-15T11:30:00Z' },
  { id: '4', type: 'withdrawal', amount: -50, status: 'pending', date: '2025-11-15T12:00:00Z' },
];

export default function WalletPage() {
  const [balance, setBalance] = useState({
    main: 250.50,
    bonus: 25.00,
    locked: 0,
  });

  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-4xl font-bold text-white mb-8">Wallet</h1>

        {/* Balance Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-br from-primary-600 to-primary-800 rounded-lg p-6 border border-white/10">
            <p className="text-primary-200 mb-2">Main Balance</p>
            <p className="text-4xl font-bold text-white">${balance.main.toFixed(2)}</p>
          </div>

          <div className="bg-gradient-to-br from-yellow-600 to-yellow-800 rounded-lg p-6 border border-white/10">
            <p className="text-yellow-200 mb-2">Bonus Balance</p>
            <p className="text-4xl font-bold text-white">${balance.bonus.toFixed(2)}</p>
          </div>

          <div className="bg-gradient-to-br from-gray-600 to-gray-800 rounded-lg p-6 border border-white/10">
            <p className="text-gray-200 mb-2">Locked</p>
            <p className="text-4xl font-bold text-white">${balance.locked.toFixed(2)}</p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-4 mb-8">
          <button
            onClick={() => setShowDepositModal(true)}
            className="py-4 bg-green-600 hover:bg-green-700 text-white text-lg font-semibold rounded-lg transition-colors"
          >
            💳 Deposit
          </button>
          <button
            onClick={() => setShowWithdrawModal(true)}
            className="py-4 bg-primary-500 hover:bg-primary-600 text-white text-lg font-semibold rounded-lg transition-colors"
          >
            💰 Withdraw
          </button>
        </div>

        {/* Transaction History */}
        <div className="bg-white/5 rounded-lg border border-white/10 p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Transaction History</h2>

          <div className="space-y-3">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between p-4 bg-white/5 rounded-lg hover:bg-white/10 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
                    {tx.type === 'deposit' && '💳'}
                    {tx.type === 'withdrawal' && '💰'}
                    {tx.type === 'bet' && '🎰'}
                    {tx.type === 'win' && '🎉'}
                  </div>
                  <div>
                    <p className="text-white font-medium capitalize">{tx.type}</p>
                    <p className="text-sm text-gray-400">
                      {new Date(tx.date).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p
                    className={`text-lg font-bold ${
                      tx.amount > 0 ? 'text-green-400' : 'text-red-400'
                    }`}
                  >
                    {tx.amount > 0 ? '+' : ''}${Math.abs(tx.amount).toFixed(2)}
                  </p>
                  <span
                    className={`text-xs px-2 py-1 rounded ${
                      tx.status === 'completed'
                        ? 'bg-green-500/20 text-green-400'
                        : 'bg-yellow-500/20 text-yellow-400'
                    }`}
                  >
                    {tx.status}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 text-center">
            <button className="text-primary-400 hover:text-primary-300">
              View All Transactions
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      <DepositModal
        isOpen={showDepositModal}
        onClose={() => setShowDepositModal(false)}
      />
      <WithdrawalModal
        isOpen={showWithdrawModal}
        onClose={() => setShowWithdrawModal(false)}
        availableBalance={balance.main}
      />
    </MainLayout>
  );
}
