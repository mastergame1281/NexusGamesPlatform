'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

const bonuses = [
  {
    id: '1',
    name: 'Welcome Bonus',
    type: 'deposit',
    amount: 500,
    description: '100% up to $500 on your first deposit',
    wageringRequirement: 35,
    minDeposit: 20,
    validDays: 30,
    icon: '🎁',
    color: 'from-yellow-600 to-orange-600',
    active: false,
  },
  {
    id: '2',
    name: 'Free Spins Friday',
    type: 'free_spins',
    amount: 50,
    description: '50 Free Spins on selected slots every Friday',
    wageringRequirement: 40,
    minDeposit: 0,
    validDays: 7,
    icon: '🎰',
    color: 'from-purple-600 to-pink-600',
    active: true,
  },
  {
    id: '3',
    name: 'Reload Bonus',
    type: 'deposit',
    amount: 250,
    description: '50% up to $250 on your next deposit',
    wageringRequirement: 30,
    minDeposit: 50,
    validDays: 7,
    icon: '💰',
    color: 'from-green-600 to-teal-600',
    active: false,
  },
  {
    id: '4',
    name: 'Cashback Monday',
    type: 'cashback',
    amount: 10,
    description: '10% cashback on all losses from the weekend',
    wageringRequirement: 1,
    minDeposit: 0,
    validDays: 1,
    icon: '💸',
    color: 'from-blue-600 to-cyan-600',
    active: true,
  },
];

const activeBonuses = [
  {
    id: 'active-1',
    name: 'Free Spins Friday',
    type: 'free_spins',
    amount: 50,
    used: 25,
    wagering: { current: 450, required: 2000 },
    expiresAt: '2025-11-20T23:59:59Z',
  },
  {
    id: 'active-2',
    name: 'Cashback Monday',
    type: 'cashback',
    amount: 15.50,
    used: 0,
    wagering: { current: 15.50, required: 15.50 },
    expiresAt: '2025-11-16T23:59:59Z',
  },
];

export default function PromotionsPage() {
  const [selectedBonus, setSelectedBonus] = useState<string | null>(null);

  const claimBonus = (bonusId: string) => {
    alert(`Claiming bonus ${bonusId}...`);
  };

  const getTimeRemaining = (expiresAt: string) => {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diff = expiry.getTime() - now.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h`;
    return `${hours}h`;
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">Promotions</h1>
          <p className="text-gray-400">Exclusive bonuses and rewards for our players</p>
        </div>

        {/* Active Bonuses */}
        {activeBonuses.length > 0 && (
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-white mb-4">Active Bonuses</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeBonuses.map((bonus) => (
                <div
                  key={bonus.id}
                  className="bg-white/5 rounded-lg border border-white/10 p-6"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-xl font-bold text-white mb-1">{bonus.name}</h3>
                      <p className="text-sm text-gray-400 capitalize">{bonus.type.replace('_', ' ')}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-white">
                        {bonus.type === 'cashback' ? `$${bonus.amount}` : bonus.amount}
                      </div>
                      <div className="text-xs text-gray-400">
                        {bonus.type === 'free_spins' ? 'spins' : 'available'}
                      </div>
                    </div>
                  </div>

                  {/* Wagering Progress */}
                  <div className="mb-4">
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-gray-400">Wagering Progress</span>
                      <span className="text-white">
                        ${bonus.wagering.current.toFixed(2)} / ${bonus.wagering.required.toFixed(2)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-primary-500 to-secondary-500"
                        style={{
                          width: `${(bonus.wagering.current / bonus.wagering.required) * 100}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Expiry */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-yellow-500">⏰</span>
                      <span className="text-gray-400">
                        Expires in {getTimeRemaining(bonus.expiresAt)}
                      </span>
                    </div>
                    <button className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg text-sm font-semibold transition-colors">
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Available Bonuses */}
        <div>
          <h2 className="text-2xl font-bold text-white mb-4">Available Bonuses</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
            {bonuses.map((bonus) => (
              <div
                key={bonus.id}
                className={`relative rounded-xl overflow-hidden border-2 transition-all ${
                  selectedBonus === bonus.id
                    ? 'border-primary-500 scale-105'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                {/* Background Gradient */}
                <div className={`absolute inset-0 bg-gradient-to-br ${bonus.color} opacity-20`} />

                <div className="relative p-6">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <span className="text-5xl">{bonus.icon}</span>
                      <div>
                        <h3 className="text-2xl font-bold text-white">{bonus.name}</h3>
                        <p className="text-sm text-gray-300 capitalize">{bonus.type.replace('_', ' ')}</p>
                      </div>
                    </div>
                    {bonus.active && (
                      <span className="px-3 py-1 bg-green-500/20 text-green-400 rounded-full text-xs font-semibold">
                        Active
                      </span>
                    )}
                  </div>

                  {/* Amount */}
                  <div className="mb-4">
                    <div className="text-4xl font-bold text-white mb-2">
                      {bonus.type === 'cashback' ? `${bonus.amount}%` : `$${bonus.amount}`}
                    </div>
                    <p className="text-gray-300">{bonus.description}</p>
                  </div>

                  {/* Details */}
                  <div className="space-y-2 mb-6">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">Wagering:</span>
                      <span className="text-white">{bonus.wageringRequirement}x</span>
                    </div>
                    {bonus.minDeposit > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-400">Min Deposit:</span>
                        <span className="text-white">${bonus.minDeposit}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">Valid For:</span>
                      <span className="text-white">{bonus.validDays} days</span>
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    onClick={() => bonus.active ? null : claimBonus(bonus.id)}
                    disabled={bonus.active}
                    className={`w-full py-3 rounded-lg font-semibold transition-colors ${
                      bonus.active
                        ? 'bg-white/10 text-gray-400 cursor-not-allowed'
                        : 'bg-primary-500 hover:bg-primary-600 text-white'
                    }`}
                  >
                    {bonus.active ? 'Already Claimed' : 'Claim Bonus'}
                  </button>

                  {/* Terms Link */}
                  <button className="w-full mt-2 text-sm text-gray-400 hover:text-white transition-colors">
                    View Terms & Conditions
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bonus Terms */}
        <div className="mt-12 bg-blue-500/10 border border-blue-500/30 rounded-lg p-6">
          <div className="flex items-start gap-3">
            <span className="text-blue-400 text-2xl">ℹ️</span>
            <div>
              <h3 className="text-white font-bold mb-2">Important Information</h3>
              <ul className="text-sm text-blue-200 space-y-1 list-disc list-inside">
                <li>All bonuses are subject to wagering requirements before withdrawal</li>
                <li>Maximum bet with active bonus: $5 per round/spin</li>
                <li>Not all games contribute equally to wagering requirements</li>
                <li>Bonuses must be claimed within the specified timeframe</li>
                <li>Only one active bonus allowed at a time</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
