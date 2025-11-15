'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';

export default function PreferencesPage() {
  const [preferences, setPreferences] = useState({
    // Display
    language: 'en',
    currency: 'USD',
    timezone: 'America/New_York',
    theme: 'dark',

    // Notifications
    emailNotifications: true,
    smsNotifications: false,
    pushNotifications: true,
    marketingEmails: false,

    // Privacy
    showOnline: true,
    showInLeaderboard: true,
    shareGameHistory: false,

    // Gaming
    soundEffects: true,
    backgroundMusic: false,
    quickDeposit: true,
    autoPlay: false,

    // Odds Display
    oddsFormat: 'decimal',
    defaultStake: 10,
  });

  const handleToggle = (key: string) => {
    setPreferences((prev) => ({
      ...prev,
      [key]: !prev[key as keyof typeof prev],
    }));
  };

  const handleSelect = (key: string, value: string | number) => {
    setPreferences((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <h1 className="text-4xl font-bold text-white mb-8">Preferences</h1>

        {/* Display Settings */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Display Settings</h2>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Language</label>
              <select
                value={preferences.language}
                onChange={(e) => handleSelect('language', e.target.value)}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              >
                <option value="en" className="bg-primary-900">English</option>
                <option value="es" className="bg-primary-900">Español</option>
                <option value="fr" className="bg-primary-900">Français</option>
                <option value="de" className="bg-primary-900">Deutsch</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Currency Display</label>
              <select
                value={preferences.currency}
                onChange={(e) => handleSelect('currency', e.target.value)}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              >
                <option value="USD" className="bg-primary-900">USD ($)</option>
                <option value="EUR" className="bg-primary-900">EUR (€)</option>
                <option value="GBP" className="bg-primary-900">GBP (£)</option>
                <option value="CAD" className="bg-primary-900">CAD ($)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Timezone</label>
              <select
                value={preferences.timezone}
                onChange={(e) => handleSelect('timezone', e.target.value)}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              >
                <option value="America/New_York" className="bg-primary-900">Eastern Time (ET)</option>
                <option value="America/Chicago" className="bg-primary-900">Central Time (CT)</option>
                <option value="America/Denver" className="bg-primary-900">Mountain Time (MT)</option>
                <option value="America/Los_Angeles" className="bg-primary-900">Pacific Time (PT)</option>
                <option value="Europe/London" className="bg-primary-900">GMT</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Theme</label>
              <select
                value={preferences.theme}
                onChange={(e) => handleSelect('theme', e.target.value)}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              >
                <option value="dark" className="bg-primary-900">Dark</option>
                <option value="light" className="bg-primary-900">Light</option>
                <option value="auto" className="bg-primary-900">Auto (System)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Notification Settings */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Notifications</h2>

          <div className="space-y-4">
            <ToggleRow
              label="Email Notifications"
              description="Receive important account updates via email"
              checked={preferences.emailNotifications}
              onChange={() => handleToggle('emailNotifications')}
            />
            <ToggleRow
              label="SMS Notifications"
              description="Get text messages for deposits and withdrawals"
              checked={preferences.smsNotifications}
              onChange={() => handleToggle('smsNotifications')}
            />
            <ToggleRow
              label="Push Notifications"
              description="Browser notifications for wins and bonuses"
              checked={preferences.pushNotifications}
              onChange={() => handleToggle('pushNotifications')}
            />
            <ToggleRow
              label="Marketing Emails"
              description="Receive promotional offers and newsletters"
              checked={preferences.marketingEmails}
              onChange={() => handleToggle('marketingEmails')}
            />
          </div>
        </div>

        {/* Privacy Settings */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Privacy</h2>

          <div className="space-y-4">
            <ToggleRow
              label="Show Online Status"
              description="Let other players see when you're online"
              checked={preferences.showOnline}
              onChange={() => handleToggle('showOnline')}
            />
            <ToggleRow
              label="Show in Leaderboards"
              description="Display your username in public leaderboards"
              checked={preferences.showInLeaderboard}
              onChange={() => handleToggle('showInLeaderboard')}
            />
            <ToggleRow
              label="Share Game History"
              description="Allow viewing of your game statistics"
              checked={preferences.shareGameHistory}
              onChange={() => handleToggle('shareGameHistory')}
            />
          </div>
        </div>

        {/* Gaming Settings */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Gaming</h2>

          <div className="space-y-4">
            <ToggleRow
              label="Sound Effects"
              description="Play sounds during games"
              checked={preferences.soundEffects}
              onChange={() => handleToggle('soundEffects')}
            />
            <ToggleRow
              label="Background Music"
              description="Play background music in lobby"
              checked={preferences.backgroundMusic}
              onChange={() => handleToggle('backgroundMusic')}
            />
            <ToggleRow
              label="Quick Deposit"
              description="Enable one-click deposit from games"
              checked={preferences.quickDeposit}
              onChange={() => handleToggle('quickDeposit')}
            />
            <ToggleRow
              label="Auto-Play"
              description="Allow auto-play feature in slots"
              checked={preferences.autoPlay}
              onChange={() => handleToggle('autoPlay')}
            />
          </div>
        </div>

        {/* Sports Betting Settings */}
        <div className="mb-8 bg-white/5 rounded-lg border border-white/10 p-6">
          <h2 className="text-2xl font-bold text-white mb-6">Sports Betting</h2>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Odds Format</label>
              <select
                value={preferences.oddsFormat}
                onChange={(e) => handleSelect('oddsFormat', e.target.value)}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              >
                <option value="decimal" className="bg-primary-900">Decimal (2.50)</option>
                <option value="fractional" className="bg-primary-900">Fractional (3/2)</option>
                <option value="american" className="bg-primary-900">American (+150)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Default Stake ($)</label>
              <input
                type="number"
                value={preferences.defaultStake}
                onChange={(e) => handleSelect('defaultStake', parseInt(e.target.value))}
                className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white"
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex gap-4">
          <button className="flex-1 py-3 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-lg transition-colors">
            Save Changes
          </button>
          <button className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-lg transition-colors">
            Reset to Defaults
          </button>
        </div>
      </div>
    </MainLayout>
  );
}

function ToggleRow({ label, description, checked, onChange }: {
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div className="flex-1">
        <div className="text-white font-medium">{label}</div>
        <div className="text-sm text-gray-400">{description}</div>
      </div>
      <button
        onClick={onChange}
        className={`relative w-14 h-8 rounded-full transition-colors ${
          checked ? 'bg-green-500' : 'bg-gray-600'
        }`}
      >
        <div
          className={`absolute top-1 left-1 w-6 h-6 bg-white rounded-full transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
