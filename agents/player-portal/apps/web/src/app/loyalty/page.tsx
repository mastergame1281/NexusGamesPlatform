'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

const tiers = [
  { id: 'bronze', name: 'Bronze', minPoints: 0, color: 'from-orange-700 to-orange-500', benefits: ['5% cashback', 'Weekly bonus'] },
  { id: 'silver', name: 'Silver', minPoints: 1000, color: 'from-gray-400 to-gray-200', benefits: ['10% cashback', 'Priority support', 'Birthday bonus'] },
  { id: 'gold', name: 'Gold', minPoints: 5000, color: 'from-yellow-600 to-yellow-400', benefits: ['15% cashback', 'VIP support', 'Monthly bonus', 'Faster withdrawals'] },
  { id: 'platinum', name: 'Platinum', minPoints: 15000, color: 'from-cyan-600 to-blue-400', benefits: ['20% cashback', 'Dedicated manager', 'Exclusive events', 'Instant withdrawals'] },
  { id: 'diamond', name: 'Diamond', minPoints: 50000, color: 'from-purple-600 to-pink-500', benefits: ['25% cashback', 'Personal concierge', 'Luxury gifts', 'No limits'] },
];

const rewards = [
  { id: '1', name: 'Free Spins Pack (50)', points: 500, category: 'bonus', icon: '🎰' },
  { id: '2', name: 'Cash Bonus ($25)', points: 1000, category: 'cash', icon: '💵' },
  { id: '3', name: 'VIP Tournament Entry', points: 2000, category: 'tournament', icon: '🏆' },
  { id: '4', name: 'Cashback Boost (5%)', points: 1500, category: 'boost', icon: '⚡' },
  { id: '5', name: 'Free Spins Pack (100)', points: 900, category: 'bonus', icon: '🎰' },
  { id: '6', name: 'Cash Bonus ($50)', points: 1800, category: 'cash', icon: '💵' },
  { id: '7', name: 'Mystery Box', points: 2500, category: 'special', icon: '🎁' },
  { id: '8', name: 'Premium Game Access', points: 3000, category: 'special', icon: '👑' },
];

const leaderboard = [
  { rank: 1, username: 'Player***123', points: 125840, prize: '$1,000' },
  { rank: 2, username: 'Lucky***777', points: 98650, prize: '$500' },
  { rank: 3, username: 'King***999', points: 87320, prize: '$250' },
  { rank: 4, username: 'Ace***456', points: 76540, prize: '$100' },
  { rank: 5, username: 'Pro***888', points: 65430, prize: '$75' },
  { rank: 6, username: 'You', points: 8450, prize: '-' },
];

export default function LoyaltyPage() {
  const [currentPoints, setCurrentPoints] = useState(8450);
  const [currentTier, setCurrentTier] = useState('silver');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const currentTierIndex = tiers.findIndex((t) => t.id === currentTier);
  const nextTier = tiers[currentTierIndex + 1];
  const progressToNext = nextTier
    ? ((currentPoints - tiers[currentTierIndex].minPoints) / (nextTier.minPoints - tiers[currentTierIndex].minPoints)) * 100
    : 100;

  const filteredRewards = selectedCategory === 'all'
    ? rewards
    : rewards.filter((r) => r.category === selectedCategory);

  const redeemReward = (rewardId: string, points: number) => {
    if (points > currentPoints) {
      alert('Not enough points!');
      return;
    }
    alert(`Redeeming reward ${rewardId}...`);
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">Loyalty Program</h1>
          <p className="text-gray-400">Earn points, climb tiers, and unlock exclusive rewards</p>
        </div>

        {/* Current Status */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Points Balance */}
          <div className="bg-gradient-to-br from-primary-600 to-primary-800 rounded-lg p-6 border border-white/10">
            <div className="flex items-center gap-3 mb-2">
              <span className="text-3xl">⭐</span>
              <h3 className="text-xl font-bold text-white">Your Points</h3>
            </div>
            <div className="text-5xl font-bold text-white">{currentPoints.toLocaleString()}</div>
          </div>

          {/* Current Tier */}
          <div className={`bg-gradient-to-br ${tiers[currentTierIndex].color} rounded-lg p-6 border border-white/10`}>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-3xl">👑</span>
              <h3 className="text-xl font-bold text-white">Current Tier</h3>
            </div>
            <div className="text-5xl font-bold text-white">{tiers[currentTierIndex].name}</div>
          </div>

          {/* Next Tier */}
          {nextTier && (
            <div className="bg-white/5 rounded-lg p-6 border border-white/10">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-3xl">🎯</span>
                <div>
                  <h3 className="text-xl font-bold text-white">Next: {nextTier.name}</h3>
                  <p className="text-sm text-gray-400">{nextTier.minPoints.toLocaleString()} points</p>
                </div>
              </div>
              <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden mb-2">
                <div
                  className="h-full bg-gradient-to-r from-primary-500 to-secondary-500"
                  style={{ width: `${Math.min(progressToNext, 100)}%` }}
                />
              </div>
              <p className="text-sm text-gray-400 text-center">
                {nextTier.minPoints - currentPoints} points to go
              </p>
            </div>
          )}
        </div>

        {/* Tier Benefits */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white mb-4">All Tiers & Benefits</h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {tiers.map((tier, index) => (
              <div
                key={tier.id}
                className={`relative rounded-lg p-4 border-2 transition-all ${
                  tier.id === currentTier
                    ? 'border-white scale-105'
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${tier.color} opacity-20 rounded-lg`} />
                <div className="relative">
                  <h3 className="text-xl font-bold text-white mb-1">{tier.name}</h3>
                  <p className="text-xs text-gray-400 mb-3">{tier.minPoints.toLocaleString()}+ pts</p>
                  <ul className="space-y-1">
                    {tier.benefits.map((benefit, i) => (
                      <li key={i} className="text-xs text-gray-300 flex items-start gap-1">
                        <span className="text-green-400">✓</span>
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                  {tier.id === currentTier && (
                    <div className="mt-3 px-2 py-1 bg-white text-gray-900 rounded text-xs font-bold text-center">
                      YOUR TIER
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Rewards Catalog */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-bold text-white">Rewards Catalog</h2>
            <div className="flex gap-2">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-primary-500 text-white'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setSelectedCategory('bonus')}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  selectedCategory === 'bonus'
                    ? 'bg-primary-500 text-white'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                Bonuses
              </button>
              <button
                onClick={() => setSelectedCategory('cash')}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
                  selectedCategory === 'cash'
                    ? 'bg-primary-500 text-white'
                    : 'bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                Cash
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredRewards.map((reward) => (
              <div
                key={reward.id}
                className="bg-white/5 rounded-lg border border-white/10 p-4 hover:border-primary-500 transition-all"
              >
                <div className="text-center">
                  <div className="text-5xl mb-3">{reward.icon}</div>
                  <h3 className="text-white font-bold mb-2">{reward.name}</h3>
                  <div className="text-2xl font-bold text-primary-400 mb-4">
                    {reward.points.toLocaleString()} pts
                  </div>
                  <button
                    onClick={() => redeemReward(reward.id, reward.points)}
                    disabled={currentPoints < reward.points}
                    className={`w-full py-2 rounded-lg font-semibold transition-colors ${
                      currentPoints < reward.points
                        ? 'bg-white/10 text-gray-500 cursor-not-allowed'
                        : 'bg-primary-500 hover:bg-primary-600 text-white'
                    }`}
                  >
                    {currentPoints < reward.points ? 'Not Enough Points' : 'Redeem'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Leaderboard */}
        <div>
          <h2 className="text-2xl font-bold text-white mb-4">Monthly Leaderboard</h2>
          <div className="bg-white/5 rounded-lg border border-white/10 overflow-hidden">
            <table className="w-full">
              <thead className="bg-white/5">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Rank</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Player</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Points</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-300">Prize</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((player) => (
                  <tr
                    key={player.rank}
                    className={`border-t border-white/10 ${
                      player.username === 'You' ? 'bg-primary-500/20' : ''
                    }`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {player.rank <= 3 && (
                          <span className="text-2xl">
                            {player.rank === 1 ? '🥇' : player.rank === 2 ? '🥈' : '🥉'}
                          </span>
                        )}
                        <span className="text-white font-bold">#{player.rank}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-white font-medium">{player.username}</td>
                    <td className="px-6 py-4 text-right text-white font-semibold">
                      {player.points.toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-right text-green-400 font-bold">
                      {player.prize}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-gray-400 mt-4 text-center">
            Leaderboard resets on the 1st of each month. Top 10 players win cash prizes!
          </p>
        </div>
      </div>
    </MainLayout>
  );
}
