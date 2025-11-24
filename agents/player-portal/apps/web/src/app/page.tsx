'use client';

import Link from 'next/link';
import MainLayout from '@/components/layout/MainLayout';

export default function HomePage() {
  return (
    <MainLayout>
      {/* Hero Section */}
      <section className="relative py-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-purple-900/50 to-blue-900/50" />
        <div className="container mx-auto px-4 relative z-10">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-5xl md:text-6xl font-bold text-white mb-6">
              Welcome to <span className="text-primary-400">NexusGames</span>
            </h1>
            <p className="text-xl text-gray-300 mb-8">
              Experience the thrill of 30,000+ premium casino games from world-leading providers
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/auth/register"
                className="px-8 py-4 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-lg text-lg transition-all hover:scale-105"
              >
                Get Started
              </Link>
              <Link
                href="/lobby"
                className="px-8 py-4 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-lg text-lg transition-all"
              >
                Browse Games
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 bg-black/20">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-white text-center mb-12">Why NexusGames?</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-white/5 border border-white/10 rounded-xl p-6 text-center">
              <div className="text-5xl mb-4">🎰</div>
              <h3 className="text-xl font-semibold text-white mb-2">30,000+ Games</h3>
              <p className="text-gray-400">
                Slots, table games, live casino, and more from top providers worldwide
              </p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-6 text-center">
              <div className="text-5xl mb-4">🔒</div>
              <h3 className="text-xl font-semibold text-white mb-2">Secure & Licensed</h3>
              <p className="text-gray-400">
                Bank-grade encryption and fully licensed gaming experience
              </p>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl p-6 text-center">
              <div className="text-5xl mb-4">⚡</div>
              <h3 className="text-xl font-semibold text-white mb-2">Instant Payouts</h3>
              <p className="text-gray-400">
                Fast withdrawals with multiple payment methods available
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="text-3xl font-bold text-white mb-4">Ready to Play?</h2>
            <p className="text-gray-400 mb-8">
              Join thousands of players and start your gaming journey today
            </p>
            <Link
              href="/auth/register"
              className="inline-block px-8 py-4 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-lg text-lg transition-all hover:scale-105"
            >
              Create Free Account
            </Link>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
