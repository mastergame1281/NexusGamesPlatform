'use client';

import Link from 'next/link';
import { useState } from 'react';

export default function Header() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [balance, setBalance] = useState(0);

  return (
    <header className="bg-primary-900 border-b border-white/10">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <div className="text-2xl">🎮</div>
            <span className="text-xl font-bold text-white">Nexus Games</span>
          </Link>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-6">
            <Link href="/lobby" className="text-gray-300 hover:text-white transition-colors">
              Casino
            </Link>
            <Link href="/sports" className="text-gray-300 hover:text-white transition-colors">
              Sports
            </Link>
            <Link href="/promotions" className="text-gray-300 hover:text-white transition-colors">
              Promotions
            </Link>
          </nav>

          {/* Auth Actions */}
          <div className="flex items-center gap-4">
            {isAuthenticated ? (
              <>
                <div className="hidden md:flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-xs text-gray-400">Balance</div>
                    <div className="text-white font-semibold">${balance.toFixed(2)}</div>
                  </div>
                  <button className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold transition-colors">
                    Deposit
                  </button>
                </div>
                <button className="w-10 h-10 bg-primary-700 rounded-full flex items-center justify-center text-white">
                  👤
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/auth/login"
                  className="px-4 py-2 text-white hover:text-primary-300 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth/register"
                  className="px-6 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
