'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const menuItems = [
  { icon: '🏠', label: 'Home', href: '/' },
  { icon: '🎰', label: 'Casino', href: '/lobby' },
  { icon: '⚽', label: 'Sports', href: '/sports' },
  { icon: '🎁', label: 'Promotions', href: '/promotions' },
  { icon: '💰', label: 'Wallet', href: '/wallet' },
  { icon: '👤', label: 'Account', href: '/account' },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex w-64 bg-primary-950 border-r border-white/10 flex-col">
      <nav className="flex-1 p-4 space-y-2">
        {menuItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive
                  ? 'bg-primary-500 text-white'
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="text-xl">{item.icon}</span>
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Quick Links */}
      <div className="p-4 border-t border-white/10">
        <h4 className="text-xs text-gray-500 uppercase mb-3">Quick Links</h4>
        <div className="space-y-2">
          <Link href="/help" className="block text-sm text-gray-400 hover:text-white">
            Help Center
          </Link>
          <Link href="/responsible-gaming" className="block text-sm text-gray-400 hover:text-white">
            Responsible Gaming
          </Link>
        </div>
      </div>
    </aside>
  );
}
