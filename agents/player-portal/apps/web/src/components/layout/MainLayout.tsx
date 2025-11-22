'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';

interface MainLayoutProps {
  children: React.ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-purple-900 to-gray-900">
      {/* Header */}
      <header className="bg-black/30 backdrop-blur-md border-b border-white/10 sticky top-0 z-50">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2">
              <span className="text-2xl">🎮</span>
              <span className="text-xl font-bold text-white">NexusGames</span>
            </Link>

            {/* Navigation */}
            <nav className="hidden md:flex items-center gap-6">
              <Link href="/lobby" className="text-gray-300 hover:text-white transition-colors">
                Games
              </Link>
              <Link href="/promotions" className="text-gray-300 hover:text-white transition-colors">
                Promotions
              </Link>
              <Link href="/vip" className="text-gray-300 hover:text-white transition-colors">
                VIP
              </Link>
            </nav>

            {/* Auth/User */}
            <div className="flex items-center gap-4">
              {isAuthenticated && user ? (
                <>
                  {/* Wallet Balance */}
                  <div className="hidden sm:flex items-center gap-2 px-4 py-2 bg-white/5 rounded-lg">
                    <span className="text-gray-400 text-sm">Balance:</span>
                    <span className="text-white font-semibold">$0.00</span>
                    <button className="ml-2 px-2 py-1 bg-green-500 hover:bg-green-600 text-white text-xs rounded transition-colors">
                      Deposit
                    </button>
                  </div>

                  {/* User Menu */}
                  <div className="relative group">
                    <button className="flex items-center gap-2 px-3 py-2 bg-white/5 hover:bg-white/10 rounded-lg transition-colors">
                      <div className="w-8 h-8 bg-primary-500 rounded-full flex items-center justify-center text-white font-bold">
                        {user.username.charAt(0).toUpperCase()}
                      </div>
                      <span className="hidden sm:block text-white">{user.username}</span>
                    </button>

                    {/* Dropdown */}
                    <div className="absolute right-0 mt-2 w-48 bg-gray-800 rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200">
                      <Link href="/account" className="block px-4 py-2 text-gray-300 hover:bg-white/10 hover:text-white">
                        My Account
                      </Link>
                      <Link href="/account/transactions" className="block px-4 py-2 text-gray-300 hover:bg-white/10 hover:text-white">
                        Transactions
                      </Link>
                      <Link href="/account/bonuses" className="block px-4 py-2 text-gray-300 hover:bg-white/10 hover:text-white">
                        Bonuses
                      </Link>
                      <hr className="border-white/10 my-1" />
                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-2 text-red-400 hover:bg-white/10"
                      >
                        Logout
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <Link
                    href="/auth/login"
                    className="px-4 py-2 text-white hover:text-primary-400 transition-colors"
                  >
                    Login
                  </Link>
                  <Link
                    href="/auth/register"
                    className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-semibold transition-colors"
                  >
                    Sign Up
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main>{children}</main>

      {/* Footer */}
      <footer className="bg-black/50 border-t border-white/10 py-8 mt-auto">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            <div>
              <h4 className="text-white font-semibold mb-4">Games</h4>
              <ul className="space-y-2">
                <li><Link href="/lobby?type=slots" className="text-gray-400 hover:text-white">Slots</Link></li>
                <li><Link href="/lobby?type=table" className="text-gray-400 hover:text-white">Table Games</Link></li>
                <li><Link href="/lobby?type=live" className="text-gray-400 hover:text-white">Live Casino</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold mb-4">Support</h4>
              <ul className="space-y-2">
                <li><Link href="/help" className="text-gray-400 hover:text-white">Help Center</Link></li>
                <li><Link href="/contact" className="text-gray-400 hover:text-white">Contact Us</Link></li>
                <li><Link href="/faq" className="text-gray-400 hover:text-white">FAQ</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold mb-4">Legal</h4>
              <ul className="space-y-2">
                <li><Link href="/terms" className="text-gray-400 hover:text-white">Terms of Service</Link></li>
                <li><Link href="/privacy" className="text-gray-400 hover:text-white">Privacy Policy</Link></li>
                <li><Link href="/responsible-gaming" className="text-gray-400 hover:text-white">Responsible Gaming</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-white font-semibold mb-4">Connect</h4>
              <div className="flex gap-4">
                <span className="text-2xl cursor-pointer hover:scale-110 transition-transform">📱</span>
                <span className="text-2xl cursor-pointer hover:scale-110 transition-transform">💬</span>
                <span className="text-2xl cursor-pointer hover:scale-110 transition-transform">📧</span>
              </div>
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-white/10 text-center text-gray-500 text-sm">
            <p>&copy; 2025 NexusGames. All rights reserved. Play responsibly. 18+</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
