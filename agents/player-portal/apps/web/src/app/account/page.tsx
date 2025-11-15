'use client';

import { useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import Link from 'next/link';

const menuItems = [
  { id: 'profile', name: 'Profile', icon: '👤', href: '/account' },
  { id: 'security', name: 'Security', icon: '🔒', href: '/account/security' },
  { id: 'wallet', name: 'Wallet', icon: '💰', href: '/wallet' },
  { id: 'limits', name: 'Limits', icon: '⚠️', href: '/account/limits' },
  { id: 'preferences', name: 'Preferences', icon: '⚙️', href: '/account/preferences' },
  { id: 'verification', name: 'Verification', icon: '✅', href: '/account/verification' },
];

export default function AccountPage() {
  const [user, setUser] = useState({
    email: 'player@example.com',
    username: 'player123',
    firstName: 'John',
    lastName: 'Doe',
    phoneNumber: '+1234567890',
    dateOfBirth: '1990-01-01',
    address: '123 Main St',
    city: 'New York',
    country: 'United States',
    currency: 'USD',
  });

  const [isEditing, setIsEditing] = useState(false);

  const handleSave = () => {
    // Save changes via API
    setIsEditing(false);
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-4xl font-bold text-white mb-8">My Account</h1>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar Menu */}
          <div className="lg:col-span-1">
            <div className="bg-white/5 rounded-lg border border-white/10 p-4 space-y-2">
              {menuItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    item.id === 'profile'
                      ? 'bg-primary-500 text-white'
                      : 'text-gray-300 hover:bg-white/5'
                  }`}
                >
                  <span className="text-xl">{item.icon}</span>
                  <span className="font-medium">{item.name}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3 space-y-6">
            {/* Profile Information */}
            <div className="bg-white/5 rounded-lg border border-white/10 p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-white">Profile Information</h2>
                {!isEditing ? (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg transition-colors"
                  >
                    Edit
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSave}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    value={user.email}
                    disabled={!isEditing}
                    className="w-full px-4 py-2 bg-white/10 border border-white/10 rounded-lg text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Username
                  </label>
                  <input
                    type="text"
                    value={user.username}
                    disabled
                    className="w-full px-4 py-2 bg-white/10 border border-white/10 rounded-lg text-white opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={user.firstName}
                    disabled={!isEditing}
                    onChange={(e) => setUser({ ...user, firstName: e.target.value })}
                    className="w-full px-4 py-2 bg-white/10 border border-white/10 rounded-lg text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={user.lastName}
                    disabled={!isEditing}
                    onChange={(e) => setUser({ ...user, lastName: e.target.value })}
                    className="w-full px-4 py-2 bg-white/10 border border-white/10 rounded-lg text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={user.phoneNumber}
                    disabled={!isEditing}
                    onChange={(e) => setUser({ ...user, phoneNumber: e.target.value })}
                    className="w-full px-4 py-2 bg-white/10 border border-white/10 rounded-lg text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={user.currency}
                    disabled
                    className="w-full px-4 py-2 bg-white/10 border border-white/10 rounded-lg text-white opacity-50"
                  />
                </div>
              </div>
            </div>

            {/* Account Status */}
            <div className="bg-white/5 rounded-lg border border-white/10 p-6">
              <h2 className="text-2xl font-bold text-white mb-6">Account Status</h2>

              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">✅</span>
                    <div>
                      <p className="text-white font-medium">Email Verified</p>
                      <p className="text-sm text-gray-400">Your email is verified</p>
                    </div>
                  </div>
                  <span className="text-green-400">Active</span>
                </div>

                <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">⚠️</span>
                    <div>
                      <p className="text-white font-medium">ID Verification</p>
                      <p className="text-sm text-gray-400">Complete verification for higher limits</p>
                    </div>
                  </div>
                  <Link
                    href="/account/verification"
                    className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg transition-colors"
                  >
                    Verify
                  </Link>
                </div>

                <div className="flex items-center justify-between p-4 bg-white/5 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🔒</span>
                    <div>
                      <p className="text-white font-medium">Two-Factor Auth</p>
                      <p className="text-sm text-gray-400">Add extra security to your account</p>
                    </div>
                  </div>
                  <Link
                    href="/account/security"
                    className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg transition-colors"
                  >
                    Enable
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
