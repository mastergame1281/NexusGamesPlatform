'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

const limitTypes = [
  { id: 'deposit', name: 'Deposit Limit', icon: '💳', description: 'Set maximum deposit amount' },
  { id: 'loss', name: 'Loss Limit', icon: '📉', description: 'Set maximum losses allowed' },
  { id: 'wager', name: 'Wager Limit', icon: '🎰', description: 'Set maximum bet amount' },
  { id: 'session', name: 'Session Time', icon: '⏰', description: 'Set maximum playing time' },
];

export default function ResponsibleGamingPage() {
  const [limits, setLimits] = useState({
    deposit: { daily: 500, weekly: 2000, monthly: 5000 },
    loss: { daily: 200, weekly: 1000, monthly: 3000 },
    wager: { perBet: 50 },
    session: { minutes: 120 },
  });

  const [selfExclusion, setSelfExclusion] = useState<string | null>(null);
  const [realityCheck, setRealityCheck] = useState(30);

  const updateLimit = (type: string, period: string, value: number) => {
    setLimits((prev) => ({
      ...prev,
      [type]: { ...prev[type as keyof typeof prev], [period]: value },
    }));
  };

  const requestSelfExclusion = (duration: string) => {
    if (confirm(`Are you sure you want to self-exclude for ${duration}? This action cannot be reversed.`)) {
      setSelfExclusion(duration);
      alert('Self-exclusion request submitted. Your account will be suspended.');
    }
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <h1 className="text-4xl font-bold text-white mb-2">Responsible Gaming</h1>
          <p className="text-gray-400">Tools to help you play responsibly and stay in control</p>
        </div>

        {/* Warning Banner */}
        <div className="mb-8 bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-6">
          <div className="flex items-start gap-3">
            <span className="text-yellow-500 text-3xl">⚠️</span>
            <div>
              <h3 className="text-white font-bold mb-2">Play Responsibly</h3>
              <p className="text-yellow-200 text-sm">
                Gaming should be fun and entertaining. If you feel that your gaming is becoming a problem,
                please use the tools below or contact our support team for assistance.
              </p>
            </div>
          </div>
        </div>

        {/* Deposit Limits */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl">💳</span>
            <div>
              <h2 className="text-2xl font-bold text-white">Deposit Limits</h2>
              <p className="text-sm text-gray-400">Control how much you can deposit</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Daily Limit</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white">$</span>
                <input
                  type="number"
                  value={limits.deposit.daily}
                  onChange={(e) => updateLimit('deposit', 'daily', parseInt(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Weekly Limit</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white">$</span>
                <input
                  type="number"
                  value={limits.deposit.weekly}
                  onChange={(e) => updateLimit('deposit', 'weekly', parseInt(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Monthly Limit</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white">$</span>
                <input
                  type="number"
                  value={limits.deposit.monthly}
                  onChange={(e) => updateLimit('deposit', 'monthly', parseInt(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
                />
              </div>
            </div>
          </div>

          <button className="mt-4 px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors">
            Update Limits
          </button>
        </div>

        {/* Loss Limits */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl">📉</span>
            <div>
              <h2 className="text-2xl font-bold text-white">Loss Limits</h2>
              <p className="text-sm text-gray-400">Set maximum losses per period</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Daily Loss</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white">$</span>
                <input
                  type="number"
                  value={limits.loss.daily}
                  onChange={(e) => updateLimit('loss', 'daily', parseInt(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Weekly Loss</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white">$</span>
                <input
                  type="number"
                  value={limits.loss.weekly}
                  onChange={(e) => updateLimit('loss', 'weekly', parseInt(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Monthly Loss</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white">$</span>
                <input
                  type="number"
                  value={limits.loss.monthly}
                  onChange={(e) => updateLimit('loss', 'monthly', parseInt(e.target.value))}
                  className="w-full pl-8 pr-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
                />
              </div>
            </div>
          </div>

          <button className="mt-4 px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors">
            Update Limits
          </button>
        </div>

        {/* Session Controls */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl">⏰</span>
            <div>
              <h2 className="text-2xl font-bold text-white">Session Controls</h2>
              <p className="text-sm text-gray-400">Manage your playing time</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Reality Check Interval (minutes)
              </label>
              <input
                type="number"
                value={realityCheck}
                onChange={(e) => setRealityCheck(parseInt(e.target.value))}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              />
              <p className="text-xs text-gray-400 mt-1">
                You'll receive a notification every {realityCheck} minutes while playing
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Session Time Limit (minutes)
              </label>
              <input
                type="number"
                value={limits.session.minutes}
                onChange={(e) => updateLimit('session', 'minutes', parseInt(e.target.value))}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              />
              <p className="text-xs text-gray-400 mt-1">
                You'll be automatically logged out after {limits.session.minutes} minutes
              </p>
            </div>
          </div>

          <button className="mt-4 px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors">
            Update Settings
          </button>
        </div>

        {/* Cool Off Period */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl">🛑</span>
            <div>
              <h2 className="text-2xl font-bold text-white">Take a Break</h2>
              <p className="text-sm text-gray-400">Temporarily suspend your account</p>
            </div>
          </div>

          <p className="text-gray-300 mb-4">
            If you need a break from gaming, you can temporarily suspend your account. During this time,
            you won't be able to deposit or play.
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <button className="py-3 bg-white/10 hover:bg-orange-500 text-white rounded-lg font-semibold transition-colors">
              24 Hours
            </button>
            <button className="py-3 bg-white/10 hover:bg-orange-500 text-white rounded-lg font-semibold transition-colors">
              1 Week
            </button>
            <button className="py-3 bg-white/10 hover:bg-orange-500 text-white rounded-lg font-semibold transition-colors">
              1 Month
            </button>
            <button className="py-3 bg-white/10 hover:bg-orange-500 text-white rounded-lg font-semibold transition-colors">
              3 Months
            </button>
          </div>
        </div>

        {/* Self-Exclusion */}
        <div className="mb-8 bg-red-500/10 border border-red-500/30 rounded-lg p-6">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-3xl">🚫</span>
            <div>
              <h2 className="text-2xl font-bold text-white">Self-Exclusion</h2>
              <p className="text-sm text-red-300">Permanently close your account for a set period</p>
            </div>
          </div>

          <div className="bg-red-500/20 border border-red-500/40 rounded-lg p-4 mb-4">
            <p className="text-red-200 text-sm">
              <strong>Warning:</strong> Self-exclusion is a serious step and cannot be reversed.
              During the exclusion period, you will not be able to access your account or create a new one.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              onClick={() => requestSelfExclusion('6 months')}
              className="py-3 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold transition-colors"
            >
              6 Months
            </button>
            <button
              onClick={() => requestSelfExclusion('1 year')}
              className="py-3 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold transition-colors"
            >
              1 Year
            </button>
            <button
              onClick={() => requestSelfExclusion('permanent')}
              className="py-3 bg-red-700 hover:bg-red-800 text-white rounded-lg font-semibold transition-colors"
            >
              Permanent
            </button>
          </div>
        </div>

        {/* Help Resources */}
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-6">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-3xl">💚</span>
            <h2 className="text-2xl font-bold text-white">Need Help?</h2>
          </div>

          <p className="text-blue-200 mb-4">
            If you're struggling with problem gambling, these organizations can help:
          </p>

          <div className="space-y-2">
            <a href="https://www.gamblersanonymous.org" target="_blank" className="block px-4 py-3 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors">
              🌐 Gamblers Anonymous
            </a>
            <a href="https://www.ncpgambling.org" target="_blank" className="block px-4 py-3 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors">
              📞 National Council on Problem Gambling
            </a>
            <a href="https://www.begambleaware.org" target="_blank" className="block px-4 py-3 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors">
              ℹ️ BeGambleAware
            </a>
            <a href="/support" className="block px-4 py-3 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors">
              💬 Contact Our Support Team
            </a>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
