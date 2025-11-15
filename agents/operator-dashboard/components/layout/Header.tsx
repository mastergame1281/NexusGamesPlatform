'use client';

import { useState } from 'react';

export function Header() {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  return (
    <header className="h-16 bg-card border-b border-border flex items-center justify-between px-6">
      <div className="flex items-center gap-4">
        <h2 className="text-lg font-semibold">Operator Dashboard</h2>
      </div>

      <div className="flex items-center gap-4">
        {/* Search */}
        <div className="relative">
          <input
            type="search"
            placeholder="Search..."
            className="w-64 px-4 py-2 bg-muted border border-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 hover:bg-accent rounded-md relative"
          >
            <span className="text-xl">🔔</span>
            <span className="absolute top-1 right-1 w-2 h-2 bg-error rounded-full" />
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-card border border-border rounded-lg shadow-lg p-4 z-50">
              <h3 className="font-semibold mb-2">Notifications</h3>
              <div className="space-y-2">
                <div className="p-2 hover:bg-accent rounded-md cursor-pointer">
                  <p className="text-sm font-medium">New player registered</p>
                  <p className="text-xs text-muted-foreground">2 minutes ago</p>
                </div>
                <div className="p-2 hover:bg-accent rounded-md cursor-pointer">
                  <p className="text-sm font-medium">High-value transaction detected</p>
                  <p className="text-xs text-muted-foreground">15 minutes ago</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 p-2 hover:bg-accent rounded-md"
          >
            <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-semibold">
              OP
            </div>
            <span className="text-sm font-medium">Operator</span>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-card border border-border rounded-lg shadow-lg py-2 z-50">
              <a
                href="/profile"
                className="block px-4 py-2 text-sm hover:bg-accent"
              >
                Profile
              </a>
              <a
                href="/settings"
                className="block px-4 py-2 text-sm hover:bg-accent"
              >
                Settings
              </a>
              <hr className="my-2 border-border" />
              <button className="w-full text-left px-4 py-2 text-sm hover:bg-accent text-error">
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
